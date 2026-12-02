using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using mobile_backend.Data;
using mobile_backend.DTOs;
using mobile_backend.Models;

namespace mobile_backend.Services
{
    public class VisitorService(AppDbContext db) : IVisitorService
    {
        private static long _lastPurgeUtcTicks;
        private IQueryable<VisitorLog> GetAuthenticatedLogsQuery()
        {
            var excluded = AccountExclusionPolicy.ExcludedVisitorUsernamesLower;
            return db.VisitorLogs.Where(v =>
                !v.VisitorId.StartsWith("v_seed_") &&
                !string.IsNullOrEmpty(v.Username) &&
                !excluded.Contains(v.Username.ToLower()));
        }

        private async Task<(int TotalVisits, int TodayVisits, int UniqueVisitors)> ComputeSummaryCountsAsync(
            IQueryable<VisitorLog> baseQuery)
        {
            var todayStart = DateTime.UtcNow.AddHours(8).Date.AddHours(-8);

            var totalVisits = await baseQuery.CountAsync();
            var todayVisits = await baseQuery
                .Where(v => v.VisitedAt >= todayStart)
                .Select(v => v.Username)
                .Distinct()
                .CountAsync();

            var uniqueVisitors = await db.StaffUsers
                .CountAsync(u => u.Division != "DELETED" && !u.Email.StartsWith("deleted_"));
            if (uniqueVisitors == 0)
            {
                uniqueVisitors = await baseQuery.Select(v => v.Username).Distinct().CountAsync();
            }

            return (totalVisits, todayVisits, uniqueVisitors);
        }

        public async Task<VisitorStatsDto> GetVisitorStatsAsync(bool includeRecentVisits = true)
        {
            var baseQuery = GetAuthenticatedLogsQuery();
            var (totalVisits, todayVisits, uniqueVisitors) = await ComputeSummaryCountsAsync(baseQuery);

            var rawBreakdown = await baseQuery
                .Where(v => !string.IsNullOrEmpty(v.Division) && v.Division != "General" && v.Division != "IDD")
                .GroupBy(v => v.Division)
                .Select(g => new { Division = g.Key, Count = g.Count() })
                .OrderByDescending(x => x.Count)
                .Take(8)
                .ToListAsync();

            var divisionBreakdown = rawBreakdown
                .Select(x => new DivisionBreakdownDto(x.Division, x.Count))
                .ToList();

            var recentVisits = new List<RecentVisitDto>();
            if (includeRecentVisits)
            {
                var rawRecent = await baseQuery
                    .OrderByDescending(v => v.VisitedAt)
                    .Take(25)
                    .Select(v => new
                    {
                        v.Id,
                        v.VisitorId,
                        v.Username,
                        Division = string.IsNullOrWhiteSpace(v.Division) ? "General" : v.Division,
                        v.VisitedAt
                    })
                    .ToListAsync();

                recentVisits = rawRecent
                    .Select(v => new RecentVisitDto(
                        v.Id,
                        v.VisitorId,
                        v.Username,
                        v.Division,
                        DateTime.SpecifyKind(v.VisitedAt, DateTimeKind.Utc)
                    ))
                    .ToList();
            }

            return new VisitorStatsDto(
                totalVisits,
                todayVisits,
                uniqueVisitors,
                divisionBreakdown,
                recentVisits
            );
        }

        public async Task<int> PurgeOldVisitorLogsAsync(int retentionDays = 90)
        {
            var cutoff = DateTime.UtcNow.AddDays(-Math.Max(1, retentionDays));
            var expired = await db.VisitorLogs.Where(v => v.VisitedAt < cutoff).ToListAsync();
            if (expired.Count == 0)
                return 0;

            db.VisitorLogs.RemoveRange(expired);
            await db.SaveChangesAsync();
            return expired.Count;
        }

        public async Task<RecordVisitorResultDto> RecordVisitAsync(RecordVisitRequest req, string remoteIp, string userAgent)
        {
            var cleanUsername = (req.Username ?? "").Trim();
            var isAuthenticatedStaff =
                !string.IsNullOrWhiteSpace(cleanUsername) &&
                !string.Equals(cleanUsername, "Anonymous Visitor", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(cleanUsername, "Demo User", StringComparison.OrdinalIgnoreCase);

            if (isAuthenticatedStaff)
            {
                var visitorId = (req.VisitorId ?? "").Trim();
                if (string.IsNullOrWhiteSpace(visitorId))
                {
                    visitorId = !string.IsNullOrWhiteSpace(remoteIp)
                        ? $"ip_{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(remoteIp)))[..12].ToLowerInvariant()}"
                        : Guid.NewGuid().ToString("N");
                }

                var fifteenMinutesAgo = DateTime.UtcNow.AddMinutes(-15);
                var recentVisit = await db.VisitorLogs
                    .AnyAsync(v => v.Username == cleanUsername && v.VisitedAt >= fifteenMinutesAgo);

                if (!recentVisit)
                {
                    db.VisitorLogs.Add(new VisitorLog
                    {
                        VisitorId = visitorId,
                        Username = cleanUsername,
                        Division = (req.Division ?? "").Trim(),
                        Path = req.Path ?? "/",
                        UserAgent = string.Empty,
                        VisitedAt = DateTime.UtcNow
                    });
                    await db.SaveChangesAsync();
                }

                var nowTicks = DateTime.UtcNow.Ticks;
                var prevTicks = Interlocked.Read(ref _lastPurgeUtcTicks);
                if (nowTicks - prevTicks >= TimeSpan.FromHours(1).Ticks &&
                    Interlocked.CompareExchange(ref _lastPurgeUtcTicks, nowTicks, prevTicks) == prevTicks)
                {
                    await PurgeOldVisitorLogsAsync();
                }
            }

            var (totalVisits, todayVisits, uniqueVisitors) = await ComputeSummaryCountsAsync(GetAuthenticatedLogsQuery());
            return new RecordVisitorResultDto(totalVisits, todayVisits, uniqueVisitors);
        }
    }
}

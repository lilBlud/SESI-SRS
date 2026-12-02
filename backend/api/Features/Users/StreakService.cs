using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using mobile_backend.Data;
using mobile_backend.Models;

namespace mobile_backend.Services
{
    public static class StreakService
    {
        public static async Task<(List<string> Targets, StaffUser? Staff)> ResolveUserTargetsAsync(
            string? username,
            AppDbContext db)
        {
            var key = (username ?? "").Trim();
            if (string.IsNullOrEmpty(key))
                return ([], null);

            var staff = await db.StaffUsers.AsNoTracking().FirstOrDefaultAsync(u =>
                            u.Division != "DELETED" &&
                            (u.Email == key || u.FullName == key || u.StaffId == key))
                        ?? await db.StaffUsers.AsNoTracking().FirstOrDefaultAsync(u =>
                            u.Division != "DELETED" && u.PreferredName == key);

            var targets = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { key };
            if (staff != null)
            {
                targets.Add(staff.Id.ToString());
                if (!string.IsNullOrWhiteSpace(staff.FullName)) targets.Add(staff.FullName.Trim());
                if (!string.IsNullOrWhiteSpace(staff.PreferredName)) targets.Add(staff.PreferredName.Trim());
                if (!string.IsNullOrWhiteSpace(staff.Email)) targets.Add(staff.Email.Trim());
                if (!string.IsNullOrWhiteSpace(staff.StaffId)) targets.Add(staff.StaffId.Trim());
            }

            return ([.. targets], staff);
        }

        public static async Task<int> CalculateStreakAsync(string? username, AppDbContext db)
        {
            var (targets, _) = await ResolveUserTargetsAsync(username, db);
            if (targets.Count == 0)
                return 0;

            var rawDates = await db.UserActivities
                .AsNoTracking()
                .Where(a => targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId)))
                .Select(a => a.ActivityDate)
                .ToListAsync();

            var dates = rawDates
                .Select(d => d.Date)
                .Distinct()
                .OrderByDescending(d => d)
                .ToList();

            if (dates.Count == 0)
                return 0;

            var today = DateTime.UtcNow.AddHours(8).Date;
            var latest = dates[0];

            // Active streak requires activity today or yesterday (UTC+8)
            if (latest != today && latest != today.AddDays(-1))
                return 0;

            int streak = 0;
            var expectedDate = latest;

            foreach (var date in dates)
            {
                if (date == expectedDate)
                {
                    streak++;
                    expectedDate = expectedDate.AddDays(-1);
                }
                else
                {
                    break;
                }
            }

            return streak;
        }
    }
}

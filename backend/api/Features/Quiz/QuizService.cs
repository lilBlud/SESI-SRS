using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using mobile_backend.Data;
using mobile_backend.DTOs;
using mobile_backend.Models;

namespace mobile_backend.Services
{
    public class QuizService(AppDbContext db, IMemoryCache? cache = null) : IQuizService
    {
        public const string QuizSummaryCacheKey = "sesi_quiz_summary_all";

        private sealed record StaffIndexRow(
            int Id,
            string FullName,
            string PreferredName,
            string Email,
            string Division,
            string StaffId
        );

        public async Task<List<QuizQuestionDto>> GetQuizQuestionsAsync(string month)
        {
            var questions = await db.QuizQuestions.AsNoTracking().Where(q => q.Month == month).ToListAsync();
            return [.. questions.Select(q => new QuizQuestionDto(
                q.Id,
                q.QuestionText,
                [q.OptionA, q.OptionB, q.OptionC, q.OptionD],
                null
            ))];
        }

        public async Task<QuizOptionCheckDto?> VerifyOptionAsync(int questionId, string selectedOption)
        {
            if (questionId <= 0)
                return null;

            var question = await db.QuizQuestions.AsNoTracking()
                .FirstOrDefaultAsync(q => q.Id == questionId);
            if (question == null)
                return null;

            var (correctIndex, optKey, correctText) = ResolveCorrectOption(question);
            var isCorrect = IsChosenOptionCorrect(selectedOption, optKey, correctText);
            return new QuizOptionCheckDto(isCorrect, correctIndex);
        }

        public async Task<int?> GetCorrectIndexAsync(int questionId)
        {
            if (questionId <= 0)
                return null;

            var correctOption = await db.QuizQuestions.AsNoTracking()
                .Where(q => q.Id == questionId)
                .Select(q => q.CorrectOption)
                .FirstOrDefaultAsync();
            if (correctOption == null)
                return null;

            return ToOptionIndex(correctOption);
        }

        public async Task<List<QuizSummaryDto>> GetQuizSummaryAsync()
        {
            if (cache != null && cache.TryGetValue(QuizSummaryCacheKey, out List<QuizSummaryDto>? cached) && cached != null)
            {
                return cached;
            }

            var questions = await db.QuizQuestions.AsNoTracking().Select(q => new { q.Id, q.Month }).ToListAsync();
            List<QuizSummaryDto> result = [.. questions.Select(q => new QuizSummaryDto(q.Id, q.Month))];
            cache?.Set(QuizSummaryCacheKey, result, TimeSpan.FromMinutes(10));
            return result;
        }

        public async Task<List<LeaderboardEntryDto>> GetLeaderboardAsync(string month)
        {
            var allAnswers = await db.UserAnswers
                .AsNoTracking()
                .Where(a => a.Month == month)
                .Select(a => new
                {
                    a.Username,
                    a.PreferredName,
                    a.Division,
                    a.PointsAwarded,
                    a.DateAnswered,
                    a.StaffId
                })
                .ToListAsync();

            if (allAnswers.Count == 0)
                return [];

            var allStaff = await db.StaffUsers
                .AsNoTracking()
                .Select(s => new StaffIndexRow(
                    s.Id,
                    s.FullName,
                    s.PreferredName,
                    s.Email,
                    s.Division,
                    s.StaffId
                ))
                .ToListAsync();

            var deletedIdentifiers = BuildDeletedIdentifierSet(allStaff);
            var activeStaff = allStaff
                .Where(s => !AccountExclusionPolicy.IsDeleted(s.Division, s.Email, s.FullName))
                .ToList();

            var activeEntries = allAnswers
                .Select(a =>
                {
                    var u = (a.Username ?? "").Trim();
                    var p = (a.PreferredName ?? "").Trim();
                    var sid = (a.StaffId ?? "").Trim();
                    if (AccountExclusionPolicy.IsExcludedQuizAccount(u, p) ||
                        AccountExclusionPolicy.IsDeleted("", u, u) ||
                        AccountExclusionPolicy.IsDeleted("", "", p))
                    {
                        return null;
                    }

                    var staff = FindActiveStaff(activeStaff, u, p, sid);
                    if (staff == null && (
                        deletedIdentifiers.Contains(u) ||
                        (!string.IsNullOrEmpty(p) && deletedIdentifiers.Contains(p)) ||
                        (!string.IsNullOrEmpty(sid) && deletedIdentifiers.Contains(sid))))
                    {
                        return null;
                    }

                    var groupKey = staff != null
                        ? $"staff:{staff.Id}"
                        : $"raw:{u.ToLowerInvariant()}";

                    return new
                    {
                        GroupKey = groupKey,
                        Staff = staff,
                        Answer = a
                    };
                })
                .Where(x => x != null)
                .ToList();

            var groupedTop = activeEntries
                .GroupBy(x => x!.GroupKey)
                .Select(g =>
                {
                    var first = g.First()!;
                    var staff = g.Select(x => x!.Staff).FirstOrDefault(s => s != null);
                    var rawUsername = !string.IsNullOrWhiteSpace(staff?.FullName)
                        ? staff.FullName
                        : first.Answer.Username;
                    var preferred = g.Select(x => x!.Answer.PreferredName).FirstOrDefault(p => !string.IsNullOrWhiteSpace(p))
                                    ?? staff?.PreferredName;
                    var key = (rawUsername ?? "").Trim().ToLowerInvariant();
                    var displayName = !string.IsNullOrWhiteSpace(staff?.PreferredName)
                        ? staff.PreferredName
                        : (!string.IsNullOrWhiteSpace(preferred) ? preferred : rawUsername);

                    return new LeaderboardEntryDto(
                        key,
                        rawUsername ?? "Anonymous",
                        displayName ?? rawUsername ?? "Anonymous",
                        g.Sum(x => x!.Answer.PointsAwarded),
                        !string.IsNullOrWhiteSpace(staff?.Division) ? staff.Division : (first.Answer.Division ?? "General"),
                        g.Max(x => x!.Answer.DateAnswered),
                        0,
                        null,
                        staff?.Id
                    );
                })
                .OrderByDescending(x => x.Score)
                .Take(10)
                .ToList();

            var topStaffIds = groupedTop
                .Where(x => x.StaffId.HasValue)
                .Select(x => x.StaffId!.Value)
                .Distinct()
                .ToList();

            if (topStaffIds.Count > 0)
            {
                var pics = await db.StaffUsers
                    .AsNoTracking()
                    .Where(s => topStaffIds.Contains(s.Id) && s.ProfilePicture != "")
                    .Select(s => new { s.Id, s.ProfilePicture })
                    .ToListAsync();

                if (pics.Count > 0)
                {
                    var picMap = pics.ToDictionary(p => p.Id, p => p.ProfilePicture);
                    for (var i = 0; i < groupedTop.Count; i++)
                    {
                        var entry = groupedTop[i];
                        if (entry.StaffId.HasValue && picMap.TryGetValue(entry.StaffId.Value, out var pic))
                        {
                            groupedTop[i] = entry with { ProfilePicture = pic };
                        }
                    }
                }
            }

            return groupedTop;
        }

        public async Task<UserAnswer> SubmitAnswerAsync(UserAnswer answer)
        {
            answer.DateAnswered = DateTime.UtcNow;
            answer.Username = (answer.Username ?? "").Trim();
            answer.Month = (answer.Month ?? "").Trim();
            answer.TimeTakenSeconds = Math.Clamp(answer.TimeTakenSeconds, 0, 3600);

            var (targets, staff) = await StreakService.ResolveUserTargetsAsync(answer.Username, db);
            if (staff != null)
            {
                answer.StaffId ??= staff.Id.ToString();
                if (string.IsNullOrWhiteSpace(answer.PreferredName) && !string.IsNullOrWhiteSpace(staff.PreferredName))
                {
                    answer.PreferredName = staff.PreferredName;
                }
            }

            if (answer.QuestionId > 0)
            {
                var existing = await db.UserAnswers.FirstOrDefaultAsync(a =>
                    a.Month == answer.Month &&
                    a.QuestionId == answer.QuestionId &&
                    (targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId))));
                if (existing != null)
                    return existing;

                var question = await db.QuizQuestions.AsNoTracking()
                    .FirstOrDefaultAsync(q => q.Id == answer.QuestionId);
                if (question != null)
                {
                    var (_, optKey, correctText) = ResolveCorrectOption(question);
                    var serverCorrect = IsChosenOptionCorrect(answer.SelectedOption, optKey, correctText);

                    answer.IsCorrect = serverCorrect;
                    answer.PointsAwarded = serverCorrect ? Math.Max(500, 1000 - (answer.TimeTakenSeconds * 10)) : 0;
                    if (string.IsNullOrWhiteSpace(answer.QuestionText))
                        answer.QuestionText = question.QuestionText;
                }
                else
                {
                    answer.IsCorrect = false;
                    answer.PointsAwarded = 0;
                }
            }
            else
            {
                answer.IsCorrect = false;
                answer.PointsAwarded = 0;
            }

            db.UserAnswers.Add(answer);
            try
            {
                await db.SaveChangesAsync();
            }
            catch (DbUpdateException) when (answer.QuestionId > 0)
            {
                db.Entry(answer).State = EntityState.Detached;
                var duplicate = await db.UserAnswers.AsNoTracking().FirstOrDefaultAsync(a =>
                    a.Month == answer.Month &&
                    a.QuestionId == answer.QuestionId &&
                    (targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId))));
                if (duplicate != null)
                    return duplicate;
                throw;
            }
            return answer;
        }

        public async Task<List<UserAnswerDto>> GetUserRecentAnswersAsync(string username, string? month)
        {
            var targets = await ResolveUserTargetIdentifiersAsync(username);

            var query = db.UserAnswers.AsNoTracking().Where(a =>
                targets.Contains(a.Username) ||
                targets.Contains(a.PreferredName) ||
                (a.StaffId != null && targets.Contains(a.StaffId)));
            if (!string.IsNullOrEmpty(month))
            {
                query = query.Where(a => a.Month == month);
            }

            var history = await query
                .OrderByDescending(a => a.DateAnswered)
                .Take(200)
                .ToListAsync();

            return [.. history.Select(a => new UserAnswerDto(
                a.Id,
                a.Month,
                a.QuestionId,
                a.QuestionText,
                a.SelectedOption,
                a.IsCorrect,
                a.TimeTakenSeconds,
                a.PointsAwarded,
                a.DateAnswered,
                a.Username,
                a.PreferredName,
                a.Division
            ))];
        }

        public async Task<List<string>> GetUserActiveMonthsAsync(string username)
        {
            var targets = await ResolveUserTargetIdentifiersAsync(username);

            return await db.UserAnswers.AsNoTracking()
                .Where(a =>
                    targets.Contains(a.Username) ||
                    targets.Contains(a.PreferredName) ||
                    (a.StaffId != null && targets.Contains(a.StaffId)))
                .Select(a => a.Month)
                .Distinct()
                .OrderByDescending(m => m)
                .ToListAsync();
        }

        private async Task<List<string>> ResolveUserTargetIdentifiersAsync(string? username)
        {
            var (targets, _) = await StreakService.ResolveUserTargetsAsync(username, db);
            return targets;
        }

        private static int ToOptionIndex(string? correctOption) =>
            (correctOption ?? "").Trim().ToUpperInvariant() switch
            {
                "A" => 0,
                "B" => 1,
                "C" => 2,
                "D" => 3,
                _ => 0
            };

        private static (int Index, string Key, string Text) ResolveCorrectOption(QuizQuestion question)
        {
            var optKey = (question.CorrectOption ?? "").Trim().ToUpperInvariant();
            var idx = ToOptionIndex(optKey);
            var correctText = idx switch
            {
                0 => question.OptionA,
                1 => question.OptionB,
                2 => question.OptionC,
                3 => question.OptionD,
                _ => ""
            };
            return (idx, optKey, correctText ?? string.Empty);
        }

        private static bool IsChosenOptionCorrect(string? selectedOption, string optKey, string correctText)
        {
            var chosen = (selectedOption ?? "").Trim();
            return string.Equals(chosen, correctText.Trim(), StringComparison.OrdinalIgnoreCase) ||
                   string.Equals(chosen, optKey, StringComparison.OrdinalIgnoreCase);
        }

        private static StaffIndexRow? FindActiveStaff(
            List<StaffIndexRow> activeStaff,
            string username,
            string preferredName,
            string staffId)
        {
            if (!string.IsNullOrWhiteSpace(staffId) && int.TryParse(staffId, out var numericId))
            {
                var byId = activeStaff.FirstOrDefault(s => s.Id == numericId);
                if (byId != null) return byId;
            }

            if (!string.IsNullOrWhiteSpace(username))
            {
                var exactMatch = activeStaff.FirstOrDefault(s =>
                    string.Equals(s.FullName.Trim(), username, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(s.Email.Trim(), username, StringComparison.OrdinalIgnoreCase) ||
                    (!string.IsNullOrWhiteSpace(s.StaffId) && string.Equals(s.StaffId.Trim(), username, StringComparison.OrdinalIgnoreCase)));
                if (exactMatch != null) return exactMatch;
            }

            if (!string.IsNullOrWhiteSpace(preferredName))
            {
                return activeStaff.FirstOrDefault(s =>
                    !string.IsNullOrWhiteSpace(s.PreferredName) &&
                    string.Equals(s.PreferredName.Trim(), preferredName, StringComparison.OrdinalIgnoreCase));
            }

            return null;
        }

        private static HashSet<string> BuildDeletedIdentifierSet(IEnumerable<StaffIndexRow> allStaff)
        {
            var deleted = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var s in allStaff.Where(row => AccountExclusionPolicy.IsDeleted(row.Division, row.Email, row.FullName)))
            {
                deleted.Add(s.Id.ToString());
                var rawFull = (s.FullName ?? "").Trim();
                if (!string.IsNullOrEmpty(rawFull))
                {
                    deleted.Add(rawFull);
                    const string deletedPrefix = "[deleted user]";
                    if (rawFull.StartsWith(deletedPrefix, StringComparison.OrdinalIgnoreCase))
                    {
                        var originalName = rawFull[deletedPrefix.Length..].Trim();
                        if (!string.IsNullOrEmpty(originalName)) deleted.Add(originalName);
                    }
                }

                var rawEmail = (s.Email ?? "").Trim();
                if (!string.IsNullOrEmpty(rawEmail))
                {
                    deleted.Add(rawEmail);
                    if (rawEmail.StartsWith("deleted_", StringComparison.OrdinalIgnoreCase))
                    {
                        var firstUnderscore = rawEmail.IndexOf('_');
                        var secondUnderscore = firstUnderscore >= 0 ? rawEmail.IndexOf('_', firstUnderscore + 1) : -1;
                        if (secondUnderscore > firstUnderscore)
                        {
                            var originalEmail = rawEmail[(secondUnderscore + 1)..].Trim();
                            if (!string.IsNullOrEmpty(originalEmail)) deleted.Add(originalEmail);
                        }
                    }
                }

                if (!string.IsNullOrWhiteSpace(s.StaffId))
                    deleted.Add(s.StaffId.Trim());
            }

            return deleted;
        }
    }
}

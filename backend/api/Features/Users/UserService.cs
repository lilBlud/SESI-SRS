using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using mobile_backend.Data;
using mobile_backend.DTOs;
using mobile_backend.Models;

namespace mobile_backend.Services
{
    public class UserService(
        AppDbContext db,
        IConfiguration? config = null,
        IProfileDirectoryService? profileDirectory = null) : IUserService
    {
        public async Task<StreakDto> GetUserStreakAsync(string username)
        {
            var (targets, _) = await StreakService.ResolveUserTargetsAsync(username, db);
            var dates = targets.Count == 0
                ? []
                : await db.UserActivities
                    .AsNoTracking()
                    .Where(a => targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId)))
                    .OrderByDescending(a => a.ActivityDate)
                    .Select(a => a.ActivityDate)
                    .ToListAsync();

            var streak = await StreakService.CalculateStreakAsync(username, db);
            return new StreakDto(streak, [.. dates.Select(d => d.ToString("yyyy-MM-dd")).Distinct()]);
        }

        public async Task<ReadActivityDto> RecordActivityAsync(string username)
        {
            var today = DateTime.UtcNow.AddHours(8).Date;
            var (targets, staff) = await StreakService.ResolveUserTargetsAsync(username, db);
            var canonicalName = !string.IsNullOrWhiteSpace(staff?.FullName)
                ? staff.FullName.Trim()
                : (username ?? "").Trim();

            var alreadyRecorded = targets.Count > 0 && await db.UserActivities
                .AnyAsync(a =>
                    a.ActivityDate == today &&
                    (targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId))));

            if (!alreadyRecorded && !string.IsNullOrEmpty(canonicalName))
            {
                db.UserActivities.Add(new UserActivity
                {
                    Username = canonicalName,
                    ActivityDate = today,
                    StaffId = staff?.Id.ToString()
                });
                await db.SaveChangesAsync();
            }

            var streak = await StreakService.CalculateStreakAsync(username, db);
            return new ReadActivityDto(streak, !alreadyRecorded);
        }

        public async Task<List<UserProfileDto>> GetAllUsersAsync()
        {
            var users = await db.StaffUsers
                .AsNoTracking()
                .Where(u => u.Division != "DELETED" && !u.Email.StartsWith("deleted_"))
                .OrderBy(u => u.FullName)
                .Select(u => new UserProfileDto(
                    u.Id,
                    u.FullName,
                    u.PreferredName,
                    u.Email,
                    u.Division,
                    u.StaffId,
                    string.Empty,
                    u.Role,
                    u.CreatedAt,
                    null,
                    null,
                    null
                ))
                .ToListAsync();

            return [.. users.Where(u => !AccountExclusionPolicy.IsDeleted(u.Division, u.Email, u.FullName))];
        }

        public async Task<UserProfileDto?> GetUserProfileAsync(string username)
        {
            var staff = await FindStaffUserAsync(username);
            if (staff == null) return null;

            var hrProfile = profileDirectory != null
                ? await profileDirectory.FindEmployeeProfileAsync(staff.StaffId, staff.Email, staff.FullName)
                : null;

            if (hrProfile != null)
            {
                var changed = false;
                if (string.IsNullOrWhiteSpace(staff.StaffId) && !string.IsNullOrWhiteSpace(hrProfile.StaffId))
                {
                    staff.StaffId = hrProfile.StaffId;
                    changed = true;
                }

                if (!string.IsNullOrWhiteSpace(hrProfile.Division) &&
                    !string.Equals(hrProfile.Division, "General", StringComparison.OrdinalIgnoreCase) &&
                    !string.Equals(staff.Division, hrProfile.Division, StringComparison.Ordinal))
                {
                    staff.Division = hrProfile.Division;
                    changed = true;
                }

                if (changed)
                {
                    await db.SaveChangesAsync();
                }
            }

            var effectivePhoto = !string.IsNullOrWhiteSpace(staff.ProfilePicture)
                ? staff.ProfilePicture
                : (hrProfile?.HrPhotoDataUrl ?? string.Empty);

            return ToUserProfileDto(staff, hrProfile?.Department, hrProfile?.UnitSection, effectivePhoto);
        }

        public async Task<bool> UpdatePreferredNameAsync(string username, string preferredName)
        {
            var trimmed = (preferredName ?? "").Trim();
            if (trimmed.Length > 10) trimmed = trimmed[..10];
            if (string.IsNullOrWhiteSpace(trimmed)) return false;

            var staff = await FindStaffUserAsync(username);
            if (staff == null) return false;

            var collides = await db.StaffUsers.AsNoTracking().AnyAsync(u =>
                u.Id != staff.Id &&
                u.Division != "DELETED" &&
                (u.StaffId == trimmed || u.Email == trimmed || u.FullName == trimmed));
            if (collides) return false;

            var targetSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { staff.Id.ToString() };
            if (!string.IsNullOrWhiteSpace(staff.FullName)) targetSet.Add(staff.FullName.Trim());
            if (!string.IsNullOrWhiteSpace(staff.Email)) targetSet.Add(staff.Email.Trim());
            if (!string.IsNullOrWhiteSpace(staff.StaffId)) targetSet.Add(staff.StaffId.Trim());
            staff.PreferredName = trimmed;

            if (targetSet.Count > 0)
            {
                var targets = targetSet.ToList();
                var answers = await db.UserAnswers
                    .Where(a => targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId)))
                    .ToListAsync();
                foreach (var ans in answers)
                {
                    ans.PreferredName = trimmed;
                }
            }

            await db.SaveChangesAsync();
            return true;
        }

        public async Task<bool> UpdateProfilePictureAsync(string username, string profilePicture)
        {
            var staff = await FindStaffUserAsync(username);
            if (staff == null) return false;

            staff.ProfilePicture = profilePicture ?? "";
            await db.SaveChangesAsync();
            return true;
        }

        public async Task<bool> UpdateUserRoleAsync(int id, string role)
        {
            var user = await db.StaffUsers.FindAsync(id);
            if (user == null || AccountExclusionPolicy.IsDeleted(user)) return false;

            if (AccountExclusionPolicy.IsProtectedAdmin(user.Email) && role != "Admin")
                return false;

            if (user.Role == "Admin" && role == "Staff")
            {
                var adminCount = await db.StaffUsers.CountAsync(u => u.Role == "Admin" && u.Division != "DELETED");
                if (adminCount <= 1) return false;
            }

            user.Role = role;
            await db.SaveChangesAsync();
            return true;
        }

        public async Task<bool> DeleteUserAsync(int id)
        {
            var user = await db.StaffUsers.FindAsync(id);
            if (user == null) return false;

            if (AccountExclusionPolicy.IsProtectedAdmin(user.Email))
                return false;

            var targetSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { id.ToString() };
            if (!string.IsNullOrWhiteSpace(user.FullName)) targetSet.Add(user.FullName.Trim());
            if (!string.IsNullOrWhiteSpace(user.PreferredName)) targetSet.Add(user.PreferredName.Trim());
            if (!string.IsNullOrWhiteSpace(user.Email)) targetSet.Add(user.Email.Trim());
            if (!string.IsNullOrWhiteSpace(user.StaffId)) targetSet.Add(user.StaffId.Trim());

            user.Division = "DELETED";
            user.Email = $"deleted_{DateTime.UtcNow.Ticks}_{user.Email}";
            user.FullName = user.FullName.StartsWith("[deleted user]", StringComparison.OrdinalIgnoreCase)
                ? user.FullName
                : $"[deleted user] {user.FullName}";
            user.PreferredName = "";

            var targets = targetSet.ToList();
            if (targets.Count > 0)
            {
                var idStr = id.ToString();
                var answers = await db.UserAnswers
                    .Where(a => targets.Contains(a.Username) || targets.Contains(a.PreferredName) || (a.StaffId != null && targets.Contains(a.StaffId)))
                    .ToListAsync();
                foreach (var ans in answers)
                {
                    ans.Username = "[deleted user]";
                    ans.PreferredName = "";
                    ans.StaffId = null;
                }

                var activities = await db.UserActivities
                    .Where(a => targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId)))
                    .ToListAsync();
                foreach (var act in activities)
                {
                    act.Username = "[deleted user]";
                    act.StaffId = null;
                }

                var visitorLogs = await db.VisitorLogs
                    .Where(v => targets.Contains(v.Username) || v.StaffId == id || targets.Contains(v.VisitorId) || v.VisitorId == $"staff_{idStr}")
                    .ToListAsync();
                foreach (var log in visitorLogs)
                {
                    log.Username = "[deleted user]";
                    log.VisitorId = "deleted";
                    log.UserAgent = string.Empty;
                    log.StaffId = null;
                }
            }

            await db.SaveChangesAsync();
            return true;
        }

        public async Task<AuthResponseDto?> LoginAsync(string email, string password)
        {
            var identifier = (email ?? "").Trim();
            if (string.IsNullOrWhiteSpace(identifier) || string.IsNullOrEmpty(password))
                return null;

            var cleanId = ProfileDirectoryService.ExtractCleanAccount(identifier);
            var existingUser = await db.StaffUsers.FirstOrDefaultAsync(u =>
                u.Division != "DELETED" &&
                (u.Email == identifier ||
                 u.StaffId == identifier ||
                 u.StaffId == cleanId ||
                 u.PreferredName == identifier));

            if (existingUser != null &&
                existingUser.PasswordHash != SecurityHelper.AdAuthSentinel &&
                !string.IsNullOrWhiteSpace(existingUser.PasswordHash))
            {
                return await VerifyLocalUserPasswordAsync(existingUser, password);
            }

            if (profileDirectory == null)
                return null;

            var profile = await profileDirectory.FindByIdentifierAsync(identifier);
            if (profile == null)
                return null;

            if (string.IsNullOrWhiteSpace(profile.ProfilePassword))
                return null;

            if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(password),
                Encoding.UTF8.GetBytes(profile.ProfilePassword)))
            {
                return null;
            }

            return await UpsertDirectoryUserAsync(profile, identifier, password, SecurityHelper.AdAuthSentinel);
        }

        public async Task<AuthResponseDto?> SignupAsync(StaffUser newUser)
        {
            if (string.IsNullOrWhiteSpace(newUser.Email) ||
                string.IsNullOrWhiteSpace(newUser.PasswordHash) ||
                newUser.PasswordHash.Length < 8 ||
                AccountExclusionPolicy.IsProtectedAdmin(newUser.Email))
            {
                return null;
            }

            if (await db.StaffUsers.AnyAsync(u => u.Division != "DELETED" && u.Email == newUser.Email))
                return null;

            newUser.Role = "Staff";
            newUser.PasswordHash = SecurityHelper.HashPassword(newUser.PasswordHash);
            db.StaffUsers.Add(newUser);
            await db.SaveChangesAsync();

            return ToAuthResponse(newUser);
        }

        public static string ResolveAdDivision(
            string? adDivision,
            string? adDepartment,
            string? distinguishedName,
            string? office,
            string? company) =>
            ProfileDirectoryService.ResolveDivision(adDivision, adDepartment, distinguishedName, office, company);

        public static string? NormalizeSesbDivision(string? rawValue) =>
            SesbDivisionNormalizer.Normalize(rawValue);

        private async Task<AuthResponseDto?> UpsertDirectoryUserAsync(
            ProfileDirectoryEntry profile,
            string identifier,
            string rawPassword,
            string passwordHashToStore)
        {
            var cleanId = ProfileDirectoryService.ExtractCleanAccount(identifier);
            var existing = await db.StaffUsers.FirstOrDefaultAsync(u =>
                u.Division != "DELETED" &&
                ((!string.IsNullOrEmpty(profile.StaffId) && u.StaffId == profile.StaffId) ||
                 (!string.IsNullOrEmpty(profile.Email) && u.Email == profile.Email) ||
                 u.Email == identifier ||
                 u.StaffId == identifier ||
                 u.StaffId == cleanId));

            if (existing != null)
            {
                if (existing.PasswordHash != SecurityHelper.AdAuthSentinel &&
                    !string.IsNullOrWhiteSpace(existing.PasswordHash))
                {
                    return await VerifyLocalUserPasswordAsync(existing, rawPassword);
                }

                if (!string.IsNullOrWhiteSpace(profile.FullName))
                    existing.FullName = profile.FullName;
                if (!string.IsNullOrWhiteSpace(profile.StaffId))
                    existing.StaffId = profile.StaffId;
                if (!string.IsNullOrWhiteSpace(profile.Division) && (profile.Division != "General" || string.IsNullOrWhiteSpace(existing.Division)))
                    existing.Division = profile.Division;
                else if (!string.IsNullOrWhiteSpace(existing.Division))
                    existing.Division = SesbDivisionNormalizer.Normalize(existing.Division) ?? existing.Division;

                if (string.IsNullOrWhiteSpace(existing.Email) && !string.IsNullOrWhiteSpace(profile.Email))
                    existing.Email = profile.Email;
                if (AccountExclusionPolicy.IsProtectedAdmin(existing.Email))
                    existing.Role = "Admin";

                existing.PasswordHash = passwordHashToStore;
                await db.SaveChangesAsync();
                var existingPhoto = !string.IsNullOrWhiteSpace(existing.ProfilePicture)
                    ? existing.ProfilePicture
                    : (profile.HrPhotoDataUrl ?? string.Empty);
                return ToAuthResponse(existing, profile.Department, profile.UnitSection, existingPhoto);
            }

            var firstWord = (profile.FullName.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? profile.StaffId).Trim();
            if (firstWord.Length > 10) firstWord = firstWord[..10];

            var created = new StaffUser
            {
                FullName = profile.FullName,
                PreferredName = firstWord,
                Email = !string.IsNullOrWhiteSpace(profile.Email) ? profile.Email : $"{profile.StaffId}@sesb.com.my",
                PasswordHash = passwordHashToStore,
                Division = !string.IsNullOrWhiteSpace(profile.Division) ? profile.Division : "General",
                StaffId = profile.StaffId,
                ProfilePicture = "",
                Role = AccountExclusionPolicy.IsProtectedAdmin(profile.Email) ? "Admin" : "Staff",
                CreatedAt = DateTime.UtcNow
            };

            db.StaffUsers.Add(created);
            await db.SaveChangesAsync();
            return ToAuthResponse(created, profile.Department, profile.UnitSection, profile.HrPhotoDataUrl ?? string.Empty);
        }

        private async Task<AuthResponseDto?> VerifyLocalUserPasswordAsync(StaffUser existingUser, string password)
        {
            if (!SecurityHelper.VerifyPassword(password, existingUser.PasswordHash, out var needsRehash))
                return null;

            var changed = false;
            if (needsRehash)
            {
                existingUser.PasswordHash = SecurityHelper.HashPassword(password);
                changed = true;
            }

            if (AccountExclusionPolicy.IsProtectedAdmin(existingUser.Email) && existingUser.Role != "Admin")
            {
                existingUser.Role = "Admin";
                changed = true;
            }

            var normalizedDiv = SesbDivisionNormalizer.Normalize(existingUser.Division);
            if (!string.IsNullOrWhiteSpace(normalizedDiv) && existingUser.Division != normalizedDiv)
            {
                existingUser.Division = normalizedDiv;
                changed = true;
            }

            if (changed)
            {
                await db.SaveChangesAsync();
            }

            var hrProfile = profileDirectory != null
                ? await profileDirectory.FindEmployeeProfileAsync(existingUser.StaffId, existingUser.Email, existingUser.FullName)
                : null;
            var effectivePhoto = !string.IsNullOrWhiteSpace(existingUser.ProfilePicture)
                ? existingUser.ProfilePicture
                : (hrProfile?.HrPhotoDataUrl ?? string.Empty);

            return ToAuthResponse(existingUser, hrProfile?.Department, hrProfile?.UnitSection, effectivePhoto);
        }

        private static UserProfileDto ToUserProfileDto(
            StaffUser u,
            string? department = null,
            string? unitSection = null,
            string? effectiveProfilePicture = null) => new(
            u.Id,
            u.FullName,
            u.PreferredName,
            u.Email,
            u.Division,
            u.StaffId,
            effectiveProfilePicture ?? u.ProfilePicture,
            u.Role,
            u.CreatedAt,
            null,
            department,
            unitSection
        );

        private AuthResponseDto ToAuthResponse(
            StaffUser user,
            string? department = null,
            string? unitSection = null,
            string? effectiveProfilePicture = null) => new(
            user.Id,
            user.FullName,
            user.PreferredName,
            user.Email,
            user.Division,
            user.StaffId,
            effectiveProfilePicture ?? user.ProfilePicture,
            user.Role,
            SecurityHelper.IssueToken(user, config),
            department,
            unitSection
        );

        private async Task<StaffUser?> FindStaffUserAsync(string? target)
        {
            var key = (target ?? "").Trim();
            if (string.IsNullOrEmpty(key)) return null;

            return await db.StaffUsers.FirstOrDefaultAsync(u =>
                       u.Division != "DELETED" &&
                       (u.Email == key || u.FullName == key || u.StaffId == key))
                   ?? await db.StaffUsers.FirstOrDefaultAsync(u =>
                       u.Division != "DELETED" && u.PreferredName == key);
        }
    }
}

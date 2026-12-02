using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using mobile_backend.Data;
using mobile_backend.Models;

namespace mobile_backend.Services
{
    public static class SecurityHelper
    {
        public const string AdAuthSentinel = "__AD_AUTH__";
        private const string Pbkdf2Prefix = "PBKDF2$";
        private const int SaltSize = 16;
        private const int HashSize = 32;
        private const int Iterations = 100_000;
        private static readonly Lazy<byte[]> ProcessFallbackSecret = new(() => LoadOrCreateLocalKey());

        public static string HashPassword(string password)
        {
            if (string.IsNullOrEmpty(password))
                return string.Empty;

            var salt = RandomNumberGenerator.GetBytes(SaltSize);
            var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, HashAlgorithmName.SHA256, HashSize);
            return $"{Pbkdf2Prefix}{Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
        }

        public static bool VerifyPassword(string password, string storedHash, out bool needsRehash)
        {
            needsRehash = false;
            if (string.IsNullOrEmpty(password) || string.IsNullOrEmpty(storedHash))
                return false;

            if (storedHash == AdAuthSentinel)
                return false;

            if (!storedHash.StartsWith(Pbkdf2Prefix, StringComparison.Ordinal))
            {
                var matchesLegacy = CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(password),
                    Encoding.UTF8.GetBytes(storedHash));
                if (matchesLegacy)
                    needsRehash = true;
                return matchesLegacy;
            }

            var parts = storedHash[Pbkdf2Prefix.Length..].Split('$');
            if (parts.Length != 2)
                return false;

            try
            {
                var salt = Convert.FromBase64String(parts[0]);
                var expectedHash = Convert.FromBase64String(parts[1]);
                var actualHash = Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, HashAlgorithmName.SHA256, expectedHash.Length);
                return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
            }
            catch
            {
                return false;
            }
        }

        public static string IssueToken(StaffUser user, IConfiguration? config) =>
            IssueSignedPayload(
                user.Id,
                user.Email ?? "",
                user.Role ?? "Staff",
                DateTimeOffset.UtcNow.AddDays(7),
                config);

        public static string IssueGateToken(IConfiguration? config) =>
            IssueSignedPayload(-1, "pilot-gate@sesb.local", "Gate", DateTimeOffset.UtcNow.AddHours(12), config);

        public static string IssueDemoToken(IConfiguration? config) =>
            IssueSignedPayload(0, "demo@sesb.local", "Demo", DateTimeOffset.UtcNow.AddHours(12), config);

        private static string IssueSignedPayload(
            int id,
            string email,
            string role,
            DateTimeOffset expiresAt,
            IConfiguration? config)
        {
            var payloadObj = new TokenPayload(id, email, role, expiresAt.ToUnixTimeSeconds());
            var jsonBytes = JsonSerializer.SerializeToUtf8Bytes(payloadObj);
            var payloadB64 = Base64UrlEncode(jsonBytes);
            var key = GetSigningKey(config);
            var sigBytes = HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(payloadB64));
            return $"{payloadB64}.{Base64UrlEncode(sigBytes)}";
        }

        public static bool TryValidateUserToken(
            HttpRequest request,
            IConfiguration? config,
            out int userId,
            out string email,
            out string role)
        {
            userId = 0;
            email = string.Empty;
            role = string.Empty;

            var authHeader = request.Headers.Authorization.ToString();
            if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                return false;

            var token = authHeader["Bearer ".Length..].Trim();
            var dotIdx = token.IndexOf('.');
            if (dotIdx <= 0 || dotIdx >= token.Length - 1)
                return false;

            var payloadB64 = token[..dotIdx];
            var sigB64 = token[(dotIdx + 1)..];

            try
            {
                var key = GetSigningKey(config);
                var expectedSig = HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(payloadB64));
                var actualSig = Base64UrlDecode(sigB64);
                if (!CryptographicOperations.FixedTimeEquals(expectedSig, actualSig))
                    return false;

                var jsonBytes = Base64UrlDecode(payloadB64);
                var payload = JsonSerializer.Deserialize<TokenPayload>(jsonBytes);
                if (payload == null)
                    return false;

                if (payload.Exp < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                    return false;

                userId = payload.Id;
                email = payload.Email ?? string.Empty;
                role = payload.Role ?? "Staff";
                return true;
            }
            catch
            {
                return false;
            }
        }

        public static bool TryValidateGateToken(HttpRequest request, IConfiguration? config)
        {
            if (!TryValidateUserToken(request, config, out _, out _, out var role))
                return false;

            return string.Equals(role, "Gate", StringComparison.Ordinal) ||
                   string.Equals(role, "Demo", StringComparison.Ordinal) ||
                   string.Equals(role, "Staff", StringComparison.Ordinal) ||
                   string.Equals(role, "Admin", StringComparison.Ordinal);
        }

        public static async ValueTask<object?> RequireAuthenticatedUserFilter(
            EndpointFilterInvocationContext context,
            EndpointFilterDelegate next)
        {
            var config = context.HttpContext.RequestServices.GetService(typeof(IConfiguration)) as IConfiguration;
            if (!TryValidateUserToken(context.HttpContext.Request, config, out var userId, out var email, out var role))
                return Results.Unauthorized();

            if (string.Equals(role, "Demo", StringComparison.Ordinal))
                return await next(context);

            if (!string.Equals(role, "Staff", StringComparison.Ordinal) &&
                !string.Equals(role, "Admin", StringComparison.Ordinal))
            {
                return Results.Unauthorized();
            }

            var db = context.HttpContext.RequestServices.GetService(typeof(AppDbContext)) as AppDbContext;
            if (db != null)
            {
                var active = await db.StaffUsers.AsNoTracking().AnyAsync(u =>
                    u.Division != "DELETED" &&
                    (u.Id == userId || (!string.IsNullOrEmpty(email) && u.Email == email)));
                if (!active)
                    return Results.Unauthorized();
            }

            return await next(context);
        }

        public static bool IsSafeImageValue(string? value, int maxLength)
        {
            if (string.IsNullOrEmpty(value))
                return true;

            var trimmed = value.Trim();
            if (trimmed.Length == 0)
                return true;

            if (trimmed.Length > maxLength)
                return false;

            if ((trimmed.StartsWith("/assets/", StringComparison.Ordinal) ||
                 trimmed.StartsWith("/api/", StringComparison.Ordinal)) &&
                !trimmed.Contains("..", StringComparison.Ordinal))
            {
                return true;
            }

            if (!trimmed.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase))
                return false;

            var base64Marker = ";base64,";
            var markerIdx = trimmed.IndexOf(base64Marker, StringComparison.OrdinalIgnoreCase);
            if (markerIdx <= "data:image/".Length)
                return false;

            var subtype = trimmed["data:image/".Length..markerIdx].ToLowerInvariant();
            if (subtype is not ("jpeg" or "jpg" or "png" or "webp" or "gif"))
                return false;

            var dataPart = trimmed[(markerIdx + base64Marker.Length)..];
            if (dataPart.Length == 0)
                return false;

            foreach (var ch in dataPart)
            {
                if (!((ch >= 'A' && ch <= 'Z') ||
                      (ch >= 'a' && ch <= 'z') ||
                      (ch >= '0' && ch <= '9') ||
                      ch is '+' or '/' or '=' or '\r' or '\n'))
                {
                    return false;
                }
            }

            return true;
        }

        public static bool AreSafeAdditionalImages(string? json, int maxPerImage)
        {
            if (string.IsNullOrWhiteSpace(json))
                return true;

            try
            {
                using var doc = JsonDocument.Parse(json);
                if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() > 10)
                    return false;

                foreach (var item in doc.RootElement.EnumerateArray())
                {
                    if (item.ValueKind != JsonValueKind.String || !IsSafeImageValue(item.GetString(), maxPerImage))
                        return false;
                }

                return true;
            }
            catch
            {
                return false;
            }
        }

        public static bool TryValidateAdminToken(HttpRequest request, IConfiguration? config) =>
            TryValidateUserToken(request, config, out _, out _, out var role) &&
            string.Equals(role, "Admin", StringComparison.Ordinal);

        public static async Task<bool> TryValidateAdminTokenAsync(
            HttpRequest request,
            AppDbContext db,
            IConfiguration? config)
        {
            if (!TryValidateUserToken(request, config, out var userId, out var email, out var role) ||
                !string.Equals(role, "Admin", StringComparison.Ordinal))
            {
                return false;
            }

            var staff = await db.StaffUsers.AsNoTracking().FirstOrDefaultAsync(u =>
                u.Division != "DELETED" &&
                (u.Id == userId || (!string.IsNullOrEmpty(email) && u.Email == email)));

            return staff != null &&
                   !AccountExclusionPolicy.IsDeleted(staff) &&
                   string.Equals(staff.Role, "Admin", StringComparison.Ordinal);
        }

        public static async Task<bool> CanActAsUserAsync(
            HttpContext httpContext,
            AppDbContext db,
            string? targetUsername,
            string? targetStaffId = null)
        {
            var config = httpContext.RequestServices.GetService(typeof(IConfiguration)) as IConfiguration;
            if (!TryValidateUserToken(httpContext.Request, config, out var tokenUserId, out var tokenEmail, out var tokenRole))
                return false;

            var actor = await db.StaffUsers.AsNoTracking().FirstOrDefaultAsync(u =>
                u.Division != "DELETED" &&
                (u.Id == tokenUserId || (!string.IsNullOrEmpty(tokenEmail) && u.Email == tokenEmail)));
            if (actor == null || AccountExclusionPolicy.IsDeleted(actor))
                return false;

            if (string.Equals(tokenRole, "Admin", StringComparison.Ordinal) &&
                string.Equals(actor.Role, "Admin", StringComparison.Ordinal))
            {
                return true;
            }

            var staff = actor;

            var allowed = new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                staff.Id.ToString()
            };
            if (!string.IsNullOrWhiteSpace(staff.FullName)) allowed.Add(staff.FullName.Trim());
            if (!string.IsNullOrWhiteSpace(staff.Email)) allowed.Add(staff.Email.Trim());
            if (!string.IsNullOrWhiteSpace(staff.StaffId)) allowed.Add(staff.StaffId.Trim());

            var cleanTarget = (targetUsername ?? "").Trim();
            if (!string.IsNullOrEmpty(cleanTarget) && !allowed.Contains(cleanTarget))
                return false;

            var cleanStaffId = (targetStaffId ?? "").Trim();
            if (!string.IsNullOrEmpty(cleanStaffId) && !allowed.Contains(cleanStaffId))
                return false;

            return true;
        }

        public static async ValueTask<object?> RequireAdminFilter(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
        {
            var config = context.HttpContext.RequestServices.GetService(typeof(IConfiguration)) as IConfiguration;
            var db = context.HttpContext.RequestServices.GetService(typeof(AppDbContext)) as AppDbContext;
            var isValid = db != null
                ? await TryValidateAdminTokenAsync(context.HttpContext.Request, db, config)
                : TryValidateAdminToken(context.HttpContext.Request, config);

            if (!isValid)
                return Results.Unauthorized();

            return await next(context);
        }

        public static bool IsAllowedCorsOrigin(string? origin, string[]? extraOrigins = null)
        {
            if (string.IsNullOrWhiteSpace(origin) ||
                !Uri.TryCreate(origin.Trim(), UriKind.Absolute, out var uri))
            {
                return false;
            }

            var scheme = uri.Scheme.ToLowerInvariant();
            var host = uri.Host.ToLowerInvariant();

            if ((scheme == "http" || scheme == "https") &&
                (host == "localhost" || host == "127.0.0.1"))
            {
                return true;
            }

            if (scheme == "https" &&
                (host == "sesi--srs.pages.dev" || host.EndsWith(".sesb.com.my", StringComparison.Ordinal)))
            {
                return true;
            }

            if (extraOrigins != null)
            {
                var normalizedOrigin = $"{uri.Scheme}://{uri.Authority}";
                foreach (var allowed in extraOrigins)
                {
                    if (!string.IsNullOrWhiteSpace(allowed) &&
                        string.Equals(allowed.Trim().TrimEnd('/'), normalizedOrigin, StringComparison.OrdinalIgnoreCase))
                    {
                        return true;
                    }
                }
            }

            return false;
        }

        private static byte[] GetSigningKey(IConfiguration? config)
        {
            var rawSecret = config?["Auth:TokenSecret"] ?? Environment.GetEnvironmentVariable("SESI_AUTH_SECRET");
            var configured = SecretProtector.UnprotectOrRaw(rawSecret);
            if (!string.IsNullOrWhiteSpace(configured))
                return SHA256.HashData(Encoding.UTF8.GetBytes(configured));

            return ProcessFallbackSecret.Value;
        }

        private static byte[] LoadOrCreateLocalKey()
        {
            var localPath = Path.Combine(AppContext.BaseDirectory, ".sesi-auth.key");
            try
            {
                if (File.Exists(localPath))
                {
                    var text = File.ReadAllText(localPath).Trim();
                    var existing = Convert.FromBase64String(text);
                    if (existing.Length >= 32)
                        return existing;
                }

                var created = RandomNumberGenerator.GetBytes(32);
                File.WriteAllText(localPath, Convert.ToBase64String(created));
                return created;
            }
            catch
            {
                return RandomNumberGenerator.GetBytes(32);
            }
        }

        private static string Base64UrlEncode(byte[] bytes) =>
            Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

        private static byte[] Base64UrlDecode(string s)
        {
            var padded = s.Replace('-', '+').Replace('_', '/');
            switch (padded.Length % 4)
            {
                case 2: padded += "=="; break;
                case 3: padded += "="; break;
            }
            return Convert.FromBase64String(padded);
        }

        private sealed record TokenPayload(int Id, string Email, string Role, long Exp);
    }
}

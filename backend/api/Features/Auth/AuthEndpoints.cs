using System;
using System.Linq;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using mobile_backend.Models;
using mobile_backend.Services;

namespace mobile_backend.Endpoints
{
    public record VerifyPasscodeRequest(string? Passcode);

    public static class AuthEndpoints
    {
        private static readonly string[] DefaultPilotPasscodes =
        [
            "sesb2026",
            "sesi2026",
            "sesb123",
            "sesi123",
            "pilot2026",
            "sesb",
            "idd2026"
        ];

        public static WebApplication MapAuthEndpoints(this WebApplication app)
        {
            app.MapPost("/api/auth/signup", async (AuthRequest req, IUserService svc, IConfiguration config) =>
            {
                if (!string.IsNullOrWhiteSpace(ProfileDirectoryService.ResolveProfileConnectionString(config)))
                {
                    return Results.Json(
                        new { error = "Self-registration is disabled on SESB intranet. Sign in with your SESB Staff credentials." },
                        statusCode: StatusCodes.Status403Forbidden);
                }

                if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password) || req.Password.Length < 8)
                    return Results.BadRequest(new { error = "Email and an 8+ character password are required." });

                var prefName = (req.PreferredName ?? "").Trim();
                if (prefName.Length > 10) prefName = prefName[..10];

                var user = new StaffUser
                {
                    FullName = req.FullName ?? "",
                    PreferredName = prefName,
                    Email = req.Email,
                    PasswordHash = req.Password,
                    Division = req.Division ?? "",
                    StaffId = req.StaffId ?? "",
                    Role = "Staff"
                };

                var res = await svc.SignupAsync(user);
                return res != null ? Results.Ok(res) : Results.BadRequest(new { error = "Unable to register account." });
            }).RequireCors("AllowAll").RequireRateLimiting("auth");

            app.MapMethods("/api/auth/login", HttpMethodConstants.Options, () => Results.Ok()).RequireCors("AllowAll");
            app.MapPost("/api/auth/login", async (AuthRequest req, IUserService svc) =>
            {
                var res = await svc.LoginAsync(req.Email ?? "", req.Password ?? "");
                return res != null ? Results.Ok(res) : Results.Unauthorized();
            }).RequireCors("AllowAll").RequireRateLimiting("auth");

            app.MapPost("/api/auth/verify-passcode", (VerifyPasscodeRequest req, IConfiguration config) =>
            {
                var candidate = (req.Passcode ?? "").Trim().ToLowerInvariant();
                if (string.IsNullOrEmpty(candidate))
                    return Results.Ok(new { valid = false });

                var configured = config.GetSection("Auth:PilotPasscodes").Get<string[]>();
                var allowed = configured != null && configured.Length > 0 ? configured : DefaultPilotPasscodes;
                var envPass = (config["Auth:PilotPasscode"] ?? Environment.GetEnvironmentVariable("PILOT_PASSCODE") ?? "").Trim().ToLowerInvariant();

                var valid = allowed.Any(p => string.Equals((p ?? "").Trim(), candidate, StringComparison.OrdinalIgnoreCase)) ||
                            (!string.IsNullOrEmpty(envPass) && string.Equals(envPass, candidate, StringComparison.Ordinal));
                return valid
                    ? Results.Ok(new { valid = true, gateToken = SecurityHelper.IssueGateToken(config) })
                    : Results.Ok(new { valid = false });
            }).RequireCors("AllowAll").RequireRateLimiting("passcode");

            app.MapPost("/api/auth/demo", (HttpContext ctx, IConfiguration config) =>
            {
                if (!SecurityHelper.TryValidateGateToken(ctx.Request, config))
                    return Results.Unauthorized();

                return Results.Ok(new { token = SecurityHelper.IssueDemoToken(config) });
            }).RequireCors("AllowAll").RequireRateLimiting("auth");

            return app;
        }
    }
}

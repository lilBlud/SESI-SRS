using System;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using mobile_backend.Data;
using mobile_backend.Models;
using mobile_backend.Services;

namespace mobile_backend.Endpoints
{
    public static class VisitorEndpoints
    {
        public static WebApplication MapVisitorEndpoints(this WebApplication app)
        {
            app.MapPost("/api/visitors/record", async (RecordVisitRequest req, HttpContext context, AppDbContext db, IConfiguration config, IVisitorService svc) =>
            {
                var ip = context.Connection.RemoteIpAddress?.ToString() ?? "";
                var ua = context.Request.Headers.UserAgent.ToString();
                var sanitizedReq = new RecordVisitRequest
                {
                    VisitorId = req.VisitorId,
                    Username = "",
                    Division = "",
                    Path = req.Path
                };

                if (SecurityHelper.TryValidateUserToken(context.Request, config, out var uid, out var email, out var role) &&
                    (string.Equals(role, "Staff", StringComparison.Ordinal) ||
                     string.Equals(role, "Admin", StringComparison.Ordinal)))
                {
                    var staff = await db.StaffUsers.AsNoTracking().FirstOrDefaultAsync(u =>
                        u.Division != "DELETED" &&
                        (u.Id == uid || (!string.IsNullOrEmpty(email) && u.Email == email)));
                    if (staff != null)
                    {
                        sanitizedReq = new RecordVisitRequest
                        {
                            VisitorId = $"staff_{staff.Id}",
                            Username = staff.FullName,
                            Division = staff.Division,
                            Path = req.Path
                        };
                    }
                }

                var result = await svc.RecordVisitAsync(sanitizedReq, ip, ua);
                return Results.Ok(result);
            }).WithName("RecordVisit").RequireCors("AllowAll").RequireRateLimiting("visitor-write");

            app.MapGet("/api/visitors/stats", async (HttpContext ctx, AppDbContext db, IConfiguration config, IVisitorService svc) =>
            {
                var isAdmin = await SecurityHelper.TryValidateAdminTokenAsync(ctx.Request, db, config);
                return Results.Ok(await svc.GetVisitorStatsAsync(includeRecentVisits: isAdmin));
            }).WithName("GetVisitorStats").RequireCors("AllowAll");

            return app;
        }
    }
}

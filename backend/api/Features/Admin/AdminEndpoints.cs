using System;
using System.Linq;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using mobile_backend.Data;
using mobile_backend.Models;
using mobile_backend.Services;

namespace mobile_backend.Endpoints
{
    public static class AdminEndpoints
    {
        public static WebApplication MapAdminEndpoints(this WebApplication app)
        {
            var admin = app.MapGroup("/api/admin")
                .RequireCors("AllowAll")
                .AddEndpointFilter(SecurityHelper.RequireAdminFilter);

            // ─── User Management & RBAC ───
            admin.MapGet("/users", async (IUserService svc) =>
                Results.Ok(await svc.GetAllUsersAsync())).WithName("AdminGetUsers");

            admin.MapGet("/directory", async (string? q, int? limit, IProfileDirectoryService directory, System.Threading.CancellationToken ct) =>
            {
                var clampedLimit = Math.Clamp(limit ?? 25, 1, 100);
                var items = await directory.SearchActiveStaffAsync(q, clampedLimit, ct);
                return Results.Ok(new { items, count = items.Count });
            }).WithName("AdminSearchProfileDirectory");

            admin.MapPut("/users/{id}/role", async (int id, UpdateUserRoleRequest req, IUserService svc) =>
            {
                if (req.Role != "Admin" && req.Role != "Staff")
                    return Results.BadRequest(new { error = "Role must be 'Admin' or 'Staff'" });

                var ok = await svc.UpdateUserRoleAsync(id, req.Role);
                return ok ? Results.Ok(new { id, role = req.Role }) : Results.BadRequest(new { error = "User not found or cannot demote the last remaining Administrator." });
            }).WithName("AdminUpdateUserRole");

            admin.MapDelete("/users/{id}", async (int id, IUserService svc) =>
            {
                var ok = await svc.DeleteUserAsync(id);
                return ok ? Results.Ok(new { success = true }) : Results.NotFound(new { error = "User not found" });
            }).WithName("AdminDeleteUser");

            // ─── Quiz Questions ───
            admin.MapGet("/questions/{month}", async (string month, bool? resolveLatest, AppDbContext db) =>
            {
                var resolvedMonth = month;
                var questions = await db.QuizQuestions.AsNoTracking().Where(q => q.Month == resolvedMonth).ToListAsync();
                if (questions.Count == 0 && resolveLatest == true)
                {
                    var latestMonth = await db.QuizQuestions
                        .AsNoTracking()
                        .OrderByDescending(q => q.Month)
                        .Select(q => q.Month)
                        .FirstOrDefaultAsync();
                    if (!string.IsNullOrWhiteSpace(latestMonth) && latestMonth != resolvedMonth)
                    {
                        resolvedMonth = latestMonth;
                        questions = await db.QuizQuestions.AsNoTracking().Where(q => q.Month == resolvedMonth).ToListAsync();
                    }
                }
                return Results.Ok(new { month = resolvedMonth, questions, count = questions.Count });
            }).WithName("AdminGetQuestions");

            admin.MapPost("/questions", async (QuizQuestion q, AppDbContext db, IMemoryCache cache) =>
            {
                db.QuizQuestions.Add(q);
                await db.SaveChangesAsync();
                cache.Remove(QuizService.QuizSummaryCacheKey);
                return Results.Ok(q);
            }).WithName("AdminAddQuestion");

            admin.MapPut("/questions/{id}", async (int id, QuizQuestion update, AppDbContext db, IMemoryCache cache) =>
            {
                var q = await db.QuizQuestions.FindAsync(id);
                if (q == null) return Results.NotFound();

                q.Month = string.IsNullOrWhiteSpace(update.Month) ? q.Month : update.Month;
                q.QuestionText = update.QuestionText;
                q.OptionA = update.OptionA;
                q.OptionB = update.OptionB;
                q.OptionC = update.OptionC;
                q.OptionD = update.OptionD;
                q.CorrectOption = update.CorrectOption;
                await db.SaveChangesAsync();
                cache.Remove(QuizService.QuizSummaryCacheKey);
                return Results.Ok(q);
            }).WithName("AdminUpdateQuestion");

            admin.MapDelete("/questions/{id}", async (int id, AppDbContext db, IMemoryCache cache) =>
            {
                var q = await db.QuizQuestions.FindAsync(id);
                if (q != null)
                {
                    db.QuizQuestions.Remove(q);
                    await db.SaveChangesAsync();
                    cache.Remove(QuizService.QuizSummaryCacheKey);
                }
                return Results.Ok();
            }).WithName("AdminDeleteQuestion");

            admin.MapPost("/questions/generate", async (GenerateQuizRequest req, IQuizGeneratorService generator, System.Threading.CancellationToken ct) =>
            {
                var result = await generator.GenerateFromDocumentAsync(req, ct);
                if (!result.Success)
                {
                    return Results.Json(new { error = result.Error }, statusCode: result.StatusCode);
                }
                return Results.Ok(new { model = result.Model, questions = result.Questions });
            }).WithName("AdminGenerateQuestions").RequireRateLimiting("ai-generate");

            // ─── Infographics / Posters ───
            app.MapGet("/api/infographics", async (IGlossaryService svc) =>
                Results.Ok(await svc.GetInfographicsAsync()))
                .WithName("GetInfographics")
                .RequireCors("AllowAll")
                .AddEndpointFilter(SecurityHelper.RequireAuthenticatedUserFilter);

            admin.MapGet("/infographics", async (IGlossaryService svc) =>
                Results.Ok(await svc.GetInfographicsAsync())).WithName("AdminGetInfographics");

            admin.MapPost("/infographics", async (Infographic info, IGlossaryService svc) =>
            {
                if (!SecurityHelper.IsSafeImageValue(info.ImageUrl, 6_000_000) ||
                    !SecurityHelper.AreSafeAdditionalImages(info.AdditionalImages, 6_000_000))
                {
                    return Results.BadRequest(new { error = "Invalid or oversized poster image payload." });
                }
                return Results.Ok(await svc.AddInfographicAsync(info));
            }).WithName("AdminAddInfographic");

            admin.MapPut("/infographics/{id}", async (int id, Infographic update, IGlossaryService svc) =>
            {
                if (!SecurityHelper.IsSafeImageValue(update.ImageUrl, 6_000_000) ||
                    !SecurityHelper.AreSafeAdditionalImages(update.AdditionalImages, 6_000_000))
                {
                    return Results.BadRequest(new { error = "Invalid or oversized poster image payload." });
                }
                var item = await svc.UpdateInfographicAsync(id, update);
                return item != null ? Results.Ok(item) : Results.NotFound();
            }).WithName("AdminUpdateInfographic");

            admin.MapDelete("/infographics/{id}", async (int id, IGlossaryService svc) =>
            {
                await svc.DeleteInfographicAsync(id);
                return Results.Ok();
            }).WithName("AdminDeleteInfographic");

            return app;
        }
    }
}

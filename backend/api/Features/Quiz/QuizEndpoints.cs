using System;
using System.Collections.Generic;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using mobile_backend.Data;
using mobile_backend.DTOs;
using mobile_backend.Models;
using mobile_backend.Services;

namespace mobile_backend.Endpoints
{
    public static class QuizEndpoints
    {
        public static WebApplication MapQuizEndpoints(this WebApplication app)
        {
            // ─── Quiz: Get Questions for Month ───
            app.MapGet("/api/quiz/{month}", async (string month, IQuizService svc) =>
                Results.Ok(await svc.GetQuizQuestionsAsync(month)))
                .WithName("GetMonthlyQuiz")
                .RequireCors("AllowAll")
                .AddEndpointFilter(SecurityHelper.RequireAuthenticatedUserFilter);

            // ─── Quiz: Get All Available Questions Summary ───
            app.MapGet("/api/quiz-summary", async (IQuizService svc) =>
                Results.Ok(await svc.GetQuizSummaryAsync()))
                .WithName("GetQuizSummary")
                .RequireCors("AllowAll")
                .AddEndpointFilter(SecurityHelper.RequireAuthenticatedUserFilter);

            // ─── Quiz: Get User Answers for Month ───
            app.MapGet("/api/quiz-status/{month}/{username}", async (string month, string username, HttpContext ctx, AppDbContext db, IQuizService svc) =>
            {
                if (!await SecurityHelper.CanActAsUserAsync(ctx, db, username))
                    return Results.Unauthorized();

                return Results.Ok(await svc.GetUserRecentAnswersAsync(username, month));
            }).WithName("GetUserQuizStatus").RequireCors("AllowAll");

            // ─── Quiz: Verify Single Answer (Practice / Demo) ───
            app.MapPost("/api/quiz/verify-option", async (QuizOptionCheckRequest req, HttpContext ctx, AppDbContext db, IConfiguration config, IQuizService svc) =>
            {
                if (!SecurityHelper.TryValidateUserToken(ctx.Request, config, out var uid, out var uemail, out var urole))
                    return Results.Unauthorized();

                if (string.Equals(urole, "Staff", StringComparison.Ordinal) ||
                    string.Equals(urole, "Admin", StringComparison.Ordinal))
                {
                    var question = await db.QuizQuestions.AsNoTracking()
                        .FirstOrDefaultAsync(q => q.Id == req.QuestionId);
                    if (question == null)
                        return Results.NotFound();

                    var currentMonth = DateTime.UtcNow.AddHours(8).ToString("yyyy-MM");
                    if (string.Equals(question.Month, currentMonth, StringComparison.Ordinal))
                    {
                        var staff = await db.StaffUsers.AsNoTracking().FirstOrDefaultAsync(u =>
                            u.Division != "DELETED" &&
                            (u.Id == uid || (!string.IsNullOrEmpty(uemail) && u.Email == uemail)));
                        var targets = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                        if (staff != null)
                        {
                            targets.Add(staff.Id.ToString());
                            if (!string.IsNullOrWhiteSpace(staff.FullName)) targets.Add(staff.FullName.Trim());
                            if (!string.IsNullOrWhiteSpace(staff.Email)) targets.Add(staff.Email.Trim());
                            if (!string.IsNullOrWhiteSpace(staff.StaffId)) targets.Add(staff.StaffId.Trim());
                        }
                        else
                        {
                            targets.Add(uid.ToString());
                            if (!string.IsNullOrEmpty(uemail)) targets.Add(uemail);
                        }

                        var alreadySubmitted = await db.UserAnswers.AsNoTracking().AnyAsync(a =>
                            a.QuestionId == req.QuestionId &&
                            (targets.Contains(a.Username) || (a.StaffId != null && targets.Contains(a.StaffId))));
                        if (!alreadySubmitted)
                        {
                            return Results.Json(
                                new { error = "Submit your official answer first." },
                                statusCode: StatusCodes.Status403Forbidden);
                        }
                    }
                }

                var res = await svc.VerifyOptionAsync(req.QuestionId, req.SelectedOption);
                return res != null ? Results.Ok(res) : Results.NotFound();
            })
            .WithName("VerifyQuizOption")
            .RequireCors("AllowAll")
            .RequireRateLimiting("quiz-verify")
            .AddEndpointFilter(SecurityHelper.RequireAuthenticatedUserFilter);

            // ─── Quiz: Submit Answer ───
            app.MapPost("/api/submit-answer", async (UserAnswer answer, HttpContext ctx, AppDbContext db, IQuizService svc) =>
            {
                if (!await SecurityHelper.CanActAsUserAsync(ctx, db, answer.Username, answer.StaffId))
                    return Results.Unauthorized();

                var saved = await svc.SubmitAnswerAsync(answer);
                var correctIndex = await svc.GetCorrectIndexAsync(saved.QuestionId);
                return Results.Ok(new SubmitAnswerResponseDto(
                    saved.Id,
                    saved.Month,
                    saved.QuestionId,
                    saved.QuestionText,
                    saved.SelectedOption,
                    saved.IsCorrect,
                    saved.TimeTakenSeconds,
                    saved.PointsAwarded,
                    saved.DateAnswered,
                    saved.Username,
                    saved.PreferredName,
                    saved.Division,
                    saved.StaffId,
                    correctIndex
                ));
            }).WithName("SubmitAnswer").RequireCors("AllowAll");

            // ─── Leaderboard: Total score per user for the month, sorted highest first ───
            app.MapGet("/api/leaderboard/{month}", async (string month, IQuizService svc) =>
                Results.Ok(await svc.GetLeaderboardAsync(month)))
                .WithName("GetLeaderboard")
                .RequireCors("AllowAll")
                .AddEndpointFilter(SecurityHelper.RequireAuthenticatedUserFilter);

            return app;
        }
    }
}

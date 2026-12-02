using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace mobile_backend.Models
{
    public class StaffUser
    {
        public int Id { get; set; }
        [MaxLength(256)]
        public string FullName { get; set; } = string.Empty;
        [MaxLength(64)]
        public string PreferredName { get; set; } = string.Empty;
        [MaxLength(256)]
        public string Email { get; set; } = string.Empty;
        public string PasswordHash { get; set; } = string.Empty;
        [MaxLength(128)]
        public string Division { get; set; } = string.Empty;
        [MaxLength(64)]
        public string StaffId { get; set; } = string.Empty;
        public string ProfilePicture { get; set; } = string.Empty;
        [MaxLength(32)]
        public string Role { get; set; } = "Staff";
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class UpdateUserRoleRequest
    {
        public string Role { get; set; } = "Staff";
    }

    public class UserAnswer
    {
        public int Id { get; set; }
        [MaxLength(256)]
        public string Username { get; set; } = string.Empty;
        [MaxLength(64)]
        public string PreferredName { get; set; } = string.Empty;
        [MaxLength(128)]
        public string Division { get; set; } = string.Empty;
        [MaxLength(16)]
        public string Month { get; set; } = string.Empty;
        public int QuestionId { get; set; }
        public string QuestionText { get; set; } = string.Empty;
        public string SelectedOption { get; set; } = string.Empty;
        public bool IsCorrect { get; set; }
        public int TimeTakenSeconds { get; set; }
        public int PointsAwarded { get; set; }
        public DateTime DateAnswered { get; set; } = DateTime.UtcNow;
        [MaxLength(64)]
        [Column("staff_id")]
        public string? StaffId { get; set; }
    }

    public class QuizQuestion
    {
        public int Id { get; set; }
        [MaxLength(16)]
        public string Month { get; set; } = string.Empty;
        public string QuestionText { get; set; } = string.Empty;
        public string OptionA { get; set; } = string.Empty;
        public string OptionB { get; set; } = string.Empty;
        public string OptionC { get; set; } = string.Empty;
        public string OptionD { get; set; } = string.Empty;
        [MaxLength(8)]
        public string CorrectOption { get; set; } = string.Empty;
    }

    public class UpdatePreferredNameRequest
    {
        public string Username { get; set; } = string.Empty;
        public string PreferredName { get; set; } = string.Empty;
    }

    public class UpdateProfilePictureRequest
    {
        public string Username { get; set; } = string.Empty;
        public string ProfilePicture { get; set; } = string.Empty;
    }

    public class UserActivity
    {
        public int Id { get; set; }
        [MaxLength(256)]
        public string Username { get; set; } = string.Empty;
        public DateTime ActivityDate { get; set; }
        [MaxLength(64)]
        [Column("staff_id")]
        public string? StaffId { get; set; }
    }

    public class GlossaryTerm
    {
        public int Id { get; set; }
        [MaxLength(128)]
        public string Term { get; set; } = string.Empty;
        public string FullName { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string Formula { get; set; } = string.Empty;
        public string FormulaNotations { get; set; } = string.Empty;
        public string FormulaTermMeanings { get; set; } = string.Empty;
        [MaxLength(128)]
        public string Category { get; set; } = string.Empty;
        public string ChartData { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class Infographic
    {
        public int Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string ImageUrl { get; set; } = string.Empty;
        public string AdditionalImages { get; set; } = string.Empty;
        [MaxLength(128)]
        public string Category { get; set; } = string.Empty;
        public string Division { get; set; } = string.Empty;
        public DateTime PostedAt { get; set; } = DateTime.UtcNow;
    }

    public class VisitorLog
    {
        public int Id { get; set; }
        [MaxLength(128)]
        public string VisitorId { get; set; } = string.Empty;
        [MaxLength(256)]
        public string Username { get; set; } = string.Empty;
        [MaxLength(128)]
        public string Division { get; set; } = string.Empty;
        [MaxLength(256)]
        public string Path { get; set; } = "/";
        public string UserAgent { get; set; } = string.Empty;
        public DateTime VisitedAt { get; set; } = DateTime.UtcNow;
        [Column("staff_id")]
        public int? StaffId { get; set; }
    }

    public class RecordVisitRequest
    {
        public string? VisitorId { get; set; }
        public string? Username { get; set; }
        public string? Division { get; set; }
        public string? Path { get; set; }
    }

    public static class HttpMethodConstants
    {
        public static readonly string[] Options = ["OPTIONS"];
    }

    public record ReadActivityRequest(string Username);

    public class AuthRequest
    {
        public string? FullName { get; set; }
        public string? PreferredName { get; set; }
        public string? Email { get; set; }
        public string? Password { get; set; }
        public string? Division { get; set; }
        public string? StaffId { get; set; }
    }
}

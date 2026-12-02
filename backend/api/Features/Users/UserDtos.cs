using System;
using System.Collections.Generic;

namespace mobile_backend.DTOs
{
    public record UserProfileDto(
        int Id,
        string FullName,
        string PreferredName,
        string Email,
        string Division,
        string StaffId,
        string ProfilePicture,
        string Role,
        DateTime? CreatedAt,
        string? Token = null,
        string? Department = null,
        string? UnitSection = null
    );

    public record StreakDto(
        int Streak,
        List<string> Dates
    );

    public record ReadActivityDto(
        int Streak,
        bool Recorded
    );

    public record AuthResponseDto(
        int Id,
        string FullName,
        string PreferredName,
        string Email,
        string Division,
        string StaffId,
        string ProfilePicture,
        string Role,
        string? Token = null,
        string? Department = null,
        string? UnitSection = null
    );

    public record DirectoryStaffDto(
        string StaffId,
        string FullName,
        string Email,
        string Division,
        string Department,
        string Title
    );
}

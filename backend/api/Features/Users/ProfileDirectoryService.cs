using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using mobile_backend.DTOs;

namespace mobile_backend.Services
{
    public sealed record ProfileDirectoryEntry(
        string StaffId,
        string FullName,
        string Email,
        string Division,
        string Department,
        string Title,
        string? ProfilePassword,
        string UnitSection = "",
        string? HrPhotoDataUrl = null
    );

    public sealed record EmployeeHrProfile(
        string StaffId,
        string FullName,
        string Email,
        string Division,
        string Department,
        string UnitSection,
        string? HrPhotoDataUrl = null
    );

    public interface IProfileDirectoryService
    {
        Task<ProfileDirectoryEntry?> FindByIdentifierAsync(string identifier, CancellationToken ct = default);
        Task<List<DirectoryStaffDto>> SearchActiveStaffAsync(string? query, int limit = 25, CancellationToken ct = default);
        Task<EmployeeHrProfile?> FindEmployeeProfileAsync(string? staffId, string? email, string? fullName = null, CancellationToken ct = default)
            => Task.FromResult<EmployeeHrProfile?>(null);
    }

    /// <summary>
    /// Queries the local SQL Server <c>Profile</c> database (<c>dbo.Staff</c>, <c>General.Employee</c>,
    /// <c>dbo.ADTable</c>, <c>dbo.Division</c>, and <c>dbo.DEPT_CODE</c>) for SESB staff authentication and profile enrichment.
    /// </summary>
    public sealed class ProfileDirectoryService(IConfiguration config, ILogger<ProfileDirectoryService>? logger = null)
        : IProfileDirectoryService
    {
        private const string ActiveDirectoryFromClause = """
            FROM dbo.Staff s
            OUTER APPLY (
                SELECT TOP 1
                    ge.EmployeeCode,
                    ge.EmployeeName,
                    ge.Email1,
                    ge.Email2,
                    ge.Division AS EmpDivision,
                    ge.Department AS EmpDepartment,
                    ge.UnitSection AS EmpUnitSection,
                    ge.PositionName AS EmpPositionName,
                    ge.Photo AS EmpPhoto
                FROM [General].[Employee] ge
                WHERE (s.employeeNo IS NOT NULL AND ge.EmployeeCode = s.employeeNo)
                   OR (s.LoginID IS NOT NULL AND ge.EmployeeCode = s.LoginID)
                   OR (s.Email LIKE '%@%' AND ge.Email1 = s.Email)
                ORDER BY ISNULL(ge.Active, 1) DESC
            ) ge
            OUTER APPLY (
                SELECT TOP 1
                    ad.sAMAccountName,
                    ad.displayName,
                    ad.name,
                    ad.mail,
                    ad.userPrincipalName,
                    ad.department,
                    ad.physicalDeliveryOfficeName,
                    ad.distinguishedName,
                    ad.title
                FROM dbo.ADTable ad
                WHERE (s.LoginID IS NOT NULL AND ad.sAMAccountName = s.LoginID)
                   OR (s.employeeNo IS NOT NULL AND ad.employeeID = s.employeeNo)
                   OR (s.Email LIKE '%@%' AND ad.mail = s.Email)
            ) a
            LEFT JOIN dbo.DEPT_CODE dc ON dc.Trx_ID = s.dept_code
            LEFT JOIN dbo.Division d ON d.Trx_ID = s.div_code
            WHERE s.Status_Active = 1
              AND ISNULL(s.isnonsesb, 0) = 0
              AND ISNULL(s.ispensioner, 0) = 0
              AND ISNULL(s.istestaccount, 0) = 0
            """;

        private const string FindStaffSql = $"""
            SELECT TOP 1
                s.employeeNo,
                s.LoginID,
                s.Name,
                s.Email,
                s.[Password] AS ProfilePassword,
                a.sAMAccountName,
                a.displayName,
                a.name AS AdName,
                a.mail AS AdMail,
                a.userPrincipalName,
                a.department AS AdDepartment,
                a.physicalDeliveryOfficeName AS AdOffice,
                a.distinguishedName AS AdDn,
                a.title AS AdTitle,
                dc.Dept_Div_Name,
                d.Description AS DivDescription,
                ge.EmployeeCode,
                ge.EmployeeName,
                ge.Email1,
                ge.Email2,
                ge.EmpDivision,
                ge.EmpDepartment,
                ge.EmpUnitSection,
                ge.EmpPositionName,
                ge.EmpPhoto
            {ActiveDirectoryFromClause}
              AND (
                s.LoginID = @cleanAccount
                OR s.employeeNo = @cleanAccount
                OR s.Email = @trimmed
              )
            ORDER BY CASE WHEN ge.EmployeeCode IS NOT NULL THEN 0 WHEN a.sAMAccountName IS NOT NULL THEN 1 ELSE 2 END, s.StaffID DESC
            """;

        private const string FindEmployeeProfileSql = """
            SELECT TOP 1
                ge.EmployeeCode,
                ge.EmployeeName,
                ge.Email1,
                ge.Email2,
                ge.Division,
                ge.Department,
                ge.UnitSection,
                ge.Photo
            FROM [General].[Employee] ge
            WHERE (@staffId <> N'' AND ge.EmployeeCode = @staffId)
               OR (@email <> N'' AND (ge.Email1 = @email OR ge.Email2 = @email))
               OR (@fullName <> N'' AND ge.EmployeeName = @fullName)
            ORDER BY
                CASE
                    WHEN @staffId <> N'' AND ge.EmployeeCode = @staffId THEN 0
                    WHEN @email <> N'' AND (ge.Email1 = @email OR ge.Email2 = @email) THEN 1
                    ELSE 2
                END,
                ISNULL(ge.Active, 1) DESC
            """;

        private const string FindAdAccountByMailSql = """
            SELECT TOP 1
                LTRIM(RTRIM(sAMAccountName)) AS Sam,
                LTRIM(RTRIM(employeeID)) AS EmpId
            FROM dbo.ADTable
            WHERE mail = @trimmed
               OR userPrincipalName = @trimmed
            """;

        private const string SearchStaffSql = $"""
            SELECT TOP (@limit)
                s.employeeNo,
                s.LoginID,
                s.Name,
                s.Email,
                CAST(NULL AS nvarchar(50)) AS ProfilePassword,
                a.sAMAccountName,
                a.displayName,
                a.name AS AdName,
                a.mail AS AdMail,
                a.userPrincipalName,
                a.department AS AdDepartment,
                a.physicalDeliveryOfficeName AS AdOffice,
                a.distinguishedName AS AdDn,
                a.title AS AdTitle,
                dc.Dept_Div_Name,
                d.Description AS DivDescription,
                ge.EmployeeCode,
                ge.EmployeeName,
                ge.Email1,
                ge.Email2,
                ge.EmpDivision,
                ge.EmpDepartment,
                ge.EmpUnitSection,
                ge.EmpPositionName,
                CAST(NULL AS varbinary(max)) AS EmpPhoto
            {ActiveDirectoryFromClause}
              AND (
                @pattern = N''
                OR s.Name LIKE @pattern ESCAPE N'\'
                OR s.LoginID LIKE @pattern ESCAPE N'\'
                OR s.employeeNo LIKE @pattern ESCAPE N'\'
                OR s.Email LIKE @pattern ESCAPE N'\'
                OR ge.EmployeeName LIKE @pattern ESCAPE N'\'
                OR ge.Email1 LIKE @pattern ESCAPE N'\'
                OR ge.EmpDepartment LIKE @pattern ESCAPE N'\'
                OR ge.EmpUnitSection LIKE @pattern ESCAPE N'\'
                OR a.displayName LIKE @pattern ESCAPE N'\'
                OR a.mail LIKE @pattern ESCAPE N'\'
                OR a.department LIKE @pattern ESCAPE N'\'
                OR a.physicalDeliveryOfficeName LIKE @pattern ESCAPE N'\'
              )
            ORDER BY COALESCE(NULLIF(LTRIM(RTRIM(ge.EmployeeName)), N''), NULLIF(LTRIM(RTRIM(a.displayName)), N''), LTRIM(RTRIM(s.Name))) ASC
            """;

        public async Task<ProfileDirectoryEntry?> FindByIdentifierAsync(string identifier, CancellationToken ct = default)
        {
            var trimmed = (identifier ?? "").Trim();
            if (string.IsNullOrWhiteSpace(trimmed))
                return null;

            var connString = ResolveProfileConnectionString(config);
            if (string.IsNullOrWhiteSpace(connString))
                return null;

            var cleanAccount = ExtractCleanAccount(trimmed);

            try
            {
                await using var conn = new SqlConnection(connString);
                await conn.OpenAsync(ct);

                var entry = await QueryStaffRowAsync(conn, cleanAccount, trimmed, ct);
                if (entry != null || !trimmed.Contains('@'))
                    return entry;

                var adIds = await FindAdAccountsByEmailAsync(conn, trimmed, ct);
                foreach (var candidate in adIds)
                {
                    entry = await QueryStaffRowAsync(conn, candidate, trimmed, ct);
                    if (entry != null)
                        return entry;
                }

                return null;
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "Local Profile directory lookup failed for identifier {Identifier}", trimmed);
                return null;
            }
        }

        public async Task<EmployeeHrProfile?> FindEmployeeProfileAsync(
            string? staffId,
            string? email,
            string? fullName = null,
            CancellationToken ct = default)
        {
            var cleanStaffId = ExtractCleanAccount(staffId ?? "");
            var trimmedEmail = (email ?? "").Trim();
            var trimmedName = (fullName ?? "").Trim();

            if (string.IsNullOrWhiteSpace(cleanStaffId) &&
                string.IsNullOrWhiteSpace(trimmedEmail) &&
                string.IsNullOrWhiteSpace(trimmedName))
            {
                return null;
            }

            var connString = ResolveProfileConnectionString(config);
            if (string.IsNullOrWhiteSpace(connString))
                return null;

            try
            {
                await using var conn = new SqlConnection(connString);
                await conn.OpenAsync(ct);

                await using var cmd = new SqlCommand(FindEmployeeProfileSql, conn);
                cmd.Parameters.Add(new SqlParameter("@staffId", SqlDbType.NVarChar, 64) { Value = cleanStaffId });
                cmd.Parameters.Add(new SqlParameter("@email", SqlDbType.NVarChar, 256) { Value = trimmedEmail });
                cmd.Parameters.Add(new SqlParameter("@fullName", SqlDbType.NVarChar, 500) { Value = trimmedName });

                await using var reader = await cmd.ExecuteReaderAsync(ct);
                if (await reader.ReadAsync(ct))
                {
                    var empCode = GetTrimmedString(reader, 0) ?? cleanStaffId;
                    var empName = GetTrimmedString(reader, 1) ?? trimmedName;
                    var email1 = GetTrimmedString(reader, 2);
                    var email2 = GetTrimmedString(reader, 3);
                    var rawDivision = GetTrimmedString(reader, 4);
                    var department = GetTrimmedString(reader, 5) ?? string.Empty;
                    var unitSection = GetTrimmedString(reader, 6) ?? string.Empty;
                    var photoBytes = GetBytes(reader, 7);

                    var resolvedDivision = ResolveDivision(
                        adDivision: rawDivision,
                        adDepartment: department,
                        distinguishedName: null,
                        office: null,
                        company: rawDivision);

                    return new EmployeeHrProfile(
                        StaffId: empCode,
                        FullName: empName,
                        Email: FirstEmailAddress(empCode, email1, email2, trimmedEmail),
                        Division: resolvedDivision,
                        Department: department,
                        UnitSection: unitSection,
                        HrPhotoDataUrl: ConvertPhotoToDataUrl(photoBytes));
                }
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "General.Employee profile lookup failed for staffId={StaffId}", cleanStaffId);
                return null;
            }

            var fallbackIdentifier = FirstNonEmpty(cleanStaffId, trimmedEmail, trimmedName);
            if (string.IsNullOrWhiteSpace(fallbackIdentifier))
                return null;

            var staffEntry = await FindByIdentifierAsync(fallbackIdentifier, ct);
            if (staffEntry == null)
                return null;

            return new EmployeeHrProfile(
                StaffId: staffEntry.StaffId,
                FullName: staffEntry.FullName,
                Email: staffEntry.Email,
                Division: staffEntry.Division,
                Department: staffEntry.Department,
                UnitSection: staffEntry.UnitSection,
                HrPhotoDataUrl: staffEntry.HrPhotoDataUrl);
        }

        public async Task<List<DirectoryStaffDto>> SearchActiveStaffAsync(string? query, int limit = 25, CancellationToken ct = default)
        {
            var results = new List<DirectoryStaffDto>();
            var connString = ResolveProfileConnectionString(config);
            if (string.IsNullOrWhiteSpace(connString))
                return results;

            var clampedLimit = Math.Clamp(limit, 1, 100);
            var trimmedQuery = (query ?? "").Trim();
            var pattern = string.IsNullOrEmpty(trimmedQuery)
                ? string.Empty
                : $"%{EscapeLikePattern(trimmedQuery)}%";

            try
            {
                await using var conn = new SqlConnection(connString);
                await conn.OpenAsync(ct);

                await using var cmd = new SqlCommand(SearchStaffSql, conn);
                cmd.Parameters.Add(new SqlParameter("@limit", SqlDbType.Int) { Value = clampedLimit });
                cmd.Parameters.Add(new SqlParameter("@pattern", SqlDbType.NVarChar, 256) { Value = pattern });

                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    var entry = MapDirectoryEntry(reader, fallbackAccount: string.Empty);
                    results.Add(new DirectoryStaffDto(
                        entry.StaffId,
                        entry.FullName,
                        entry.Email,
                        entry.Division,
                        entry.Department,
                        entry.Title
                    ));
                }
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "Local Profile directory search failed");
            }

            return results;
        }

        public static string? ResolveProfileConnectionString(IConfiguration configuration)
        {
            var explicitConn = configuration.GetConnectionString("ProfileConnection");
            if (!string.IsNullOrWhiteSpace(explicitConn))
                return explicitConn;

            var defaultConn = configuration.GetConnectionString("DefaultConnection") ?? "";
            var configuredProvider = configuration["DatabaseProvider"] ?? configuration["Database:Provider"];
            var isSqlServer = string.Equals(configuredProvider, "SqlServer", StringComparison.OrdinalIgnoreCase) ||
                              defaultConn.Contains("Trusted_Connection=", StringComparison.OrdinalIgnoreCase) ||
                              defaultConn.Contains("TrustServerCertificate=", StringComparison.OrdinalIgnoreCase) ||
                              defaultConn.Contains("Initial Catalog=", StringComparison.OrdinalIgnoreCase) ||
                              (defaultConn.Contains("Server=", StringComparison.OrdinalIgnoreCase) &&
                               !defaultConn.Contains("Host=", StringComparison.OrdinalIgnoreCase) &&
                               !defaultConn.Contains("Port=", StringComparison.OrdinalIgnoreCase));

            if (!isSqlServer || string.IsNullOrWhiteSpace(defaultConn))
                return null;

            return new SqlConnectionStringBuilder(defaultConn)
            {
                InitialCatalog = "Profile"
            }.ConnectionString;
        }

        public static string ExtractCleanAccount(string identifier)
        {
            var trimmed = (identifier ?? "").Trim();
            if (trimmed.Contains('\\'))
                return trimmed.Split('\\').Last().Trim();

            if (trimmed.EndsWith("@sesb.internal", StringComparison.OrdinalIgnoreCase))
                return trimmed[..^"@sesb.internal".Length].Trim();

            return trimmed;
        }

        public static string ResolveDivision(
            string? adDivision,
            string? adDepartment,
            string? distinguishedName,
            string? office,
            string? company)
        {
            string?[] rawCandidates = [adDivision, office, adDepartment];
            foreach (var raw in rawCandidates)
            {
                var mapped = SesbDivisionNormalizer.Normalize(raw);
                if (!string.IsNullOrWhiteSpace(mapped))
                    return mapped;
            }

            if (!string.IsNullOrWhiteSpace(distinguishedName))
            {
                var parts = distinguishedName.Split(',', StringSplitOptions.RemoveEmptyEntries);
                foreach (var part in parts)
                {
                    var trimmed = part.Trim();
                    if (trimmed.StartsWith("OU=", StringComparison.OrdinalIgnoreCase))
                    {
                        var mappedOu = SesbDivisionNormalizer.Normalize(trimmed[3..].Trim());
                        if (!string.IsNullOrWhiteSpace(mappedOu))
                            return mappedOu;
                    }
                }
            }

            var mappedCompany = SesbDivisionNormalizer.Normalize(company);
            if (!string.IsNullOrWhiteSpace(mappedCompany))
                return mappedCompany;

            foreach (var raw in rawCandidates)
            {
                if (!string.IsNullOrWhiteSpace(raw))
                    return raw.Trim();
            }

            return !string.IsNullOrWhiteSpace(company) ? company.Trim() : "General";
        }

        private static async Task<ProfileDirectoryEntry?> QueryStaffRowAsync(
            SqlConnection conn,
            string cleanAccount,
            string trimmed,
            CancellationToken ct)
        {
            await using var cmd = new SqlCommand(FindStaffSql, conn);
            cmd.Parameters.Add(new SqlParameter("@cleanAccount", SqlDbType.NVarChar, 256) { Value = cleanAccount });
            cmd.Parameters.Add(new SqlParameter("@trimmed", SqlDbType.NVarChar, 256) { Value = trimmed });

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            return await reader.ReadAsync(ct) ? MapDirectoryEntry(reader, cleanAccount) : null;
        }

        private static async Task<List<string>> FindAdAccountsByEmailAsync(
            SqlConnection conn,
            string trimmedEmail,
            CancellationToken ct)
        {
            var candidates = new List<string>(2);
            await using var cmd = new SqlCommand(FindAdAccountByMailSql, conn);
            cmd.Parameters.Add(new SqlParameter("@trimmed", SqlDbType.NVarChar, 256) { Value = trimmedEmail });

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                var sam = GetTrimmedString(reader, 0);
                var empId = GetTrimmedString(reader, 1);
                if (!string.IsNullOrEmpty(sam))
                    candidates.Add(sam);
                if (!string.IsNullOrEmpty(empId) && !string.Equals(empId, sam, StringComparison.OrdinalIgnoreCase))
                    candidates.Add(empId);
            }
            return candidates;
        }

        private static ProfileDirectoryEntry MapDirectoryEntry(SqlDataReader reader, string fallbackAccount)
        {
            var employeeNo = GetTrimmedString(reader, 0);
            var loginId = GetTrimmedString(reader, 1);
            var staffName = GetTrimmedString(reader, 2);
            var staffEmail = GetTrimmedString(reader, 3);
            var profilePassword = GetTrimmedString(reader, 4);
            var sam = GetTrimmedString(reader, 5);
            var displayName = GetTrimmedString(reader, 6);
            var adName = GetTrimmedString(reader, 7);
            var adMail = GetTrimmedString(reader, 8);
            var upn = GetTrimmedString(reader, 9);
            var adDepartment = GetTrimmedString(reader, 10);
            var adOffice = GetTrimmedString(reader, 11);
            var adDn = GetTrimmedString(reader, 12);
            var adTitle = GetTrimmedString(reader, 13);
            var deptDivName = GetTrimmedString(reader, 14);
            var divDescription = GetTrimmedString(reader, 15);
            var geCode = GetTrimmedString(reader, 16);
            var geName = GetTrimmedString(reader, 17);
            var geEmail1 = GetTrimmedString(reader, 18);
            var geEmail2 = GetTrimmedString(reader, 19);
            var geDivision = GetTrimmedString(reader, 20);
            var geDepartment = GetTrimmedString(reader, 21);
            var geUnitSection = GetTrimmedString(reader, 22);
            var gePositionName = GetTrimmedString(reader, 23);
            var gePhotoBytes = GetBytes(reader, 24);

            var staffId = FirstNonEmpty(geCode, employeeNo, loginId, sam, fallbackAccount);
            var fullName = FirstNonEmpty(geName, displayName, staffName, adName, staffId);
            var email = FirstEmailAddress(staffId, geEmail1, geEmail2, adMail, staffEmail, upn);
            var division = ResolveDivision(
                adDivision: geDivision,
                adDepartment: FirstNonEmpty(geDepartment, adDepartment),
                distinguishedName: adDn,
                office: adOffice,
                company: FirstNonEmpty(divDescription, deptDivName, geDivision));
            var department = FirstNonEmpty(geDepartment, adDepartment, deptDivName);
            var unitSection = FirstNonEmpty(geUnitSection);
            var title = FirstNonEmpty(gePositionName, adTitle);

            return new ProfileDirectoryEntry(
                staffId,
                fullName,
                email,
                division,
                department,
                title,
                string.IsNullOrWhiteSpace(profilePassword) ? null : profilePassword,
                unitSection,
                ConvertPhotoToDataUrl(gePhotoBytes));
        }

        public static string? ConvertPhotoToDataUrl(byte[]? rawBytes)
        {
            if (rawBytes == null || rawBytes.Length < 4)
                return null;

            var maxScan = Math.Min(rawBytes.Length - 4, 128);
            for (var i = 0; i <= maxScan; i++)
            {
                var mime = DetectImageMimeType(rawBytes, i);
                if (mime != null)
                {
                    var base64 = Convert.ToBase64String(rawBytes, i, rawBytes.Length - i);
                    return $"data:{mime};base64,{base64}";
                }
            }

            return null;
        }

        private static string? DetectImageMimeType(byte[] bytes, int offset)
        {
            if (offset + 3 < bytes.Length && bytes[offset] == 0xFF && bytes[offset + 1] == 0xD8 && bytes[offset + 2] == 0xFF)
                return "image/jpeg";
            if (offset + 3 < bytes.Length && bytes[offset] == 0x89 && bytes[offset + 1] == 0x50 && bytes[offset + 2] == 0x4E && bytes[offset + 3] == 0x47)
                return "image/png";
            if (offset + 3 < bytes.Length && bytes[offset] == 0x47 && bytes[offset + 1] == 0x49 && bytes[offset + 2] == 0x46 && bytes[offset + 3] == 0x38)
                return "image/gif";
            if (offset + 1 < bytes.Length && bytes[offset] == 0x42 && bytes[offset + 1] == 0x4D)
                return "image/bmp";
            return null;
        }

        private static byte[]? GetBytes(SqlDataReader reader, int ordinal)
        {
            if (ordinal >= reader.FieldCount || reader.IsDBNull(ordinal))
                return null;
            return reader.GetValue(ordinal) as byte[];
        }

        private static string? GetTrimmedString(SqlDataReader reader, int ordinal)
        {
            if (reader.IsDBNull(ordinal))
                return null;
            var val = reader.GetValue(ordinal)?.ToString()?.Trim();
            return string.IsNullOrWhiteSpace(val) ? null : val;
        }

        private static string FirstNonEmpty(params string?[] candidates)
        {
            foreach (var c in candidates)
            {
                if (!string.IsNullOrWhiteSpace(c))
                    return c.Trim();
            }
            return string.Empty;
        }

        private static string FirstEmailAddress(string staffId, params string?[] candidates)
        {
            foreach (var c in candidates)
            {
                if (!string.IsNullOrWhiteSpace(c) && c.Contains('@'))
                    return c.Trim().ToLowerInvariant();
            }
            var safeId = string.IsNullOrWhiteSpace(staffId) ? "staff" : staffId.Trim();
            return $"{safeId}@sesb.com.my".ToLowerInvariant();
        }

        private static string EscapeLikePattern(string value) =>
            value
                .Replace(@"\", @"\\")
                .Replace("%", @"\%")
                .Replace("_", @"\_")
                .Replace("[", @"\[");
    }
}

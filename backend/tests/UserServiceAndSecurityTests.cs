using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using mobile_backend.Data;
using mobile_backend.DTOs;
using mobile_backend.Models;
using mobile_backend.Services;
using Xunit;

namespace mobile_backend.Tests
{
    public class UserServiceAndSecurityTests : IDisposable
    {
        private readonly SqliteConnection _connection;
        private readonly AppDbContext _db;
        private readonly IConfiguration _config;

        public UserServiceAndSecurityTests()
        {
            _connection = new SqliteConnection("DataSource=:memory:");
            _connection.Open();
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseSqlite(_connection)
                .Options;
            _db = new AppDbContext(options);
            _db.Database.EnsureCreated();

            _config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Auth:TokenSecret"] = "unit-test-super-secret-signing-key-2026"
                })
                .Build();
        }

        public void Dispose()
        {
            _db.Dispose();
            _connection.Dispose();
            GC.SuppressFinalize(this);
        }

        [Fact]
        public void PasswordHashing_VerifiesAndUpgradesLegacyPlaintext_AndBlocksAdSentinel()
        {
            var hash = SecurityHelper.HashPassword("Secret#123");
            Assert.StartsWith("PBKDF2$", hash);
            Assert.NotEqual("Secret#123", hash);

            Assert.True(SecurityHelper.VerifyPassword("Secret#123", hash, out var needsRehash));
            Assert.False(needsRehash);

            Assert.False(SecurityHelper.VerifyPassword("wrong", hash, out _));

            // Legacy plaintext row triggers rehash flag
            Assert.True(SecurityHelper.VerifyPassword("legacyPass", "legacyPass", out var legacyRehash));
            Assert.True(legacyRehash);

            // AD sentinel never authenticates via local password check
            Assert.False(SecurityHelper.VerifyPassword(SecurityHelper.AdAuthSentinel, SecurityHelper.AdAuthSentinel, out _));
        }

        [Fact]
        public void AdminToken_ValidatesAdminAndRejectsStaffOrTamperedTokens()
        {
            var admin = new StaffUser { Id = 1, Email = "azibdanish66@gmail.com", Role = "Admin" };
            var staff = new StaffUser { Id = 2, Email = "staff@sesb.com.my", Role = "Staff" };

            var adminToken = SecurityHelper.IssueToken(admin, _config);
            var staffToken = SecurityHelper.IssueToken(staff, _config);

            var adminCtx = new DefaultHttpContext();
            adminCtx.Request.Headers.Authorization = $"Bearer {adminToken}";
            Assert.True(SecurityHelper.TryValidateAdminToken(adminCtx.Request, _config));

            var staffCtx = new DefaultHttpContext();
            staffCtx.Request.Headers.Authorization = $"Bearer {staffToken}";
            Assert.False(SecurityHelper.TryValidateAdminToken(staffCtx.Request, _config));

            var tamperedCtx = new DefaultHttpContext();
            tamperedCtx.Request.Headers.Authorization = $"Bearer {adminToken}x";
            Assert.False(SecurityHelper.TryValidateAdminToken(tamperedCtx.Request, _config));
        }

        [Theory]
        [InlineData("IDD", "Information & Digital")]
        [InlineData("ICT Department", "Information & Digital")]
        [InlineData("S&S", "Strategy & Sustainability")]
        [InlineData("SSD", "Strategy & Sustainability")]
        [InlineData("GSO", "Grid System Operator")]
        [InlineData("Penjanaan", "Generation")]
        [InlineData("Bahagian Perkhidmatan Korporat", "Corporate Services")]
        [InlineData("Bahagian Projek Utama", "Major Project")]
        [InlineData("Bahagian Sistem Operasi", "Grid System Operator")]
        [InlineData("STRATGY, REG & SUSTAINABILITY", "Strategy & Sustainability")]
        public void NormalizeSesbDivision_MapsAbbreviationsToCanonicalDivisions(string raw, string expected)
        {
            Assert.Equal(expected, UserService.NormalizeSesbDivision(raw));
        }

        [Fact]
        public void ResolveAdDivision_ExtractsFromOrganizationalUnit_WhenDepartmentEmpty()
        {
            var resolved = UserService.ResolveAdDivision(
                adDivision: null,
                adDepartment: null,
                distinguishedName: "CN=Ali,OU=IDD,OU=Staff,DC=sesb,DC=internal",
                office: null,
                company: "Sabah Electricity"
            );
            Assert.Equal("Information & Digital", resolved);
        }

        [Fact]
        public async Task ProtectedAdmin_CannotBeDemotedOrDeleted()
        {
            var admin = new StaffUser
            {
                FullName = "Azib",
                Email = "azibdanish66@gmail.com",
                PasswordHash = SecurityHelper.HashPassword("pw"),
                Role = "Admin",
                Division = "Information & Digital"
            };
            var secondAdmin = new StaffUser
            {
                FullName = "Other Admin",
                Email = "other@sesb.com.my",
                PasswordHash = SecurityHelper.HashPassword("pw"),
                Role = "Admin",
                Division = "Finance"
            };
            _db.StaffUsers.AddRange(admin, secondAdmin);
            await _db.SaveChangesAsync();

            var svc = new UserService(_db, _config);

            Assert.False(await svc.UpdateUserRoleAsync(admin.Id, "Staff"));
            Assert.False(await svc.DeleteUserAsync(admin.Id));
            Assert.True(await svc.UpdateUserRoleAsync(secondAdmin.Id, "Staff"));
        }

        [Fact]
        public async Task LoginAsync_UpgradesLegacyPasswordToPbkdf2_AndIssuesToken()
        {
            var user = new StaffUser
            {
                FullName = "Azib",
                Email = "azibdanish66@gmail.com",
                PasswordHash = "oldPlaintext",
                Role = "Staff",
                Division = "IDD"
            };
            _db.StaffUsers.Add(user);
            await _db.SaveChangesAsync();

            var svc = new UserService(_db, _config);
            var res = await svc.LoginAsync("azibdanish66@gmail.com", "oldPlaintext");

            Assert.NotNull(res);
            Assert.Equal("Admin", res.Role);
            Assert.Equal("Information & Digital", res.Division);
            Assert.False(string.IsNullOrWhiteSpace(res.Token));

            var updated = await _db.StaffUsers.FindAsync(user.Id);
            Assert.StartsWith("PBKDF2$", updated!.PasswordHash);
        }

        [Fact]
        public async Task UpdatePreferredNameAsync_SyncsAcrossAllUserAnswerIdentifiers()
        {
            var staff = new StaffUser
            {
                FullName = "Nurul Huda",
                PreferredName = "Nurul",
                Email = "nurul@sesb.com.my",
                Division = "Finance",
                StaffId = "5001",
                PasswordHash = SecurityHelper.HashPassword("pw")
            };
            _db.StaffUsers.Add(staff);
            _db.UserAnswers.AddRange(
                new UserAnswer { Username = "Nurul Huda", PreferredName = "Nurul", Month = "2026-11", PointsAwarded = 500 },
                new UserAnswer { Username = "nurul@sesb.com.my", PreferredName = "Nurul", Month = "2026-11", PointsAwarded = 500 }
            );
            await _db.SaveChangesAsync();

            var svc = new UserService(_db, _config);
            Assert.True(await svc.UpdatePreferredNameAsync("Nurul Huda", "Huda"));

            var answers = await _db.UserAnswers.ToListAsync();
            Assert.All(answers, a => Assert.Equal("Huda", a.PreferredName));
        }

        [Fact]
        public async Task LoginAsync_AuthenticatesAgainstProfilePassword_AndProvisionsUser()
        {
            var fakeDirectory = new FakeProfileDirectoryService([
                new ProfileDirectoryEntry(
                    StaffId: "90002137",
                    FullName: "Norain Binti Jailani",
                    Email: "norain.jailani@sesb.com.my",
                    Division: "Strategy & Sustainability",
                    Department: "REGULATORY MGMT",
                    Title: "Engineer",
                    ProfilePassword: "ProfileSecret99")
            ]);

            var svc = new UserService(_db, _config, fakeDirectory);

            Assert.Null(await svc.LoginAsync("90002137", "wrongPassword"));

            var res = await svc.LoginAsync("90002137", "ProfileSecret99");
            Assert.NotNull(res);
            Assert.Equal("Norain Binti Jailani", res.FullName);
            Assert.Equal("norain.jailani@sesb.com.my", res.Email);
            Assert.Equal("Strategy & Sustainability", res.Division);
            Assert.Equal("90002137", res.StaffId);
            Assert.Equal("Staff", res.Role);
            Assert.False(string.IsNullOrWhiteSpace(res.Token));

            var saved = await _db.StaffUsers.SingleAsync(u => u.StaffId == "90002137");
            Assert.Equal(SecurityHelper.AdAuthSentinel, saved.PasswordHash);
        }

        [Fact]
        public async Task LoginAsync_NullProfilePassword_RejectsHijackAttempt()
        {
            var fakeDirectory = new FakeProfileDirectoryService([
                new ProfileDirectoryEntry(
                    StaffId: "90003814",
                    FullName: "Norain Natasya Binti Hamdan",
                    Email: "norainnatasya.hamdan@sesb.com.my",
                    Division: "Corporate Services",
                    Department: "FLEET MGMT",
                    Title: "Executive",
                    ProfilePassword: null)
            ]);

            var svc = new UserService(_db, _config, fakeDirectory);

            Assert.Null(await svc.LoginAsync("90003814", "123"));
            Assert.Null(await svc.LoginAsync("90003814", "MyLocalPass!1"));
            Assert.False(await _db.StaffUsers.AnyAsync(u => u.StaffId == "90003814"));
        }

        [Fact]
        public async Task LoginAsync_ExistingLocalPbkdf2User_CannotBeBypassedByProfilePassword()
        {
            _db.StaffUsers.Add(new StaffUser
            {
                FullName = "Existing Staff",
                PreferredName = "Existing",
                Email = "existing@sesb.com.my",
                StaffId = "90001025",
                Division = "Finance",
                Role = "Staff",
                PasswordHash = SecurityHelper.HashPassword("LocalStrong#1")
            });
            await _db.SaveChangesAsync();

            var fakeDirectory = new FakeProfileDirectoryService([
                new ProfileDirectoryEntry(
                    StaffId: "90001025",
                    FullName: "Existing Staff",
                    Email: "existing@sesb.com.my",
                    Division: "Finance",
                    Department: "FIN",
                    Title: "Analyst",
                    ProfilePassword: "ProfileTablePassword")
            ]);

            var svc = new UserService(_db, _config, fakeDirectory);

            Assert.Null(await svc.LoginAsync("90001025", "ProfileTablePassword"));
            Assert.NotNull(await svc.LoginAsync("90001025", "LocalStrong#1"));
        }

        [Fact]
        public async Task CanActAsUserAsync_EnforcesTokenOwnership_AndAllowsAdmin()
        {
            var admin = new StaffUser
            {
                FullName = "Azib Admin",
                PreferredName = "developer",
                Email = "azibdanish66@gmail.com",
                StaffId = "1000",
                Role = "Admin",
                Division = "Information & Digital"
            };
            var staffA = new StaffUser
            {
                FullName = "Staff A",
                PreferredName = "Alpha",
                Email = "a@sesb.com.my",
                StaffId = "2001",
                Role = "Staff",
                Division = "Finance"
            };
            var staffB = new StaffUser
            {
                FullName = "Staff B",
                PreferredName = "Beta",
                Email = "b@sesb.com.my",
                StaffId = "2002",
                Role = "Staff",
                Division = "Retail"
            };
            _db.StaffUsers.AddRange(admin, staffA, staffB);
            await _db.SaveChangesAsync();

            var services = new ServiceCollection()
                .AddSingleton(_config)
                .BuildServiceProvider();

            var unauthCtx = new DefaultHttpContext { RequestServices = services };
            Assert.False(await SecurityHelper.CanActAsUserAsync(unauthCtx, _db, "Staff A"));

            var staffAToken = SecurityHelper.IssueToken(staffA, _config);
            var staffACtx = new DefaultHttpContext { RequestServices = services };
            staffACtx.Request.Headers.Authorization = $"Bearer {staffAToken}";

            Assert.True(await SecurityHelper.CanActAsUserAsync(staffACtx, _db, "Staff A"));
            Assert.True(await SecurityHelper.CanActAsUserAsync(staffACtx, _db, "a@sesb.com.my", staffA.Id.ToString()));
            Assert.False(await SecurityHelper.CanActAsUserAsync(staffACtx, _db, "Staff B"));
            Assert.False(await SecurityHelper.CanActAsUserAsync(staffACtx, _db, "b@sesb.com.my"));

            var adminToken = SecurityHelper.IssueToken(admin, _config);
            var adminCtx = new DefaultHttpContext { RequestServices = services };
            adminCtx.Request.Headers.Authorization = $"Bearer {adminToken}";
            Assert.True(await SecurityHelper.CanActAsUserAsync(adminCtx, _db, "Staff B"));
        }

        [Fact]
        public void ProfileDirectoryService_ResolvesProfileConnectionString_AndExtractsCleanAccount()
        {
            var sqlConfig = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = "Server=np:\\\\.\\pipe\\sql\\query;Database=SesiSrs;Trusted_Connection=True;TrustServerCertificate=True;"
                })
                .Build();

            var resolved = ProfileDirectoryService.ResolveProfileConnectionString(sqlConfig);
            Assert.NotNull(resolved);
            Assert.Contains("Profile", resolved, StringComparison.OrdinalIgnoreCase);

            var sqliteConfig = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = "Data Source=app.db"
                })
                .Build();
            Assert.Null(ProfileDirectoryService.ResolveProfileConnectionString(sqliteConfig));

            Assert.Equal("90002137", ProfileDirectoryService.ExtractCleanAccount(@"SESB\90002137"));
            Assert.Equal("90002137", ProfileDirectoryService.ExtractCleanAccount("90002137@sesb.internal"));
        }

        [Fact]
        public async Task QuizGeneratorService_FallsBackOn503_AndSanitizesJsonResponse()
        {
            var callCount = 0;
            var handler = new StubHttpMessageHandler((req, _) =>
            {
                callCount++;
                if (callCount == 1)
                {
                    return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)
                    {
                        Content = new StringContent("""{"error":{"message":"Model overloaded"}}""", Encoding.UTF8, "application/json")
                    });
                }

                const string geminiPayload = """
                {
                  "candidates": [
                    {
                      "content": {
                        "parts": [
                          {
                            "text": "{\"questions\":[{\"questionText\":\"What is RAB?\",\"optionA\":\"Regulated Asset Base\",\"optionB\":\"Rate Asset Base\",\"optionC\":\"Return Asset Base\",\"optionD\":\"Reserve Asset Base\",\"correctOption\":\"a\",\"sourceSnippet\":\"Section 2.1: RAB defines the Regulated Asset Base.\"}]}"
                          }
                        ]
                      }
                    }
                  ]
                }
                """;
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(geminiPayload, Encoding.UTF8, "application/json")
                });
            });

            var cfg = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Gemini:ApiKey"] = "test-gemini-key",
                    ["Gemini:Model"] = "gemini-3.1-flash-lite"
                })
                .Build();

            using var httpClient = new HttpClient(handler);
            var generator = new QuizGeneratorService(httpClient, cfg);

            var result = await generator.GenerateFromDocumentAsync(new GenerateQuizRequest(
                Count: 1,
                Difficulty: "technical",
                Month: "2026-11",
                Focus: "IBR formulas",
                Text: "Section 2.1: RAB defines the Regulated Asset Base used in IBR.",
                File: null,
                ExistingQuestions: null));

            Assert.True(result.Success);
            Assert.Equal(2, callCount);
            Assert.Equal("gemini-flash-lite-latest", result.Model);
            Assert.Single(result.Questions);
            Assert.Equal("A", result.Questions[0].CorrectOption);
            Assert.Equal("What is RAB?", result.Questions[0].QuestionText);
        }

        [Fact]
        public void ConvertPhotoToDataUrl_DetectsJpegPngAndOleWrappedBytes_AndRejectsInvalid()
        {
            Assert.Null(ProfileDirectoryService.ConvertPhotoToDataUrl(null));
            Assert.Null(ProfileDirectoryService.ConvertPhotoToDataUrl([0x00, 0x01, 0x02]));
            Assert.Null(ProfileDirectoryService.ConvertPhotoToDataUrl([0x01, 0x02, 0x03, 0x04, 0x05]));

            byte[] jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
            Assert.Equal($"data:image/jpeg;base64,{Convert.ToBase64String(jpeg)}", ProfileDirectoryService.ConvertPhotoToDataUrl(jpeg));

            byte[] png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A];
            Assert.Equal($"data:image/png;base64,{Convert.ToBase64String(png)}", ProfileDirectoryService.ConvertPhotoToDataUrl(png));

            byte[] oleWrapped = [0x15, 0x1C, 0x2F, 0x00, 0xFF, 0xD8, 0xFF, 0xE1];
            Assert.Equal($"data:image/jpeg;base64,{Convert.ToBase64String(oleWrapped, 4, 4)}", ProfileDirectoryService.ConvertPhotoToDataUrl(oleWrapped));
        }

        [Fact]
        public async Task GetUserProfileAndLogin_EnrichDepartmentUnitSectionAndHrPhotoFallback_WithoutOverwritingCustomPhoto()
        {
            const string hrPhoto = "data:image/jpeg;base64,/9j/4AAQ";
            const string customPhoto = "data:image/png;base64,iVBORw0KGgo=";

            var fakeDirectory = new FakeProfileDirectoryService(
                entries: [
                    new ProfileDirectoryEntry(
                        StaffId: "90002895",
                        FullName: "Mad.Aslan Bin Jul",
                        Email: "aslan.jul@sesb.com.my",
                        Division: "Information & Digital",
                        Department: "CO SYS & SOLU",
                        Title: "SYSTEM ANALYST",
                        ProfilePassword: "StrongPass!1",
                        UnitSection: "DIGITAL DEVELOPMENT & INNOVATION",
                        HrPhotoDataUrl: hrPhoto)
                ],
                hrProfiles: [
                    new EmployeeHrProfile(
                        StaffId: "90002895",
                        FullName: "Mad.Aslan Bin Jul",
                        Email: "aslan.jul@sesb.com.my",
                        Division: "Information & Digital",
                        Department: "CO SYS & SOLU",
                        UnitSection: "DIGITAL DEVELOPMENT & INNOVATION",
                        HrPhotoDataUrl: hrPhoto)
                ]);

            var svc = new UserService(_db, _config, fakeDirectory);

            var loginRes = await svc.LoginAsync("90002895", "StrongPass!1");
            Assert.NotNull(loginRes);
            Assert.Equal("CO SYS & SOLU", loginRes.Department);
            Assert.Equal("DIGITAL DEVELOPMENT & INNOVATION", loginRes.UnitSection);
            Assert.Equal(hrPhoto, loginRes.ProfilePicture);

            var profileWithoutCustom = await svc.GetUserProfileAsync("90002895");
            Assert.NotNull(profileWithoutCustom);
            Assert.Equal("CO SYS & SOLU", profileWithoutCustom.Department);
            Assert.Equal("DIGITAL DEVELOPMENT & INNOVATION", profileWithoutCustom.UnitSection);
            Assert.Equal(hrPhoto, profileWithoutCustom.ProfilePicture);

            Assert.True(await svc.UpdateProfilePictureAsync("90002895", customPhoto));
            var profileWithCustom = await svc.GetUserProfileAsync("90002895");
            Assert.NotNull(profileWithCustom);
            Assert.Equal(customPhoto, profileWithCustom.ProfilePicture);
            Assert.Equal("CO SYS & SOLU", profileWithCustom.Department);
            Assert.Equal("DIGITAL DEVELOPMENT & INNOVATION", profileWithCustom.UnitSection);

            var localLoginWithCustom = await svc.LoginAsync("90002895", "StrongPass!1");
            Assert.NotNull(localLoginWithCustom);
            Assert.Equal(customPhoto, localLoginWithCustom.ProfilePicture);
            Assert.Equal("CO SYS & SOLU", localLoginWithCustom.Department);
            Assert.Equal("DIGITAL DEVELOPMENT & INNOVATION", localLoginWithCustom.UnitSection);
        }

        [Fact]
        public void IsAllowedCorsOrigin_AllowsTrustedOrigins_AndRejectsWildcardTunnels()
        {
            Assert.True(SecurityHelper.IsAllowedCorsOrigin("http://localhost:5173"));
            Assert.True(SecurityHelper.IsAllowedCorsOrigin("http://127.0.0.1:8080"));
            Assert.True(SecurityHelper.IsAllowedCorsOrigin("https://sesi--srs.pages.dev"));
            Assert.True(SecurityHelper.IsAllowedCorsOrigin("https://portal.sesb.com.my"));
            Assert.True(SecurityHelper.IsAllowedCorsOrigin("https://staging.example.com", ["https://staging.example.com"]));

            Assert.False(SecurityHelper.IsAllowedCorsOrigin("https://evil.trycloudflare.com"));
            Assert.False(SecurityHelper.IsAllowedCorsOrigin("https://evil.pages.dev"));
            Assert.False(SecurityHelper.IsAllowedCorsOrigin("https://evil.workers.dev"));
            Assert.False(SecurityHelper.IsAllowedCorsOrigin("not-a-url"));
        }

        [Fact]
        public async Task TryValidateAdminTokenAsync_RejectsDemotedAndSoftDeletedAdminsImmediately()
        {
            var admin = new StaffUser
            {
                FullName = "Temp Admin",
                PreferredName = "TempAdmin",
                Email = "tempadmin@sesb.com.my",
                StaffId = "3001",
                Role = "Admin",
                Division = "Finance"
            };
            _db.StaffUsers.Add(admin);
            await _db.SaveChangesAsync();

            var token = SecurityHelper.IssueToken(admin, _config);
            var ctx = new DefaultHttpContext();
            ctx.Request.Headers.Authorization = $"Bearer {token}";

            Assert.True(await SecurityHelper.TryValidateAdminTokenAsync(ctx.Request, _db, _config));

            admin.Role = "Staff";
            await _db.SaveChangesAsync();
            Assert.False(await SecurityHelper.TryValidateAdminTokenAsync(ctx.Request, _db, _config));

            admin.Role = "Admin";
            admin.Division = "DELETED";
            await _db.SaveChangesAsync();
            Assert.False(await SecurityHelper.TryValidateAdminTokenAsync(ctx.Request, _db, _config));
        }

        [Fact]
        public async Task DeleteUserAsync_AnonymizesDependentUserAnswersActivitiesAndVisitorLogs()
        {
            var staff = new StaffUser
            {
                FullName = "Departing Staff",
                PreferredName = "Depart",
                Email = "depart@sesb.com.my",
                StaffId = "90009999",
                Division = "Retail",
                Role = "Staff"
            };
            _db.StaffUsers.Add(staff);
            await _db.SaveChangesAsync();

            _db.UserAnswers.Add(new UserAnswer
            {
                Username = "Departing Staff",
                PreferredName = "Depart",
                Division = "Retail",
                Month = "2026-11",
                QuestionId = 1,
                StaffId = staff.Id.ToString(),
                PointsAwarded = 800
            });
            _db.UserActivities.Add(new UserActivity
            {
                Username = "depart@sesb.com.my",
                ActivityDate = DateTime.UtcNow.Date,
                StaffId = staff.Id.ToString()
            });
            _db.VisitorLogs.Add(new VisitorLog
            {
                VisitorId = $"staff_{staff.Id}",
                Username = "Departing Staff",
                Division = "Retail",
                UserAgent = "ua",
                StaffId = staff.Id
            });
            await _db.SaveChangesAsync();

            var svc = new UserService(_db, _config);
            Assert.True(await svc.DeleteUserAsync(staff.Id));

            var answer = await _db.UserAnswers.SingleAsync();
            Assert.Equal("[deleted user]", answer.Username);
            Assert.Equal(string.Empty, answer.PreferredName);
            Assert.Null(answer.StaffId);

            var activity = await _db.UserActivities.SingleAsync();
            Assert.Equal("[deleted user]", activity.Username);
            Assert.Null(activity.StaffId);

            var visit = await _db.VisitorLogs.SingleAsync();
            Assert.Equal("[deleted user]", visit.Username);
            Assert.Equal("deleted", visit.VisitorId);
            Assert.Null(visit.StaffId);
        }

        [Fact]
        public void SecretProtector_ProtectsAndRoundTripsSecretOnWindows()
        {
            const string rawSecret = "unit-test-secret-value-12345";
            var protectedValue = SecretProtector.ProtectForLocalMachine(rawSecret);

            if (OperatingSystem.IsWindows())
            {
                Assert.StartsWith(SecretProtector.DpapiPrefix, protectedValue);
                Assert.DoesNotContain(rawSecret, protectedValue, StringComparison.Ordinal);
            }

            Assert.Equal(rawSecret, SecretProtector.UnprotectOrRaw(protectedValue));
            Assert.Equal(rawSecret, SecretProtector.UnprotectOrRaw(rawSecret));
            Assert.Equal(string.Empty, SecretProtector.UnprotectOrRaw("   "));
        }

        [Fact]
        public async Task QuizGeneratorService_SendsApiKeyInHeader_NeverInUrl_AndRedactsErrors()
        {
            const string apiKey = "super-secret-gemini-key-xyz";
            Uri? capturedUri = null;
            string? capturedHeaderKey = null;

            var handler = new StubHttpMessageHandler((req, _) =>
            {
                capturedUri = req.RequestUri;
                if (req.Headers.TryGetValues("x-goog-api-key", out var vals))
                {
                    capturedHeaderKey = vals.FirstOrDefault();
                }

                var errorJson = System.Text.Json.JsonSerializer.Serialize(new
                {
                    error = new { message = $"Upstream rejected key {apiKey} at ?key={Uri.EscapeDataString(apiKey)}" }
                });
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.BadRequest)
                {
                    Content = new StringContent(errorJson, Encoding.UTF8, new System.Net.Http.Headers.MediaTypeHeaderValue("application/json"))
                });
            });

            var cfg = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Gemini:ApiKey"] = SecretProtector.ProtectForLocalMachine(apiKey),
                    ["Gemini:Model"] = "gemini-3.1-flash-lite"
                })
                .Build();

            var svc = new QuizGeneratorService(new HttpClient(handler), cfg);
            var res = await svc.GenerateFromDocumentAsync(new GenerateQuizRequest(
                Count: 2,
                Difficulty: "mixed",
                Month: "2026-12",
                Focus: null,
                Text: "SAIDI measures average outage duration per customer.",
                File: null,
                ExistingQuestions: null));

            Assert.NotNull(capturedUri);
            Assert.DoesNotContain("key=", capturedUri!.Query, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain(apiKey, capturedUri.AbsoluteUri, StringComparison.Ordinal);
            Assert.Equal(apiKey, capturedHeaderKey);
            Assert.False(res.Success);
            Assert.DoesNotContain(apiKey, res.Error ?? string.Empty, StringComparison.Ordinal);
            Assert.Contains("[REDACTED]", res.Error ?? string.Empty, StringComparison.Ordinal);
        }

        [Fact]
        public async Task PreferredNameImpersonation_IsBlockedInCanActAsUser_AndUpdatePreferredName()
        {
            var staffA = new StaffUser
            {
                FullName = "Alice Staff",
                PreferredName = "Alice",
                Email = "alice@sesb.com.my",
                StaffId = "90001111",
                Role = "Staff",
                Division = "Finance"
            };
            var staffB = new StaffUser
            {
                FullName = "Bob Staff",
                PreferredName = "90001111",
                Email = "bob@sesb.com.my",
                StaffId = "90002222",
                Role = "Staff",
                Division = "Retail"
            };
            _db.StaffUsers.AddRange(staffA, staffB);
            await _db.SaveChangesAsync();

            var services = new ServiceCollection()
                .AddSingleton(_config)
                .BuildServiceProvider();

            var bobToken = SecurityHelper.IssueToken(staffB, _config);
            var bobCtx = new DefaultHttpContext { RequestServices = services };
            bobCtx.Request.Headers.Authorization = $"Bearer {bobToken}";

            Assert.False(await SecurityHelper.CanActAsUserAsync(bobCtx, _db, "90001111"));

            var svc = new UserService(_db, _config);
            Assert.False(await svc.UpdatePreferredNameAsync("bob@sesb.com.my", "90001111"));
            Assert.True(await svc.UpdatePreferredNameAsync("bob@sesb.com.my", "Bobby"));
        }

        [Fact]
        public void IsSafeImageValue_AcceptsSafeDataImagesAndPaths_RejectsExternalUrlsAndScripts()
        {
            Assert.True(SecurityHelper.IsSafeImageValue("", 1024));
            Assert.True(SecurityHelper.IsSafeImageValue("/assets/logo.png", 1024));
            Assert.True(SecurityHelper.IsSafeImageValue("data:image/png;base64,iVBORw0KGgo=", 1024));

            Assert.False(SecurityHelper.IsSafeImageValue("https://attacker.example/track.png", 1024));
            Assert.False(SecurityHelper.IsSafeImageValue("javascript:alert(1)", 1024));
            Assert.False(SecurityHelper.IsSafeImageValue("/assets/../secret.txt", 1024));
            Assert.False(SecurityHelper.IsSafeImageValue("data:image/svg+xml;base64,PHN2Zz4=", 1024));
            Assert.False(SecurityHelper.IsSafeImageValue("data:image/png;base64,AAAA", 10));
        }

        private sealed class StubHttpMessageHandler(
            Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> responder) : HttpMessageHandler
        {
            protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
                responder(request, cancellationToken);
        }

        private sealed class FakeProfileDirectoryService(
            IEnumerable<ProfileDirectoryEntry> entries,
            IEnumerable<EmployeeHrProfile>? hrProfiles = null)
            : IProfileDirectoryService
        {
            private readonly List<ProfileDirectoryEntry> _entries = [.. entries];
            private readonly List<EmployeeHrProfile> _hrProfiles = [.. (hrProfiles ?? [])];

            public Task<ProfileDirectoryEntry?> FindByIdentifierAsync(string identifier, CancellationToken ct = default)
            {
                var clean = ProfileDirectoryService.ExtractCleanAccount(identifier);
                var found = _entries.FirstOrDefault(e =>
                    string.Equals(e.StaffId, clean, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(e.Email, identifier.Trim(), StringComparison.OrdinalIgnoreCase));
                return Task.FromResult(found);
            }

            public Task<EmployeeHrProfile?> FindEmployeeProfileAsync(string? staffId, string? email, string? fullName = null, CancellationToken ct = default)
            {
                var found = _hrProfiles.FirstOrDefault(e =>
                    (!string.IsNullOrWhiteSpace(staffId) && string.Equals(e.StaffId, staffId.Trim(), StringComparison.OrdinalIgnoreCase)) ||
                    (!string.IsNullOrWhiteSpace(email) && string.Equals(e.Email, email.Trim(), StringComparison.OrdinalIgnoreCase)) ||
                    (!string.IsNullOrWhiteSpace(fullName) && string.Equals(e.FullName, fullName.Trim(), StringComparison.OrdinalIgnoreCase)));
                return Task.FromResult(found);
            }

            public Task<List<DirectoryStaffDto>> SearchActiveStaffAsync(string? query, int limit = 25, CancellationToken ct = default)
            {
                var list = _entries
                    .Take(limit)
                    .Select(e => new DirectoryStaffDto(e.StaffId, e.FullName, e.Email, e.Division, e.Department, e.Title))
                    .ToList();
                return Task.FromResult(list);
            }
        }
    }
}

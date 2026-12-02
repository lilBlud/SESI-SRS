using System;
using System.Threading.Tasks;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using mobile_backend.Data;
using mobile_backend.Models;
using mobile_backend.Services;
using Xunit;

namespace mobile_backend.Tests
{
    public class QuizServiceTests : IDisposable
    {
        private readonly SqliteConnection _connection;
        private readonly AppDbContext _db;

        public QuizServiceTests()
        {
            _connection = new SqliteConnection("DataSource=:memory:");
            _connection.Open();
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseSqlite(_connection)
                .Options;
            _db = new AppDbContext(options);
            _db.Database.EnsureCreated();
        }

        public void Dispose()
        {
            _db.Dispose();
            _connection.Dispose();
            GC.SuppressFinalize(this);
        }

        [Fact]
        public async Task GetLeaderboardAsync_FiltersOutMockAccounts_AndRanksByScore()
        {
            var month = "2026-11";

            _db.StaffUsers.Add(new StaffUser
            {
                FullName = "real_user_1",
                PreferredName = "R1",
                Email = "r1@sesb.com.my",
                Division = "Information & Digital"
            });

            _db.UserAnswers.AddRange(
                new UserAnswer { Username = "real_user_1", Month = month, PointsAwarded = 100 },
                new UserAnswer { Username = "real_user_1", Month = month, PointsAwarded = 150 },
                new UserAnswer { Username = "real_user_2", Month = month, PointsAwarded = 400 },
                new UserAnswer { Username = "demo user", Month = month, PointsAwarded = 999 },
                new UserAnswer { Username = "cameron", Month = month, PointsAwarded = 888 }
            );
            await _db.SaveChangesAsync();

            var service = new QuizService(_db);
            var leaderboard = await service.GetLeaderboardAsync(month);

            Assert.Equal(2, leaderboard.Count);
            Assert.Equal("real_user_2", leaderboard[0].Username);
            Assert.Equal(400, leaderboard[0].Score);
            Assert.Equal("real_user_1", leaderboard[1].Username);
            Assert.Equal(250, leaderboard[1].Score);
            Assert.Equal("R1", leaderboard[1].DisplayName);
        }

        [Fact]
        public async Task SubmitAnswerAsync_ValidatesCorrectnessAndPreventsSpoofingAndDuplicates()
        {
            var q = new QuizQuestion
            {
                Month = "2026-11",
                QuestionText = "What does IBR stand for?",
                OptionA = "Incentive-Based Regulation",
                OptionB = "Wrong B",
                OptionC = "Wrong C",
                OptionD = "Wrong D",
                CorrectOption = "A"
            };
            _db.QuizQuestions.Add(q);
            await _db.SaveChangesAsync();

            var service = new QuizService(_db);

            // Attempt to spoof 999999 points on a WRONG option
            var wrongAttempt = await service.SubmitAnswerAsync(new UserAnswer
            {
                Username = "ali",
                Month = "2026-11",
                QuestionId = q.Id,
                SelectedOption = "Wrong B",
                IsCorrect = true,
                PointsAwarded = 999999,
                TimeTakenSeconds = 5
            });
            Assert.False(wrongAttempt.IsCorrect);
            Assert.Equal(0, wrongAttempt.PointsAwarded);

            // Second attempt by same user on same question does not double-score
            var duplicateAttempt = await service.SubmitAnswerAsync(new UserAnswer
            {
                Username = "ali",
                Month = "2026-11",
                QuestionId = q.Id,
                SelectedOption = "Incentive-Based Regulation",
                TimeTakenSeconds = 5
            });
            Assert.Equal(wrongAttempt.Id, duplicateAttempt.Id);
            Assert.Equal(0, duplicateAttempt.PointsAwarded);

            // Fresh user answering correctly gets server-calculated score
            var validAttempt = await service.SubmitAnswerAsync(new UserAnswer
            {
                Username = "siti",
                Month = "2026-11",
                QuestionId = q.Id,
                SelectedOption = "Incentive-Based Regulation",
                PointsAwarded = 999999,
                TimeTakenSeconds = 10
            });
            Assert.True(validAttempt.IsCorrect);
            Assert.Equal(900, validAttempt.PointsAwarded);
        }

        [Fact]
        public async Task GetLeaderboardAsync_ExcludesSoftDeletedUsers_AndMergesStaffAliases()
        {
            var month = "2026-10";

            _db.StaffUsers.AddRange(
                new StaffUser
                {
                    FullName = "[deleted user] Former Staff",
                    PreferredName = "",
                    Email = "deleted_12345_former@sesb.com.my",
                    Division = "DELETED",
                    StaffId = "9999"
                },
                new StaffUser
                {
                    FullName = "Active Engineer",
                    PreferredName = "Eng",
                    Email = "eng@sesb.com.my",
                    Division = "Distribution",
                    StaffId = "1001"
                }
            );

            _db.UserAnswers.AddRange(
                new UserAnswer { Username = "Former Staff", Month = month, PointsAwarded = 950 },
                new UserAnswer { Username = "former@sesb.com.my", Month = month, PointsAwarded = 500 },
                new UserAnswer { Username = "Active Engineer", Month = month, PointsAwarded = 300 },
                new UserAnswer { Username = "eng@sesb.com.my", Month = month, PointsAwarded = 400 }
            );
            await _db.SaveChangesAsync();

            var service = new QuizService(_db);
            var leaderboard = await service.GetLeaderboardAsync(month);

            Assert.Single(leaderboard);
            Assert.Equal("Active Engineer", leaderboard[0].Username);
            Assert.Equal(700, leaderboard[0].Score);
            Assert.Equal("Eng", leaderboard[0].DisplayName);
        }

        [Fact]
        public async Task SubmitAnswerAsync_PreventsDuplicateAcrossDifferentUserAliases_AndPopulatesStaffId()
        {
            var staff = new StaffUser
            {
                FullName = "Ali Bin Abu",
                PreferredName = "Ali",
                Email = "ali@sesb.com.my",
                StaffId = "90001111",
                Division = "Distribution"
            };
            var q = new QuizQuestion
            {
                Month = "2026-11",
                QuestionText = "Grid voltage?",
                OptionA = "275kV",
                OptionB = "11kV",
                OptionC = "33kV",
                OptionD = "132kV",
                CorrectOption = "A"
            };
            _db.StaffUsers.Add(staff);
            _db.QuizQuestions.Add(q);
            await _db.SaveChangesAsync();

            var service = new QuizService(_db);

            var first = await service.SubmitAnswerAsync(new UserAnswer
            {
                Username = "ali@sesb.com.my",
                Month = "2026-11",
                QuestionId = q.Id,
                SelectedOption = "275kV",
                TimeTakenSeconds = 5
            });
            Assert.Equal(staff.Id.ToString(), first.StaffId);
            Assert.Equal(950, first.PointsAwarded);

            var duplicateUnderFullName = await service.SubmitAnswerAsync(new UserAnswer
            {
                Username = "Ali Bin Abu",
                Month = "2026-11",
                QuestionId = q.Id,
                SelectedOption = "275kV",
                TimeTakenSeconds = 2
            });
            Assert.Equal(first.Id, duplicateUnderFullName.Id);
            Assert.Equal(1, await _db.UserAnswers.CountAsync());
        }

        [Fact]
        public async Task GetQuizQuestionsAsync_OmitsCorrectIndex_AndVerifyOptionAsyncReturnsAnswerFeedback()
        {
            var q = new QuizQuestion
            {
                Month = "2026-12",
                QuestionText = "What does IBR stand for?",
                OptionA = "Incentive-Based Regulation",
                OptionB = "Wrong B",
                OptionC = "Wrong C",
                OptionD = "Wrong D",
                CorrectOption = "A"
            };
            _db.QuizQuestions.Add(q);
            await _db.SaveChangesAsync();

            var service = new QuizService(_db);
            var questions = await service.GetQuizQuestionsAsync("2026-12");

            Assert.Single(questions);
            Assert.Null(questions[0].CorrectIndex);

            var correctRes = await service.VerifyOptionAsync(q.Id, "Incentive-Based Regulation");
            Assert.NotNull(correctRes);
            Assert.True(correctRes!.IsCorrect);
            Assert.Equal(0, correctRes.CorrectIndex);

            var wrongRes = await service.VerifyOptionAsync(q.Id, "Wrong B");
            Assert.NotNull(wrongRes);
            Assert.False(wrongRes!.IsCorrect);
            Assert.Equal(0, wrongRes.CorrectIndex);
        }
    }
}

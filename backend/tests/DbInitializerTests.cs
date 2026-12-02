using System;
using System.Linq;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using mobile_backend.Data;
using Xunit;

namespace mobile_backend.Tests
{
    public class DbInitializerTests : IDisposable
    {
        private readonly SqliteConnection _connection;
        private readonly AppDbContext _db;

        public DbInitializerTests()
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
        public void Initialize_SeedsDatabaseAndIsIdempotentOnRepeatCalls()
        {
            DbInitializer.Initialize(_db);

            var termCountAfterFirst = _db.GlossaryTerms.Count();
            var perfCountAfterFirst = _db.GlossaryTerms.Count(t => t.Category == "Corporate Performance");
            var quizCountAfterFirst = _db.QuizQuestions.Count();

            Assert.True(termCountAfterFirst >= 80);
            Assert.True(perfCountAfterFirst >= 14);
            Assert.Equal(10, quizCountAfterFirst);

            DbInitializer.Initialize(_db);

            Assert.Equal(termCountAfterFirst, _db.GlossaryTerms.Count());
            Assert.Equal(perfCountAfterFirst, _db.GlossaryTerms.Count(t => t.Category == "Corporate Performance"));
            Assert.Equal(quizCountAfterFirst, _db.QuizQuestions.Count());
        }
    }
}

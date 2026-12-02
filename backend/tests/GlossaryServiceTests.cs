using System;
using System.Threading.Tasks;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using mobile_backend.Data;
using mobile_backend.Models;
using mobile_backend.Services;
using Xunit;

namespace mobile_backend.Tests
{
    public class GlossaryServiceTests : IDisposable
    {
        private readonly SqliteConnection _connection;
        private readonly AppDbContext _db;
        private readonly IMemoryCache _cache;

        public GlossaryServiceTests()
        {
            _connection = new SqliteConnection("DataSource=:memory:");
            _connection.Open();
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseSqlite(_connection)
                .Options;
            _db = new AppDbContext(options);
            _db.Database.EnsureCreated();
            _cache = new MemoryCache(new MemoryCacheOptions());
        }

        public void Dispose()
        {
            _cache.Dispose();
            _db.Dispose();
            _connection.Dispose();
            GC.SuppressFinalize(this);
        }

        [Fact]
        public async Task AddAndUpdateInfographicAsync_PersistsAndReturnsDivision()
        {
            var svc = new GlossaryService(_db, _cache);

            await svc.AddInfographicAsync(new Infographic
            {
                Title = "Grid Update",
                Category = "IBR Framework",
                Division = "  SRS  "
            });

            var items = await svc.GetInfographicsAsync();
            Assert.Single(items);
            Assert.Equal("SRS", items[0].Division);

            await svc.UpdateInfographicAsync(items[0].Id, new Infographic
            {
                Title = "Grid Update",
                Category = "IBR Framework",
                Division = "EPSB"
            });

            var updated = await svc.GetInfographicsAsync();
            Assert.Single(updated);
            Assert.Equal("EPSB", updated[0].Division);
        }
    }
}

using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using mobile_backend.Data;
using mobile_backend.Endpoints;
using mobile_backend.Services;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 25 * 1024 * 1024;
});
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 25 * 1024 * 1024;
});

// ─── Database Configuration ───
var connString = builder.Configuration.GetConnectionString("DefaultConnection") ?? "";
var configuredProvider = builder.Configuration["DatabaseProvider"] ?? builder.Configuration["Database:Provider"];

bool isSqlServer = string.Equals(configuredProvider, "SqlServer", StringComparison.OrdinalIgnoreCase) ||
                   connString.Contains("Trusted_Connection=", StringComparison.OrdinalIgnoreCase) ||
                   connString.Contains("TrustServerCertificate=", StringComparison.OrdinalIgnoreCase) ||
                   connString.Contains("Initial Catalog=", StringComparison.OrdinalIgnoreCase) ||
                   (connString.Contains("Server=", StringComparison.OrdinalIgnoreCase) && !connString.Contains("Host=", StringComparison.OrdinalIgnoreCase) && !connString.Contains("Port=", StringComparison.OrdinalIgnoreCase));

builder.Services.AddDbContext<AppDbContext>(options =>
{
    if (isSqlServer)
    {
        options.UseSqlServer(connString, sqlOptions =>
            sqlOptions.EnableRetryOnFailure(5, TimeSpan.FromSeconds(30), null));
    }
    else
    {
        options.UseNpgsql(connString, sqlOptions =>
            sqlOptions.EnableRetryOnFailure(5, TimeSpan.FromSeconds(30), null));
    }
});

// ─── Domain Services (Clean Architecture) ───
builder.Services.AddMemoryCache();
builder.Services.AddScoped<IProfileDirectoryService, ProfileDirectoryService>();
builder.Services.AddScoped<IGlossaryService, GlossaryService>();
builder.Services.AddScoped<IQuizService, QuizService>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IVisitorService, VisitorService>();
builder.Services.AddHttpClient<IQuizGeneratorService, QuizGeneratorService>();

builder.Services.Configure<Microsoft.AspNetCore.Http.Json.JsonOptions>(options =>
{
    options.SerializerOptions.MaxDepth = 128;
});

var extraCorsOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.SetIsOriginAllowed(origin => SecurityHelper.IsAllowedCorsOrigin(origin, extraCorsOrigins))
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

static string GetClientIpKey(HttpContext ctx) =>
    ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

static FixedWindowRateLimiterOptions FixedWindowOptions(int permitLimit) => new()
{
    PermitLimit = permitLimit,
    Window = TimeSpan.FromMinutes(1),
    QueueLimit = 0,
    AutoReplenishment = true
};

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(GetClientIpKey(ctx), _ => FixedWindowOptions(10)));
    options.AddPolicy("passcode", ctx => RateLimitPartition.GetFixedWindowLimiter(GetClientIpKey(ctx), _ => FixedWindowOptions(10)));
    options.AddPolicy("quiz-verify", ctx => RateLimitPartition.GetFixedWindowLimiter(GetClientIpKey(ctx), _ => FixedWindowOptions(30)));
    options.AddPolicy("ai-generate", ctx => RateLimitPartition.GetFixedWindowLimiter(GetClientIpKey(ctx), _ => FixedWindowOptions(10)));
    options.AddPolicy("visitor-write", ctx => RateLimitPartition.GetFixedWindowLimiter(GetClientIpKey(ctx), _ => FixedWindowOptions(30)));
});

var app = builder.Build();

try
{
    if (!app.Urls.IsReadOnly)
    {
        app.Urls.Add("http://127.0.0.1:5195");
    }
}
catch (NotSupportedException)
{
    // Running inside IIS in-process; IIS manages port bindings automatically
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("AllowAll");
app.Use(async (ctx, next) =>
{
    ctx.Response.OnStarting(() =>
    {
        var headers = ctx.Response.Headers;
        headers.Remove("Server");
        headers.Remove("X-Powered-By");
        headers["X-Content-Type-Options"] = "nosniff";
        headers["X-Frame-Options"] = "DENY";
        headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=()";
        headers["Content-Security-Policy"] =
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' http://localhost:* https://localhost:*; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

        if (ctx.Request.IsHttps)
        {
            headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
        }

        var path = ctx.Request.Path;
        if (path.StartsWithSegments("/api/auth") ||
            path.StartsWithSegments("/api/user") ||
            path.StartsWithSegments("/api/profile") ||
            path.StartsWithSegments("/api/admin"))
        {
            headers["Cache-Control"] = "no-store";
            headers["Pragma"] = "no-cache";
        }

        return Task.CompletedTask;
    });

    await next();
});
app.UseRateLimiter();
app.UseDefaultFiles();
app.UseStaticFiles();

// ─── Ensure DB is created + seed initial data before serving traffic ───
try
{
    DbInitializer.Initialize(app);
}
catch (Exception ex)
{
    app.Logger.LogError(ex, "Database initialization failed");
}

// ─── Domain Endpoints ───
app.MapGet("/api/health", () => Results.Ok(new { status = "online", timestamp = DateTime.UtcNow }));
app.MapAuthEndpoints();
app.MapUserEndpoints();
app.MapQuizEndpoints();
app.MapGlossaryEndpoints();
app.MapVisitorEndpoints();
app.MapAdminEndpoints();

app.MapFallbackToFile("index.html");

app.Run();

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$apiProj = Join-Path $root "backend\api\mobile-backend.csproj"
$testProj = Join-Path $root "backend\tests\mobile-backend.Tests.csproj"
$publishDir = Join-Path $root "publish-backend"
$offlineFile = Join-Path $publishDir "app_offline.htm"
$backupDir = Join-Path ([System.IO.Path]::GetTempPath()) ("sesisrs-backend-cfg-" + [guid]::NewGuid().ToString("N"))

dotnet test $testProj
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$secretFiles = @("appsettings.json", "appsettings.Production.json")
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

try {
    if (-not (Test-Path $publishDir)) {
        New-Item -ItemType Directory -Path $publishDir | Out-Null
    }

    foreach ($name in $secretFiles) {
        $src = Join-Path $publishDir $name
        if (Test-Path $src) {
            Copy-Item -LiteralPath $src -Destination (Join-Path $backupDir $name) -Force
        }
    }

    "<html><body>Updating backend API...</body></html>" | Set-Content -LiteralPath $offlineFile -Encoding UTF8
    Start-Sleep -Seconds 3

    dotnet publish $apiProj -c Release -o $publishDir
    $publishExit = $LASTEXITCODE

    foreach ($name in $secretFiles) {
        $bak = Join-Path $backupDir $name
        if (Test-Path $bak) {
            Copy-Item -LiteralPath $bak -Destination (Join-Path $publishDir $name) -Force
        }
    }

    if ($publishExit -ne 0) { exit $publishExit }
} finally {
    if (Test-Path $offlineFile) {
        Remove-Item -LiteralPath $offlineFile -Force -ErrorAction SilentlyContinue
    }
    if (Test-Path $backupDir) {
        Remove-Item -LiteralPath $backupDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Backend deployed cleanly to $publishDir"

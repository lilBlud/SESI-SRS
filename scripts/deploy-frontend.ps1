$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$frontendDir = Join-Path $root "frontend"
$publishDir = Join-Path $root "publish-frontend"
$backendWwwroot = Join-Path $root "publish-backend\wwwroot"

Push-Location $frontendDir
try {
    npm run lint
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    npm test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}

if (-not (Test-Path $publishDir)) {
    New-Item -ItemType Directory -Path $publishDir | Out-Null
} else {
    Get-ChildItem -LiteralPath $publishDir -Force | Remove-Item -Recurse -Force
}

$distDir = Join-Path $frontendDir "dist"
Copy-Item -Path (Join-Path $distDir "*") -Destination $publishDir -Recurse -Force

if (-not (Test-Path $backendWwwroot)) {
    New-Item -ItemType Directory -Path $backendWwwroot -Force | Out-Null
} else {
    Get-ChildItem -LiteralPath $backendWwwroot -Force | Remove-Item -Recurse -Force
}

Get-ChildItem -LiteralPath $distDir -Force | Where-Object { $_.Name -ne "web.config" } | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $backendWwwroot -Recurse -Force
}

Write-Host "Frontend deployed cleanly to $publishDir and $backendWwwroot"

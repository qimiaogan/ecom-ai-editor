<#
.SYNOPSIS
  Local production smoke deploy helper for ecom-ai-editor (no secrets printed).
.EXAMPLE
  .\scripts\deploy.ps1 -Help
  .\scripts\deploy.ps1
#>
param([switch]$Help, [switch]$SkipBuild)

if ($Help) {
  @(
    "Usage: .\scripts\deploy.ps1 [-SkipBuild]",
    "Prereqs: docker compose, infra network, SECRET_KEY/CORS_ORIGINS in environment.",
    "Checks compose config, starts services, then curls /health (expects 200).",
    "This script never prints secret values."
  ) | ForEach-Object { Write-Host $_ }
  exit 0
}

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "docker not found" }
if (-not $env:SECRET_KEY) { throw "SECRET_KEY must be set (never commit it)" }
if (-not $env:CORS_ORIGINS) { throw "CORS_ORIGINS must be set (production guard)" }
if ($env:APP_ENV -ne "dev") {
  if (-not $env:MINIO_ACCESS_KEY -or $env:MINIO_ACCESS_KEY -eq "minioadmin") { throw "MINIO_ACCESS_KEY must be set to a non-default value" }
  if (-not $env:MINIO_SECRET_KEY -or $env:MINIO_SECRET_KEY -eq "minioadmin") { throw "MINIO_SECRET_KEY must be set to a non-default value" }
}

Write-Host "[1/3] docker compose config ..."
docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw "compose config invalid" }

Write-Host "[2/3] docker compose up ..."
# docker 进度写 stderr；在 Stop 模式下会被误判为终止错误，这里临时降级并检查退出码
$oldPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
if ($SkipBuild) { cmd /c "docker compose up -d" } else { cmd /c "docker compose up -d --build" }
$code = $LASTEXITCODE
$ErrorActionPreference = $oldPref
if ($code -ne 0) { throw "compose up failed (exit=$code)" }

Write-Host "[3/3] health check ..."
$ok = $false
for ($i = 0; $i -lt 20; $i++) {
  try {
    $r = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 3
    if ($r.status -eq "ok") { $ok = $true; break }
  } catch { Start-Sleep -Seconds 2 }
}
if (-not $ok) { throw "backend /health not ready; inspect: docker compose logs backend" }
Write-Host "DEPLOY OK: http://127.0.0.1:8000/health"

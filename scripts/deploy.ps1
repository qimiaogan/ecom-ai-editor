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

Write-Host "[1/3] docker compose config ..."
docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw "compose config invalid" }

Write-Host "[2/3] docker compose up ..."
if ($SkipBuild) { docker compose up -d } else { docker compose up -d --build }
if ($LASTEXITCODE -ne 0) { throw "compose up failed" }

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

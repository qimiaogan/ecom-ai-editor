<#
.SYNOPSIS
  Real-browser visual check (picks Node >= 22 automatically, then calls visual_check.mjs).
.EXAMPLE
  .\scripts\visual-check.ps1 --url http://127.0.0.1:5173/editor --out docs/evidence/editor.png
#>
$ErrorActionPreference = "Stop"
$script = Join-Path $PSScriptRoot "visual_check.mjs"
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { throw "node not found; install Node 20+" }
$major = [int]((& $node --version) -replace '^v(\d+).*', '$1')
if ($major -lt 22) {
  $root = Join-Path $env:USERPROFILE ".workbuddy\binaries\node\versions"
  $dir = Get-ChildItem $root -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match '^v?2[2-9]' } | Sort-Object Name -Descending | Select-Object -First 1
  if (-not $dir) { throw "Node >= 22 required (built-in WebSocket)" }
  $node = Join-Path $dir.FullName "node.exe"
}
& $node $script @args
exit $LASTEXITCODE

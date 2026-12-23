# Starts the FastAPI server locally with the settings in server\.env (never committed).
# Usage:
#   .\start-server.ps1            http://127.0.0.1:8000 using server\.env (real Supabase project)
#   .\start-server.ps1 -Local     http://127.0.0.1:8100 against the local test stack (tests\e2e\localbase.mjs)
param([switch]$Local, [int]$Port = 0)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:PIP_CACHE_DIR = 'D:\DevCache\pip'
if (-not (Test-Path .venv\Scripts\python.exe)) {
  python -m venv .venv
  .venv\Scripts\python.exe -m pip install -r server\requirements.txt -r server\requirements-test.txt
}
if ($Local) {
  $env:SUPABASE_URL = 'http://127.0.0.1:54400'
  $env:SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_local_e2e'
  $env:SUPABASE_SECRET_KEY = 'sb_secret_local_e2e'
  $env:APP_ENV = 'development'
  $env:EXPO_PUSH_ENABLED = '0'
  if (-not $Port) { $Port = 8100 }
} else {
  if (-not (Test-Path server\.env)) { throw 'server\.env is missing: copy server\.env.example and fill it in.' }
  foreach ($line in Get-Content server\.env) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"').Trim("'"), 'Process')
    }
  }
  if (-not $Port) { $Port = 8000 }
}
Write-Host "API on http://127.0.0.1:$Port  (health: /health)"
.venv\Scripts\python.exe -m uvicorn server.main:app --host 127.0.0.1 --port $Port

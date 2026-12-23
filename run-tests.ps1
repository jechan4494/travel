# Runs TripQuest's checks. Nothing here touches the real Supabase project or Render.
# Usage:
#   .\run-tests.ps1               typecheck, lint, unit tests, API tests, SQL tests on local PostgreSQL 18
#   .\run-tests.ps1 -E2E          also the multi-user browser tests (starts and stops the local stack)
#   .\run-tests.ps1 -Setup        install dependencies first (npm ci, Python venv, tests\e2e packages)
#   .\run-tests.ps1 -Release      also expo-doctor, dependency check, npm audit and a production web build
param([switch]$E2E, [switch]$Setup, [switch]$Release)
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
$env:npm_config_cache = 'D:\DevCache\npm'; $env:PIP_CACHE_DIR = 'D:\DevCache\pip'
$env:TMP = 'D:\DevCache\temp'; $env:TEMP = 'D:\DevCache\temp'
New-Item -ItemType Directory -Force D:\DevCache\temp | Out-Null
$pgbin = 'C:\Program Files\PostgreSQL\18\bin'
$pgdata = Join-Path $PSScriptRoot 'tests\e2e\pgdata'
$results = [ordered]@{}
function Step($name, [scriptblock]$run) {
  Write-Host "`n=== $name" -ForegroundColor Cyan
  & $run
  $results[$name] = if ($LASTEXITCODE -eq 0) { 'PASS' } else { 'FAIL' }
}

if ($Setup) {
  npm ci --no-audit --no-fund
  if (-not (Test-Path .venv\Scripts\python.exe)) { python -m venv .venv }
  .venv\Scripts\python.exe -m pip install -r server\requirements.txt -r server\requirements-test.txt
  Push-Location tests\e2e; npm install --no-audit --no-fund; Pop-Location
}

Step 'typecheck' { npm run typecheck }
Step 'lint' { npm run lint }
Step 'unit tests' { npm test }
Step 'API tests' { .venv\Scripts\python.exe -m unittest discover -s server -t . }

# Local PostgreSQL for SQL and E2E tests: its own data folder on D, port 55499, trust auth on 127.0.0.1 only.
if (Test-Path "$pgbin\pg_ctl.exe") {
  if (-not (Test-Path "$pgdata\PG_VERSION")) { & "$pgbin\initdb.exe" -D $pgdata -U postgres -A trust -E UTF8 --locale=C | Out-Null }
  & "$pgbin\pg_isready.exe" -h 127.0.0.1 -p 55499 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Start-Process -WindowStyle Hidden -FilePath "$pgbin\pg_ctl.exe" -ArgumentList '-D', "`"$pgdata`"", '-o', '"-p 55499 -c listen_addresses=127.0.0.1"', '-l', "`"$pgdata\..\pg.log`"", 'start'
    for ($i = 0; $i -lt 30; $i++) { & "$pgbin\pg_isready.exe" -h 127.0.0.1 -p 55499 | Out-Null; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 1 }
  }
  if (-not (Test-Path tests\e2e\node_modules)) { Push-Location tests\e2e; npm install --no-audit --no-fund; Pop-Location }
  Step 'SQL tests (real PostgreSQL: RLS, upgrade, rollback, concurrency)' { Push-Location tests\e2e; node sqltest.mjs $PSScriptRoot; Pop-Location }
} else { $results['SQL tests'] = 'SKIPPED (PostgreSQL 18 not installed)' }

if ($E2E) {
  $procs = @()
  Push-Location tests\e2e
  $procs += Start-Process -PassThru -WindowStyle Hidden node -ArgumentList 'localbase.mjs', "`"$PSScriptRoot`"", '--reset' -RedirectStandardOutput localbase.log -RedirectStandardError localbase.err
  Pop-Location
  $env:SUPABASE_URL = 'http://127.0.0.1:54400'; $env:SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_local_e2e'
  $env:SUPABASE_SECRET_KEY = 'sb_secret_local_e2e'; $env:APP_ENV = 'development'; $env:EXPO_PUSH_ENABLED = '0'
  $procs += Start-Process -PassThru -WindowStyle Hidden .venv\Scripts\python.exe -ArgumentList '-m', 'uvicorn', 'server.main:app', '--port', '8100'
  $env:EXPO_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54400'; $env:EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_local_e2e'
  $env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:8100'
  $procs += Start-Process -PassThru -WindowStyle Hidden cmd -ArgumentList '/c', 'npx expo start --web --port 8081'
  $procs += Start-Process -PassThru -WindowStyle Hidden 'C:\Program Files\Google\Chrome\Application\chrome.exe' -ArgumentList '--headless=new', '--remote-debugging-port=9333', '--user-data-dir=D:\DevCache\temp\e2e-chrome', 'about:blank'
  for ($i = 0; $i -lt 120; $i++) { try { Invoke-WebRequest -UseBasicParsing http://localhost:8081 -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep 2 } }
  Push-Location tests\e2e
  # net.mjs stops and restarts the API to check the app recovers on its own.
  $env:E2E_API_STOP = "powershell -NoProfile -File `"$PSScriptRoot\tests\e2e\api-stop.ps1`""
  $env:E2E_API_START = "powershell -NoProfile -File `"$PSScriptRoot\tests\e2e\api-start.ps1`""
  $names = @{ run = 'E2E friends, trip, live location, leave (3 users)'; photo = 'E2E photo permissions (2 users)';
    invite = 'E2E invite codes: approve, decline, join at once, replaced and turned-off codes (4 users)'; net = 'E2E offline and server down' }
  foreach ($s in 'run', 'photo', 'invite', 'net') {
    Step $names[$s] { node drive.mjs "steps/$s.mjs" }
    # Each scenario signs the same people up again: start over with an empty database.
    Get-NetTCPConnection -LocalPort 54400 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
    $procs += Start-Process -PassThru -WindowStyle Hidden node -ArgumentList 'localbase.mjs', "`"$PSScriptRoot`"", '--reset'
    Start-Sleep 8
  }
  Pop-Location
  # The mocked single-phone journeys (no database): place search, quests, proof photos, records, real GPS arrival,
  # together/apart, GPS off and permission denied.
  $env:E2E_CHANNEL = 'chrome'
  $legacy = 'D:\Verification\travel\legacy-e2e'
  Step 'E2E journey: search, quests, records (mocked)' { node scripts\e2e-journey.mjs http://localhost:8081 $legacy 390x844 --flow }
  Step 'E2E GPS: arrival, together/apart, GPS off, permission denied (mocked)' { node scripts\e2e-journey.mjs http://localhost:8081 $legacy 390x844 --places-gps }
  foreach ($p in $procs) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
  foreach ($port in 54400, 8100, 8081, 9333) {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  }
}

if ($Release) {
  Step 'expo-doctor' { npx --yes expo-doctor }
  Step 'Expo dependency versions' { npx expo install --check }
  Step 'npm audit (no high or critical)' { node scripts/audit-dependencies.mjs }
  Step 'secret scan' { node scripts/check-secrets.mjs }
  Step 'production web build' { $env:EXPO_PUBLIC_API_URL = 'https://tripquest-api.onrender.com'; npx expo export --platform web --output-dir .checks/web }
}

Write-Host "`n=== Summary" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object { Write-Host ("{0,-70} {1}" -f $_.Key, $_.Value) }
if ($results.Values -contains 'FAIL') { exit 1 }

# Checks the tools, caches, settings and disk space TripQuest needs on this PC. Changes nothing.
# Usage: powershell -ExecutionPolicy Bypass -File .\check-environment.ps1
$ErrorActionPreference = 'Continue'
$root = $PSScriptRoot
function Show($label, $value, $ok = $true) {
  $mark = if ($ok) { 'OK ' } else { 'NO ' }
  Write-Host ("[{0}] {1,-28} {2}" -f $mark, $label, $value)
}
function Try-Version($exe, $arg = '--version') {
  try { (& $exe $arg 2>$null | Select-Object -First 1) } catch { $null }
}

Write-Host "TripQuest environment check ($root)`n"
$node = Try-Version node; Show 'Node.js (24 recommended)' $node ([bool]$node)
$npm = Try-Version npm; Show 'npm' $npm ([bool]$npm)
$py = if (Test-Path "$root\.venv\Scripts\python.exe") { & "$root\.venv\Scripts\python.exe" --version } else { $null }
Show 'Python venv (.venv)' ($(if ($py) { $py } else { 'missing: run run-tests.ps1 -Setup' })) ([bool]$py)
$git = Try-Version git; Show 'Git' $git ([bool]$git)
$pg = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
Show 'PostgreSQL 18 (SQL tests)' ($(if (Test-Path $pg) { $pg } else { 'not installed' })) (Test-Path $pg)
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
Show 'Chrome (E2E)' ($(if (Test-Path $chrome) { 'installed' } else { 'not installed' })) (Test-Path $chrome)
$docker = Get-Command docker -ErrorAction SilentlyContinue
Show 'Docker (optional)' ($(if ($docker) { 'installed' } else { 'not installed (official Supabase local stack unavailable)' })) $true

Write-Host ''
$cache = (npm config get cache 2>$null)
Show 'npm cache' $cache ($cache -like 'D:*')
Show 'PIP_CACHE_DIR' ([Environment]::GetEnvironmentVariable('PIP_CACHE_DIR', 'User')) ([Environment]::GetEnvironmentVariable('PIP_CACHE_DIR', 'User') -like 'D:*')
Show 'GRADLE_USER_HOME' ([Environment]::GetEnvironmentVariable('GRADLE_USER_HOME', 'User')) ([Environment]::GetEnvironmentVariable('GRADLE_USER_HOME', 'User') -like 'D:*')

Write-Host ''
Show '.env (app)' ($(if (Test-Path "$root\.env") { 'present' } else { 'missing: copy .env.example' })) (Test-Path "$root\.env")
Show 'server\.env (API)' ($(if (Test-Path "$root\server\.env") { 'present' } else { 'missing: copy server\.env.example' })) (Test-Path "$root\server\.env")
Show 'node_modules' ($(if (Test-Path "$root\node_modules") { 'installed' } else { 'missing: npm ci' })) (Test-Path "$root\node_modules")

Write-Host ''
foreach ($d in 'C', 'D') {
  $drive = Get-PSDrive $d -ErrorAction SilentlyContinue
  if ($drive) {
    $free = [math]::Round($drive.Free / 1GB, 1)
    Show "Free space $($d):" "$free GB" ($free -ge 10 -or $d -ne 'C')
  }
}

Write-Host ''
Push-Location $root
$branch = git branch --show-current 2>$null
$changes = (git status --porcelain 2>$null | Measure-Object).Count
Show 'Git branch' $branch $true
Show 'Uncommitted changes' $changes $true
Pop-Location

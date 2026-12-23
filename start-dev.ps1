# Starts the Expo dev server for the web app (and Expo Go / development builds on the same Wi-Fi).
# Caches and temporary files go to D:\DevCache so the C drive does not fill up.
# Usage:
#   .\start-dev.ps1               web app against the real servers in .env
#   .\start-dev.ps1 -Local        web app against the local test stack (tests\e2e, see run-tests.ps1 -E2E)
#   .\start-dev.ps1 -Phone        LAN mode, for Expo Go / a development build on an iPhone on the same Wi-Fi
param([switch]$Local, [switch]$Phone, [int]$Port = 8081)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:npm_config_cache = 'D:\DevCache\npm'
$env:TMP = 'D:\DevCache\temp'; $env:TEMP = 'D:\DevCache\temp'
New-Item -ItemType Directory -Force D:\DevCache\temp | Out-Null
if (-not (Test-Path node_modules)) { npm ci --no-audit --no-fund }
if ($Local) {
  $env:EXPO_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54400'
  $env:EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_local_e2e'
  $env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:8100'
}
if ($Phone) { npx expo start --lan --port $Port }
else { npx expo start --web --port $Port }

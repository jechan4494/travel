# Starts the local test API on port 8100 against the local Supabase stand-in (no output redirect: it would hold the caller).
$root = Resolve-Path "$PSScriptRoot\..\.."
$env:SUPABASE_URL = 'http://127.0.0.1:54400'; $env:SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_local_e2e'
$env:SUPABASE_SECRET_KEY = 'sb_secret_local_e2e'; $env:APP_ENV = 'development'; $env:EXPO_PUSH_ENABLED = '0'
Start-Process -WindowStyle Hidden -WorkingDirectory $root -FilePath "$root\.venv\Scripts\python.exe" -ArgumentList '-m', 'uvicorn', 'server.main:app', '--port', '8100'

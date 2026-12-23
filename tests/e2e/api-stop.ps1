# Stops the local test API on port 8100 (used by steps/net.mjs to simulate the server going down).
Get-NetTCPConnection -LocalPort 8100 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

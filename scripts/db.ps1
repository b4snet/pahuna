# PAHUNA portable PostgreSQL manager
# Usage:  .\scripts\db.ps1 {status|start|stop}
# The instance lives outside the repo (no OneDrive sync, no admin rights,
# no Windows service) at $env:LOCALAPPDATA\pahuna-pg, port 5433.
param(
  [ValidateSet("status", "start", "stop")]
  [string]$Action = "status"
)

$ErrorActionPreference = "Stop"

$base   = Join-Path $env:LOCALAPPDATA "pahuna-pg"
$data   = Join-Path $base "data"
$bin    = Join-Path $base "pgsql\bin"
$pgCtl  = Join-Path $bin "pg_ctl.exe"
$log    = Join-Path $base "pg.log"

if (-not (Test-Path $pgCtl)) {
  Write-Error "PostgreSQL binaries not found at $base. Run scripts\setup-db.ps1 first."
  exit 1
}
if (-not (Test-Path $data)) {
  Write-Error "Data cluster not found at $data. Run scripts\setup-db.ps1 first."
  exit 1
}

switch ($Action) {
  "status" {
    & $pgCtl -D $data status
    Write-Host ""
    $listening = Test-NetConnection -ComputerName 127.0.0.1 -Port 5433 -InformationLevel Quiet
    Write-Host ("Port 5433 accepting connections: {0}" -f $listening)
  }
  "start" {
    & $pgCtl -D $data -l $log -o "-p 5433" start
  }
  "stop" {
    & $pgCtl -D $data stop -m fast
  }
}

# PAHUNA portable PostgreSQL one-time setup (no admin rights, no service)
# Downloads binaries, initialises an isolated cluster on port 5433, and starts it.
# Idempotent: already-downloaded binaries and an existing cluster are reused.
param(
  [switch]$SkipDownload,
  [switch]$NoStart
)

$ErrorActionPreference = "Stop"

$base   = Join-Path $env:LOCALAPPDATA "pahuna-pg"
$data   = Join-Path $base "data"
$bin    = Join-Path $base "pgsql\bin"
$pgCtl  = Join-Path $bin "pg_ctl.exe"
$pgDump = Join-Path $bin "initdb.exe"
$log    = Join-Path $base "pg.log"
$pwFile = Join-Path $base "pw.txt"

# 1. Binaries --------------------------------------------------------------
if (-not (Test-Path $pgCtl)) {
  $version  = "16.6"
  $url      = "https://get.enterprisedb.com/postgresql/postgresql-$version-1-windows-x64-binaries.zip"
  $zip      = Join-Path $env:TEMP "postgresql-$version-binaries.zip"

  Write-Host "Downloading PostgreSQL $version binaries ($url) ..."
  curl.exe -s -L -o $zip $url
  if ($LASTEXITCODE -ne 0) { Write-Error "Download failed."; exit 1 }

  Write-Host "Extracting to $base ..."
  New-Item -ItemType Directory -Force -Path $base | Out-Null
  tar.exe -xf $zip -C $base
  if (-not (Test-Path $pgCtl)) { Write-Error "Extraction did not produce pg_ctl.exe."; exit 1 }
  Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue
} else {
  Write-Host "PostgreSQL binaries already present at $base."
}

# 2. Cluster ---------------------------------------------------------------
if (-not (Test-Path (Join-Path $data "PG_VERSION"))) {
  Write-Host "Initialising data cluster at $data ..."
  Set-Content -LiteralPath $pwFile -Value "postgres" -NoNewline -Encoding ascii
  & $pgDump -D $data -U postgres -A scram-sha-256 --pwfile=$pwFile -E UTF8 --locale=C
  if ($LASTEXITCODE -ne 0) { Write-Error "initdb failed."; exit 1 }
  Remove-Item -LiteralPath $pwFile -Force -ErrorAction SilentlyContinue

  $conf = Join-Path $data "postgresql.conf"
  $content = Get-Content -LiteralPath $conf -Raw
  $content = $content -replace "^(#?port\s*=\s*)\d+", "port = 5433"
  Set-Content -LiteralPath $conf -Value $content -Encoding ascii
} else {
  Write-Host "Cluster already initialised."
}

# 3. Start -----------------------------------------------------------------
if (-not $NoStart) {
  & $pgCtl -D $data -l $log -o "-p 5433" start
  Start-Sleep -Seconds 2
  $listening = Test-NetConnection -ComputerName 127.0.0.1 -Port 5433 -InformationLevel Quiet
  Write-Host ("Port 5433 accepting connections: {0}" -f $listening)
}

Write-Host ""
Write-Host "Done. Manage it with scripts\db.ps1 {status|start|stop}."
Write-Host "DATABASE_URL=postgresql://postgres:postgres@localhost:5433/pahuna?schema=public"

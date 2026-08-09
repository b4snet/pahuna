# PAHUNA database reset: drops and recreates `pahuna`, applies migrations and seed.
# Requires the portable Postgres (scripts\db.ps1 status) or any DATABASE_URL in .env.
$ErrorActionPreference = "Stop"

$base  = Join-Path $env:LOCALAPPDATA "pahuna-pg"
$psql  = Join-Path $base "pgsql\bin\psql.exe"
$dbHost = "127.0.0.1"
$port  = "5433"
$user  = "postgres"

if (-not (Test-Path $psql)) {
  Write-Error "psql not found at $psql. Run scripts\setup-db.ps1 first."
  exit 1
}

$env:PGPASSWORD = "postgres"

Write-Host "Dropping and recreating database 'pahuna' ..."
& $psql -h $dbHost -p $port -U $user -w -c "DROP DATABASE IF EXISTS pahuna;"
if ($LASTEXITCODE -ne 0) { exit 1 }
& $psql -h $dbHost -p $port -U $user -w -c "CREATE DATABASE pahuna;"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Applying migrations ..."
npm run prisma:deploy
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Seeding ..."
npm run prisma:seed
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Database reset complete."

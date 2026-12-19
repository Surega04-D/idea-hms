$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force -Path '.local\backups' | Out-Null
$BackupName = 'idea-hms-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump'
docker compose exec -T db pg_dump -U idea_hms -d idea_hms -Fc -f "/tmp/$BackupName"
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed.' }
docker compose cp "db:/tmp/$BackupName" ".local/backups/$BackupName"
if ($LASTEXITCODE -ne 0) { throw 'Could not copy the backup to your computer.' }
docker compose exec -T db rm "/tmp/$BackupName"
Write-Host "Backup saved: .local\backups\$BackupName"
Write-Host 'Store backups and .env securely outside the application computer as well.'

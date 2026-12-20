param([int]$Port = 4180)
$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot
New-Item -ItemType Directory -Force -Path (Join-Path $ProjectRoot '.local') | Out-Null
if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot '.env'))) {
    function New-IdeaSecret {
        $bytes = New-Object byte[] 27
        $Generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        $Generator.GetBytes($bytes)
        $Generator.Dispose()
        return [Convert]::ToBase64String($bytes) + '!9a'
    }
    $OwnerSecret = New-IdeaSecret
    @("IDEA_PORT=$Port", "IDEA_DB_PASSWORD=$(New-IdeaSecret)", "IDEA_ENCRYPTION_KEY=$(New-IdeaSecret)", "IDEA_ADMIN_PASSWORD=$OwnerSecret") | Set-Content -LiteralPath .env -Encoding utf8
    @("idea HMS local SaaS administrator account", "URL: http://localhost:$Port", 'Username: owner', "Password: $OwnerSecret", '', 'Keep this file private. It is excluded from Git.') | Set-Content -LiteralPath .local\credentials.txt -Encoding utf8
}
& (Join-Path $PSScriptRoot 'Prepare-Runtime.ps1')
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'idea HMS could not start. Check Docker Desktop and docker compose logs.' }
docker compose exec -T proxy nginx -s reload
if ($LASTEXITCODE -ne 0) { throw 'The local proxy could not reload its application address.' }
$PortSetting = Get-Content -LiteralPath .env | Where-Object { $_ -match '^IDEA_PORT=' } | Select-Object -First 1
if ($PortSetting) { $Port = [int]($PortSetting -replace '^IDEA_PORT=', '') }
Write-Host 'Waiting for the clinic application...'
$ApplicationReady = $false
foreach ($Attempt in 1..90) {
    try {
        $Status = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/session" -TimeoutSec 10
        if ($Status.ok) { $ApplicationReady = $true; break }
    } catch { }
    Start-Sleep -Seconds 1
}
if (-not $ApplicationReady) { throw 'Application did not become ready. Run docker compose logs app.' }
Write-Host "idea HMS: http://localhost:$Port"
Write-Host 'Local credentials: .local\credentials.txt'

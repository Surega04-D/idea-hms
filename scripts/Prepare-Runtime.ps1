$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot
New-Item -ItemType Directory -Force -Path '.local' | Out-Null
docker image inspect zetaerp-moqui:clean-staging *> $null
if ($LASTEXITCODE -ne 0) {
    $RuntimeArchive = Join-Path $ProjectRoot '.local\moqui-clean-runtime.tar.gz'
    if (-not (Test-Path -LiteralPath $RuntimeArchive)) {
        Write-Host 'Downloading the clean Moqui runtime (about 157 MB)...'
        Invoke-WebRequest -Uri 'https://github.com/amalnathkp13-boop/zenith-erp/releases/download/staging-image-clean-v1/zetaerp-moqui-clean.tar.gz' -OutFile $RuntimeArchive -UseBasicParsing
    }
    if ((Get-FileHash -LiteralPath $RuntimeArchive -Algorithm SHA256).Hash.ToLower() -ne '0305b2d2f7124781c41de04eb8aa8a7847ee5116ee01f09dc52d7f12dc513b93') { throw 'Runtime checksum mismatch. Remove the cached archive and retry.' }
    docker load -i $RuntimeArchive
    if ($LASTEXITCODE -ne 0) { throw 'Runtime image could not be loaded.' }
}
$FrameworkCheck = docker run --rm --entrypoint sha256sum zetaerp-moqui:clean-staging /opt/moqui/WEB-INF/lib/moqui-framework-4.0.0.jar
if ($LASTEXITCODE -ne 0 -or -not $FrameworkCheck.StartsWith('47c2b9cd86b005437abb75dbfd2d5027c00687ead4c5f7b0c9577b340f9e2e3d')) { throw 'The cached runtime does not match the pinned Moqui framework.' }
Write-Host 'Clean Moqui 4.0.0 runtime verified.'

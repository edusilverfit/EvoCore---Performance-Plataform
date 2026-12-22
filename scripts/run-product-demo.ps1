param([switch]$Browser)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $projectRoot "evocore-backend"
$pgBin = "C:\Program Files\PostgreSQL\18\bin"
if (-not (Test-Path (Join-Path $pgBin "initdb.exe"))) {
    throw "PostgreSQL 18 não encontrado no caminho esperado."
}

$demoRoot = Join-Path ([IO.Path]::GetTempPath()) ("evocore-demo-" + [guid]::NewGuid().ToString("N"))
$dataDir = Join-Path $demoRoot "data"
New-Item -ItemType Directory -Path $demoRoot | Out-Null
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$started = $false
$previousUrl = $env:DATABASE_URL
$previousBackup = $env:BACKUP_ENABLED
$previousBrowser = $env:EVOCORE_BROWSER_DEMO
Push-Location $backend
try {
    & (Join-Path $pgBin "initdb.exe") -D $dataDir -U evocore_demo --encoding=UTF8 --no-locale
    if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar o diretório do banco." }
    & (Join-Path $pgBin "pg_ctl.exe") -D $dataDir -l (Join-Path $demoRoot "postgres.log") -o "-p $port -h 127.0.0.1" -w start
    if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar o PostgreSQL temporário." }
    $started = $true
    & (Join-Path $pgBin "createdb.exe") -h 127.0.0.1 -p $port -U evocore_demo evocore_demo
    if ($LASTEXITCODE -ne 0) { throw "Falha ao criar o banco de demonstração." }
    $env:DATABASE_URL = "postgresql://evocore_demo@127.0.0.1:$port/evocore_demo"
    $env:BACKUP_ENABLED = "false"
    $env:EVOCORE_BROWSER_DEMO = if ($Browser) { "1" } else { "0" }
    & npm.cmd exec -- prisma generate
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar o cliente do banco." }
    & npm.cmd exec -- prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw "Falha nas migrações da demonstração." }
    & node.exe --import tsx scripts/product-demo.mjs
    if ($LASTEXITCODE -ne 0) { throw "Falha na validação de planos." }
} finally {
    if ($started) {
        & (Join-Path $pgBin "pg_ctl.exe") -D $dataDir -m fast -w stop
    }
    $env:DATABASE_URL = $previousUrl
    $env:BACKUP_ENABLED = $previousBackup
    $env:EVOCORE_BROWSER_DEMO = $previousBrowser
    Pop-Location
    Write-Output "Arquivos temporários preservados em $demoRoot"
}

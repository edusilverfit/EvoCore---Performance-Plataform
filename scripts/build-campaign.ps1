param([string]$OutputDirectory = '')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not $OutputDirectory) {
  $OutputDirectory = Join-Path $root ('docs/campanhas/' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
}
$env:CAMPAIGN_OUTPUT = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Force -Path $env:CAMPAIGN_OUTPUT | Out-Null
$runtime = 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1218-836-0_26.1218.836.0_x64__3k8sg7r9htsxt/dependencies'
if (-not $env:RUNTIME_NODE_MODULES) { $env:RUNTIME_NODE_MODULES = "$runtime/node/node_modules" }
if (-not $env:ARTIFACT_TOOL_MODULE) { $env:ARTIFACT_TOOL_MODULE = "$env:RUNTIME_NODE_MODULES/@oai/artifact-tool/dist/artifact_tool.mjs" }
if (-not $env:RUNTIME_PYTHON) { $env:RUNTIME_PYTHON = "$runtime/python/python.exe" }
if (-not $env:PRESENTATION_SKILL) {
  $env:PRESENTATION_SKILL = Join-Path $env:USERPROFILE '.codex/plugins/cache/openai-primary-runtime/presentations/26.1218.11356/skills/presentations'
}
if (-not (Test-Path $env:ARTIFACT_TOOL_MODULE)) { throw 'Configure ARTIFACT_TOOL_MODULE e RUNTIME_NODE_MODULES para a versão instalada.' }
$deps = Join-Path $root 'evocore-backend/.local/media-deps'
if (-not (Test-Path (Join-Path $deps 'PIL'))) {
  python -m pip install --target $deps imageio-ffmpeg pillow --disable-pip-version-check
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências de vídeo.' }
}
$ttsDeps = Join-Path $root 'evocore-backend/.local/tts-deps'
if (-not (Test-Path (Join-Path $ttsDeps 'edge_tts'))) {
  python -m pip install --target $ttsDeps edge-tts --disable-pip-version-check
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar a voz neural.' }
}
node --check scripts/generate-campaign.mjs
if ($LASTEXITCODE -ne 0) { throw 'Falha na verificação do gerador.' }
node scripts/generate-campaign.mjs
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar apresentações. Use uma pasta de saída nova.' }
python scripts/export-campaign-pdf.py
if ($LASTEXITCODE -ne 0) { throw 'Falha ao exportar PDFs.' }
python scripts/generate-campaign-video.py
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar vídeos.' }
python scripts/package-campaign.py
if ($LASTEXITCODE -ne 0) { throw 'Falha ao empacotar a campanha.' }
Write-Output "Campanha gerada em $env:CAMPAIGN_OUTPUT"

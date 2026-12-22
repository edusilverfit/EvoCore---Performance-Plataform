param([string]$StatusFile = (Join-Path (Split-Path -Parent $PSScriptRoot) "docs/comercializacao-status.json"))

$ErrorActionPreference = "Stop"
$data = Get-Content -LiteralPath $StatusFile -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $data.stages -or $data.stages.Count -eq 0) { throw "Nenhuma etapa registrada." }

$remaining = 0
foreach ($stage in $data.stages) {
    if (-not $stage.name -or -not $stage.items -or $stage.items.Count -eq 0) {
        throw "Etapa sem nome ou itens."
    }
    $pending = @()
    foreach ($item in $stage.items) {
        if ($item.done -isnot [bool] -or -not $item.name) { throw "Item inválido em $($stage.name)." }
        if ($item.done -and [string]::IsNullOrWhiteSpace($item.evidence)) {
            throw "Item concluído sem evidência: $($item.name)"
        }
        if (-not $item.done) { $pending += $item.name }
    }
    if ($pending.Count -gt 0) {
        $remaining++
        Write-Output ("[PENDENTE] {0} ({1} item(ns))" -f $stage.name, $pending.Count)
        foreach ($name in $pending) { Write-Output "  - $name" }
    } else {
        Write-Output "[CONCLUÍDA] $($stage.name)"
    }
}
Write-Output "Etapas restantes: $remaining de $($data.stages.Count)"

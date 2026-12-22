param(
    [string]$FrontendUrl = "https://evocore-performance-plataform-evocore-front-vq2o-cspfg0swl.vercel.app/",
    [string]$ApiHealthUrl = "https://evocore.up.railway.app/health",
    [int]$TimeoutSeconds = 20
)

$ErrorActionPreference = "Stop"
if ($TimeoutSeconds -lt 1) { throw "O tempo limite deve ser positivo." }
$checks = @(
    @{ Name = "Frontend"; Url = $FrontendUrl },
    @{ Name = "API"; Url = $ApiHealthUrl }
)
$failed = $false
foreach ($check in $checks) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $status = $null
    $message = $null
    try {
        $response = Invoke-WebRequest -Uri $check.Url -UseBasicParsing -TimeoutSec $TimeoutSeconds
        $status = [int]$response.StatusCode
        if ($status -lt 200 -or $status -ge 300) { $failed = $true }
    } catch {
        $failed = $true
        $message = $_.Exception.Message
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    } finally {
        $timer.Stop()
    }
    [PSCustomObject]@{
        CheckedAt = [DateTimeOffset]::UtcNow.ToString("o")
        Service = $check.Name
        Url = $check.Url
        Status = $status
        DurationMs = $timer.ElapsedMilliseconds
        Error = $message
    } | ConvertTo-Json -Compress
}
if ($failed) { exit 1 }

#Requires -Version 5.1
<#
    stop_deploy.ps1 - Tat toan bo du an dang chay (frontend, backend, proxy, tunnel).

    Cach chay:
        powershell -ExecutionPolicy Bypass -File .\stop_deploy.ps1

    Tuy chon:
        -Clean : xoa them log va cau hinh tam trong thu muc .deploy
        -Status: chi xem trang thai, khong tat
#>
[CmdletBinding()]
param(
    [switch]$Clean,
    [switch]$Status
)

. (Join-Path $PSScriptRoot "deploy_common.ps1")

if ($Status) {
    $state = Read-State
    if (-not $state) {
        Write-Info "Du an khong chay (khong co .deploy\state.json)."
        exit 0
    }

    Write-Host ""
    Write-Host "  Che do      : $($state.mode)" -ForegroundColor White
    Write-Host "  Link        : $($state.url)" -ForegroundColor Yellow
    Write-Host "  Bat dau luc : $($state.startedAt)" -ForegroundColor Gray
    Write-Host ""

    foreach ($entry in $state.pids.PSObject.Properties) {
        $process = Get-Process -Id ([int]$entry.Value) -ErrorAction SilentlyContinue
        $statusText = if ($process) { "dang chay" } else { "da tat" }
        $color = if ($process) { "Green" } else { "DarkGray" }
        Write-Host ("  {0,-9}: PID {1,-7} {2}" -f $entry.Name, $entry.Value, $statusText) -ForegroundColor $color
    }

    Write-Host ""
    exit 0
}

Write-Step "Dung du an"
Stop-Deployment

if ($Clean) {
    Write-Step "Don dep"
    Remove-Item -LiteralPath (Join-Path $DeployDir "logs") -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath (Join-Path $DeployDir "Caddyfile") -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath (Join-Path $DeployDir "frontend.build.json") -Force -ErrorAction SilentlyContinue
    Write-Ok "Da xoa log va cau hinh tam."
}

Write-Host ""
Write-Host "  Da tat du an. Link Cloudflare (neu co) khong con hieu luc." -ForegroundColor Cyan
Write-Host ""

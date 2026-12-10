#Requires -Version 5.1
<#
    deploy_local.ps1 - Chay du an o may cuc bo, khong mo ra Internet.

    Cach chay:
        powershell -ExecutionPolicy Bypass -File .\deploy_local.ps1

    Sau khi chay, mo: http://127.0.0.1:8088
    Dung lai: .\stop_deploy.ps1

    Backend, frontend va PostgreSQL chi lang nghe tren 127.0.0.1.
#>
[CmdletBinding()]
param(
    [switch]$Rebuild,
    [switch]$NoBrowser,
    [int]$ProxyPort = 8088,
    [int]$BackendPort = 8080,
    [int]$FrontendPort = 3000
)

. (Join-Path $PSScriptRoot "deploy_common.ps1")

try {
    Invoke-Deployment -Mode "local" -Rebuild:$Rebuild -NoBrowser:$NoBrowser `
        -ProxyPort $ProxyPort -BackendPort $BackendPort -FrontendPort $FrontendPort
}
catch {
    Write-Host ""
    Write-Err $_.Exception.Message
    Write-Info "Dang don dep cac tien trinh da khoi dong..."
    Stop-Deployment -Quiet
    Write-Info "Xem log chi tiet trong thu muc .deploy\logs"
    exit 1
}

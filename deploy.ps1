#Requires -Version 5.1
<#
    deploy.ps1 - Trien khai du an len Internet bang Cloudflare Quick Tunnel.

    Cach chay:
        powershell -ExecutionPolicy Bypass -File .\deploy.ps1

    Tuy chon:
        -Rebuild     : build lai ca backend va frontend
        -NoBrowser   : khong tu mo trinh duyet
        -ProxyPort   : cong cua reverse proxy (mac dinh 8088)
        -BackendPort : cong backend (mac dinh 8080)
        -FrontendPort: cong frontend (mac dinh 3000)

    Script se:
        1. Kiem tra PostgreSQL, tao database neu chua co
        2. Tu tai Caddy và cloudflared neu may chua co
        3. Build backend Quarkus va frontend Next.js (chi khi can)
        4. Chay proxy, mo Cloudflare Tunnel, lay ten mien mien phi
        5. Mo trinh duyet dung ten mien vua duoc cap

    Moi lan chay lai se co mot link trycloudflare.com moi.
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
    Invoke-Deployment -Mode "tunnel" -Rebuild:$Rebuild -NoBrowser:$NoBrowser `
        -ProxyPort $ProxyPort -BackendPort $BackendPort -FrontendPort $FrontendPort
}
catch {
    Write-Host ""
    Write-Err $_.Exception.Message
    Write-Info "Dang don dep cac tien trinh da khoi dong..."
    Stop-Deployment -Quiet
    Write-Info "Xem log chi tiet trong thu muc .deploy\logs"
    Write-Info "Dung script .\stop_deploy.ps1 de don dep cac tien trinh con lai."
    exit 1
}

# ============================================================================
#  deploy_common.ps1 - Ham dung chung cho bo script deploy du an mang xa hoi
#  Duoc goi tu: deploy.ps1, deploy_local.ps1, stop_deploy.ps1
# ============================================================================

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$script:Root      = $PSScriptRoot
$script:ClientDir = Join-Path $Root "client"
$script:ServerDir = Join-Path $Root "server\server"
$script:DeployDir = Join-Path $Root ".deploy"
$script:LogDir    = Join-Path $DeployDir "logs"
$script:BinDir    = Join-Path $DeployDir "bin"
$script:StatePath = Join-Path $DeployDir "state.json"

# ---------------------------------------------------------------- hien thi --
function Write-Step {
    param([string]$Message)
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Info {
    param([string]$Message)
    Write-Host "    $Message" -ForegroundColor Gray
}

function Write-Ok {
    param([string]$Message)
    Write-Host "    [OK] $Message" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Message)
    Write-Host "    [!] $Message" -ForegroundColor Yellow
}

function Write-Err {
    param([string]$Message)
    Write-Host "    [X] $Message" -ForegroundColor Red
}

function Write-Banner {
    Write-Host ""
    Write-Host "  ==========================================================" -ForegroundColor DarkCyan
    Write-Host "   SOCIAL NETWORKING - TRIEN KHAI TU DONG" -ForegroundColor White
    Write-Host "   Next.js + Quarkus + PostgreSQL + Cloudflare Tunnel" -ForegroundColor DarkGray
    Write-Host "  ==========================================================" -ForegroundColor DarkCyan
}

# ------------------------------------------------------------------ config --
function Read-DotEnv {
    param([string]$Path)

    $result = @{}
    if (-not (Test-Path -LiteralPath $Path)) { return $result }

    foreach ($line in Get-Content -LiteralPath $Path -Encoding UTF8) {
        $text = $line.Trim()
        if (-not $text -or $text.StartsWith("#")) { continue }

        $index = $text.IndexOf("=")
        if ($index -lt 1) { continue }

        $key = $text.Substring(0, $index).Trim()
        $value = $text.Substring($index + 1).Trim()

        if ($value.Length -ge 2) {
            $first = $value.Substring(0, 1)
            $last = $value.Substring($value.Length - 1, 1)
            if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
                $value = $value.Substring(1, $value.Length - 2)
            }
        }

        if ($key) { $result[$key] = $value }
    }

    return $result
}

function Get-DeployConfig {
    $config = @{
        DB_URL = "jdbc:postgresql://localhost:5432/social_network?TimeZone=UTC"
        DB_USER = "postgres"
        DB_PASS = "07122005"
        APP_UPLOAD_DIR = "D:/SOCIAL_NETWORK_DATA/uploads"
    }

    # Mac dinh lay tu cau hinh san co cua du an (server/.env, client/.env)
    $serverEnv = Read-DotEnv (Join-Path $ServerDir ".env")
    foreach ($key in @("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "CLOUDINARY_URL",
                       "MAIL_USERNAME", "MAIL_PASSWORD", "APP_ADMIN_EMAILS", "APP_UPLOAD_DIR",
                       "DEEPSEEK_API_KEY", "DEEPSEEK_API_URL", "DEEPSEEK_MODEL")) {
        if ($serverEnv.ContainsKey($key) -and $serverEnv[$key]) { $config[$key] = $serverEnv[$key] }
    }

    $clientEnv = Read-DotEnv (Join-Path $ClientDir ".env")
    if ($clientEnv.ContainsKey("NEXT_PUBLIC_GOOGLE_CLIENT_ID") -and $clientEnv["NEXT_PUBLIC_GOOGLE_CLIENT_ID"]) {
        if (-not $config.ContainsKey("GOOGLE_CLIENT_ID") -or -not $config["GOOGLE_CLIENT_ID"]) {
            $config["GOOGLE_CLIENT_ID"] = $clientEnv["NEXT_PUBLIC_GOOGLE_CLIENT_ID"]
        }
    }
    $config["TURN_URL"]        = $clientEnv["NEXT_PUBLIC_TURN_URL"]
    $config["TURN_USERNAME"]   = $clientEnv["NEXT_PUBLIC_TURN_USERNAME"]
    $config["TURN_CREDENTIAL"] = $clientEnv["NEXT_PUBLIC_TURN_CREDENTIAL"]

    # .env.deploy o thu muc goc se ghi de tat ca
    $override = Read-DotEnv (Join-Path $Root ".env.deploy")
    foreach ($key in $override.Keys) {
        if ($key -eq "NEXT_PUBLIC_TURN_URL")        { $config["TURN_URL"] = $override[$key]; continue }
        if ($key -eq "NEXT_PUBLIC_TURN_USERNAME")   { $config["TURN_USERNAME"] = $override[$key]; continue }
        if ($key -eq "NEXT_PUBLIC_TURN_CREDENTIAL") { $config["TURN_CREDENTIAL"] = $override[$key]; continue }
        if ($key -eq "NEXT_PUBLIC_GOOGLE_CLIENT_ID") { $config["GOOGLE_CLIENT_ID"] = $override[$key]; continue }
        $config[$key] = $override[$key]
    }

    return $config
}

# ------------------------------------------------------------------- ports --
function Test-PortFree {
    param([int]$Port)
    try {
        $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
        $listener.Start()
        $listener.Stop()
        return $true
    } catch {
        return $false
    }
}

function Get-FreePort {
    param([int]$Start, [int]$TryCount = 40)

    for ($port = $Start; $port -lt ($Start + $TryCount); $port++) {
        if (Test-PortFree -Port $port) { return $port }
    }
    throw "Khong tim duoc cong trong tu $Start den $($Start + $TryCount)."
}

function Wait-TcpPort {
    param([int]$Port, [int]$TimeoutSec = 120)

    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        $client = New-Object System.Net.Sockets.TcpClient
        try {
            $client.Connect("127.0.0.1", $Port)
            $client.Close()
            return $true
        } catch {
            try { $client.Dispose() } catch { }
        }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

function Wait-Http {
    param(
        [string]$Url,
        [int[]]$Accept = @(200),
        [int]$TimeoutSec = 120
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
            if ($Accept -contains [int]$response.StatusCode) { return $true }
        } catch {
            $webResponse = $_.Exception.Response
            if ($webResponse) {
                try {
                    if ($Accept -contains [int]$webResponse.StatusCode) { return $true }
                } catch { }
            }
        }
        Start-Sleep -Seconds 1
    }
    return $false
}

# -------------------------------------------------------------------- tools --
function Write-TextFileNoBom {
    param([string]$Path, [string]$Content)
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $encoding)
}

function Get-RemoteFile {
    param([string]$Url, [string]$Destination)

    Write-Info "Dang tai: $Url"
    Invoke-WebRequest -Uri $Url -OutFile $Destination -UseBasicParsing
}

function Ensure-Caddy {
    $exe = Join-Path $BinDir "caddy.exe"
    if (Test-Path -LiteralPath $exe) { return $exe }

    Write-Info "Chua co Caddy, dang tai ban Windows..."
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

    $release = Invoke-RestMethod -Uri "https://api.github.com/repos/caddyserver/caddy/releases/latest" `
        -Headers @{ "User-Agent" = "social-network-deploy" }
    $asset = $release.assets | Where-Object { $_.name -match "windows_amd64\.zip$" } | Select-Object -First 1
    if (-not $asset) { throw "Khong tim thay goi Caddy cho Windows tren GitHub." }

    $zip = Join-Path $env:TEMP "caddy-windows-amd64.zip"
    Get-RemoteFile -Url $asset.browser_download_url -Destination $zip
    Expand-Archive -LiteralPath $zip -DestinationPath $BinDir -Force
    Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue

    if (-not (Test-Path -LiteralPath $exe)) { throw "Giai nen Caddy that bai." }
    Write-Ok "Da cai Caddy."
    return $exe
}

function Ensure-Cloudflared {
    $exe = Join-Path $BinDir "cloudflared.exe"
    if (Test-Path -LiteralPath $exe) { return $exe }

    Write-Info "Chua co cloudflared, dang tai ban Windows..."
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

    $url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    Get-RemoteFile -Url $url -Destination $exe

    if (-not (Test-Path -LiteralPath $exe)) { throw "Tai cloudflared that bai." }
    Write-Ok "Da cai cloudflared."
    return $exe
}

# ---------------------------------------------------------------- postgres --
function Get-PsqlPath {
    $command = Get-Command psql -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }

    $roots = @("$env:ProgramFiles\PostgreSQL", "${env:ProgramFiles(x86)}\PostgreSQL")
    foreach ($rootDir in $roots) {
        if (-not (Test-Path -LiteralPath $rootDir)) { continue }
        $versions = Get-ChildItem -LiteralPath $rootDir -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending
        foreach ($version in $versions) {
            $candidate = Join-Path $version.FullName "bin\psql.exe"
            if (Test-Path -LiteralPath $candidate) { return $candidate }
        }
    }
    return $null
}

function Ensure-Postgres {
    param([hashtable]$Config)

    $service = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($service) {
        if ($service.Status -ne "Running") {
            Write-Info "Khoi dong dich vu $($service.Name)..."
            try {
                Start-Service -Name $service.Name
                Write-Ok "Da khoi dong $($service.Name)."
            } catch {
                Write-Warn "Khong tu khoi dong duoc $($service.Name). Hay bat bang tay trong Services."
            }
        } else {
            Write-Ok "PostgreSQL dang chay ($($service.Name))."
        }
    }

    $psql = Get-PsqlPath
    if (-not $psql) {
        Write-Warn "Khong tim thay psql.exe, bo qua buoc kiem tra database."
        return
    }

    if ($Config["DB_URL"] -notmatch "localhost|127\.0\.0\.1") {
        Write-Info "DB_URL khong tro ve may nay, bo qua tao database."
        return
    }

    $dbName = "social_network"
    if ($Config["DB_URL"] -match "/([A-Za-z0-9_]+)(\?|$)") { $dbName = $matches[1] }

    $env:PGPASSWORD = $Config["DB_PASS"]
    $exists = & $psql -U $Config["DB_USER"] -h 127.0.0.1 -p 5432 -tAc "SELECT 1 FROM pg_database WHERE datname='$dbName'" 2>$null

    if ($LASTEXITCODE -ne 0) {
        Write-Warn "Khong ket noi duoc PostgreSQL bang tai khoan '$($Config['DB_USER'])'. Kiem tra lai DB_USER/DB_PASS trong .env.deploy."
        return
    }

    if (-not ($exists -match "1")) {
        & $psql -U $Config["DB_USER"] -h 127.0.0.1 -p 5432 -c "CREATE DATABASE `"$dbName`"" | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Khong tao duoc database $dbName." }
        Write-Ok "Da tao database $dbName."
    } else {
        Write-Ok "Database $dbName da co san."
    }
}

# -------------------------------------------------------------------- build --
function Build-Backend {
    param([switch]$Force)

    $jar = Join-Path $ServerDir "target\quarkus-app\quarkus-run.jar"

    if (-not $Force -and (Test-Path -LiteralPath $jar)) {
        $jarTime = (Get-Item -LiteralPath $jar).LastWriteTime
        $pomTime = (Get-Item -LiteralPath (Join-Path $ServerDir "pom.xml")).LastWriteTime
        $changed = $pomTime -gt $jarTime
        if (-not $changed) {
            $newer = Get-ChildItem -LiteralPath (Join-Path $ServerDir "src") -Recurse -File -ErrorAction SilentlyContinue |
                Where-Object { $_.LastWriteTime -gt $jarTime } | Select-Object -First 1
            if ($newer) { $changed = $true }
        }

        if (-not $changed) {
            Write-Ok "Backend da build san, bo qua."
            return $jar
        }
    }

    Write-Info "Build backend (Quarkus). Lan dau co the mat vai phut..."
    Push-Location -LiteralPath $ServerDir
    try {
        & (Join-Path $ServerDir "mvnw.cmd") -B -DskipTests package | ForEach-Object { Write-Host $_ }
        if ($LASTEXITCODE -ne 0) { throw "Build backend that bai (exit code $LASTEXITCODE)." }
    } finally {
        Pop-Location
    }

    if (-not (Test-Path -LiteralPath $jar)) { throw "Khong thay $jar sau khi build." }
    Write-Ok "Build backend xong."
    return $jar
}

function Build-Frontend {
    param([hashtable]$Config, [switch]$Force)

    $buildId = Join-Path $ClientDir ".next\BUILD_ID"
    $marker = Join-Path $DeployDir "frontend.build.json"

    $signature = (@(
        "/api/v1",
        "/ws",
        $Config["GOOGLE_CLIENT_ID"],
        $Config["TURN_URL"],
        $Config["TURN_USERNAME"],
        $Config["TURN_CREDENTIAL"]
    ) -join "|")

    $needsBuild = $Force -or (-not (Test-Path -LiteralPath $buildId)) -or (-not (Test-Path -LiteralPath $marker))

    if (-not $needsBuild) {
        $old = (Get-Content -LiteralPath $marker -Raw).Trim()
        if ($old -ne $signature) { $needsBuild = $true }
    }

    if (-not $needsBuild) {
        # Build lai khi ma nguoi hoac cau hinh frontend moi hon ban build cu
        $buildTime = (Get-Item -LiteralPath $buildId).LastWriteTime
        $watched = @(
            (Join-Path $ClientDir "src"),
            (Join-Path $ClientDir "public"),
            (Join-Path $ClientDir "package.json"),
            (Join-Path $ClientDir "next.config.ts"),
            (Join-Path $ClientDir "tsconfig.json")
        )
        foreach ($path in $watched) {
            if (-not (Test-Path -LiteralPath $path)) { continue }
            $item = Get-Item -LiteralPath $path
            if ($item.PSIsContainer) {
                $newer = Get-ChildItem -LiteralPath $path -Recurse -File -ErrorAction SilentlyContinue |
                    Where-Object { $_.LastWriteTime -gt $buildTime } | Select-Object -First 1
                if ($newer) { $needsBuild = $true; break }
            }
            elseif ($item.LastWriteTime -gt $buildTime) { $needsBuild = $true; break }
        }
    }

    if (-not $needsBuild) {
        Write-Ok "Frontend da build san, bo qua."
        return
    }

    $envFile = Join-Path $ClientDir ".env.production.local"
    $lines = @(
        "# File do deploy.ps1 tao tu dong - dung sua tay.",
        "NEXT_PUBLIC_API_URL=/api/v1",
        "NEXT_PUBLIC_WS_URL=/ws",
        "NEXT_PUBLIC_GOOGLE_CLIENT_ID=$($Config["GOOGLE_CLIENT_ID"])",
        "NEXT_PUBLIC_TURN_URL=$($Config["TURN_URL"])",
        "NEXT_PUBLIC_TURN_USERNAME=$($Config["TURN_USERNAME"])",
        "NEXT_PUBLIC_TURN_CREDENTIAL=$($Config["TURN_CREDENTIAL"])"
    )
    Write-TextFileNoBom -Path $envFile -Content ($lines -join "`r`n")
    $env:NEXT_PUBLIC_API_URL = "/api/v1"
    $env:NEXT_PUBLIC_WS_URL = "/ws"
    $env:NEXT_PUBLIC_GOOGLE_CLIENT_ID = $Config["GOOGLE_CLIENT_ID"]
    $env:NEXT_PUBLIC_TURN_URL = $Config["TURN_URL"]
    $env:NEXT_PUBLIC_TURN_USERNAME = $Config["TURN_USERNAME"]
    $env:NEXT_PUBLIC_TURN_CREDENTIAL = $Config["TURN_CREDENTIAL"]

    Push-Location -LiteralPath $ClientDir
    try {
        if (-not (Test-Path -LiteralPath (Join-Path $ClientDir "node_modules\next"))) {
            Write-Info "Chua co node_modules, dang chay npm ci..."
            & npm.cmd ci
            if ($LASTEXITCODE -ne 0) { throw "npm ci that bai (exit code $LASTEXITCODE)." }
        }

        Write-Info "Build frontend (Next.js). Co the mat 1-3 phut..."
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "Build frontend that bai (exit code $LASTEXITCODE)." }
    } finally {
        Pop-Location
    }

    New-Item -ItemType Directory -Force -Path $DeployDir | Out-Null
    Set-Content -LiteralPath $marker -Value $signature -Encoding UTF8
    Write-Ok "Build frontend xong."
}

# ------------------------------------------------------------------ process --
function Start-ManagedProcess {
    param(
        [string]$Name,
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$WorkingDirectory = $Root
    )

    New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

    $stdout = Join-Path $LogDir "$Name.out.log"
    $stderr = Join-Path $LogDir "$Name.err.log"
    Remove-Item -LiteralPath $stdout, $stderr -Force -ErrorAction SilentlyContinue

    $process = Start-Process -FilePath $FilePath -ArgumentList $Arguments `
        -WorkingDirectory $WorkingDirectory `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr `
        -WindowStyle Hidden -PassThru

    Write-Ok "$Name dang chay (PID $($process.Id))."
    return $process
}

function Show-LogTail {
    param([string]$Name, [int]$Lines = 25)

    foreach ($suffix in @("out", "err")) {
        $file = Join-Path $LogDir "$Name.$suffix.log"
        if (-not (Test-Path -LiteralPath $file)) { continue }
        $tail = Get-Content -LiteralPath $file -Tail $Lines -ErrorAction SilentlyContinue
        if (-not $tail) { continue }
        Write-Host "--- $file ---" -ForegroundColor DarkGray
        foreach ($line in $tail) { Write-Host "    $line" -ForegroundColor DarkGray }
    }
}

function Save-State {
    param([hashtable]$State)

    New-Item -ItemType Directory -Force -Path $DeployDir | Out-Null
    $State | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $StatePath -Encoding UTF8
}

function Read-State {
    if (-not (Test-Path -LiteralPath $StatePath)) { return $null }
    try { return (Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json) } catch { return $null }
}

function Stop-ProcessTree {
    param([int]$ProcessId)

    if (-not (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)) { return $true }

    taskkill /PID $ProcessId /T /F 2>&1 | Out-Null

    for ($i = 0; $i -lt 15; $i++) {
        if (-not (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)) { return $true }
        Start-Sleep -Milliseconds 200
    }
    return $false
}

function Stop-Deployment {
    param([switch]$Quiet)

    $stopped = New-Object System.Collections.Generic.List[string]
    $failed = New-Object System.Collections.Generic.List[string]
    $state = Read-State

    if ($state -and $state.pids) {
        foreach ($entry in $state.pids.PSObject.Properties) {
            $processId = 0
            [void][int]::TryParse([string]$entry.Value, [ref]$processId)
            if ($processId -le 0) { continue }

            if (Get-Process -Id $processId -ErrorAction SilentlyContinue) {
                if (Stop-ProcessTree -ProcessId $processId) { $stopped.Add($entry.Name) }
                else { $failed.Add($entry.Name) }
            }
        }
    }

    # Don cac tien trinh cua lan chay truoc con sot lai
    Get-Process -Name "cloudflared", "caddy" -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.StartsWith($DeployDir, [StringComparison]::OrdinalIgnoreCase) } |
        ForEach-Object {
            try {
                Stop-Process -Id $_.Id -Force -ErrorAction Stop
                $stopped.Add($_.ProcessName)
            } catch {
                $failed.Add($_.ProcessName)
            }
        }

    $ourProcesses = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        $_.CommandLine -and $_.CommandLine.IndexOf($Root, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and (
            ($_.Name -eq "node.exe" -and $_.CommandLine -match "next[\\/]+dist[\\/]+bin[\\/]+next" -and $_.CommandLine -match "\bstart\b") -or
            ($_.Name -eq "java.exe" -and $_.CommandLine -match "quarkus-run\.jar")
        )
    }

    foreach ($process in $ourProcesses) {
        if (-not (Get-Process -Id $process.ProcessId -ErrorAction SilentlyContinue)) { continue }
        if (Stop-ProcessTree -ProcessId $process.ProcessId) { $stopped.Add($process.Name) }
        else { $failed.Add($process.Name) }
    }

    Remove-Item -LiteralPath $StatePath -Force -ErrorAction SilentlyContinue

    if (-not $Quiet) {
        $unique = $stopped | Select-Object -Unique
        if ($unique) {
            Write-Ok ("Da dung: " + ($unique -join ", "))
        } else {
            Write-Info "Khong co tien trinh nao cua du an dang chay."
        }

        if ($failed.Count -gt 0) {
            Write-Warn "Khong tat duoc: $($failed | Select-Object -Unique) (chay quyen cao hon)."
            Write-Warn "Chuot phai stop_deploy.bat -> Run as administrator de tat."
        }
    }
}

# ------------------------------------------------------------------- caddy ---
function Write-Caddyfile {
    param(
        [int]$ProxyPort,
        [int]$BackendPort,
        [int]$FrontendPort,
        [string]$UploadDir = "D:/SOCIAL_NETWORK_DATA/uploads"
    )

    $uploadRoot = ($UploadDir -replace '\\', '/').TrimEnd('/')
    $path = Join-Path $DeployDir "Caddyfile"
    $content = @"
{
    admin off
    auto_https off
}

:$ProxyPort {
    bind 127.0.0.1
    handle_path /uploads/* {
        root * "$uploadRoot"
        file_server
        header Cache-Control "public, max-age=31536000, immutable"
        header X-Content-Type-Options "nosniff"
    }
    handle /api/* {
        reverse_proxy 127.0.0.1:$BackendPort
    }
    handle /ws* {
        reverse_proxy 127.0.0.1:$BackendPort
    }
    handle {
        reverse_proxy 127.0.0.1:$FrontendPort
    }
}
"@
    # Dung ":PORT" (khong kem host) de Caddy nhan moi ten mien,
    # bat buoc khi request di qua Cloudflare Tunnel.
    Write-TextFileNoBom -Path $path -Content $content
    return $path
}

# ------------------------------------------------------------------ tunnel --
function Wait-TunnelUrl {
    param(
        [string]$Name = "tunnel",
        [string]$Pattern,
        [string]$FailPattern,
        [int]$TimeoutSec = 90
    )

    $files = @(
        (Join-Path $LogDir "$Name.err.log"),
        (Join-Path $LogDir "$Name.out.log")
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $ticks = 0
    while ((Get-Date) -lt $deadline) {
        $text = ""
        foreach ($file in $files) {
            if (Test-Path -LiteralPath $file) {
                $text += Get-Content -LiteralPath $file -Raw -ErrorAction SilentlyContinue
            }
        }

        if ($Pattern) {
            $match = [regex]::Match($text, $Pattern)
            if ($match.Success) { return $match.Value }
        }

        if ($FailPattern -and [regex]::IsMatch($text, $FailPattern)) { return $null }

        $ticks++
        if (($ticks % 5) -eq 0) { Write-Host "." -NoNewline -ForegroundColor DarkGray }
        Start-Sleep -Milliseconds 800
    }
    return $null
}

function Start-CloudflareTunnel {
    param([int]$ProxyPort)

    $exe = Ensure-Cloudflared
    return Start-ManagedProcess -Name "tunnel" -FilePath $exe `
        -Arguments @("tunnel", "--url", "http://127.0.0.1:$ProxyPort", "--no-autoupdate", "--protocol", "http2")
}

function Wait-DnsName {
    param([string]$HostName, [int]$TimeoutSec = 45)

    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $round = 0
    while ((Get-Date) -lt $deadline) {
        try {
            $addresses = [System.Net.Dns]::GetHostAddresses($HostName)
            if ($addresses -and $addresses.Count -gt 0) { return $true }
        } catch { }

        $round++
        if (($round % 8) -eq 0) { & ipconfig.exe /flushdns 2>&1 | Out-Null }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Open-PublicTunnel {
    param([int]$ProxyPort, [hashtable]$Config)

    # 1) Named tunnel: co token + ten mien rieng thi link co dinh, khong bi gioi han
    if ($Config["CLOUDFLARE_TUNNEL_TOKEN"]) {
        if (-not $Config["PUBLIC_URL"]) {
            throw "Da co CLOUDFLARE_TUNNEL_TOKEN nhung thieu PUBLIC_URL trong .env.deploy."
        }

        $exe = Ensure-Cloudflared
        $process = Start-ManagedProcess -Name "tunnel" -FilePath $exe `
            -Arguments @("tunnel", "--no-autoupdate", "run", "--token", $Config["CLOUDFLARE_TUNNEL_TOKEN"])

        Write-Info "Kiem tra $($Config['PUBLIC_URL'])..."
        if (-not (Wait-Http -Url $Config["PUBLIC_URL"] -Accept @(200, 307, 308) -TimeoutSec 90)) {
            Show-LogTail -Name "tunnel" -Lines 15
            throw "Named tunnel khong phan hoi. Kiem tra PUBLIC_URL va cau hinh trong Cloudflare."
        }

        return @{ Process = $process; Url = $Config["PUBLIC_URL"]; Provider = "Cloudflare named tunnel" }
    }

    # 2) Quick tunnel: Cloudflare hay tra 429 khi tao qua nhieu, nen thu lai nhieu lan
    $maxAttempts = 5
    $pattern = "https://[a-z0-9-]+\.trycloudflare\.com"
    $failPattern = "provisioning failed|status 429|failed to request quick tunnel"

    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        $process = Start-CloudflareTunnel -ProxyPort $ProxyPort

        Write-Info "Cho Cloudflare cap ten mien (lan $attempt/$maxAttempts)"
        Write-Host "    " -NoNewline

        $url = Wait-TunnelUrl -Name "tunnel" -Pattern $pattern -FailPattern $failPattern -TimeoutSec 60
        Write-Host ""

            if ($url) {
            Write-Info "Da co: $url"
            Write-Info "Cho Cloudflare on dinh ket noi..."
            Start-Sleep -Seconds 3
            return @{ Process = $process; Url = $url; Provider = "Cloudflare quick tunnel" }
        }
        else {
            Write-Warn "Cloudflare chua cap duoc ten mien (dang gioi han tam thoi)."
        }

        try { taskkill /PID $process.Id /T /F 2>&1 | Out-Null } catch { }

        if ($attempt -lt $maxAttempts) {
            Write-Info "Cho 25 giay roi thu lai..."
            Start-Sleep -Seconds 25
        }
    }

    Show-LogTail -Name "tunnel" -Lines 15
    throw "Cloudflare khong cap duoc ten mien sau $maxAttempts lan thu. Doi vai phut roi chay lai."
}

# ------------------------------------------------------------------ deploy ---
function Invoke-Deployment {
    param(
        [ValidateSet("tunnel", "local")][string]$Mode = "tunnel",
        [switch]$Rebuild,
        [switch]$NoBrowser,
        [int]$ProxyPort = 8088,
        [int]$BackendPort = 8080,
        [int]$FrontendPort = 3000
    )

    New-Item -ItemType Directory -Force -Path $DeployDir, $LogDir, $BinDir | Out-Null

    Write-Banner
    Stop-Deployment -Quiet

    Write-Step "Buoc 1/7: Kiem tra cau hinh va cong"
    $config = Get-DeployConfig

    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Khong tim thay Node.js. Hay cai Node 20 tro len." }
    if (-not (Get-Command java -ErrorAction SilentlyContinue)) { throw "Khong tim thay Java. Hay cai JDK 17 tro len." }

    $ProxyPort = Get-FreePort -Start $ProxyPort
    $BackendPort = Get-FreePort -Start $BackendPort
    $FrontendPort = Get-FreePort -Start $FrontendPort
    Write-Ok "Cong: proxy=$ProxyPort, backend=$BackendPort, frontend=$FrontendPort"

    Write-Step "Buoc 2/7: Kiem tra PostgreSQL"
    Ensure-Postgres -Config $config

    Write-Step "Buoc 3/7: Kiem tra cong cu (Caddy, cloudflared)"
    $caddy = Ensure-Caddy
    $cloudflared = $null
    if ($Mode -eq "tunnel") { $cloudflared = Ensure-Cloudflared }

    Write-Step "Buoc 4/7: Build backend va frontend"
    $backendJar = Build-Backend -Force:$Rebuild
    Build-Frontend -Config $config -Force:$Rebuild

    Write-Step "Buoc 5/7: Khoi dong reverse proxy va tunnel"
    $caddyfile = Write-Caddyfile -ProxyPort $ProxyPort -BackendPort $BackendPort -FrontendPort $FrontendPort -UploadDir $config["APP_UPLOAD_DIR"]
    $proxy = Start-ManagedProcess -Name "proxy" -FilePath $caddy `
        -Arguments @("run", "--config", "`"$caddyfile`"", "--adapter", "caddyfile")

    if (-not (Wait-TcpPort -Port $ProxyPort -TimeoutSec 60)) {
        throw "Reverse proxy khong khoi dong duoc tren cong $ProxyPort."
    }

    $publicUrl = "http://127.0.0.1:$ProxyPort"
    $tunnel = $null

    if ($Mode -eq "tunnel") {
        $result = Open-PublicTunnel -ProxyPort $ProxyPort -Config $config
        $tunnel = $result.Process
        $publicUrl = $result.Url
        Write-Ok "Ten mien ($($result.Provider)): $publicUrl"
    }
    else {
        Write-Ok "Che do local: $publicUrl"
    }

    Write-Step "Buoc 6/7: Khoi dong backend va frontend"

    # Bien moi truong cho backend (Quarkus doc luc khoi dong)
    $env:PORT = "$BackendPort"
    $env:QUARKUS_HTTP_HOST = "127.0.0.1"
    $env:DB_URL = $config["DB_URL"]
    $env:DB_USER = $config["DB_USER"]
    $env:DB_PASS = $config["DB_PASS"]
    $env:CORS_ORIGINS = $publicUrl
    $env:CLIENT_URL = $publicUrl
    $env:APP_COOKIE_SECURE = $(if ($Mode -eq "tunnel") { "true" } else { "false" })

    foreach ($key in @("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "MAIL_USERNAME",
                       "MAIL_PASSWORD", "CLOUDINARY_URL", "APP_ADMIN_EMAILS", "DEFAULT_AVATAR_URL",
                       "APP_UPLOAD_DIR", "DEEPSEEK_API_KEY", "DEEPSEEK_API_URL", "DEEPSEEK_MODEL")) {
        if ($config[$key]) { Set-Item -Path "env:$key" -Value $config[$key] }
    }

    $backend = Start-ManagedProcess -Name "backend" -FilePath "java" `
        -Arguments @("-Xms64m", "-Xmx640m", "-Dfile.encoding=UTF-8", "-jar", "`"$backendJar`"") `
        -WorkingDirectory $ServerDir

    if (-not (Wait-TcpPort -Port $BackendPort -TimeoutSec 150)) {
        Show-LogTail -Name "backend"
        throw "Backend khong khoi dong duoc tren cong $BackendPort."
    }

    if (-not (Wait-Http -Url "http://127.0.0.1:$BackendPort/api/v1/posts" -Accept @(200, 401, 403) -TimeoutSec 90)) {
        Show-LogTail -Name "backend"
        throw "Backend co mo cong nhung API chua phan hoi."
    }
    Write-Ok "Backend san sang."

    $env:NODE_ENV = "production"
    $env:API_INTERNAL_URL = "http://127.0.0.1:$BackendPort/api/v1"

    $nextBin = Join-Path $ClientDir "node_modules\next\dist\bin\next"
    $frontend = Start-ManagedProcess -Name "frontend" -FilePath "node" `
        -Arguments @("`"$nextBin`"", "start", "-H", "127.0.0.1", "-p", "$FrontendPort") `
        -WorkingDirectory $ClientDir

    if (-not (Wait-TcpPort -Port $FrontendPort -TimeoutSec 120)) {
        Show-LogTail -Name "frontend"
        throw "Frontend khong khoi dong duoc tren cong $FrontendPort."
    }
    Write-Ok "Frontend san sang."

    Write-Step "Buoc 7/7: Kiem tra toan he thong"
    if (-not (Wait-Http -Url "http://127.0.0.1:$ProxyPort/auth" -Accept @(200) -TimeoutSec 90)) {
        Show-LogTail -Name "frontend"
        throw "Trang dang nhap khong tai duoc qua reverse proxy."
    }
    Write-Ok "Trang dang nhap: OK"

    $publicReady = Wait-Http -Url $publicUrl -Accept @(200, 307, 308) -TimeoutSec 120
    if ($publicReady) {
        Write-Ok "Dia chi cong khai: OK"
    } else {
        Write-Warn "Dia chi cong khai chua phan hoi ngay. DNS co the can 1-2 phut de cap nhat."
        Write-Warn "Neu trinh duyet bao loi, doi 1-2 phut roi tai lai trang."
    }

    $pids = @{
        proxy = $proxy.Id
        backend = $backend.Id
        frontend = $frontend.Id
    }
    if ($tunnel) { $pids["tunnel"] = $tunnel.Id }

    Save-State -State @{
        mode = $Mode
        url = $publicUrl
        startedAt = (Get-Date).ToString("s")
        ports = @{ proxy = $ProxyPort; backend = $BackendPort; frontend = $FrontendPort }
        pids = $pids
    }

    Write-Host ""
    Write-Host "  ==========================================================" -ForegroundColor Green
    Write-Host "   DEPLOY THANH CONG" -ForegroundColor Green
    Write-Host ""
    Write-Host "   Link truy cap : " -NoNewline
    Write-Host $publicUrl -ForegroundColor Yellow
    if ($Mode -eq "tunnel") {
        Write-Host "   Link local    : http://127.0.0.1:$ProxyPort" -ForegroundColor DarkGray
        Write-Host ""
        Write-Host "   Luu y: link cong khai se DOI moi lan chay lai (tru khi dung named tunnel)." -ForegroundColor DarkGray
        Write-Host "   Dang nhap Google can them ten mien nay vao Google Console." -ForegroundColor DarkGray
    }
    Write-Host ""
    Write-Host "   Log           : .deploy\logs" -ForegroundColor DarkGray
    Write-Host "   Dung tat ca   : .\stop_deploy.ps1" -ForegroundColor DarkGray
    Write-Host "  ==========================================================" -ForegroundColor Green
    Write-Host ""

    if (-not $NoBrowser) {
        try { Start-Process $publicUrl | Out-Null } catch { }
    }
}

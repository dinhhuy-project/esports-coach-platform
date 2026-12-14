[CmdletBinding()]
param(
    [ValidateSet('auto', 'http2', 'quic')]
    [string]$Protocol = 'auto',
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$projectRoot = Split-Path -Parent $PSScriptRoot
$toolsDirectory = Join-Path $projectRoot 'backups/tools'
$tunnelExecutable = Join-Path $toolsDirectory 'cloudflared-2026.12.0.exe'
$expectedHash = 'd0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba'

try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:4180/api/v1/health' -TimeoutSec 10
    if ($health.status -ne 'ready') { throw 'Release is not ready.' }
} catch {
    throw 'Local release app or database is not ready at port 4180. Run npm run release:up from the project folder first.'
}

if ($CheckOnly -and !(Test-Path -LiteralPath $tunnelExecutable -PathType Leaf)) {
    throw 'Cloudflared is not cached. Check-only mode does not download or start a tunnel.'
}

New-Item -ItemType Directory -Path $toolsDirectory -Force | Out-Null
if (!(Test-Path -LiteralPath $tunnelExecutable)) {
    Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-windows-amd64.exe' -OutFile $tunnelExecutable
}
if ((Get-FileHash -LiteralPath $tunnelExecutable -Algorithm SHA256).Hash -ne $expectedHash) {
    throw 'Cloudflared SHA-256 mismatch. Do not run this binary.'
}

if ($CheckOnly) {
    Write-Host 'Checks passed: release ready at http://127.0.0.1:4180/coach; cached cloudflared SHA-256 verified.'
    Write-Host 'No tunnel started and nothing published.'
    return
}

Write-Host 'Starting temporary public HTTPS access. Keep this window open; Ctrl+C stops the tunnel.'
Write-Host "Local release: http://127.0.0.1:4180/coach | Protocol: $Protocol"
Write-Host 'If UDP/QUIC fails, run this script with -Protocol http2.'
Write-Host 'Open the https://*.trycloudflare.com URL printed below, then append /coach.'
$quickTunnelLimited = $false
$previousErrorPreference = $ErrorActionPreference
try {
    # PowerShell 5.1 wraps native stderr in ErrorRecord when redirected.
    # Preserve live logs without turning ordinary cloudflared info lines into terminating errors.
    $ErrorActionPreference = 'Continue'
    & $tunnelExecutable tunnel --no-autoupdate --protocol $Protocol --url http://127.0.0.1:4180 2>&1 | ForEach-Object {
        $line = $_.ToString()
        Write-Host $line
        if ($line -match 'quick tunnel provisioning failed with status 429\b') {
            $quickTunnelLimited = $true
        }
    }
    $tunnelExitCode = $LASTEXITCODE
} finally {
    $ErrorActionPreference = $previousErrorPreference
}
if ($quickTunnelLimited) {
    throw 'Cloudflare temporarily refused a new Quick Tunnel (HTTP 429 / Tunnelstore). No URL was created. Wait a few minutes, then retry once. Changing -Protocol does not fix this provisioning limit. The local release app is unaffected.'
}
if ($tunnelExitCode -notin @(0, 130, -1073741510, 3221225786)) {
    throw "Cloudflared exited with code $tunnelExitCode. Check the log above; no automatic retry was attempted."
}

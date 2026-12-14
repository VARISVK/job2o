# Job2O installer for Windows. Run: right-click > Run with PowerShell, or double-click Install-Job2O.cmd
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host 'Installing Job2O... this takes a few minutes. Keep this window open.' -ForegroundColor Cyan

$python = $null
foreach ($cmd in @('py -3', 'python')) {
    try {
        $v = & cmd /c "$cmd -c `"import sys;print(sys.version_info[0]*100+sys.version_info[1])`"" 2>$null
        if ($LASTEXITCODE -eq 0 -and [int]$v -ge 310) { $python = $cmd; break }
    } catch {}
}
if (-not $python) {
    Write-Host 'Python 3.10 or newer is required. Install it from https://www.python.org/downloads/ (tick "Add python.exe to PATH"), then run this again.' -ForegroundColor Red
    exit 1
}

Write-Host '[1/4] Found Python. Creating a private environment (.venv)...'
if (-not (Test-Path .venv)) { & cmd /c "$python -m venv .venv" }
$venv = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
Write-Host '[2/4] Updating pip...'
& $venv -m pip install --upgrade pip --quiet
Write-Host '[3/4] Installing Job2O packages (1-2 minutes)...'
& $venv -m pip install -r requirements.txt
Write-Host '[4/4] Downloading the browser Job2O uses (about 150 MB)...'
& $venv -m playwright install chromium

Write-Host ''
Write-Host 'Job2O is installed. Start it with Start-Job2O.cmd' -ForegroundColor Green

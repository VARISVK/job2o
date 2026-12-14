# Job2O installer for Windows. Run: right-click > Run with PowerShell, or double-click Install-Job2O.cmd
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host 'Installing Job2O...' -ForegroundColor Cyan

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

if (-not (Test-Path .venv)) { & cmd /c "$python -m venv .venv" }
$venv = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
& $venv -m pip install --upgrade pip --quiet
& $venv -m pip install -r requirements.txt --quiet
& $venv -m playwright install chromium

Write-Host ''
Write-Host 'Job2O is installed. Start it with Start-Job2O.cmd' -ForegroundColor Green

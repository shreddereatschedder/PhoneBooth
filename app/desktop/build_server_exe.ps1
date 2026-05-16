# Build script for server.exe using PyInstaller (Windows PowerShell)
# Usage: Open PowerShell, navigate to this folder, then run:
#   .\build_server_exe.ps1

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Resolve-Path (Join-Path $scriptDir '..\backend')
Push-Location $backendDir

Write-Host "Building server exe from $backendDir"

# Ensure PyInstaller is available
if (-not (Get-Command pyinstaller -ErrorAction SilentlyContinue)) {
    Write-Host "PyInstaller not found. Installing into the active Python environment..."
    python -m pip install --upgrade pyinstaller
}

# Create a single-file executable. You may need to tune hooks for uvicorn/fastapi.
pyinstaller --onefile --name server server.py

Write-Host "If successful, find the built exe in: $backendDir\dist\server.exe"
Pop-Location

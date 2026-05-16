param(
  [int]$BackendPort = 8000
)

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Definition
$pythonPath = Join-Path $repoRoot ".venv\Scripts\python.exe"
$frontendPath = Join-Path $repoRoot "app\frontend"

$backendCmd = "& `"$pythonPath`" -m uvicorn server:app --reload --host 0.0.0.0 --port $BackendPort"
$frontendCmd = "npm start --prefix `"$frontendPath`""

Write-Host "Starting backend in new PowerShell window..."
Start-Process powershell -ArgumentList "-NoExit","-Command",$backendCmd

Write-Host "Starting frontend in new PowerShell window..."
Start-Process powershell -ArgumentList "-NoExit","-Command",$frontendCmd

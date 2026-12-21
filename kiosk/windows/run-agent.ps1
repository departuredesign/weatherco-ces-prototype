# Runs the kiosk agent forever (scheduled task "TWC Kiosk Agent", as SYSTEM, at startup).
# If the agent exits for any reason it is started again 3 seconds later.
$root = Split-Path -Parent $PSScriptRoot
$env:KIOSK_CONFIG = Join-Path $root 'config.json'
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = Join-Path $env:ProgramFiles 'nodejs\node.exe' }
$console = Join-Path $root 'logs\agent-console.log'
while ($true) {
  if ((Test-Path $console) -and (Get-Item $console).Length -gt 10MB) { Move-Item $console "$console.old" -Force }
  & $node (Join-Path $PSScriptRoot 'kiosk-agent.mjs') *>> $console
  Add-Content $console "$(Get-Date -Format s) agent exited with code $LASTEXITCODE, restarting"
  Start-Sleep -Seconds 3
}

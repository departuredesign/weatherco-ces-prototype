# Opens the touchscreen full screen and keeps it open (scheduled task "TWC Kiosk Browser",
# at the kiosk account's sign-in). Chrome is relaunched if it closes, and restarted if the
# page stops sending its heartbeat to the agent (a crash, a white screen, a hung tab).
$root = Split-Path -Parent $PSScriptRoot
$cfg = Get-Content (Join-Path $root 'config.json') -Raw | ConvertFrom-Json
$port = if ($cfg.port) { $cfg.port } else { 8080 }
$url = "http://127.0.0.1:$port/?kiosk"
$log = Join-Path $root 'logs\browser.log'
function Log($m) { try { Add-Content $log "$(Get-Date -Format s) $m" } catch {} }
function SetReg($path, $name, $value) {
  try { if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
        New-ItemProperty -Path $path -Name $name -Value $value -PropertyType DWord -Force | Out-Null } catch {}
}

# Per-user quiet settings for the kiosk account: no toasts, no "finish setting up" nags,
# no touch ripples, no touch keyboard popping up, no three- and four-finger gestures.
SetReg 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications' 'ToastEnabled' 0
SetReg 'HKCU:\Software\Microsoft\Windows\CurrentVersion\UserProfileEngagement' 'ScoobeSystemSettingEnabled' 0
$cdm = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'
foreach ($n in 'SoftLandingEnabled', 'SystemPaneSuggestionsEnabled', 'SubscribedContent-310093Enabled',
  'SubscribedContent-338388Enabled', 'SubscribedContent-338389Enabled', 'SubscribedContent-353698Enabled') { SetReg $cdm $n 0 }
SetReg 'HKCU:\Control Panel\Cursors' 'ContactVisualization' 0
SetReg 'HKCU:\Control Panel\Cursors' 'GestureVisualization' 0
SetReg 'HKCU:\Control Panel\Desktop' 'TouchGestureSetting' 0
SetReg 'HKCU:\Software\Microsoft\TabletTip\1.7' 'EnableDesktopModeAutoInvoke' 0

$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { Log 'Chrome not found'; exit 1 }
$profileDir = Join-Path $root 'chrome-profile'
$chromeArgs = @('--kiosk', $url, "--user-data-dir=$profileDir", '--no-first-run', '--no-default-browser-check',
  '--noerrdialogs', '--disable-session-crashed-bubble', '--disable-infobars', '--disable-pinch',
  '--overscroll-history-navigation=0', '--autoplay-policy=no-user-gesture-required',
  '--disable-features=Translate,TranslateUI,OverscrollHistoryNavigation,TouchpadOverscrollHistoryNavigation',
  '--check-for-update-interval=31536000', '--password-store=basic')

function Get-Status { try { Invoke-RestMethod "http://127.0.0.1:$port/api/status" -TimeoutSec 5 } catch { $null } }

while ($true) {
  while (-not (Get-Status)) { Start-Sleep -Seconds 2 }   # wait for the agent
  Get-Process chrome -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 1
  # A killed Chrome offers to "restore pages" next time. Mark the last exit as clean.
  $pref = Join-Path $profileDir 'Default\Preferences'
  if (Test-Path $pref) {
    try { $t = [IO.File]::ReadAllText($pref) -replace '"exit_type":"Crashed"', '"exit_type":"Normal"' -replace '"exited_cleanly":false', '"exited_cleanly":true'
          [IO.File]::WriteAllText($pref, $t) } catch {}
  }
  Log "starting Chrome on $url"
  $p = Start-Process -FilePath $chrome -ArgumentList $chromeArgs -PassThru
  $started = Get-Date; $silent = 0
  while (-not $p.HasExited) {
    Start-Sleep -Seconds 15
    $s = Get-Status
    if ($s -and -not $s.ok -and ((Get-Date) - $started).TotalSeconds -gt 120) { $silent++ } else { $silent = 0 }
    if ($silent -ge 3) { Log 'page has stopped reporting, restarting Chrome'; break }
  }
  if ($p.HasExited) { Log "Chrome exited ($($p.ExitCode))" }
  Start-Sleep -Seconds 3
}

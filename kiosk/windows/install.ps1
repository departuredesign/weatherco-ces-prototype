#Requires -RunAsAdministrator
<#
  Sets up the booth NUC (Windows 11 Pro) as the TWC CES touchscreen kiosk. Safe to run again.
  Run from an administrator terminal in this folder:

    powershell -ExecutionPolicy Bypass -File .\install.ps1 -HealthcheckUrl https://hc-ping.com/<uuid>

  What it does (docs/kiosk.md has the full runbook):
    1. Installs Node.js LTS, Google Chrome and Tailscale with winget.
    2. Copies the kiosk agent to C:\Kiosk and writes C:\Kiosk\config.json.
    3. Creates the standard 'kiosk' account and signs it in automatically (Sysinternals Autologon).
    4. Scheduled tasks: the agent at startup (as SYSTEM), Chrome at the kiosk's sign-in, a 4 AM reboot.
    5. No sleep, no lock screen, no Windows Update during the show, no edge swipes, tips or error pop-ups.
    6. Chrome policies, Pacific time, and Windows' SSH server open to Tailscale addresses only.
#>
param(
  [string]$KioskUser = 'kiosk',
  [string]$KioskPassword = '',
  [string]$HealthcheckUrl = '',
  [string]$UpdateUrl = 'https://weatherco-ces-prototype.vercel.app',
  [string]$SeedFolder = '',
  [string]$Root = 'C:\Kiosk',
  [int]$Port = 8080,
  [string]$RebootTime = '04:00',
  [switch]$SkipApps
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # PowerShell 5 downloads crawl with the progress bar on
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$kioskSrc = Split-Path -Parent $here
function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Note($m) { Write-Host "   $m" }
function SetReg($path, $name, $value, $type = 'DWord') {
  if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
  New-ItemProperty -Path $path -Name $name -Value $value -PropertyType $type -Force | Out-Null
}
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

# ---------------------------------------------------------------- 1. apps
if (-not $SkipApps) {
  Step 'Installing Node.js LTS, Google Chrome and Tailscale (a few minutes)'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $haveWinget = [bool](Get-Command winget.exe -ErrorAction SilentlyContinue)
  if ($haveWinget) { winget source update --name winget *> $null }

  function Install-Msi($url, $name) {
    $msi = Join-Path $env:TEMP "$name.msi"
    Note "Downloading $name from $url"
    Invoke-WebRequest $url -OutFile $msi -UseBasicParsing
    $p = Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn /norestart" -Wait -PassThru
    if ($p.ExitCode -notin 0, 3010, 1641) { throw "$name installer failed (msiexec exit $($p.ExitCode))" }
  }
  # Each app: is it there already? Else winget (winget source only, no Store), else the vendor's MSI.
  function Install-App($id, $exe, $msiUrl) {
    if ($exe -and (Test-Path $exe)) { Note "$id is already installed"; return }
    if ($haveWinget) {
      winget install --id $id -e --source winget --silent --accept-package-agreements --accept-source-agreements --disable-interactivity
      if ($LASTEXITCODE -eq 0 -or ($exe -and (Test-Path $exe))) { return }
      Note "winget couldn't install $id (exit $LASTEXITCODE). Trying the direct download."
    }
    Install-Msi (& $msiUrl) $id
  }
  Install-App 'OpenJS.NodeJS.LTS' (Join-Path $env:ProgramFiles 'nodejs\node.exe') {
    $lts = (Invoke-RestMethod 'https://nodejs.org/dist/index.json' -UseBasicParsing) | Where-Object { $_.lts } | Select-Object -First 1
    "https://nodejs.org/dist/$($lts.version)/node-$($lts.version)-x64.msi" }
  Install-App 'Google.Chrome' (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe') {
    'https://dl.google.com/chrome/install/googlechromestandaloneenterprise64.msi' }
  Install-App 'Tailscale.Tailscale' (Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe') {
    'https://pkgs.tailscale.com/stable/tailscale-setup-latest-amd64.msi' }
  Refresh-Path
}
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = Join-Path $env:ProgramFiles 'nodejs\node.exe' }
if (-not (Test-Path $node)) { throw "Node.js not found at $node" }
Note "Node $(& $node --version)"

# ---------------------------------------------------------------- 2. agent files and config
Step "Copying the kiosk agent to $Root"
foreach ($d in 'bin', 'logs', 'releases', 'chrome-profile') { New-Item -ItemType Directory -Force (Join-Path $Root $d) | Out-Null }
Copy-Item (Join-Path $kioskSrc 'kiosk-agent.mjs') (Join-Path $Root 'bin') -Force
Copy-Item (Join-Path $here 'run-agent.ps1'), (Join-Path $here 'start-kiosk.ps1') (Join-Path $Root 'bin') -Force
Get-ChildItem (Join-Path $Root 'bin') | Unblock-File

$configPath = Join-Path $Root 'config.json'
$config = [ordered]@{ root = $Root; port = $Port; updateUrl = $UpdateUrl; checkMinutes = 10; idleSeconds = 120;
  autoUpdate = $true; keep = 3; healthcheckUrl = $HealthcheckUrl; pingSeconds = 60; staleSeconds = 90 }
if (Test-Path $configPath) {
  $old = Get-Content $configPath -Raw | ConvertFrom-Json
  if (-not $HealthcheckUrl -and $old.healthcheckUrl) { $config.healthcheckUrl = $old.healthcheckUrl }
}
[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json))
if (-not $config.healthcheckUrl) { Write-Warning 'No -HealthcheckUrl given: uptime alerts are off until you add it to C:\Kiosk\config.json.' }

# ---------------------------------------------------------------- 3. kiosk account and auto sign-in
Step "Creating the '$KioskUser' account and signing it in automatically"
if ($KioskPassword) { $sec = ConvertTo-SecureString $KioskPassword -AsPlainText -Force }
else { $sec = Read-Host "Choose a password for the '$KioskUser' account (write it down)" -AsSecureString }
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if (-not $plain) { throw 'The kiosk account needs a password.' }
if (Get-LocalUser -Name $KioskUser -ErrorAction SilentlyContinue) {
  Set-LocalUser -Name $KioskUser -Password $sec -PasswordNeverExpires $true
} else {
  New-LocalUser -Name $KioskUser -Password $sec -FullName 'Booth kiosk' -PasswordNeverExpires -UserMayNotChangePassword | Out-Null
  Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $KioskUser   # Users
}
# Windows 11 hides passwords for auto sign-in unless this is 0.
SetReg 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\PasswordLess\Device' 'DevicePasswordLessBuildVersion' 0
$autologon = Join-Path $Root 'bin\Autologon64.exe'
try {
  Invoke-WebRequest 'https://live.sysinternals.com/Autologon64.exe' -OutFile $autologon -UseBasicParsing
  & $autologon /accepteula $KioskUser $env:COMPUTERNAME $plain | Out-Null
  Note 'Auto sign-in set with Sysinternals Autologon (password stored encrypted).'
} catch {
  Write-Warning "Autologon download failed ($($_.Exception.Message)). Falling back to the registry (password stored in plain text)."
  $wl = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
  SetReg $wl 'AutoAdminLogon' '1' 'String'; SetReg $wl 'DefaultUserName' $KioskUser 'String'
  SetReg $wl 'DefaultDomainName' $env:COMPUTERNAME 'String'; SetReg $wl 'DefaultPassword' $plain 'String'
}
$plain = $null
# The kiosk account may write its Chrome profile and its own log.
icacls (Join-Path $Root 'chrome-profile') /grant "${KioskUser}:(OI)(CI)M" | Out-Null
icacls (Join-Path $Root 'logs') /grant "${KioskUser}:(OI)(CI)M" | Out-Null

# ---------------------------------------------------------------- 4. scheduled tasks
Step 'Scheduling the agent, the kiosk browser and the nightly reboot'
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$forever = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'TWC Kiosk Agent' -Force -Settings $forever `
  -Action (New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Root\bin\run-agent.ps1`"") `
  -Trigger (New-ScheduledTaskTrigger -AtStartup) `
  -Principal (New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest) | Out-Null
Register-ScheduledTask -TaskName 'TWC Kiosk Browser' -Force -Settings $forever `
  -Action (New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Root\bin\start-kiosk.ps1`"") `
  -Trigger (New-ScheduledTaskTrigger -AtLogOn -User "$env:COMPUTERNAME\$KioskUser") `
  -Principal (New-ScheduledTaskPrincipal -UserId "$env:COMPUTERNAME\$KioskUser" -LogonType Interactive -RunLevel Limited) | Out-Null
Register-ScheduledTask -TaskName 'TWC Kiosk Nightly Reboot' -Force `
  -Action (New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot 'System32\shutdown.exe') -Argument '/r /f /t 0 /c "Nightly kiosk reboot"') `
  -Trigger (New-ScheduledTaskTrigger -Daily -At $RebootTime) `
  -Principal (New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest) | Out-Null

# ---------------------------------------------------------------- 5. quiet, always-on Windows
Step 'Power: never sleep, never turn the screen off'
powercfg /change standby-timeout-ac 0; powercfg /change monitor-timeout-ac 0
powercfg /change hibernate-timeout-ac 0; powercfg /change disk-timeout-ac 0; powercfg /hibernate off
# USB selective suspend off, so the touch panel never naps.
powercfg /setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0
powercfg /setactive SCHEME_CURRENT

Step 'Windows: no updates during the show, no lock screen, edge swipes, tips or pop-ups'
$P = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows'
SetReg "$P\WindowsUpdate\AU" 'NoAutoUpdate' 1                 # undo after the show (docs/kiosk.md)
SetReg "$P\WindowsUpdate\AU" 'NoAutoRebootWithLoggedOnUsers' 1
SetReg "$P\EdgeUI" 'AllowEdgeSwipe' 0
SetReg "$P\Personalization" 'NoLockScreen' 1
SetReg "$P\CloudContent" 'DisableWindowsConsumerFeatures' 1
SetReg "$P\CloudContent" 'DisableSoftLanding' 1
SetReg "$P\CloudContent" 'DisableCloudOptimizedContent' 1
SetReg "$P\OOBE" 'DisablePrivacyExperience' 1                  # no privacy screens at the kiosk's first sign-in
SetReg "$P\Explorer" 'DisableNotificationCenter' 1
SetReg 'HKLM:\SOFTWARE\Policies\Microsoft\Dsh' 'AllowNewsAndInterests' 0
SetReg 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' 'EnableFirstLogonAnimation' 0
SetReg 'HKLM:\SOFTWARE\Microsoft\Windows\Windows Error Reporting' 'DontShowUI' 1
Set-TimeZone -Id 'Pacific Standard Time'

Step 'Chrome policies'
$C = 'HKLM:\SOFTWARE\Policies\Google\Chrome'
@{ TranslateEnabled = 0; PasswordManagerEnabled = 0; AutofillAddressEnabled = 0; AutofillCreditCardEnabled = 0;
   BrowserSignin = 0; SyncDisabled = 1; DefaultBrowserSettingEnabled = 0; PromotionalTabsEnabled = 0;
   MetricsReportingEnabled = 0; BackgroundModeEnabled = 0; HardwareAccelerationModeEnabled = 1;
   CommandLineFlagSecurityWarningsEnabled = 0; PrivacySandboxPromptEnabled = 0; PrivacySandboxAdTopicsEnabled = 0;
   SearchSuggestEnabled = 0; ShowFullUrlsInAddressBar = 0; SpellcheckEnabled = 0; AutoplayAllowed = 1 }.GetEnumerator() |
  ForEach-Object { SetReg $C $_.Key $_.Value }

# ---------------------------------------------------------------- 6. remote access
Step "Windows SSH server (reachable from Tailscale addresses only)"
$cap = Get-WindowsCapability -Online | Where-Object Name -like 'OpenSSH.Server*' | Select-Object -First 1
if ($cap -and $cap.State -ne 'Installed') { Add-WindowsCapability -Online -Name $cap.Name | Out-Null }
Set-Service sshd -StartupType Automatic; Start-Service sshd
SetReg 'HKLM:\SOFTWARE\OpenSSH' 'DefaultShell' $ps 'String'
Get-NetFirewallRule -Name 'OpenSSH-Server-In-TCP' -ErrorAction SilentlyContinue | Set-NetFirewallRule -RemoteAddress '100.64.0.0/10'

# ---------------------------------------------------------------- 7. first release and start
if ($SeedFolder) {
  Step "Installing the release from $SeedFolder"
  $env:KIOSK_CONFIG = $configPath
  & $node (Join-Path $Root 'bin\kiosk-agent.mjs') seed $SeedFolder
  if ($LASTEXITCODE -ne 0) { throw 'Seeding the release failed.' }
}
Stop-ScheduledTask 'TWC Kiosk Agent' -ErrorAction SilentlyContinue
Start-ScheduledTask 'TWC Kiosk Agent'
Start-Sleep -Seconds 8
try { $s = Invoke-RestMethod "http://127.0.0.1:$Port/api/status" -TimeoutSec 5; Note "Agent is up. Showing: $($s.current). Latest online: $($s.remote)" }
catch { Write-Warning "The agent didn't answer yet. Check $Root\logs." }

Step 'Done'
Note 'Next:'
Note '  1. Sign in to Tailscale from its tray icon, then run:  tailscale up --unattended'
Note '     In the Tailscale admin console, turn off key expiry for this machine.'
Note '  2. Restart. The NUC should sign in as kiosk and open the touchscreen full screen.'
Note '  To work on the machine: Ctrl+Alt+Del, Switch user, then sign in with your admin account.'

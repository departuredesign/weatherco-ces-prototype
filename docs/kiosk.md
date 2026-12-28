# Booth kiosk (ASUS NUC, Windows 11 Pro)

The booth NUC runs the touchscreen from its own disk. It doesn't need the internet to show anything.
The internet is used for three things only: new releases coming in, uptime pings going out, and our remote access.

```
Sanity publish -> Vercel build -> release.json + files        (public, same URL as the site)
                                        |
                 NUC: kiosk agent  (C:\Kiosk, SYSTEM task at startup)
                   - serves releases\<current> on http://127.0.0.1:8080
                   - checks release.json every 10 min, downloads + hash-checks, swaps at idle
                   - pings Healthchecks.io every minute (or /fail if the page is silent)
                 NUC: Chrome --kiosk http://127.0.0.1:8080/?kiosk  (task at the kiosk sign-in)
                   - the page posts a heartbeat every 30 s; Chrome is restarted if it stops
```

| Piece | Where |
| --- | --- |
| Kiosk mode in the page (`?kiosk`) | `index.html`, bottom of the script |
| Release manifest | `scripts/build-release.mjs`, runs in `npm run build`, writes `release.json` |
| Agent | `kiosk/kiosk-agent.mjs` (Node 20+, no dependencies) |
| Windows setup | `kiosk/windows/install.ps1` (safe to run again) |
| Runs the agent forever | `kiosk/windows/run-agent.ps1` |
| Opens and watches Chrome | `kiosk/windows/start-kiosk.ps1` |

## What `?kiosk` changes in the page

Only Prototype 7e, no bar, no cursor. (D flips to the original, 7c, until it's removed before the show; an idle reset, a reload or a restart goes back to 7e.) Idle reset is on: after 45 s untouched (both times are set in Sanity, *Kiosk settings*), the page steps back into the sky and a "Still exploring?" dial
counts down 10 s, then it starts over from attract; a touch anywhere brings the page back as it was (not while a film is playing; the looping IM examples don't count as one). Pinch zoom, long-press menus, right-click, text selection and
drag are blocked. Every 30 s it posts `{screen, idleMs, film}` to `/api/heartbeat`; if the agent answers
`reload: true` (a new release was swapped in) it reloads.

## Setup guide for The Weather Company

`setup/index.html` is the booth team's guide, live at `/setup` on the site. It's public, so keep passwords, remote access
and monitoring details out of it. It isn't part of `release.json`, so changing it never updates the booth.

## Getting online at the booth

Ethernet is the default: plug in a cable and it's online, no setup. Without a cable, the install crew can join Wi-Fi from
a hidden network screen: **tap the top-left corner of the screen 5 times within 3 seconds**. It lists nearby networks,
takes the password on an on-screen keyboard, and connects (the agent writes a Windows Wi-Fi profile with `netsh`, so
it reconnects after every restart). It also shows whether the NUC is online, the release it's showing, and whether
uptime alerts are on. It opens by itself only once per boot: if the PC started in the last 10 minutes and still has no internet 15 seconds
after the page loads, it offers Wi-Fi with a Skip button and starts the touchscreen on its own after 60 seconds
untouched, so a nightly reboot or a booth with no internet still ends up on attract. Offline is fine for visitors: it
only pauses updates and alerts.
Idle reset and updates wait while it's open, and it closes itself after 2 minutes untouched.

Not supported: Wi-Fi with a sign-in page (captive portal) or company logins (802.1X). Those need ethernet or a hotspot.

## Kiosk Remote

A small page for restarting and checking the booth from a Mac or phone, with no Terminal and no password:
**`http://<the NUC's Tailscale address>:8090`**. The device needs Tailscale on, signed in to our network.
To keep it as an app: in Safari on a Mac, *File > Add to Dock*; on an iPhone, *Share > Add to Home Screen*.

It shows whether the touchscreen is running, and can restart the touchscreen (closes Chrome; `start-kiosk.ps1` reopens it),
restart the NUC, check for, show, hold and undo updates, and show recent activity. It can't turn the NUC off.

- The agent serves it (`kiosk/remote.html`), on the Tailscale address only, never on the booth's network.
- **Anyone on our Tailscale network can use it.** Tailscale is the sign-in, so don't add people to it who shouldn't
  be able to restart the booth. To turn the page off, set `"remotePort": 0` in `C:\Kiosk\config.json` and restart the agent.
- It needs the NUC on, online and running the agent. If it doesn't open but SSH does, run
  `Get-Process node | Stop-Process -Force`, then look at `C:\Kiosk\logs`.
- A rollback by hand changes what visitors see but keeps the current agent, so the remote stays available. The previous
  agent is `C:\Kiosk\bin\kiosk-agent.mjs.prev`.

## Visitor log

The touchscreen keeps an anonymous log of how it's used, on the NUC only, so it works offline. To see it, open Kiosk
Remote and choose *See results* (or go to `http://<the NUC's Tailscale address>:8090/visitors`): visits, typical length,
busiest hours, visits per day, films, and what people opened. *Download spreadsheet* gives one row per visit;
*Print or save PDF* makes a copy to share.

- **What a visit is.** First touch until idle reset starts over: 55 s untouched, or the two times in *Kiosk settings* added together. A film someone started
  counts as activity while it plays. Length runs from the first touch to the last touch or film. People who use the screen
  back to back count as one visit. It records no names, images or anything else about the person.
- **Testing stays out of the show numbers.** Only visits on the show days count (`showStart` to `showEnd` in
  `kiosk/settings.json`, Las Vegas time). Everything else is under *Testing*. On a show day, *Start testing* on the results
  page keeps the next 30 minutes out, then counting resumes by itself. A visit that opens the hidden network screen is
  always testing. Nothing is deleted, so changing the dates re-sorts past visits.
- **Where it lives.** `C:\Kiosk\visitors\visits.jsonl`, one event per line, never pruned, not touched by updates or
  rollbacks. This repo and the site are public, so never commit or upload it. It's the only copy: download the
  spreadsheet at the end of each show day, and before the NUC is wiped or shipped.
- **In the code.** The page side is in the `?kiosk` block at the bottom of `index.html` and covers every five-tab design.
  A new kind of button needs a line in `PICK` there to be logged.

## Updates

- A release is the set of files in `release.json`. Its version is a hash of the files, so a rebuild with nothing
  changed is not an update.
- The agent downloads only the files that changed, checks each SHA-256, and builds `releases\<version>` beside the
  current one. A failed or partial download is thrown away and the current release keeps running.
- It swaps when the page is on attract and has been untouched for 2 minutes (or immediately, if the page isn't
  running). The last 3 releases stay on disk.
- `autoUpdate: false` (or `/api/auto?on=0`) holds updates: they download and wait until someone runs `/api/apply`.
- A rollback by hand also skips that version until a newer one is published.

## Setup, step by step

1. **BIOS.** F2 at power-on. Set *After Power Failure* (or *AC Power Recovery*) to **Power On**. F10 to save.
2. **Windows setup.** Name the device `twc-ces-kiosk`. Set up for personal use with a Microsoft account: that is
   our admin account. Say no to every optional extra.
3. **Updates.** Windows Update until it says up to date, plus *Advanced options > Optional updates* for drivers.
4. **Uptime check.** On healthchecks.io: a check named *TWC booth NUC*, period 1 minute, grace 5 minutes, with email
   and SMS or Slack alerts. Copy its ping URL.
5. **Get this repo onto the NUC.** On GitHub, *Code > Download ZIP*, then extract it (e.g. to Downloads).
6. **Run the installer.** Start, right-click *Terminal*, *Run as administrator*:
   ```
   cd $HOME\Downloads\weatherco-ces-prototype-main\kiosk\windows
   powershell -ExecutionPolicy Bypass -File .\install.ps1 -HealthcheckUrl https://hc-ping.com/<uuid>
   ```
   It asks for a password for the `kiosk` account. Write it down; it goes on the runbook card, not in this repo.
   With no internet at the booth, add `-SeedFolder E:\release` to install a release from a USB stick (a copy of the
   built site with its `release.json`).
7. **Tailscale.** Sign in from the tray icon, then in the admin terminal run `tailscale up --unattended` so it stays
   connected while the kiosk account is signed in. In the Tailscale admin console, turn off key expiry for the NUC.
8. **Restart.** It should sign in as `kiosk` and open the touchscreen full screen with no taps.

## Working on the machine

- **At the NUC:** Ctrl+Alt+Del, *Switch user*, sign in as admin. Closing Chrome (Alt+F4) only brings it back in a
  few seconds; to stop it, run `Disable-ScheduledTask 'TWC Kiosk Browser'` (and `Enable-` afterwards).
- **Remotely:** `ssh <admin>@twc-ces-kiosk` over Tailscale. Windows' SSH server only accepts Tailscale addresses.

```
curl.exe http://127.0.0.1:8080/api/status                 # what's showing, staged, last heartbeat, last error
curl.exe -X POST http://127.0.0.1:8080/api/check          # look for an update now
curl.exe -X POST http://127.0.0.1:8080/api/apply          # show the staged release now, even mid-visit
curl.exe -X POST http://127.0.0.1:8080/api/rollback       # back to the previous release
curl.exe -X POST http://127.0.0.1:8080/api/reload         # reload the page
curl.exe -X POST "http://127.0.0.1:8080/api/auto?on=0"    # hold updates (on=1 to resume)
Get-Content C:\Kiosk\logs\agent-*.log -Tail 50           # agent log (browser.log for Chrome restarts)
Restart-Computer -Force
```

## Settings

Most settings travel with the release, so they change without touching the NUC: edit `kiosk/settings.json`,
merge, and the NUC applies it the next time it reads `release.json` (within `checkMinutes`), even while updates are
held. Allowed keys: `healthcheckUrl`, `autoUpdate`, `checkMinutes`, `idleSeconds` (untouched time before a swap),
`pingSeconds`, `staleSeconds`, `keep`, `showStart`, `showEnd`. `/api/status` lists which ones came from the release.

The repo is public and `release.json` is served publicly, so the Healthchecks ping URL is visible. The worst anyone can
do with it is send fake pings; if that ever matters, make a new check and change the URL here.

`C:\Kiosk\config.json` holds the machine-only settings (`root`, `port`, `updateUrl`) and defaults. A release setting
wins over the same key there. After editing it, restart the agent: `Get-Process node | Stop-Process -Force`
(`run-agent.ps1` starts it again in 3 seconds).

## The agent updates itself

Each release carries `kiosk/kiosk-agent.mjs`. When a release with a different agent is swapped in, the agent checks the
new file parses, copies it over `C:\Kiosk\bin\kiosk-agent.mjs` (keeping `.prev`) and exits; `run-agent.ps1` starts the
new one 3 seconds later. Agents from before Dec 21 can't do this: replace one by hand once with
`Invoke-WebRequest https://raw.githubusercontent.com/departuredesign/weatherco-ces-prototype/main/kiosk/kiosk-agent.mjs -OutFile C:\Kiosk\bin\kiosk-agent.mjs; Get-Process node | Stop-Process -Force`.

Not yet covered remotely: `run-agent.ps1`, `start-kiosk.ps1` and the Windows settings from `install.ps1`.

## Show days and after

- From Jan 5: hold updates (`/api/auto?on=0`). Sanity publishes still download; apply them when the floor is quiet.
- After the show, turn Windows Update back on:
  `Remove-ItemProperty HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU -Name NoAutoUpdate`
- Still to add: a remote screen view (a VNC server bound to the Tailscale address), and freezing Chrome's version
  once QA on the booth display passes.

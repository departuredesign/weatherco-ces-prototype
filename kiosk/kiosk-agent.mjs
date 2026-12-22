#!/usr/bin/env node
// Kiosk agent for the booth NUC. No dependencies: Node 20 or later.
//
//   node kiosk-agent.mjs                 run: serve the app, check for updates, ping uptime
//   node kiosk-agent.mjs seed <folder>   install a release from a folder (e.g. a USB stick)
//
// What it does while running:
//   - Serves the current release on http://127.0.0.1:<port> (localhost only).
//   - Takes the page's heartbeat (POST /api/heartbeat) so it knows the page is alive and idle.
//   - Every few minutes reads <updateUrl>/release.json. A new version is downloaded into
//     releases/<version>, every file checked against its SHA-256, then swapped in only when
//     the screen has been untouched for idleSeconds and is on the attract loop.
//   - Pings the uptime monitor every minute while the page is alive, and /fail when it is not.
//
// Local commands (from SSH on the NUC):
//   curl http://127.0.0.1:8080/api/status
//   curl -X POST http://127.0.0.1:8080/api/check       check for an update now
//   curl -X POST http://127.0.0.1:8080/api/apply       apply the staged release now, idle or not
//   curl -X POST http://127.0.0.1:8080/api/rollback    go back to the previous release
//   curl -X POST http://127.0.0.1:8080/api/reload      reload the page
//   curl -X POST "http://127.0.0.1:8080/api/auto?on=0" hold updates (stage only); on=1 to resume
//
// The Kiosk Remote (remote.html, next to this file) is the same commands plus restarts, as a page at
// http://<the NUC's Tailscale address>:8090. It listens on the Tailscale address only.

import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync,
  statSync, statfsSync, writeFileSync, appendFileSync, copyFileSync, linkSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawnSync, execFileSync } from 'node:child_process';
import { networkInterfaces, tmpdir, uptime } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = process.env.KIOSK_CONFIG || join(HERE, '..', 'config.json');
const DEFAULTS = {
  root: resolve(HERE, '..'),        // C:\Kiosk: holds releases\, logs\, state.json
  port: 8080,
  updateUrl: 'https://weatherco-ces-prototype.vercel.app',
  checkMinutes: 10,
  idleSeconds: 120,
  autoUpdate: true,                  // false = download and stage only; apply with /api/apply
  keep: 3,                           // releases kept on disk, current included
  healthcheckUrl: '',                // e.g. https://hc-ping.com/<uuid>
  pingSeconds: 60,
  staleSeconds: 90,                  // no heartbeat for this long = page is not alive
  remotePort: 8090,                  // the Kiosk Remote page, on the Tailscale address only; 0 = off
  showStart: '2027-01-06',           // visits on these days count; every other day is testing
  showEnd: '2027-01-09',
  timeZone: 'America/Los_Angeles',   // days and hours in the visitor results are Las Vegas time
  remoteHost: '',                    // leave empty to find the Tailscale address (set only for testing)
};
const local = existsSync(CONFIG_PATH) ? JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) : {};
// Settings that may also come from the release (kiosk/settings.json in the repo, published inside
// release.json). They're read every time release.json is fetched, before the release is applied,
// so holding updates or adding the uptime URL works without touching the machine.
// root, port, updateUrl and the remote's address are local only: a bad value there could cut the NUC off.
const REMOTE_KEYS = { healthcheckUrl: 'string', autoUpdate: 'boolean', checkMinutes: 'number', idleSeconds: 'number',
  pingSeconds: 'number', staleSeconds: 'number', keep: 'number', showStart: 'string', showEnd: 'string' };
const cfg = { ...DEFAULTS, ...local };
const REL_DIR = join(cfg.root, 'releases');
const LOG_DIR = join(cfg.root, 'logs');
const STATE_PATH = join(cfg.root, 'state.json');
mkdirSync(REL_DIR, { recursive: true });
mkdirSync(LOG_DIR, { recursive: true });

// ---------- logging ----------
function log(...a) {
  const line = `${new Date().toISOString()} ${a.join(' ')}`;
  console.log(line);
  try { appendFileSync(join(LOG_DIR, `agent-${line.slice(0, 10)}.log`), line + '\n'); } catch {}
}
function pruneLogs() {
  const cutoff = Date.now() - 14 * 864e5;
  for (const n of readdirSync(LOG_DIR)) {
    const p = join(LOG_DIR, n);
    try { if (statSync(p).mtimeMs < cutoff) rmSync(p); } catch {}
  }
}

// ---------- state ----------
// state.json: { current, previous, staged, autoUpdate } written atomically.
function readState() {
  try { return JSON.parse(readFileSync(STATE_PATH, 'utf8')); } catch { return {}; }
}
let state = { autoUpdate: cfg.autoUpdate, ...readState() };
Object.assign(cfg, state.remoteSettings || {});
function saveState() {
  const tmp = STATE_PATH + '.tmp';
  writeFileSync(tmp, JSON.stringify(state, null, 1));
  renameSync(tmp, STATE_PATH);
}
const relPath = v => join(REL_DIR, v);
const haveRelease = v => !!v && existsSync(join(relPath(v), 'release.json'));

// ---------- releases ----------
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const safeJoin = (base, rel) => {
  const p = normalize(join(base, rel));
  if (!p.startsWith(base + sep)) throw new Error(`bad path in manifest: ${rel}`);
  return p;
};
function checkManifest(m) {
  if (!m || typeof m.version !== 'string' || !/^[a-z0-9-]{4,64}$/i.test(m.version) || !Array.isArray(m.files) || !m.files.length)
    throw new Error('release.json is not a valid manifest');
  return m;
}

// Build releases/<version> from a source: fetch(path) -> Buffer. Files unchanged since the
// current release are hard-linked (or copied) instead of downloaded.
async function installRelease(manifest, fetchFile, label) {
  const m = checkManifest(manifest);
  const dest = relPath(m.version), part = dest + '.partial';
  if (haveRelease(m.version)) return m.version;
  rmSync(part, { recursive: true, force: true });
  mkdirSync(part, { recursive: true });
  const cur = haveRelease(state.current) ? JSON.parse(readFileSync(join(relPath(state.current), 'release.json'), 'utf8')) : null;
  const old = new Map((cur?.files || []).map(f => [f.path, f.sha256]));
  let got = 0, reused = 0, bytes = 0;
  for (const f of m.files) {
    const out = safeJoin(part, f.path);
    mkdirSync(dirname(out), { recursive: true });
    if (old.get(f.path) === f.sha256) {
      const src = join(relPath(state.current), f.path);
      try { linkSync(src, out); } catch { copyFileSync(src, out); }
      reused++;
      continue;
    }
    const buf = await fetchFile(f.path);
    if (buf.length !== f.size || sha256(buf) !== f.sha256) throw new Error(`${f.path} failed its hash check`);
    writeFileSync(out, buf);
    got++; bytes += buf.length;
  }
  writeFileSync(join(part, 'release.json'), JSON.stringify(m, null, 1));
  renameSync(part, dest);
  log(`installed ${m.version} from ${label}: ${got} files downloaded (${(bytes / 1e6).toFixed(1)} MB), ${reused} reused`);
  return m.version;
}

function activate(version, why, byHand = false) {
  if (!haveRelease(version)) throw new Error(`release ${version} is not on disk`);
  if (version === state.current) return;
  state.previous = state.current || null;
  state.current = version;
  state.rolledBack = byHand;
  if (state.staged === version) state.staged = null;
  saveState();
  page.reload = true;
  log(`now showing ${version} (${why}); previous ${state.previous}`);
  prune();
  syncRemote();
  syncScripts();
  selfUpdate();
}

function prune() {
  const keep = new Set([state.current, state.previous, state.staged].filter(Boolean));
  const max = Math.max(cfg.keep, keep.size);
  const all = readdirSync(REL_DIR).filter(n => !n.startsWith('.'))
    .map(n => ({ n, t: statSync(relPath(n)).mtimeMs })).sort((a, b) => b.t - a.t);
  for (const { n } of all) {
    if (n.endsWith('.partial')) { rmSync(relPath(n), { recursive: true, force: true }); continue; }
    if (keep.has(n)) continue;
    if (keep.size < max) { keep.add(n); continue; }
    rmSync(relPath(n), { recursive: true, force: true });
    log(`removed old release ${n}`);
  }
}

// ---------- updates ----------
let checking = false, lastCheck = null, lastError = null, remoteVersion = null;
const base = cfg.updateUrl.replace(/\/+$/, '');
async function get(path, asJson) {
  const r = await fetch(`${base}/${path.split('/').map(encodeURIComponent).join('/')}?t=${Date.now()}`,
    { cache: 'no-store', signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return asJson ? r.json() : Buffer.from(await r.arrayBuffer());
}
async function checkForUpdate(why = 'timer') {
  if (checking) return;
  checking = true;
  try {
    const m = checkManifest(await get('release.json', true));
    remoteVersion = m.version;
    applyRemoteSettings(m.settings);
    lastCheck = new Date().toISOString();
    lastError = null;
    if (m.version === state.skip) {
      // rolled back by hand: don't bring it back until a newer version is published
    } else if (m.version !== state.current && m.version !== state.staged) {
      log(`update ${m.version} found (${why}), downloading`);
      await installRelease(m, p => get(p, false), base);
      state.staged = m.version;
      saveState();
    }
  } catch (e) {
    lastError = `${new Date().toISOString()} ${e.message}`;
    log(`update check failed: ${e.message}`);
  } finally { checking = false; }
  maybeApply();
}
function applyRemoteSettings(raw) {
  const next = {};
  for (const [k, t] of Object.entries(REMOTE_KEYS)) {
    const v = raw && raw[k];
    if (typeof v !== t) continue;
    if (t === 'number' && !(v > 0 && v < 100000)) continue;
    if (k === 'healthcheckUrl' && v && !/^https:\/\/[^\s]+$/.test(v)) continue;
    if (/^show/.test(k) && !/^\d{4}-\d\d-\d\d$/.test(v)) continue;
    next[k] = v;
  }
  const prev = state.remoteSettings || {};
  if (JSON.stringify(prev) === JSON.stringify(next)) return;
  // Only a change in the release's autoUpdate overrides a hold set by hand over SSH.
  if ('autoUpdate' in next && next.autoUpdate !== prev.autoUpdate) state.autoUpdate = next.autoUpdate;
  for (const k of Object.keys(REMOTE_KEYS)) cfg[k] = k in next ? next[k] : (k in local ? local[k] : DEFAULTS[k]);
  state.remoteSettings = next;
  saveState();
  log(`settings from the release: ${JSON.stringify({ ...next, healthcheckUrl: next.healthcheckUrl ? 'set' : '' })}`);
}

// ---------- the agent updates itself ----------
// A release carries kiosk/kiosk-agent.mjs. When the release that is now showing has a different
// agent than the one running, check that it parses, copy it over this file (keeping .prev),
// and exit: run-agent.ps1 starts the new one 3 seconds later.
// A rollback by hand changes what visitors see, not the agent: an older agent could be missing
// the Kiosk Remote that asked for the rollback.
function selfUpdate() {
  if (!state.current || state.rolledBack) return;
  const next = join(relPath(state.current), 'kiosk', 'kiosk-agent.mjs');
  const me = fileURLToPath(import.meta.url);
  if (!existsSync(next) || resolve(next) === resolve(me)) return;
  const a = readFileSync(next), b = readFileSync(me);
  if (sha256(a) === sha256(b)) return;
  const ok = spawnSync(process.execPath, ['--check', next], { encoding: 'utf8' });
  if (ok.status !== 0) { log(`new agent in ${state.current} failed its syntax check, keeping this one`); return; }
  try {
    writeFileSync(me + '.prev', b);
    writeFileSync(me + '.tmp', a);
    renameSync(me + '.tmp', me);
  } catch (e) { log(`agent self-update failed: ${e.message}`); return; }
  log(`agent updated from release ${state.current}, restarting`);
  setTimeout(() => process.exit(0), 500);
}

// The Kiosk Remote's page and icon also ride along in the release. They're kept next to this file,
// so the remote still opens when the release showing is older than the remote or missing.
const REMOTE_FILES = ['remote.html', 'visitors.html', 'remote-icon.png'];
function syncRemote() {
  if (!state.current || state.rolledBack) return;
  for (const n of REMOTE_FILES) {
    const from = join(relPath(state.current), 'kiosk', n), to = join(HERE, n);
    try {
      if (!existsSync(from) || resolve(from) === resolve(to)) continue;
      const a = readFileSync(from);
      if (existsSync(to) && sha256(a) === sha256(readFileSync(to))) continue;
      writeFileSync(to + '.tmp', a);
      renameSync(to + '.tmp', to);
    } catch (e) { log(`couldn't update ${n}: ${e.message}`); }
  }
}

// The Windows scripts ride along too. run-agent.ps1 takes effect at the next boot. A new
// start-kiosk.ps1 restarts the "TWC Kiosk Browser" task, so Chrome comes back under the new script
// (this only happens when a release is applied, which waits for the screen to be idle).
const SCRIPT_FILES = ['start-kiosk.ps1', 'run-agent.ps1'];
function syncScripts() {
  if (!state.current || state.rolledBack) return;
  for (const n of SCRIPT_FILES) {
    const from = join(relPath(state.current), 'kiosk', 'windows', n), to = join(HERE, n);
    try {
      if (!existsSync(from) || !existsSync(to) || resolve(from) === resolve(to)) continue;
      const a = readFileSync(from);
      if (sha256(a) === sha256(readFileSync(to))) continue;
      writeFileSync(to + '.prev', readFileSync(to));
      writeFileSync(to + '.tmp', a);
      renameSync(to + '.tmp', to);
      log(`${n} updated from release ${state.current}`);
      if (n === 'start-kiosk.ps1') { run('schtasks.exe', ['/End', '/TN', 'TWC Kiosk Browser']); run('schtasks.exe', ['/Run', '/TN', 'TWC Kiosk Browser']); }
    } catch (e) { log(`couldn't update ${n}: ${e.message}`); }
  }
}

function pageIdle() {
  const alive = Date.now() - page.lastBeat < cfg.staleSeconds * 1000;
  if (!alive) return true; // nobody can be using a page that isn't running
  // The attract loop plays the sizzle itself, so a film there doesn't count as someone watching.
  return page.screen === 'attract' && page.idleMs >= cfg.idleSeconds * 1000;
}
function maybeApply() {
  if (!state.staged || !state.autoUpdate || !haveRelease(state.staged)) return;
  if (pageIdle()) activate(state.staged, 'auto update at idle');
}

// ---------- visitor log ----------
// The page sends anonymous events (docs/kiosk.md, "Visitor log"). They're appended to visitors\visits.jsonl on this PC,
// one JSON object per line, and never pruned or uploaded. Totals are worked out when someone opens the results page.
const VISIT_DIR = join(cfg.root, 'visitors'), VISIT_LOG = join(VISIT_DIR, 'visits.jsonl');
const PICKS = ['section', 'way', 'format', 'creative', 'mindset', 'brief', 'story'];
const EVENTS = new Set([...PICKS, 'start', 'end', 'film', 'filmend', 'staff']);
const testing = () => (state.testUntil || 0) > Date.now();
function saveVisits(list) {
  if (!Array.isArray(list)) throw new Error('visits: not a list');
  const text = v => (typeof v === 'string' ? v.slice(0, 80) : undefined), int = v => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : undefined);
  const lines = list.slice(0, 200).filter(e => e && EVENTS.has(e.e) && /^\w{6,40}$/.test(e.v) && Number.isInteger(e.i) && Number.isFinite(e.t))
    .map(e => JSON.stringify({ v: e.v, i: e.i, t: e.t, e: e.e, k: text(e.k), n: text(e.n), d: text(e.d), s: int(e.s), taps: int(e.taps),
      done: e.done ? 1 : undefined, first: e.first ? 1 : undefined, test: testing() ? 1 : undefined }) + '\n');
  if (!lines.length) return;
  mkdirSync(VISIT_DIR, { recursive: true });
  // Start on a fresh line, so a line cut short by a power loss doesn't spoil the next one.
  appendFileSync(VISIT_LOG, '\n' + lines.join(''));
}
const clock = new Intl.DateTimeFormat('en-CA', { timeZone: cfg.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit' });
function localTime(t) {
  const p = Object.fromEntries(clock.formatToParts(t).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, time: `${p.hour}:${p.minute}:${p.second}` };
}
function readVisits() {
  const visits = new Map(), seen = new Set();
  const raw = existsSync(VISIT_LOG) ? readFileSync(VISIT_LOG, 'utf8').split('\n') : [];
  for (const line of raw) {
    if (!line) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (seen.has(e.v + '.' + e.i)) continue;   // sent twice because the first answer got lost
    seen.add(e.v + '.' + e.i);
    let v = visits.get(e.v);
    if (!v) visits.set(e.v, v = { t: e.t, last: e.t, secs: null, taps: null, design: null, test: false, picks: [], films: [] });
    v.t = Math.min(v.t, e.t); v.last = Math.max(v.last, e.t);
    if (e.test || e.e === 'staff') v.test = true;
    if (e.e === 'start') v.design = e.d;
    else if (e.e === 'end') { v.secs = e.s; v.taps = e.taps; }
    else if (e.e === 'film') v.films.push({ k: e.k, n: e.n, done: false });
    else if (e.e === 'filmend') { const f = v.films.findLast(x => x.k === e.k); if (f && e.done) f.done = true; }
    else if (PICKS.includes(e.e)) v.picks.push({ kind: e.e, k: e.k, n: e.n, first: !!e.first });
  }
  return [...visits.values()].sort((a, b) => a.t - b.t).map(v => {
    const at = localTime(v.t);
    // No end event: still going, or the page was reloaded mid-visit. Then the last event is the best estimate.
    return { ...v, ...at, live: v.secs == null && Date.now() - v.last < 180000, secs: v.secs ?? Math.round((v.last - v.t) / 1000),
      counts: !v.test && at.day >= cfg.showStart && at.day <= cfg.showEnd };
  });
}
function visitorResults(view) {
  const all = readVisits(), show = all.filter(v => v.counts), today = localTime(Date.now()).day;
  const days = {};
  for (const v of show) days[v.day] = (days[v.day] || 0) + 1;
  if (!view) view = show.length || today >= cfg.showStart ? 'show' : 'test';
  const list = view === 'show' ? show : view === 'test' ? all.filter(v => !v.counts) : show.filter(v => v.day === view);
  // A single touch is often someone brushing past, so it doesn't pull the typical visit down.
  const done = list.filter(v => !v.live && v.taps !== 1).map(v => v.secs).sort((a, b) => a - b), mid = done.length >> 1;
  const hours = Array(24).fill(0);
  const picks = Object.fromEntries(PICKS.map(k => [k, new Map()])), films = new Map();
  for (const v of list) {
    hours[v.hour]++;
    const once = new Set();
    for (const p of v.picks) {
      const m = picks[p.kind];
      if (!m.has(p.k)) m.set(p.k, { name: p.n || p.k, visits: 0, first: false });
      const x = m.get(p.k);
      x.name = p.n || x.name;
      if (p.first) { x.first = true; continue; }
      if (!once.has(p.kind + '|' + p.k)) { once.add(p.kind + '|' + p.k); x.visits++; }
    }
    for (const f of v.films) {
      if (!films.has(f.k)) films.set(f.k, { name: f.n || f.k, plays: 0, finished: 0 });
      const x = films.get(f.k); x.name = f.n || x.name; x.plays++; if (f.done) x.finished++;
    }
  }
  const ranked = m => [...m.values()].sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
  return { view, showStart: cfg.showStart, showEnd: cfg.showEnd, showDay: today >= cfg.showStart && today <= cfg.showEnd, testUntil: testing() ? state.testUntil : null,
    days, showVisits: show.length, testVisits: all.length - show.length, visits: list.length, oneTouch: list.filter(v => v.taps === 1).length,
    typicalSecs: done.length ? (done.length % 2 ? done[mid] : Math.round((done[mid - 1] + done[mid]) / 2)) : null,
    totalSecs: list.reduce((s, v) => s + v.secs, 0), hours, picks: Object.fromEntries(PICKS.map(k => [k, ranked(picks[k])])), films: [...films.values()].sort((a, b) => b.plays - a.plays) };
}
function visitsCsv() {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const names = (v, kind) => [...new Set(v.picks.filter(p => p.kind === kind && !p.first).map(p => p.n))].join('; ');
  const rows = readVisits().map(v => [v.day, v.time, v.counts ? 'Show' : 'Testing', v.secs, v.taps, v.design, ...PICKS.map(k => names(v, k)),
    [...new Set(v.films.map(f => f.n))].join('; '), [...new Set(v.films.filter(f => f.done).map(f => f.n))].join('; ')]);
  return '\ufeff' + [['Date', 'Start time (Las Vegas)', 'Counted as', 'Seconds', 'Touches', 'Design', 'Sections opened', 'Ways to work', 'Ad formats', 'Interactive Marquee examples',
    'Mindsets', 'Audience briefs', 'Success stories', 'Films played', 'Films finished'], ...rows].map(x => x.map(cell).join(',')).join('\r\n') + '\r\n';
}

// ---------- the page's heartbeat ----------
const page = { lastBeat: 0, screen: null, dir: null, idleMs: 0, film: false, reload: false };
const startedAt = Date.now();
const status = () => ({
  ok: Date.now() - page.lastBeat < cfg.staleSeconds * 1000,
  current: state.current || null, previous: state.previous || null, staged: state.staged || null,
  remote: remoteVersion, autoUpdate: !!state.autoUpdate,
  page: { lastBeatSecondsAgo: page.lastBeat ? Math.round((Date.now() - page.lastBeat) / 1000) : null,
    screen: page.screen, idleSeconds: Math.round(page.idleMs / 1000), film: page.film },
  healthcheck: cfg.healthcheckUrl ? 'set' : 'off', settingsFromRelease: Object.keys(state.remoteSettings || {}),
  lastCheck, lastError, agentUptimeMinutes: Math.round((Date.now() - startedAt) / 60000),
  releasesOnDisk: readdirSync(REL_DIR).filter(n => !n.endsWith('.partial')),
});

// ---------- uptime monitor ----------
async function ping() {
  if (!cfg.healthcheckUrl) return;
  const s = status();
  const url = cfg.healthcheckUrl.replace(/\/+$/, '') + (s.ok ? '' : '/fail');
  try {
    await fetch(url, { method: 'POST', body: JSON.stringify(s), signal: AbortSignal.timeout(15000) });
  } catch (e) { /* offline: the monitor's grace period turns silence into an alert */ }
}

// ---------- network (the hidden Wi-Fi screen in the page) ----------
// Windows only: uses netsh as SYSTEM. Elsewhere it reports no Wi-Fi, so the screen still opens.
const WIN = process.platform === 'win32';
const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', timeout: 20000, windowsHide: true }); } catch (e) { return String(e.stdout || ''); } };
if (WIN) {
  // Windows 11 24H2 hides Wi-Fi scans from netsh unless location services are on.
  for (const k of ['', '\\NonPackaged'])
    sh('reg', ['add', `HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\location${k}`, '/v', 'Value', '/t', 'REG_SZ', '/d', 'Allow', '/f']);
}
function wifiNetworks() {
  if (!WIN) return [];
  const out = sh('netsh', ['wlan', 'show', 'networks', 'mode=bssid']);
  const nets = new Map();
  let cur = null;
  for (const line of out.split(/\r?\n/)) {
    let m;
    if ((m = /^SSID \d+\s*:\s*(.*)$/.exec(line))) { cur = { ssid: m[1].trim(), auth: '', signal: 0 }; if (cur.ssid) nets.set(cur.ssid + '#' + nets.size, cur); }
    else if (cur && (m = /^\s*Authentication\s*:\s*(.*)$/.exec(line))) cur.auth = m[1].trim();
    else if (cur && (m = /^\s*Signal\s*:\s*(\d+)%/.exec(line))) cur.signal = Math.max(cur.signal, +m[1]);
  }
  const best = new Map();
  for (const n of nets.values()) if (n.ssid && (!best.has(n.ssid) || best.get(n.ssid).signal < n.signal)) best.set(n.ssid, n);
  return [...best.values()].sort((a, b) => b.signal - a.signal)
    .map(n => ({ ssid: n.ssid, signal: n.signal, secured: !/^open$/i.test(n.auth), auth: n.auth }));
}
function wifiConnected() {
  if (!WIN) return null;
  const out = sh('netsh', ['wlan', 'show', 'interfaces']);
  if (!/^\s*State\s*:\s*connected/m.test(out)) return null;
  const m = /^\s*SSID\s*:\s*(.*)$/m.exec(out);
  return m ? m[1].trim() : null;
}
function wiredUp() {
  return Object.entries(networkInterfaces()).some(([name, addrs]) => /ethernet|^en|^eth/i.test(name) && !/wi-?fi|wlan|vethernet|tailscale/i.test(name)
    && addrs.some(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')));
}
async function online() {
  try { const r = await fetch(`${base}/release.json?t=${Date.now()}`, { method: 'HEAD', signal: AbortSignal.timeout(5000) }); return r.ok; }
  catch { return false; }
}
const xml = v => String(v).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
async function wifiConnect(ssid, password, auth) {
  if (!WIN) return { ok: false, error: 'Wi-Fi setup only works on the booth PC.' };
  if (!ssid || ssid.length > 32) return { ok: false, error: 'Pick a network.' };
  const open = /^open$/i.test(auth || '');
  if (!open && (!password || password.length < 8 || password.length > 63)) return { ok: false, error: 'Wi-Fi passwords are 8 to 63 characters.' };
  const kind = /WPA3/i.test(auth) ? 'WPA3SAE' : /WPA2/i.test(auth) ? 'WPA2PSK' : /WPA/i.test(auth) ? 'WPAPSK' : 'WPA2PSK';
  const sec = open
    ? '<authEncryption><authentication>open</authentication><encryption>none</encryption><useOneX>false</useOneX></authEncryption>'
    : `<authEncryption><authentication>${kind}</authentication><encryption>AES</encryption><useOneX>false</useOneX></authEncryption>`
      + `<sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>${xml(password)}</keyMaterial></sharedKey>`;
  const profile = `<?xml version="1.0"?><WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1"><name>${xml(ssid)}</name>`
    + `<SSIDConfig><SSID><name>${xml(ssid)}</name></SSID></SSIDConfig><connectionType>ESS</connectionType><connectionMode>auto</connectionMode>`
    + `<MSM><security>${sec}</security></MSM></WLANProfile>`;
  const file = join(tmpdir(), `kiosk-wifi-${Date.now()}.xml`);
  try {
    writeFileSync(file, profile);
    const added = sh('netsh', ['wlan', 'add', 'profile', `filename=${file}`, 'user=all']);
    if (!/added|is added|updated/i.test(added)) return { ok: false, error: 'Windows refused the network settings.' };
  } finally { rmSync(file, { force: true }); }
  sh('netsh', ['wlan', 'connect', `name=${ssid}`, `ssid=${ssid}`]);
  log(`wifi: connecting to ${ssid}`);
  for (let i = 0; i < 12; i++) {
    await new Promise(r => setTimeout(r, 2500));
    if (wifiConnected() === ssid && await online()) { log(`wifi: online through ${ssid}`); checkForUpdate('network up'); return { ok: true, ssid, online: true }; }
  }
  const joined = wifiConnected() === ssid;
  log(`wifi: ${ssid} ${joined ? 'joined but no internet' : 'did not connect'}`);
  return { ok: joined, ssid, online: false,
    error: joined ? 'Connected, but this network has no internet (it may need a sign-in page). The screen will keep working offline.'
                  : 'Couldn\'t connect. Check the password and try again.' };
}

// ---------- static server ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.vtt': 'text/vtt' };
const WAITING = `<!doctype html><meta charset="utf-8"><title>Starting</title><body style="margin:0;background:#f4f8ff;
display:grid;place-items:center;height:100vh;font:500 28px system-ui;color:#0b2a5b;cursor:none">Starting up…
<script>setTimeout(()=>location.reload(),10000)</script>`;

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body, null, 1));
}
function readBody(req) {
  return new Promise(ok => { let b = ''; req.on('data', c => { if (b.length < 1e5) b += c; }); req.on('end', () => ok(b)); });
}

// Commands shared by the local API and the Kiosk Remote. Returns false for an unknown name.
function command(name, url, res) {
  switch (name) {
    case 'check': checkForUpdate('manual'); send(res, 202, { checking: true }); return true;
    case 'apply':
      if (!state.staged) { send(res, 409, { error: 'nothing staged', status: status() }); return true; }
      activate(state.staged, 'applied by hand'); send(res, 200, status()); return true;
    case 'rollback':
      if (!haveRelease(state.previous)) { send(res, 409, { error: 'no previous release on disk' }); return true; }
      state.skip = state.current; state.staged = null;
      activate(state.previous, 'rolled back by hand', true); send(res, 200, status()); return true;
    case 'reload': page.reload = true; send(res, 200, { reload: true }); return true;
    case 'auto':
      state.autoUpdate = url.searchParams.get('on') !== '0'; saveState();
      log(`auto update ${state.autoUpdate ? 'on' : 'off (stage only)'}`); maybeApply();
      send(res, 200, status()); return true;
    default: return false;
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    if (p.startsWith('/api/')) {
      if (p === '/api/status') return send(res, 200, status());
      // bootPrompt: the PC started less than 10 minutes ago and the page hasn't offered Wi-Fi yet this boot.
      const bootId = Math.round((Date.now() - uptime() * 1000) / 60000);
      if (p === '/api/net') return send(res, 200, { bootPrompt: uptime() < 600 && state.promptedBoot !== bootId, online: await online(), wired: wiredUp(), wifi: wifiConnected(), networks: wifiNetworks(), version: state.current, healthcheck: !!cfg.healthcheckUrl });
      if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
      if (p === '/api/heartbeat') {
        let b = {};
        try { b = JSON.parse(await readBody(req)); } catch {}
        Object.assign(page, { lastBeat: Date.now(), screen: String(b.screen || ''), dir: String(b.dir || ''),
          idleMs: Number(b.idleMs) || 0, film: !!b.film });
        if (state.staged) maybeApply();
        const reload = page.reload; page.reload = false;
        return send(res, 200, { reload, version: state.current });
      }
      if (p === '/api/visits') {
        let list;
        try { list = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: 'bad visits' }); }
        saveVisits(list);
        return send(res, 200, { ok: true });
      }
      if (p === '/api/prompted') {
        // within a minute either way, so a clock nudge doesn't bring the prompt back
        if (Math.abs((state.promptedBoot || 0) - bootId) > 1) { state.promptedBoot = bootId; saveState(); }
        return send(res, 200, { ok: true });
      }
      if (p === '/api/wifi') {
        let b = {};
        try { b = JSON.parse(await readBody(req)); } catch {}
        return send(res, 200, await wifiConnect(String(b.ssid || ''), String(b.password || ''), String(b.auth || '')));
      }
      if (command(p.slice(5), url, res)) return;
      return send(res, 404, { error: 'unknown command' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'GET only' });
    if (!haveRelease(state.current)) return send(res, 200, WAITING, 'text/html; charset=utf-8');
    const rootDir = relPath(state.current);
    let file;
    try { file = safeJoin(rootDir, decodeURIComponent(p === '/' ? 'index.html' : p.slice(1))); } catch { return send(res, 400, { error: 'bad path' }); }
    let st;
    try { st = statSync(file); } catch { return send(res, 404, 'Not found', 'text/plain'); }
    if (!st.isFile() || file.endsWith(sep + 'release.json')) return send(res, 404, 'Not found', 'text/plain');
    const headers = { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache', 'accept-ranges': 'bytes' };
    // Range requests: Chrome streams video this way.
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]);
      let end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (start >= st.size || start > end) {
        res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end();
      }
      res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'content-length': st.size });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  } catch (e) {
    log(`request error: ${e.message}`);
    if (!res.headersSent) send(res, 500, { error: 'server error' }); else res.end();
  }
});

// ---------- the Kiosk Remote (over Tailscale) ----------
// Anyone who can reach this address can restart the kiosk, so it listens only on the Tailscale
// address, answers only Tailscale addresses, and refuses requests that another website could forge.
const sys32 = (...p) => join(process.env.SystemRoot || 'C:\\Windows', 'System32', ...p);
const isTailscale = ip => { const m = /^(?:::ffff:)?100\.(\d+)\.\d+\.\d+$/.exec(ip || ''); return !!m && +m[1] >= 64 && +m[1] <= 127; };
function tailscaleAddress() {
  if (cfg.remoteHost) return cfg.remoteHost;
  for (const [name, addrs] of Object.entries(networkInterfaces()))
    if (/tailscale/i.test(name)) for (const a of addrs) if (a.family === 'IPv4' && isTailscale(a.address)) return a.address;
  return null;
}
// Off Windows (testing) the restarts are only logged.
function run(exe, args) {
  if (!WIN) { log(`(not Windows) would run: ${exe} ${args.join(' ')}`); return 0; }
  const r = spawnSync(sys32(exe), args, { encoding: 'utf8', windowsHide: true, timeout: 20000 });
  if (r.status !== 0) log(`${exe} ${args.join(' ')}: exit ${r.status} ${(r.stderr || r.error?.message || '').trim()}`);
  return r.status;
}
function remoteStatus() {
  let freeGB = null;
  try { const d = statfsSync(cfg.root); freeGB = Math.round(d.bavail * d.bsize / 1e9); } catch {}
  return { ...status(), now: Date.now(), bootedAt: Math.round(Date.now() - uptime() * 1000), agentStartedAt: startedAt,
    lastBeatAt: page.lastBeat || null, checking, canRollBack: haveRelease(state.previous), freeGB };
}
function recentLog() {
  const names = readdirSync(LOG_DIR).filter(n => /^agent-\d{4}-\d\d-\d\d\.log$/.test(n)).sort().slice(-2);
  const lines = names.flatMap(n => readFileSync(join(LOG_DIR, n), 'utf8').split('\n').filter(Boolean));
  return lines.slice(-40).reverse();
}
function trustedRequest(req) {
  // The Host check stops a website from pointing its own name at this address (DNS rebinding).
  const host = (req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  const hostOk = /^[\d.]+$/.test(host) || /^[a-z0-9-]+$/.test(host) || host.endsWith('.ts.net');
  return hostOk && (cfg.remoteHost ? true : isTailscale(req.socket.remoteAddress));
}
const remote = createServer((req, res) => {
  try {
    if (!trustedRequest(req)) return send(res, 403, { error: 'not allowed' });
    const url = new URL(req.url, 'http://localhost'), p = url.pathname;
    if (req.method === 'GET') {
      if (p === '/') return send(res, 200, readFileSync(join(HERE, 'remote.html'), 'utf8'), TYPES['.html']);
      if (p === '/visitors') return send(res, 200, readFileSync(join(HERE, 'visitors.html'), 'utf8'), TYPES['.html']);
      if (p === '/api/visitors') return send(res, 200, visitorResults(url.searchParams.get('view')));
      if (p === '/visits.csv') {
        res.setHeader('content-disposition', `attachment; filename="kiosk-visits-${localTime(Date.now()).day}.csv"`);
        return send(res, 200, visitsCsv(), 'text/csv; charset=utf-8');
      }
      if (p === '/icon.png') { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-cache' }); return res.end(readFileSync(join(HERE, 'remote-icon.png'))); }
      if (p === '/app.webmanifest') return send(res, 200, { name: 'Kiosk Remote', short_name: 'Kiosk Remote', start_url: '/', display: 'standalone',
        background_color: '#eef4fc', theme_color: '#eef4fc', icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png' }] }, 'application/manifest+json');
      if (p === '/api/status') return send(res, 200, remoteStatus());
      if (p === '/api/log') return send(res, 200, { lines: recentLog() });
      return send(res, 404, { error: 'not found' });
    }
    // Another site's page can't add this header without permission, which is never given.
    if (req.method !== 'POST' || req.headers['x-kiosk-remote'] !== '1') return send(res, 403, { error: 'not allowed' });
    const name = p.replace(/^\/api\//, '');
    log(`remote: ${name}${url.search} from ${req.socket.remoteAddress}`);
    if (name === 'restart-touchscreen') {
      // start-kiosk.ps1 opens Chrome again about 3 seconds after it closes.
      const code = run('taskkill.exe', ['/F', '/T', '/IM', 'chrome.exe']);
      if (code === 128) return send(res, 409, { error: "The touchscreen isn't open on the NUC. Restart the NUC instead." });
      return code === 0 ? send(res, 202, { at: Date.now() }) : send(res, 500, { error: "Windows wouldn't close the touchscreen. Restart the NUC instead." });
    }
    if (name === 'restart-nuc') {
      const code = run('shutdown.exe', ['/r', '/f', '/t', '3', '/c', 'Restart from the Kiosk Remote']);
      return code === 0 ? send(res, 202, { at: Date.now() }) : send(res, 500, { error: "Windows wouldn't restart." });
    }
    if (name === 'restart-agent') {   // run-agent.ps1 starts it again in 3 seconds
      send(res, 202, { at: Date.now() }); setTimeout(() => process.exit(0), 300); return;
    }
    if (name === 'testing') {   // visits in the next 30 minutes are kept as testing; it ends by itself so nobody forgets
      state.testUntil = url.searchParams.get('on') === '0' ? 0 : Date.now() + 30 * 60000; saveState();
      return send(res, 200, { testUntil: state.testUntil || null });
    }
    if (command(name, url, res)) return;
    send(res, 404, { error: 'unknown command' });
  } catch (e) {
    log(`remote error: ${e.message}`);
    if (!res.headersSent) send(res, 500, { error: 'server error' }); else res.end();
  }
});
// Tailscale can come up after the agent, or change address, so keep looking.
let remoteOn = null, firewallSet = false;
remote.on('error', e => { log(`remote: ${e.message}`); remoteOn = null; });
function keepRemoteUp() {
  if (!cfg.remotePort) return;
  const addr = tailscaleAddress();
  if (!addr || (addr === remoteOn && remote.listening)) return;
  if (!firewallSet) {
    // Before listening, so Windows never shows its "allow access" pop-up on the touchscreen.
    const rule = 'name=TWC Kiosk Remote';
    if (WIN) spawnSync(sys32('netsh.exe'), ['advfirewall', 'firewall', 'delete', 'rule', rule], { windowsHide: true, timeout: 20000 });
    firewallSet = run('netsh.exe', ['advfirewall', 'firewall', 'add', 'rule', rule, 'dir=in', 'action=allow', 'protocol=TCP',
      `localport=${cfg.remotePort}`, 'remoteip=100.64.0.0/10']) === 0;
    if (!firewallSet) return;
  }
  const listen = () => { remoteOn = addr; remote.listen(cfg.remotePort, addr, () => log(`Kiosk Remote on http://${addr}:${cfg.remotePort}`)); };
  if (remote.listening) { remote.close(listen); remote.closeAllConnections(); } else listen();
}

// ---------- seed from a folder ----------
async function seed(folder) {
  const dir = resolve(folder);
  const m = JSON.parse(readFileSync(join(dir, 'release.json'), 'utf8'));
  const v = await installRelease(m, async p => readFileSync(safeJoin(dir, p)), dir);
  activate(v, 'seeded from folder');
  saveState();
  console.log(`Seeded release ${v}. It will be shown the next time the agent starts.`);
}

// ---------- start ----------
const [cmd, arg] = process.argv.slice(2);
if (cmd === 'seed') {
  if (!arg) { console.error('usage: node kiosk-agent.mjs seed <folder with release.json>'); process.exit(2); }
  seed(arg).catch(e => { console.error(`Seed failed: ${e.message}`); process.exit(1); });
} else {
  server.listen(cfg.port, '127.0.0.1', () => {
    log(`kiosk agent on http://127.0.0.1:${cfg.port}, showing ${state.current || 'nothing yet'}, updates from ${base}, auto update ${state.autoUpdate ? 'on' : 'off'}`);
  });
  server.on('error', e => { log(`server error: ${e.message}`); process.exit(1); });
  pruneLogs();
  setTimeout(() => checkForUpdate('start'), 5000);
  // Timers re-read cfg each round, so settings from a release take effect without a restart.
  const every = (fn, ms) => { const tick = () => { fn(); setTimeout(tick, ms()); }; setTimeout(tick, ms()); };
  every(() => checkForUpdate(), () => cfg.checkMinutes * 60000);
  setInterval(maybeApply, 15000);
  every(ping, () => cfg.pingSeconds * 1000);
  syncRemote();
  syncScripts();
  selfUpdate();
  try { keepRemoteUp(); } catch (e) { log(`remote: ${e.message}`); }
  setInterval(() => { try { keepRemoteUp(); } catch (e) { log(`remote: ${e.message}`); } }, 20000);
  setInterval(pruneLogs, 6 * 3600000);
  // First install with no internet and no seed: keep serving the "Starting up" page and retrying.
}

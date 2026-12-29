#!/usr/bin/env node
/* Pull the touchscreen copy from Sanity at build time and write content.js.
 *
 * The page stays a static site: content.js sets window.TWC_CONTENT, and index.html
 * falls back to the copy built into it when that is null. Images are downloaded next
 * to the other assets (assets/site/cms/, assets/ads/cms/) so the booth never needs the internet.
 *
 *   node scripts/build-content.mjs                  fetch from Sanity (used by `npm run build` on Vercel)
 *   node scripts/build-content.mjs --fixture f.json use a saved query result instead (offline testing)
 *   node scripts/build-content.mjs --reset          write the null content.js (built-in copy only)
 *
 * If Sanity can't be reached the build fails, so Vercel keeps the last good deploy live.
 * Set CMS_OPTIONAL=1 to keep the existing content.js and carry on instead.
 */
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT = process.env.SANITY_PROJECT_ID || 'hlmnre7c';
const DATASET = process.env.SANITY_DATASET || 'production';
const API = '2025-02-19';
const OUT = join(ROOT, 'content.js');
const DIRS = { site: join(ROOT, 'assets/site/cms'), ads: join(ROOT, 'assets/ads/cms') };

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); // **bold**
const lines = (s) => esc(s).replace(/\n/g, '<br>');
const stat = (s) => [esc(s?.value), esc(s?.unit), esc(s?.label), esc(s?.source), '', esc(s?.shortLabel)];
const decimals = (n) => { const m = String(n ?? '').match(/\.(\d+)/); return m ? m[1].length : 0; };

async function fetchContent() {
  const query = await readFile(join(ROOT, 'scripts/query.groq'), 'utf8');
  const url = `https://${PROJECT}.api.sanity.io/v${API}/data/query/${DATASET}?perspective=published&query=${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Sanity query failed: ${res.status} ${await res.text()}`);
  return (await res.json()).result;
}

const exists = (p) => access(p).then(() => true, () => false);
const jobs = [];
/* Queue an image or video download and return its path relative to the folder the page reads it from. */
function asset(url, where = 'site', { png = false, keepColor = false } = {}) {
  if (!url) return null;
  const base = url.split('/').pop().split('?')[0];
  let name = png ? base.replace(/\.[a-z0-9]+$/i, '.png') : base;
  // The light theme (7c) turns site logos into dark silhouettes unless the file ends in -t.png; brand logos keep their colour.
  if (keepColor) name = name.replace(/\.[a-z0-9]+$/i, '-t$&');
  const file = join(DIRS[where], name);
  jobs.push((async () => {
    if (await exists(file)) return;
    const res = await fetch(url + (png ? '?fm=png' : ''), { signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`Download failed: ${url} (${res.status})`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
  })());
  return 'cms/' + name;
}

/* A number setting: whole, inside its limits, or null (the page then uses its built-in value). */
const setting = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null);

function need(doc, name) {
  if (!doc) throw new Error(`Missing published document: ${name}. Publish it in the Studio.`);
  return doc;
}

function transform(r) {
  const who = need(r.who, 'Who we are'), work = need(r.work, 'How to work with us'),
    wired = need(r.wired, 'Wired for Weather'), act = need(r.act, 'Weather in action'), succ = need(r.succ, 'Success stories');
  const loop = (s) => ({ l: esc(s?.progressLabel), ey: esc(s?.eyebrow), hd: [esc(s?.headline), esc(s?.headlineBold)], stats: (s?.stats || []).map(stat) });

  const fmt = {};
  for (const f of work.formats || []) fmt[f.key] = { l: esc(f.label), tag: esc(f.tag), s: esc(f.description), hide: !!f.hidden };

  const minds = {};
  for (const m of wired.mindsets || []) {
    const pos = m.hotspot ? `${Math.round(m.hotspot.x * 100)}% ${Math.round(m.hotspot.y * 100)}%` : 'center';
    minds[m.key] = { name: esc(m.name), label: esc(m.weather), head: esc(m.headline), pre: esc(m.statPrefix), val: m.statValue ?? null,
      unit: esc(m.statUnit), stat: esc(m.statLabel), opp: esc(m.opportunity), img: m.image ? [asset(m.image), pos] : null };
  }

  const uc = {};
  for (const u of (act.useCases || []).filter(Boolean)) {
    if (!u.key) continue;
    const isAd = u.creativeType === 'ad';
    uc[u.key] = { l: esc(u.label), k: esc(u.industry), seg: esc(u.audience), on: esc(u.switchOn), ask: esc(u.question),
      idx: esc(u.indexName), mk: (u.topMarkets || []).map((m) => [esc(m.city), Math.max(0, Math.min(100, +m.score || 0))]),
      cond: (u.conditions || []).map((c) => [esc(c.value), esc(c.unit), esc(c.label), Math.max(0, Math.min(100, +c.fill || 0))]),
      mind: u.mindset || 'creating', ch: esc(u.channels),
      ...(isAd ? { ad: asset(u.creative, 'ads'), brand: esc(u.brand) } : { img: asset(u.creative), line: esc(u.line) }) };
  }

  const cases = {};
  for (const c of (succ.stories || []).filter(Boolean)) {
    if (!c.key) continue;
    cases[c.key] = { brand: esc(c.brand), ind: esc(c.industry), head: [esc(c.headline), esc(c.headlineBold)],
      card: [esc(c.cardStat?.value), esc(c.cardStat?.unit), esc(c.cardStat?.label)],
      story: { val: c.storyValue ?? null, dec: decimals(c.storyValue), pre: esc(c.storyPrefix), unit: esc(c.storyUnit), label: esc(c.storyLabel), src: esc(c.storySource), note: null },
      support: esc(c.summary), photo: asset(c.photo), logo: asset(c.logo, 'site', { keepColor: true }) };
  }

  return {
    builtAt: new Date().toISOString(),
    kiosk: { wait: setting(r.kiosk?.idleWait, 15, 300), count: setting(r.kiosk?.idleCountdown, 5, 30) },
    tabs: [who.tabLabel, work.tabLabel, wired.tabLabel, act.tabLabel, succ.tabLabel].map(lines),
    who: { users: loop(who.monthlyUsers), usage: loop(who.usage), results: loop(who.proofPoints), showResults: who.showProofPoints !== false, vid: esc(who.videoLabel) },
    work: { ey: esc(work.eyebrow), fmt,
      im: (work.imCreatives || []).filter((c) => c.video && !c.hidden).map((c) => ({ v: asset(c.video, 'ads'), p: asset(c.poster, 'ads'), t: esc(c.title), g: esc(c.group), n: esc(c.note) })),
      meas: (work.measurementAreas || []).map((m) => [esc(m.title), esc(m.description), esc(m.partners)]),
      on: { btn: esc(work.onPlatformButton), hd: esc(work.onPlatformHeadline), intro: rich(work.onPlatformIntro) },
      off: { btn: esc(work.offPlatformButton), hd: esc(work.offPlatformHeadline), items: (work.offPlatformItems || []).map((i) => [esc(i.title), esc(i.description)]), film: esc(work.filmTitle) },
      data: { btn: esc(work.dataButton), hd: esc(work.dataHeadline), lead: esc(work.dataLead), points: (work.dataPoints || []).map(rich) },
      partners: (work.partners || []).filter((p) => p.logo).map((p) => [asset(p.logo, 'site', { png: true }).replace(/\.png$/, ''), esc(p.name)]) },
    wired: { ey: esc(wired.eyebrow), hd: [esc(wired.headline), esc(wired.headlineBold)], stats: (wired.stats || []).map(stat), sub: esc(wired.subline), mindLabel: esc(wired.mindsetsLabel), minds },
    act: { ey: esc(act.eyebrow), hd: [esc(act.headline), esc(act.headlineBold)], intro: esc(act.intro), foot: esc(act.footnote), uc },
    succ: { ey: esc(succ.eyebrow), hd: [esc(succ.headline), esc(succ.headlineBold)], cases },
  };
}

async function main() {
  if (flag('--reset')) {
    await writeFile(OUT, '/* No CMS content: index.html uses its built-in copy. Run `npm run build` to pull from Sanity. */\nwindow.TWC_CONTENT=null;\n');
    return console.log('content.js reset to built-in copy');
  }
  const fx = flag('--fixture');
  let raw;
  try {
    raw = fx ? JSON.parse(await readFile(fx, 'utf8')) : await fetchContent();
  } catch (e) {
    if (process.env.CMS_OPTIONAL) { console.warn(`[content] ${e.message}\n[content] CMS_OPTIONAL is set: keeping the existing content.js`); return; }
    throw e;
  }
  await mkdir(DIRS.site, { recursive: true });
  await mkdir(DIRS.ads, { recursive: true });
  const content = transform(raw);
  await Promise.all(jobs);
  await writeFile(OUT, `/* Generated from Sanity (${PROJECT}/${DATASET}) by scripts/build-content.mjs. Do not edit by hand. */\nwindow.TWC_CONTENT=${JSON.stringify(content)};\n`);
  console.log(`[content] wrote content.js: ${Object.keys(content.act.uc).length} use cases, ${Object.keys(content.succ.cases).length} stories, ${content.work.partners.length} partners, ${content.work.im.length} IM videos`);
}

main().catch((e) => { console.error(`[content] ${e.message}`); process.exit(1); });

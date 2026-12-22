// Writes release.json: the list of files the booth kiosk needs, with sizes and SHA-256 hashes.
// Runs after build-content.mjs (npm run build). Vercel serves it next to the site, and the
// kiosk agent on the booth NUC uses it to download a new release and verify every file.
// The version is a hash of the file list, so a rebuild with no changes is the same version.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Everything the page loads. Keep in step with index.html if it starts loading new folders.
// kiosk/kiosk-agent.mjs and the Kiosk Remote page ride along so the NUC's agent updates itself.
const INCLUDE = ['index.html', 'content.js', 'skies7e.js', 'twc-primitives.css', 'twc-tokens.css', 'fonts', 'assets', 'kiosk/kiosk-agent.mjs',
  'kiosk/remote.html', 'kiosk/visitors.html', 'kiosk/remote-icon.png', 'kiosk/windows/start-kiosk.ps1', 'kiosk/windows/run-agent.ps1'];
const SKIP = /(^|\/)(\.|Thumbs\.db$|desktop\.ini$)|\.csv$/;

function walk(p, out) {
  const st = statSync(p);
  if (st.isDirectory()) for (const n of readdirSync(p).sort()) walk(join(p, n), out);
  else {
    const rel = relative(ROOT, p).split(sep).join('/');
    if (!SKIP.test(rel)) out.push(rel);
  }
  return out;
}

const files = INCLUDE.flatMap(p => walk(join(ROOT, p), [])).map(path => {
  const buf = readFileSync(join(ROOT, path));
  return { path, size: buf.length, sha256: createHash('sha256').update(buf).digest('hex') };
});
const version = createHash('sha256').update(files.map(f => f.path + ':' + f.sha256).join('\n')).digest('hex').slice(0, 12);
const release = {
  version,
  builtAt: new Date().toISOString(),
  commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null,
  entry: 'index.html',
  // Booth settings (kiosk/settings.json). The NUC applies them as soon as it reads this file.
  settings: existsSync(join(ROOT, 'kiosk/settings.json')) ? JSON.parse(readFileSync(join(ROOT, 'kiosk/settings.json'), 'utf8')) : {},
  files,
};
writeFileSync(join(ROOT, 'release.json'), JSON.stringify(release, null, 1) + '\n');
const mb = files.reduce((s, f) => s + f.size, 0) / 1e6;
console.log(`release.json: version ${version}, ${files.length} files, ${mb.toFixed(1)} MB`);

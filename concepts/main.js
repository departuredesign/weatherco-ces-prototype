// Concept comps for the kiosk. 1 Skylight, 2 Fogged glass; 0 opens the current kiosk.
// Left and right arrows walk through the three key screens. Temporary: remove before the show.
import { BUILT, SECTIONS } from './lib.js';
const stage = document.getElementById('stage'), key = document.getElementById('key');
const LIST = [['skylight', 'Skylight'], ['fog', 'Fogged glass']];
const fit = () => { const k = Math.min(innerWidth / 1920, innerHeight / 1080); stage.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px,${(innerHeight - 1080 * k) / 2}px) scale(${k})`; stage._k = k };
addEventListener('resize', fit); fit();
let live = null, sec = 'who', cur = 0, busy = false, timer;
export const say = (t, ms = 2200) => { key.textContent = t; key.hidden = false; clearTimeout(timer); timer = setTimeout(() => key.hidden = true, ms) };
async function open(i, s = sec) {
  if (busy) return; busy = true;
  try {
    live && live.stop(); stage.innerHTML = ''; cur = i; sec = s;
    const m = await import(`./${LIST[i][0]}.js`);
    live = await m.start(stage, s, { onSection: x => { sec = x; hash() }, missing: x => say(`“${SECTIONS.find(y => y[0] === x)[1]}” is not part of this comp yet`) });
    hash(); if (!location.search.includes('clean')) say(`${i + 1}  ${LIST[i][1]}     Press 1 or 2 to switch concepts, 0 for the current kiosk`);
  } catch (e) { console.error(e); say('This concept could not start: ' + e.message, 9000) }
  busy = false;
}
const hash = () => history.replaceState(null, '', `#${cur + 1}-${sec}`);
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.key >= '1' && e.key <= '2') open(+e.key - 1);
  else if (e.key === '0') location.href = './';
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') live && live.go(BUILT[(BUILT.indexOf(sec) + (e.key === 'ArrowRight' ? 1 : 2)) % 3]);
});
stage.addEventListener('contextmenu', e => e.preventDefault());
const m = location.hash.match(/^#([12])(?:-(\w+))?/);
document.fonts.ready.then(() => open(m ? +m[1] - 1 : 0, m && BUILT.includes(m[2]) ? m[2] : 'who'));

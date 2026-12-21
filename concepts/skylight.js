// Concept 1, Skylight: a white room with one arched opening. Turning the sky relights the room.
import { A, SECTIONS, BUILT, MOODS, BRIEFS, tx, hit, Pass, load, tween, ease, hex } from './lib.js';
const CX = 960, CY = 1000, R = 800, RIM = 920;
const FS = `
uniform sampler2D tA,tB;uniform vec2 tAs,tBs,uFA,uFB;uniform vec3 cA,cB;uniform float uTurn,uHazeA,uHazeB,uLiftA,uLiftB,uDriftA,uDriftB,uAct,uGauge,uGaugeOn,uPark;
vec3 sky(sampler2D t,vec2 ts,vec2 f,vec2 q,float drift,float lift){
  vec2 u=cover(q,vec2(0.,-360.),vec2(1700.,960.),ts,f);
  // two-phase flow so a still sky drifts without a visible loop
  vec2 fl=(vec2(fbm(u*3.+1.7),fbm(u*3.+9.2))-.5)*.05+vec2(.028,-.004);
  float a=fract(uT*.035),b=fract(a+.5);
  vec3 s=mix(texture(t,u+fl*(a-.5)*drift).rgb,texture(t,u+fl*(b-.5)*drift).rgb,abs(1.-2.*a));
  return mix(s,vec3(.955,.98,1.),lift*smoothstep(900.,120.,length((q+vec2(0.,330.))*vec2(.8,1.25))));
}
void main(){
  vec2 p=P-vec2(${CX}.,${CY}.);float r=length(p);
  float an=uTurn*PI,c=cos(an),s=sin(an);vec2 q=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
  float sel=smoothstep(-170.,170.,q.y-260.*c);
  float selW=smoothstep(-700.,700.,q.y-760.*c);
  vec3 lite=mix(cA,cB,selW);
  // the wall
  float wd=max(r-${RIM}.,0.);
  vec3 wall=mix(vec3(.945,.962,.984),vec3(.985,.992,1.),smoothstep(1500.,900.,r));
  wall=mix(wall,wall*mix(vec3(1.),lite,1.12),exp(-wd/330.));
  wall*=1.-.13*exp(-wd/26.)-.10*exp(-wd/110.)*smoothstep(-300.,900.,p.x*.4-p.y*-.2+300.);
  vec3 col=wall;
  // the thick white rim, lit from inside
  if(r<${RIM}.+1.){
    float k=clamp((r-${R}.)/120.,0.,1.);
    vec3 rim=mix(vec3(.975,.985,1.),vec3(1.),smoothstep(.1,.7,k));
    rim=mix(rim,rim*mix(vec3(1.),lite,.85),(1.-k)*(1.-k)*.9+.06);
    float side=dot(normalize(p),normalize(vec2(.55,-.85)));
    rim*=1.-.09*smoothstep(.72,1.,k)*(.5+.5*side)-.05*smoothstep(.1,0.,k);
    rim+=.05*smoothstep(.86,.97,k)*smoothstep(1.,.97,k)*(.5-.5*side);
    // light under the active name
    float ang=atan(p.x,-p.y),da=ang-uAct;
    float gl=exp(-da*da/.013);
    rim=mix(rim,mix(vec3(.2,.69,1.),vec3(.06,.38,.996),exp(-da*da/.004)),gl*exp(-k*k*26.)*.95*uPark);
    col=mix(rim,col,smoothstep(-1.,1.,r-${RIM}.));
  }
  // the opening
  if(r<${R}.+1.){
    vec3 a=sky(tA,tAs,uFA,q,uDriftA,uLiftA),b=sky(tB,tBs,uFB,-q,uDriftB,uLiftB);
    vec3 k=mix(a,b,sel);
    float hz=mix(uHazeA,uHazeB,sel);
    k=mix(k,vec3(.975,.988,1.),smoothstep(860.,1070.,P.y)*.9*(1.-hz)+hz*smoothstep(590.,775.,P.y)*.955);
    // the wall's thickness shades the top of the view
    float d=${R}.-length(p-vec2(0.,34.));
    k*=mix(vec3(1.),vec3(.42,.5,.68),.62*exp(-max(d,0.)/34.)*smoothstep(200.,-700.,p.y));
    float d0=${R}.-r;k=mix(k,k*vec3(.75,.82,.93),.6*smoothstep(7.,0.,d0));
    // the gauge: light filling the arch
    if(uGaugeOn>.001){
      float t=(atan(p.x,-p.y)+PI/2.)/PI;if(p.y>0.)t=p.x<0.?0.:1.;
      float on=smoothstep(uGauge+.004,uGauge-.004,t);
      float band=smoothstep(14.,11.5,abs(d0-34.));
      vec3 ink=mix(vec3(0.,.176,.61),vec3(.06,.38,.996),smoothstep(0.,.55,t));ink=mix(ink,vec3(.2,.72,1.),smoothstep(.5,1.,t));
      k=mix(k,vec3(1.),band*(1.-on)*.55*uGaugeOn);
      k=mix(k,ink,on*exp(-max(d0-46.,0.)/70.)*.5*uGaugeOn*step(34.,d0));
      k=mix(k,ink,band*on*uGaugeOn);
      float ta=(uGauge-.5)*PI;vec2 tip=vec2(sin(ta),-cos(ta))*766.;float td=length(p-tip);
      k=mix(k,vec3(1.),(smoothstep(24.,21.,td)+.55*exp(-td/36.))*uGaugeOn);
      k=mix(k,vec3(.2,.72,1.),smoothstep(12.,10.,td)*uGaugeOn);
    }
    col=mix(k,col,smoothstep(-1.,1.,r-${R}.));
  }
  o=vec4(col+(h21(gl_FragCoord.xy)-.5)*.012,1.);
}`;
// The skies. c: the light each one throws on the room
const V = {
  users: { img: 'sky-gen-cumulus.jpg', f: [.5, .3], c: '#b4dbff', lift: .62, drift: 1 },
  users2: { img: 'sky-gen-clearing.jpg', f: [.5, .2], c: '#cfdffb', lift: .5, drift: 1 },
  usage: { img: 'photo-gold-mountains.jpg', f: [.5, .35], c: '#ffd79a', lift: .62, drift: .5 },
  wired: { img: 'sky-gen-shower.jpg', f: [.5, .2], c: '#a9d4ff', lift: .5, drift: 1 },
  sunny: { img: MOODS[0].img, f: [.5, .37], c: '#ffe08a', haze: 1 },
  overcast: { img: MOODS[1].img, f: [.5, .62], c: '#ffcfa0', haze: 1 },
  cold: { img: MOODS[2].img, f: [.42, .8], c: '#c3d6ec', haze: 1 },
  heat: { img: MOODS[3].img, f: [.5, .7], c: '#f7cf95', haze: 1 },
  auto: { img: 'sky-gen-clearing.jpg', f: [.5, .2], c: '#c9e2ff', lift: .85, drift: 1 },
  stream: { img: 'sky-gen-shower.jpg', f: [.9, .2], c: '#a4c9f2', lift: .85, drift: 1 },
  cpg: { img: 'photo-gold-mountains.jpg', f: [.5, .3], c: '#ffd08a', lift: .8, drift: .5 },
  pharma: { img: 'photo-storm-shelf.jpg', f: [.4, .4], c: '#cfd8e2', lift: .85, drift: .6 }
};
const STEPS = { who: [['users', 'Monthly users'], ['usage', 'Usage']], wired: [['wired', 'Why it works'], ...MOODS.map(m => [m.k, m.w])], act: BRIEFS.map(b => [b.k, b.l]) };
const DEG = [-44, -22, 0, 22, 44];

export async function start(stage, sec, hooks) {
  const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080; stage.append(cv);
  const gl = new Pass(cv, FS);
  await Promise.all([...new Set(Object.values(V).map(v => v.img))].map(async n => gl.up(n, await load(n))));
  const S = { sec, step: STEPS[sec][0][0], a: null, b: null, turn: 0, act: DEG[SECTIONS.findIndex(x => x[0] === sec)] * Math.PI / 180, gauge: 0, gaugeOn: 0, dead: false, swap: false, mk: 0, open: false, stopTurn: null, run: 0 };
  S.a = S.b = S.step === 'wired' ? 'wired' : S.step;

  const ui = document.createElement('div'); ui.className = 'layer'; stage.append(ui);
  const pt = (d, r) => { const a = d * Math.PI / 180; return [CX + r * Math.sin(a), CY - r * Math.cos(a)] };
  const seg = d => { const [a, b] = [d - 11, d + 11], p = [pt(a, R - 6), pt(a, RIM + 34), pt(b, RIM + 34), pt(b, R - 6)].map(x => x.map(n => n.toFixed(1)).join(' ')); return `M${p[0]}L${p[1]}A${RIM + 34} ${RIM + 34} 0 0 1 ${p[2]}L${p[3]}A${R - 6} ${R - 6} 0 0 0 ${p[0]}Z` };
  const [x0, y0] = pt(-75, 851), [x1, y1] = pt(75, 851);
  ui.innerHTML = `<img class="logo" src="${A}brand-2ink.svg" alt="The Weather Company" style="left:64px;top:56px;width:150px">
  <svg style="position:absolute;inset:0" width="1920" height="1080"><defs><path id="arc" d="M${x0} ${y0}A851 851 0 0 1 ${x1} ${y1}"/></defs>
  ${SECTIONS.map(([k, l], i) => `<g class="nm" data-a="sec" data-v="${k}" role="button" tabindex="0" aria-label="${l}" style="pointer-events:auto;cursor:pointer;outline-offset:-8px"><path d="${seg(DEG[i])}" fill="transparent"/><text font-size="30" text-anchor="middle"><textPath href="#arc" startOffset="${(DEG[i] + 75) / 150 * 100}%">${l}</textPath></text></g>`).join('')}</svg>
  <div class="steps" style="position:absolute;left:0;right:0;top:958px;height:104px;display:flex;justify-content:center;gap:8px"></div><div id="scrs"></div>
  <style>.nm text{font-weight:500;fill:#002d9c;transition:fill .5s}.nm.on text{fill:#001141;font-weight:600}
  .stp{position:relative;pointer-events:auto;height:104px;padding:0 34px;background:none;border:0;font:500 28px "IBM Plex Sans";color:#3a4658;cursor:pointer;transition:color .4s}.stp.on{color:#001141;font-weight:600}
  .ps{position:absolute;left:0;top:0;transform-origin:0 0;transition:transform 1.1s cubic-bezier(.6,0,.15,1),opacity .5s;white-space:nowrap}
  .ask{transition:opacity .5s,transform .8s cubic-bezier(.6,0,.15,1)}</style>`;
  const scrs = ui.querySelector('#scrs'), steps = ui.querySelector('.steps');

  const screen = {
    users: () => {
      const st = [['300', 'monthly active users, global', 'The Weather Company'], ['120', 'monthly active users, US', 'Amplitude']];
      const big = S.swap ? 1 : 0;
      return tx(960, 350, 50, 'Every month, the world checks', { a: 'c', c: 'num0' }) + tx(960, 410, 50, '<span class="sb roy">the weather with us.</span>', { a: 'c', d: 80 })
        + `<div class="in" style="position:absolute;inset:0;--d:160ms">` + st.map((s, i) => `<div class="ps" data-ps="${i}" style="transform:${pose(i === big)}"><div class="num" style="font-size:340px;line-height:1">${s[0]}<span style="font-size:170px;letter-spacing:-.02em">M+</span></div></div>`).join('')
        + `<div class="ps lb" data-lb style="opacity:1">${labels(st, big)}</div></div>` + hit(1290, 600, 400, 260, 'swap', '', 'Show the other number large');
    },
    usage: () => tx(960, 350, 50, 'Not just a visit.', { a: 'c' }) + tx(960, 410, 50, '<span class="sb roy">A daily habit.</span>', { a: 'c', d: 80 })
      + tx(430, 740, 340, '43<span style="font-size:170px">%</span>', { c: 'num', d: 160 }) + tx(440, 802, 32, 'of days each month, our active app audience engages with us directly', { c: 'rg', w: 640, lh: 1.25, d: 220 }) + tx(440, 884, 20, 'Amplitude', { c: 'src', d: 260 })
      + tx(1290, 740, 170, '3x', { c: 'num', d: 260 }) + tx(1296, 802, 28, 'visits a day, on average', { c: 'rg', d: 300 }) + tx(1296, 842, 20, 'The Weather Company', { c: 'src', d: 340 }),
    wired: () => tx(960, 350, 68, 'Humans are', { a: 'c' }) + tx(960, 426, 68, '<span class="sb roy">wired for weather.</span>', { a: 'c', d: 80 })
      + tx(330, 690, 210, '90<span style="font-size:110px">%</span>', { c: 'num', d: 160 }) + tx(338, 750, 30, 'of decisions are made subconsciously', { c: 'rg', w: 520, lh: 1.25, d: 220 }) + tx(338, 836, 20, 'Neuro-Insight, Apr 2025', { c: 'src', d: 260 })
      + tx(1050, 690, 210, '~20<span style="font-size:110px">%</span>', { c: 'num', d: 240 }) + tx(1058, 750, 30, 'higher ROI when creative matches the mindset', { c: 'rg', w: 520, lh: 1.25, d: 300 }) + tx(1058, 836, 20, 'Neuro-Insight, Apr 2025', { c: 'src', d: 340 }),
    mood: k => {
      const m = MOODS.find(x => x.k === k);
      return tx(300, 830, 132, m.m, { c: 'num', d: 420 }) + tx(306, 888, 28, m.line, { c: 'rg', w: 500, lh: 1.25, d: 480 })
        + (m.v ? tx(900, 830, 132, m.v.replace('%', '<span style="font-size:76px">%</span>'), { c: 'num roy', d: 500 }) + tx(906, 888, 28, m.l, { c: 'rg', w: 330, lh: 1.25, d: 560 }) : tx(930, 790, 40, m.l, { d: 500, w: 330, lh: 1.15 }))
        + tx(1300, 800, 28, m.opp, { c: 'rg', w: 350, lh: 1.32, d: 580 });
    },
    brief: k => {
      const b = BRIEFS.find(x => x.k === k);
      return `<div class="ask" data-ask style="position:absolute;inset:0">${tx(960, 540, 68, b.ask, { a: 'c', w: 1120, lh: 1.18, d: 300 })}${tx(960, 420, 24, 'Sample brief', { a: 'c', c: 'md roy', d: 300 })}</div><div data-line></div><div data-res></div>`;
    }
  };
  const pose = big => big ? 'translate(330px,442px) scale(1)' : 'translate(1310px,656px) scale(.294)';
  const labels = (st, b) => tx(340, 802, 34, st[b][1], { c: 'rg' }) + tx(341, 842, 20, st[b][2], { c: 'src' }) + tx(1314, 790, 26, st[1 - b][1], { c: 'rg' }) + tx(1314, 826, 20, st[1 - b][2], { c: 'src' });

  function show() {
    const old = scrs.lastElementChild; [...scrs.children].forEach(x => { x.classList.add('out'); setTimeout(() => x.remove(), 340) });
    const d = document.createElement('div'); d.className = 'scr'; const k = S.step;
    d.innerHTML = S.sec === 'act' ? screen.brief(k) : screen[k] ? screen[k]() : screen.mood(k); scrs.append(d);
    [...steps.children].forEach(b => { const on = b.dataset.v === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) });
    S.run++; if (S.sec === 'act') agent(d, S.run); else tween(400, t => S.gaugeOn = Math.min(S.gaugeOn, 1 - t));
    return old;
  }
  // The agent: the question, three findings in passing, then the light fills to the score
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function agent(d, run) {
    const b = BRIEFS.find(x => x.k === S.step), ok = () => run === S.run && !S.dead; S.mk = 0; S.open = false;
    tween(300, t => S.gaugeOn = Math.min(S.gaugeOn, 1 - t));
    const line = d.querySelector('[data-line]');
    await wait(1500);
    for (const l of [`Audience: ${b.seg}`, `Switch on: ${b.on}`, `Hold spend: ${b.hold}`]) { if (!ok()) return; line.innerHTML = `<div class="scr">${tx(960, 770, 32, l, { a: 'c', c: 'rg sec' })}</div>`; await wait(850) }
    if (!ok()) return; line.innerHTML = ''; const q = d.querySelector('[data-ask]'); q.style.opacity = 0; q.style.transform = 'translateY(-60px)';
    S.gauge = 0; tween(300, t => S.gaugeOn = t); result(d, b, true);
  }
  let stopG = null;
  function result(d, b, first) {
    const box = d.querySelector('[data-res]'), [c, v] = b.mk[S.mk], side = b.mk.map((m, i) => i).filter(i => i !== S.mk);
    stopG && stopG(); const from = S.gauge;
    if (S.open) {
      box.innerHTML = `<div class="scr">` + tx(420, 580, 190, v, { c: 'num' }) + tx(430, 636, 36, c, { c: 'md' }) + tx(430, 678, 26, b.idx, { c: 'rg sec' })
        + [['Your audience', b.seg], ['Switch on', b.on], ['Hold spend', b.hold]].map((f, i) => tx(430, 752 + i * 62, 28, `<span class="roy md" style="display:inline-block;width:210px">${f[0]}</span>${f[1]}`, { c: 'rg', d: 120 + i * 60 })).join('')
        + `<div class="in" style="--d:160ms;position:absolute;left:1010px;top:400px;width:480px;height:510px;border-radius:240px 240px 0 0;overflow:hidden;box-shadow:0 40px 80px rgba(0,17,65,.24)"><img alt="" src="${A}${b.ad || b.img}" style="width:100%;height:100%;object-fit:cover;object-position:50% ${b.k === 'auto' ? 72 : 50}%">${b.ad ? '' : `<div style="position:absolute;left:0;right:0;bottom:0;padding:120px 40px 40px;text-align:center;color:#fff;font-size:36px;background:linear-gradient(transparent,rgba(0,17,65,.72))">${b.line}</div>`}</div></div>` + hit(400, 400, 560, 530, 'back', '', 'Back to the score');
      return;
    }
    box.innerHTML = `<div class="scr">` + tx(960, 372, 30, b.idx + ', top markets', { a: 'c', c: 'rg' }) + tx(960, 730, 400, `<span data-n>${first ? 0 : v}</span>`, { a: 'c', c: 'num' }) + tx(960, 800, 44, c, { a: 'c', c: 'md' }) + tx(960, 852, 26, 'See the creative', { a: 'c', c: 'md roy', d: 900 })
      + side.map((m, i) => tx(i ? 1470 : 450, 730, 110, b.mk[m][1], { a: 'c', c: 'num', d: 200 + i * 80 }) + tx(i ? 1470 : 450, 784, 30, b.mk[m][0], { a: 'c', c: 'rg', d: 240 + i * 80 })).join('') + `</div>`
      + hit(660, 420, 600, 460, 'open', '', `${c}, ${v}. See the creative`) + side.map((m, i) => hit(i ? 1320 : 300, 600, 300, 230, 'mk', m, b.mk[m][0])).join('');
    const n = box.querySelector('[data-n]');
    stopG = tween(first ? 1700 : 900, t => { S.gauge = from + (v / 100 - from) * t; if (first) n.textContent = Math.round(v * t) }, ease.io);
  }

  const order = () => STEPS[S.sec].map(x => x[0]);
  function drawSteps() { steps.innerHTML = STEPS[S.sec].map(([k, l]) => `<button class="stp" data-a="step" data-v="${k}">${l}</button>`).join('') }
  function markNames() { ui.querySelectorAll('.nm').forEach(n => { const on = n.dataset.v === S.sec; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on) }) }
  // Turn the sky from where it is to the next one. dir 1 turns clockwise.
  function turnTo(step, dir, from = 0, ms = 1300) {
    S.stopTurn && S.stopTurn(); if (from === 0) { if (S.turning) { S.a = S.b } S.b = step }
    S.turning = true; S.step = step; show();
    S.stopTurn = tween(ms, t => S.turn = from + (dir - from) * t, ease.io, () => { S.a = S.b; S.turn = 0; S.turning = false });
  }
  function go(k, step) {
    if (!BUILT.includes(k)) return hooks.missing(k);
    if (k === S.sec && !step) return;
    const i = SECTIONS.findIndex(x => x[0] === k), j = SECTIONS.findIndex(x => x[0] === S.sec), a0 = S.act, a1 = DEG[i] * Math.PI / 180;
    S.sec = k; S.swap = false; hooks.onSection(k); drawSteps(); markNames(); tween(900, t => S.act = a0 + (a1 - a0) * t, ease.out); turnTo(STEPS[k][0][0], i > j ? -1 : 1);
  }
  function act(a, v) {
    if (a === 'sec') go(v);
    else if (a === 'step') { if (v !== S.step) turnTo(v, order().indexOf(v) > order().indexOf(S.step) ? -1 : 1) }
    else if (a === 'swap') {
      if (S.turning) return; S.swap = !S.swap; const st = [['300', 'monthly active users, global', 'The Weather Company'], ['120', 'monthly active users, US', 'Amplitude']];
      scrs.querySelectorAll('[data-ps]').forEach((p, i) => p.style.transform = pose((S.swap ? 1 : 0) === i));
      const l = scrs.querySelector('[data-lb]'); l.style.opacity = 0; setTimeout(() => { l.innerHTML = labels(st, S.swap ? 1 : 0); l.style.opacity = 1 }, 560);
      S.b = S.swap ? 'users2' : 'users'; S.turning = true; S.stopTurn = tween(1200, t => S.turn = (S.swap ? -1 : 1) * t, ease.io, () => { S.a = S.b; S.turn = 0; S.turning = false });
    }
    else if (S.sec === 'act') { const d = scrs.lastElementChild, b = BRIEFS.find(x => x.k === S.step); if (a === 'mk') S.mk = +v; if (a === 'open') S.open = true; if (a === 'back') S.open = false; result(d, b) }
  }
  // Drag anywhere to turn the sky by hand; a tap goes to whatever is under it
  let dr = null; const k = () => stage._k || 1;
  const down = e => { if (S.turning) return; dr = { x: e.clientX, t: performance.now(), el: e.target.closest('[data-a]'), mv: false, dir: 0 } };
  const move = e => {
    if (!dr) return; const dx = (e.clientX - dr.x) / k(); if (!dr.mv && Math.abs(dx) < 24) return; dr.mv = true;
    const o = order(), i = o.indexOf(S.step), dir = Math.sign(dx) || 1; if (dir !== dr.dir) { dr.dir = dir; dr.to = o[(i - dir + o.length) % o.length]; S.b = dr.to }
    S.turn = Math.max(-1, Math.min(1, dx / 1500)); dr.v = dx; scrs.style.opacity = Math.max(0, 1 - Math.abs(dx) / 420);
  };
  const up = () => {
    if (!dr) return; const d = dr; dr = null; if (!d.mv) { d.el && act(d.el.dataset.a, d.el.dataset.v); return }
    scrs.style.opacity = 1; const fast = Math.abs(d.v) / (performance.now() - d.t) > .6;
    if (Math.abs(S.turn) > .16 || fast) turnTo(d.to, d.dir, S.turn, 1000); else { const f = S.turn; S.turning = true; tween(400, t => S.turn = f * (1 - t), ease.out, () => { S.b = S.a; S.turning = false }) }
  };
  const keyd = e => { const el = document.activeElement; if ((e.key === 'Enter' || e.key === ' ') && el && el.dataset && el.dataset.a) { e.preventDefault(); act(el.dataset.a, el.dataset.v) } };
  stage.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('keydown', keyd);

  const side = (n, k) => { const v = V[k]; gl.bind('t' + n, v.img); gl.set('uF' + n, v.f); gl.set('c' + n, hex(v.c)); gl.set('uHaze' + n, v.haze || 0); gl.set('uLift' + n, v.lift || 0); gl.set('uDrift' + n, v.drift || 0) };
  (function frame(t) {
    if (S.dead) return; side('A', S.a); side('B', S.b); gl.set('uTurn', S.turn); gl.set('uAct', S.act); gl.set('uPark', 1); gl.set('uGauge', S.gauge); gl.set('uGaugeOn', S.gaugeOn); gl.draw(t / 1000); requestAnimationFrame(frame);
  })(performance.now());
  drawSteps(); markNames(); show();
  return { go, stop() { S.dead = true; S.run++; stage.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('keydown', keyd); gl.g.getExtension('WEBGL_lose_context')?.loseContext() } };
}

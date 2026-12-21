// Concept 2, Fogged glass: the audience is behind the glass. Wipe it, or tap, and they come into focus.
import { A, SECTIONS, BUILT, MOODS, BRIEFS, tx, hit, Pass, load, soft, tween, ease, hex } from './lib.js';
const WIDE = 1408, SPINE = 128, RAD = 118;
const FS = `
uniform sampler2D tS,tF,tAt,tM,tD;uniform vec2 tSs,uFoc;uniform float uX[6];uniform float uAc[5];uniform float uFog,uDig,uEdge,uEdgeOn,uPx,uDrift;uniform vec3 uCl,uTint,uInk;uniform vec4 uH0,uH1;uniform float uHa;
float hold(vec2 p,vec4 h){vec2 d=max(max(h.xy-p,p-h.zw),0.);return h.z>h.x?smoothstep(150.,0.,length(d)):0.;}
void main(){
  vec2 p=P;int j=0;for(int i=1;i<5;i++)if(p.x>=uX[i])j=i;
  float x0=uX[j],x1=uX[j+1],ac=uAc[j];vec3 col;
  // spines: reeded glass over that section's colour
  float lx=p.x-x0,rib=fract(lx/32.);float bend=(rib-.5)*150.;
  vec2 au=vec2((float(j)+.06+.88*fract(clamp((lx+bend)/520.+.2,0.,.999)))/5.,p.y/1080.);
  vec3 sp=texture(tAt,au).rgb;sp=mix(sp,vec3(.945,.97,.992),.58);
  sp*=.93+.13*sin(rib*PI);sp+=.16*smoothstep(.13,.0,abs(rib-.24));
  // the open pane
  vec2 cx=vec2(uPx+${WIDE / 2}.,540.);
  vec2 q=p;float e=2.5;
  vec2 mu=p/vec2(1920.,1080.);
  float m=texture(tM,mu).r;
  vec2 gr=vec2(texture(tM,mu+vec2(e*3./1920.,0.)).r-texture(tM,mu-vec2(e*3./1920.,0.)).r,texture(tM,mu+vec2(0.,e*3./1080.)).r-texture(tM,mu-vec2(0.,e*3./1080.)).r);
  float n=fbm(p*.012),fine=fbm(p*.09);
  float rad=smoothstep(uCl.z,uCl.z-190.,length(p-uCl.xy)+(n-.5)*150.);
  float dg=0.;vec2 dgr=vec2(0.);
  if(uDig>0.){vec2 d2=vec2(2./1920.,0.),d3=vec2(0.,2./1080.);dg=texture(tD,mu).r*uDig;dgr=vec2(texture(tD,mu+d2).r-texture(tD,mu-d2).r,texture(tD,mu+d3).r-texture(tD,mu-d3).r)*uDig;}
  float wob=(fbm(vec2(p.y*.006,3.))-.5)*90.+(fbm(vec2(p.y*.03,9.))-.5)*26.;
  float ed=smoothstep(uEdge+46.,uEdge-46.,p.x+wob)*uEdgeOn;
  float clear=max(max(1.-uFog,rad),max(ed,smoothstep(.12,.72,m+(fine-.5)*.22*step(.02,m))));
  clear*=1.-max(hold(p,uH0),hold(p,uH1))*uHa;
  clear=max(clear,dg);
  q+=gr*46.*(1.-clear*.4)+dgr*26.;
  vec2 u=cover(q+vec2(sin(uT*.05)*26.*uDrift,0.),cx,vec2(${WIDE + 60}.,1120.),tSs,uFoc);
  vec3 sh=texture(tS,u).rgb,bl=texture(tF,u).rgb;
  // condensation: a milky field that still carries the colour behind it
  float dens=.80+.10*n+.03*(fine-.5);
  vec3 fog=mix(bl,uTint,dens);
  fog+=(h21(floor(gl_FragCoord.xy))-.5)*.022;
  sh=mix(sh,mix(uInk*.55,uInk,dot(sh,vec3(.33)))*(.55+.6*sh),dg*.86);
  col=mix(fog,sh,clear);
  // wet edge catches the light
  float rim=clamp(length(gr)*1.5,0.,1.)*(1.-abs(clear*2.-1.));
  col+=vec3(.9,.97,1.)*rim*.20;
  float er=ed*(1.-ed)*4.;col+=er*.10*vec3(1.);
  col+=vec3(1.)*clamp(-dgr.y*.9-dgr.x*.5,0.,1.)*.55-vec3(.12,.10,.05)*clamp(dgr.y+dgr.x*.4,0.,1.)*1.2;
  col=mix(sp,col,smoothstep(0.,.75,ac));
  // panes are thick: a bright cut edge, then a soft shadow on the neighbour
  float dl=p.x-x0,dr=x1-p.x;
  float ln=j>0?smoothstep(3.,1.,dl):0.;
  col=mix(col,vec3(1.),ln*.95);
  col*=1.-.16*exp(-dl/22.)*(j>0?1.:0.)-.10*exp(-dr/14.)*(j<4?1.:0.);
  o=vec4(col,1.);
}`;
const PH = {
  users: { img: 'sky-gen-cumulus.jpg', f: [.2, 0], tint: '#f3f8fd' }, usage: { img: 'photo-gold-mountains.jpg', f: [.5, .4], tint: '#fbf4ea' },
  why: { img: MOODS[0].img, f: [.5, .2], tint: '#f6f8f4' },
  sunny: { img: MOODS[0].img, f: [.5, .34], tint: '#faf5e6' }, overcast: { img: MOODS[1].img, f: [.5, .6], tint: '#eceff4' }, cold: { img: MOODS[2].img, f: [.5, .82], tint: '#f1f6fc' }, heat: { img: MOODS[3].img, f: [.35, .8], tint: '#fcf1e2' },
  auto: { img: BRIEFS[0].img, f: [.5, .9], tint: '#f1f6fc' }, stream: { img: BRIEFS[1].img, f: [.5, .5], tint: '#eceff4' }, cpg: { img: BRIEFS[2].img, f: [.5, .3], tint: '#f8f5ec' }, pharma: { img: BRIEFS[3].img, f: [.62, .4], tint: '#eff4f7' }
};
const SPIMG = ['sky-gen-cumulus.jpg', 'photo-skyline.jpg', MOODS[0].img, MOODS[1].img, 'photo-gold-mountains.jpg'];
const STEPS = { who: [['users', 'Monthly users'], ['usage', 'Usage']], wired: [['why', 'Why it works'], ...MOODS.map(m => [m.k, m.w])], act: BRIEFS.map(b => [b.k, b.l]) };
const edges = i => [0, 1, 2, 3, 4, 5].map(j => j <= i ? j * SPINE : WIDE + (j - 1) * SPINE);

export async function start(stage, sec, hooks) {
  const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080; stage.append(cv);
  const gl = new Pass(cv, FS), idx = s => SECTIONS.findIndex(x => x[0] === s);
  await document.fonts.load('600 400px "IBM Plex Sans"', '0123456789M+%x');
  const names = [...new Set([...Object.values(PH).map(v => v.img), ...SPIMG])];
  await Promise.all(names.map(async n => { const im = await load(n); gl.up(n, im); gl.up('f:' + n, soft(im, 9, 300), { mip: false }) }));
  const at = document.createElement('canvas'); at.width = 1000; at.height = 270; const ax = at.getContext('2d'); ax.filter = 'blur(10px) saturate(1.35)';
  for (let i = 0; i < 5; i++) { const im = await load(SPIMG[i]); ax.save(); ax.beginPath(); ax.rect(i * 200, 0, 200, 270); ax.clip(); const k = Math.max(240 / im.width, 310 / im.height); ax.drawImage(im, i * 200 + 100 - im.width * k / 2, 135 - im.height * k / 2, im.width * k, im.height * k); ax.restore() }
  gl.up('at', at, { mip: false });
  // The wipe mask: strokes fade as the fog creeps back
  const mk = document.createElement('canvas'); mk.width = 480; mk.height = 270; const mx = mk.getContext('2d', { willReadFrequently: false });
  const br = document.createElement('canvas'); br.width = br.height = 80; { const b = br.getContext('2d'), g = b.createRadialGradient(40, 40, 0, 40, 40, 40); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.62, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); b.fillStyle = g; b.fillRect(0, 0, 80, 80) }
  gl.up('mask', mk, { mip: false });
  const dc = document.createElement('canvas'); dc.width = 1920; dc.height = 1080; const dx = dc.getContext('2d'); gl.up('dig', dc, { mip: false });
  const S = { sec, step: STEPS[sec][0][0], x: edges(idx(sec)), ac: [0, 1, 2, 3, 4].map(i => +(i === idx(sec))), px: idx(sec) * SPINE, ph: null, fog: 1, cl: [0, 0, 0], dig: 0, edge: 0, edgeOn: 0, ha: 1, h0: [0, 0, 0, 0], h1: [0, 0, 0, 0], pts: [], dead: false, run: 0, big: 0, why: true, wiped: 0, mk: 0 };
  S.ph = S.step;

  const ui = document.createElement('div'); ui.className = 'layer'; stage.append(ui);
  ui.innerHTML = `${SECTIONS.map(([k, l], i) => `<button class="btn sp" data-a="sec" data-v="${k}" style="left:0;top:0;width:128px;height:1080px"><span>${l}</span></button>`).join('')}<div id="scrs"></div><div class="fs"></div>
  <style>.sp span{position:absolute;left:64px;bottom:64px;writing-mode:vertical-rl;rotate:180deg;translate:-50% 0;font-size:30px;font-weight:500;color:#002d9c;white-space:nowrap;transition:opacity .3s}.sp.on{pointer-events:none}.sp.on span{opacity:0}
  .fs{position:absolute;top:0;left:0}.stp{pointer-events:auto;height:104px;padding:0 30px;background:none;border:0;font:500 28px "IBM Plex Sans";color:#3a4658;cursor:pointer}.stp.on{color:#001141;font-weight:600}.fs .row{position:absolute;left:0;top:952px;width:${WIDE}px;padding-left:50px;display:flex;gap:4px}</style>`;
  const scrs = ui.querySelector('#scrs'), fs = ui.querySelector('.fs'), sps = [...ui.querySelectorAll('.sp')];
  const logo = x => `<img class="logo in" src="${A}brand-2ink.svg" alt="The Weather Company" style="left:${x}px;top:56px;width:150px">`;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const N = [['300M+', 'monthly active users, global', 'The Weather Company'], ['120M+', 'monthly active users, US', 'Amplitude']];
  function digits(t, x, y, s) { dx.fillStyle = '#000'; dx.fillRect(0, 0, 1920, 1080); dx.fillStyle = '#fff'; dx.font = `600 ${s}px "IBM Plex Sans"`; dx.letterSpacing = `${-s * .045}px`; const w = dx.measureText(t).width; if (w > 1290) { s *= 1290 / w; dx.font = `600 ${s}px "IBM Plex Sans"`; dx.letterSpacing = `${-s * .045}px` } dx.fillText(t, x, y); const g = gl.g; g.bindTexture(g.TEXTURE_2D, gl.tex.dig.t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, dc) }

  function put(html) { [...scrs.children].forEach(x => { x.classList.add('out'); setTimeout(() => x.remove(), 340) }); const d = document.createElement('div'); d.className = 'scr'; d.innerHTML = html; scrs.append(d); return d }
  function mark() { fs.innerHTML = `<div class="row">${STEPS[S.sec].map(([k, l]) => `<button class="stp${k === S.step ? ' on' : ''}" data-a="step" data-v="${k}" aria-pressed="${k === S.step}">${l}</button>`).join('')}</div>` }
  const L = x => S.px1 + x;
  const T = (x, y, s, h, o) => tx(L(x), y, s, h, o);
  function hold(a, b) { S.h0 = a ? [L(a[0]), a[1], L(a[2]), a[3]] : [0, 0, 0, 0]; S.h1 = b ? [L(b[0]), b[1], L(b[2]), b[3]] : [0, 0, 0, 0] }

  async function show(first, tap) {
    const run = ++S.run, ok = () => run === S.run && !S.dead, k = S.step; S.px1 = idx(S.sec) * SPINE; S.pts = []; mark();
    // close the glass, change what is behind it, then open
    if (!first) { const f0 = S.fog, c0 = S.cl[2], e0 = S.edgeOn, d0 = S.dig; put(''); tween(460, t => { if (!ok()) return; S.fog = f0 + (1 - f0) * t; S.cl[2] = c0 * (1 - t); S.edgeOn = e0 * (1 - t); S.dig = d0 * (1 - t) }, ease.io); await wait(520); if (!ok()) return }
    S.fog = 1; S.cl = [0, 0, 0]; S.edgeOn = 0; S.dig = 0; S.ph = k; S.ha = 1; S.mode = 'fog';
    if (S.sec === 'who') {
      const u = k === 'users', d = u ? N[S.big] : ['43%', 'of days each month, our active app audience engages with us directly', 'Amplitude'], o = u ? N[1 - S.big] : ['3x', 'visits a day, on average', 'The Weather Company'];
      digits(d[0], S.px1 + (u ? 56 : 60), 720, u ? 520 : 480); hold([60, 740, 1000, 980], [60, 60, 1000, 300]);
      put(logo(L(80)) + T(80, 270, 50, u ? 'Every month, the world checks' : 'Not just a visit.', { d: 60 }).replace('</div>', '</div>') + T(80, 328, 50, `<span class="sb roy">${u ? 'the weather with us.' : 'A daily habit.'}</span>`, { d: 120 })
        + T(84, 794, 32, d[1], { c: 'rg', d: 240, w: u ? 700 : 620, lh: 1.25 }) + T(84, u ? 836 : 878, 20, d[2], { c: 'src', d: 280 }) + T(990, 850, 120, o[0], { c: 'num', d: 340 }) + T(994, 898, 26, o[1], { c: 'rg', d: 380 }) + T(994, 934, 20, o[2], { c: 'src', d: 420 }) + (u ? hit(L(980), 730, 400, 220, 'swap', '', `Show ${o[0]}`) : ''));
      tween(1100, t => { if (ok()) S.dig = t }, ease.io); S.mode = 'wipe';
    } else if (k === 'why') {
      hold([60, 320, 900, 540], [60, 640, 1408, 900]); S.mode = 'why'; S.wiped = 0;
      put(logo(L(80)) + T(80, 400, 96, 'Humans are', { d: 80 }) + T(80, 500, 96, '<span class="sb roy">wired for weather.</span>', { d: 140 })
        + T(80, 760, 190, '90<span style="font-size:100px">%</span>', { c: 'num', d: 240 }) + T(86, 816, 28, 'of decisions are made subconsciously', { c: 'rg', d: 280 }) + T(86, 856, 20, 'Neuro-Insight, Apr 2025', { c: 'src', d: 320 })
        + T(720, 760, 190, '~20<span style="font-size:100px">%</span>', { c: 'num', d: 300 }) + T(726, 816, 28, 'higher ROI when creative matches the mindset', { c: 'rg', d: 340 }) + T(726, 856, 20, 'Neuro-Insight, Apr 2025', { c: 'src', d: 380 }));
    } else if (S.sec === 'wired') {
      const m = MOODS.find(x => x.k === k); hold([-200, 800, 1700, 1200], [-200, -200, 230, 130]); S.mode = 'open';
      put(logo(L(80)) + T(80, 850, 150, m.m, { c: 'num', d: 300 }) + T(86, 912, 28, m.line, { c: 'rg', d: 360, w: 560, lh: 1.25 }) + (m.v ? T(720, 850, 150, m.v.replace('%', '<span style="font-size:84px">%</span>'), { c: 'num roy', d: 380 }) + T(726, 912, 26, m.l, { c: 'rg', d: 420, w: 300, lh: 1.25 }) : T(780, 806, 38, m.l, { d: 380, w: 250, lh: 1.14 })) + T(1090, 806, 26, m.opp, { c: 'rg', d: 460, w: 290, lh: 1.32 }));
      clear(tap || [L(700), 420]);
    } else {
      const b = BRIEFS.find(x => x.k === k); S.mk = 0; hold();
      put(logo(L(80)) + T(80, 330, 26, 'Sample brief', { c: 'md roy' }) + T(80, 440, 84, b.ask, { w: 1180, lh: 1.14, d: 80 }) + `<div class="in" data-line style="--d:0ms"></div>`);
      await wait(1500);
      for (const l of [`Audience: ${b.seg}`, `Switch on: ${b.on}`, `Hold spend: ${b.hold}`]) { if (!ok()) return; scrs.lastElementChild.querySelector('[data-line]').innerHTML = `<div class="scr">${T(84, 800, 34, l, { c: 'rg sec' })}</div>`; await wait(800) }
      if (!ok()) return; split(b); S.mode = 'split';
      S.edge = L(-60); S.edgeOn = 1; const to = L(WIDE * (1 - b.holdN / 100)); S.home = to; tween(1500, t => { if (ok()) S.edge = L(-60) + (to - L(-60)) * t }, ease.io);
    }
  }
  function split(b) {
    const w = WIDE * (1 - b.holdN / 100), [c, v] = b.mk[S.mk], o = b.mk.map((m, i) => i).filter(i => i !== S.mk); 
    put(logo(L(80)) + T(w + 76, 160, 26, 'Sample brief', { c: 'md roy' }) + T(76, 830, 290, v, { c: 'num', d: 500 }) + T(90, 880, 36, `<span class="md">${c}</span>`, { d: 560 }) + T(90, 922, 24, b.idx, { c: 'rg sec', d: 600 })
      + o.map((m, i) => T(520, 740 + i * 118, 84, b.mk[m][1], { c: 'num', d: 620 + i * 60 }) + T(640, 736 + i * 118, 28, b.mk[m][0], { c: 'rg', d: 640 + i * 60 }) + hit(L(490), 656 + i * 118, 330, 114, 'mk', m, b.mk[m][0])).join('')
      + T(w + 70, 330, 150, `${b.holdN}<span style="font-size:84px">%</span>`, { c: 'num', d: 900 }) + T(w + 76, 388, 28, `<span class="roy md">Hold spend</span>`, { d: 940 }) + T(w + 76, 428, 26, b.hold, { c: 'rg', d: 960, w: 380, lh: 1.3 })
      + T(w + 76, 560, 28, `<span class="roy md">Switch on</span>`, { d: 1000 }) + T(w + 76, 600, 26, b.on, { c: 'rg', d: 1020 }) + T(w + 76, 690, 28, `<span class="roy md">Your audience</span>`, { d: 1060 }) + T(w + 76, 730, 26, b.seg, { c: 'rg', d: 1080 }));
    hold([-300, 690, 740, 1200], [-200, -200, 230, 130]);
  }
  function clear(p) { S.cl = [p[0], p[1], 0]; const run = S.run; tween(1200, t => { if (run === S.run) S.cl[2] = 2000 * t }, t => t * t * (3 - 2 * t)) }
  function go(k) {
    if (!BUILT.includes(k)) return hooks.missing(k); if (k === S.sec) return;
    const i = idx(k), e0 = [...S.x], a0 = [...S.ac], p0 = S.px, e1 = edges(i); S.sec = k; S.step = STEPS[k][0][0]; S.big = 0; hooks.onSection(k);
    tween(800, t => { S.x = e0.map((v, j) => v + (e1[j] - v) * t); S.ac = a0.map((v, j) => v + (+(j === i) - v) * t); S.px = p0 + (i * SPINE - p0) * t }, ease.io); show();
  }
  function act(a, v, p) {
    if (a === 'sec') go(v); else if (a === 'step') { if (v !== S.step) { S.step = v; show(false, p) } }
    else if (a === 'swap') { S.big = 1 - S.big; show() } else if (a === 'mk') { S.mk = +v; split(BRIEFS.find(b => b.k === S.step)) }
  }
  // Hands on the glass
  let dr = null; const pos = e => { const r = stage.getBoundingClientRect(), k = stage._k || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k] };
  const dab = (x, y) => { S.hand = 0; S.pts.push([x, y, performance.now()]); if (S.pts.length > 260) S.pts.shift(); S.seen = performance.now() };
  // Text on the fogged side steps aside while a hand holds the edge past it
  const fade = o => scrs.querySelectorAll('.tx').forEach(t => { if (t.offsetLeft > S.home) { t.style.transition = 'opacity .3s'; t.style.opacity = o } });
  const down = e => { const p = pos(e); dr = { p, l: p, el: e.target.closest('[data-a]'), mv: false, len: 0, edge: S.mode === 'split' && Math.abs(p[0] - S.edge) < 90 } };
  const move = e => {
    if (!dr) return; const p = pos(e), d = Math.hypot(p[0] - dr.l[0], p[1] - dr.l[1]); if (!dr.mv && Math.hypot(p[0] - dr.p[0], p[1] - dr.p[1]) < 14) return; dr.mv = true;
    if (dr.edge) { S.edge = Math.max(L(200), Math.min(L(WIDE), p[0])); fade(S.edge > S.home + 40 ? 0 : 1); return }
    const n = Math.max(1, Math.ceil(d / 34)); for (let i = 1; i <= n; i++) dab(dr.l[0] + (p[0] - dr.l[0]) * i / n, dr.l[1] + (p[1] - dr.l[1]) * i / n); dr.len += d; dr.l = p;
    if (S.mode === 'why' && dr.len > 900) { S.step = 'sunny'; S.mode = 'x'; dr = null; const run = ++S.run; mark(); put(''); show(false, p) }
  };
  const up = () => {
    if (!dr) return; const d = dr; dr = null; if (d.edge && d.mv) { const f = S.edge; tween(700, t => S.edge = f + (S.home - f) * t, ease.out); fade(1); return }
    if (d.mv) return; if (d.el) return act(d.el.dataset.a, d.el.dataset.v, d.p);
    if (S.mode === 'why') act('step', 'sunny', d.p); else dab(...d.p);
  };
  const keyd = e => { const el = document.activeElement; if ((e.key === 'Enter' || e.key === ' ') && el && el.dataset && el.dataset.a) { e.preventDefault(); act(el.dataset.a, el.dataset.v) } };
  stage.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('keydown', keyd);
  S.seen = performance.now() - 6500;

  (function frame(now) {
    if (S.dead) return;
    // nobody touching: a slow hand crosses the glass to show how
    const idle = now - S.seen - 8000; if (idle > 0 && (S.mode === 'wipe' || S.mode === 'why')) { const t = idle / 1700; const at = t => S.mode === 'why' ? [L(1000 + 330 * Math.abs(Math.sin(t * 4.7))), 130 + 440 * t] : [L(180 + 1080 * t), 470 - Math.sin(t * PI2) * 130];
      for (let u = S.hand || 0; u < Math.min(1, t); u += .02) { S.pts.push([...at(u), now]); S.hand = u + .02 } if (t > 1) { S.seen = now; S.hand = 0 } }
    S.pts = S.pts.filter(p => now - p[2] < 9000); mx.globalAlpha = 1; mx.fillStyle = '#000'; mx.fillRect(0, 0, 480, 270);
    for (const p of S.pts) { const a = (now - p[2]) / 9000, s = RAD * 2 * (1 - a * .35) / 4; mx.globalAlpha = Math.min(1, (1 - a) * 1.6); mx.drawImage(br, p[0] / 4 - s / 2, p[1] / 4 - s / 2, s, s) }
    const g = gl.g; g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, gl.tex.mask.t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, mk);
    const v = PH[S.ph]; gl.bind('tS', v.img); gl.bind('tF', 'f:' + v.img); gl.bind('tAt', 'at'); gl.bind('tM', 'mask'); gl.bind('tD', 'dig');
    gl.set('uFoc', v.f); gl.set('uTint', hex(v.tint)); gl.set('uInk', hex(S.ph === 'usage' ? '#f08a1c' : '#1f78ff')); gl.set('uX', S.x); gl.set('uAc', S.ac); gl.set('uPx', S.px); gl.set('uFog', S.fog); gl.set('uCl', S.cl); gl.set('uDig', S.dig); gl.set('uEdge', S.edge); gl.set('uEdgeOn', S.edgeOn); gl.set('uH0', S.h0); gl.set('uH1', S.h1); gl.set('uHa', S.ha); gl.set('uDrift', S.sec === 'who' ? 1 : .3);
    sps.forEach((b, i) => { b.style.transform = `translateX(${S.x[i]}px)`; b.classList.toggle('on', SECTIONS[i][0] === S.sec) }); fs.style.transform = `translateX(${S.px}px)`;
    gl.draw(now / 1000); requestAnimationFrame(frame);
  })(performance.now());
  show(true);
  return { go, stop() { S.dead = true; S.run++; stage.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('keydown', keyd); gl.g.getExtension('WEBGL_lose_context')?.loseContext() } };
}
const PI2 = Math.PI * 2;

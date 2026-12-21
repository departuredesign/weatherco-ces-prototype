// Shared pieces for the concept comps: stage text, WebGL helper, easing, content.
// Copy matches the live kiosk. Only the key screens exist here, so it is held locally instead of read from Sanity.
export const A = 'assets/site/';
export const SECTIONS = [['who', 'Who we are'], ['work', 'How to work with us'], ['wired', 'Wired for Weather'], ['act', 'Weather in action'], ['succ', 'Success stories']];
export const BUILT = ['who', 'wired', 'act'];

export const MOODS = [
  { k: 'sunny', w: 'Sunny', m: 'Creating', line: 'Bright skies, bright ideas.', v: '+10%', l: 'purchase intent when it’s sunny', opp: 'Launch, try and buy. Lead with new products and bold offers.', img: 'thumb-grilling-outdoors-mccormick-shutterstock_1394835290.jpg' },
  { k: 'overcast', w: 'Overcast', m: 'Relishing', line: 'Gray days turn people inward, and they keep the details.', v: '+10%', l: 'detail memory on gray days', opp: 'Tell the fuller story. Detail-rich creative for considered purchases.', img: 'rain-window-sunset-GettyImages-904479214.jpg' },
  { k: 'cold', w: 'Cold front', m: 'Enduring', line: 'Cold fronts, warm connections.', v: '+29%', l: 'engagement when the cold sets in', opp: 'Comfort and connection. Warm, reassuring messages land.', img: 'vertical-woman-stretch-snow-GettyImages_1359167778.jpg' },
  { k: 'heat', w: 'Heat', m: 'Cocooning', line: 'Hot temps make it harder to focus.', v: '', l: 'Keep the message simple.', opp: 'Keep it simple. Fewer words, one clear benefit.', img: 'sky-gen-heat.jpg' }
];

export const BRIEFS = [
  { k: 'auto', l: 'T1 Automotive', ask: 'We have SUV intenders. When will the weather push them to shop AWD?', idx: 'AWD shopping index', mk: [['Denver', 92], ['Minneapolis', 88], ['Chicago', 81]], seg: 'SUV intenders', on: '1,240 ZIPs, days 5-9', hold: '38% of ZIPs, no snow', holdN: 38, img: 'vertical-woman-stretch-snow-GettyImages_1359167778.jpg', line: 'Ready for the first snow.' },
  { k: 'stream', l: 'Streaming Service', ask: 'We have existing subscribers. Where will the weather keep them in this weekend?', idx: 'Stay-in index', mk: [['Seattle', 94], ['Portland', 90], ['Boston', 77]], seg: 'Existing subscribers', on: '860 ZIPs, Fri to Sun', hold: '40% of ZIPs, sunny', holdN: 40, img: 'rain-window-sunset-GettyImages-904479214.jpg', line: 'Rainy weekend? Start the series.' },
  { k: 'cpg', l: 'CPG', ask: 'We have grill owners. Where will the weather get them grilling next weekend?', idx: 'Grilling index', mk: [['Atlanta', 89], ['Dallas', 87], ['Nashville', 84]], seg: 'Grill owners', on: '2,100 ZIPs, Thu to Sun', hold: '30% of ZIPs, rain due', holdN: 30, img: 'thumb-grilling-outdoors-mccormick-shutterstock_1394835290.jpg', ad: '../ads/ad-grillmates.jpg' },
  { k: 'pharma', l: 'Pharma', ask: 'We have cold and flu sufferers. Where will relief demand spike first?', idx: 'Cold and Flu Wellness index', mk: [['Chicago', 88], ['Detroit', 85], ['Columbus', 80]], seg: 'Cold and flu sufferers', on: '1,530 ZIPs, pre-spike', hold: '35% of ZIPs, mild', holdN: 35, img: 'Powdering_face.jpg', ad: '../ads/ad-chloraseptic.jpg' }
];

// Text placed by its baseline, as the art direction specifies it. IBM Plex Sans at line-height 1 sits .875em down.
export const tx = (x, y, s, html, o = {}) => {
  const a = o.a || 'l', w = o.w ? `width:${o.w}px;white-space:normal;` : '', lh = o.lh || 1;
  const left = a === 'c' ? `left:${o.w ? x - o.w / 2 : x}px;${o.w ? '' : 'translate:-50% 0;'}text-align:center;` : a === 'r' ? `right:${1920 - x}px;text-align:right;` : `left:${x}px;`;
  const top = y - s * (.875 + (lh - 1) / 2);
  return `<${o.tag || 'div'} class="tx ${o.c || ''}" ${o.at || ''} style="${left}top:${top}px;font-size:${s}px;line-height:${lh};${w}--d:${o.d || 0}ms;${o.s || ''}">${html}</${o.tag || 'div'}>`;
};
export const hit = (x, y, w, h, act, v, label) => `<button class="hit" data-a="${act}" data-v="${v}" aria-label="${label}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></button>`;

export const ease = { io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out: t => 1 - Math.pow(1 - t, 4), lin: t => t };
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function tween(ms, fn, e = ease.io, done) {
  if (reduced) ms = 1;
  const t0 = performance.now(); let dead = false;
  (function f(n) { if (dead) return; const t = Math.min(1, Math.max(0, (n - t0) / ms)); fn(e(t)); t < 1 ? requestAnimationFrame(f) : done && done() })(t0);
  return () => { dead = true };
}
export const mix = (a, b, t) => a + (b - a) * t;
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

const imgs = {};
export const load = src => imgs[src] || (imgs[src] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = A + src }));

const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
export const GLSL = `#version 300 es
precision highp float;out vec4 o;uniform vec2 uRes;uniform float uT;
#define P (vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)*1920./uRes.x)
#define PI 3.14159265
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
// Cover-fit a texture of size ts into box (centre c, size b), focus f in 0..1
vec2 cover(vec2 p,vec2 c,vec2 b,vec2 ts,vec2 f){float k=max(b.x/ts.x,b.y/ts.y);vec2 vis=b/(ts*k);return (p-c)/(ts*k)+.5*vis+f*(1.-vis);}
`;
export class Pass {
  constructor(canvas, fs) {
    this.c = canvas; const g = this.g = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!g) throw new Error('WebGL2 is not available');
    const mk = (t, s) => { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); return h };
    const p = this.p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, VS)); g.attachShader(p, mk(g.FRAGMENT_SHADER, GLSL + fs)); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
    g.useProgram(p); g.bindVertexArray(g.createVertexArray()); this.u = {}; this.tex = {}; this.unit = {}; this.n = 0;
  }
  loc(n) { return n in this.u ? this.u[n] : (this.u[n] = this.g.getUniformLocation(this.p, n)) }
  set(n, v) { const g = this.g, l = this.loc(n); if (!l) return; if (typeof v === 'number') g.uniform1f(l, v); else if (v.length > 4) g.uniform1fv(l, v); else g['uniform' + v.length + 'fv'](l, v) }
  // Upload an image (or canvas) as a named texture
  up(name, im, { mip = true } = {}) {
    const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.MIRRORED_REPEAT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.MIRRORED_REPEAT);
    if (mip) g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    return this.tex[name] = { t, w: im.naturalWidth || im.width, h: im.naturalHeight || im.height };
  }
  bind(sampler, name) {
    const g = this.g, x = this.tex[name]; if (!x) return; if (!(sampler in this.unit)) { this.unit[sampler] = this.n++; g.uniform1i(this.loc(sampler), this.unit[sampler]) }
    g.activeTexture(g.TEXTURE0 + this.unit[sampler]); g.bindTexture(g.TEXTURE_2D, x.t); this.set(sampler + 's', [x.w, x.h]);
  }
  draw(t) { const g = this.g; g.viewport(0, 0, this.c.width, this.c.height); this.set('uRes', [this.c.width, this.c.height]); this.set('uT', t); g.drawArrays(g.TRIANGLES, 0, 3) }
}
// Soft copy of a photo, for fogged glass and light
export function soft(im, px, w = 480) {
  const s = w / im.naturalWidth, c = document.createElement('canvas'); c.width = w; c.height = Math.round(im.naturalHeight * s);
  const x = c.getContext('2d'), m = px * 2; x.filter = `blur(${px}px)`; x.drawImage(im, -m, -m, c.width + 2 * m, c.height + 2 * m); return c;
}

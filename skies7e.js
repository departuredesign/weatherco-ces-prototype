/* Sky directions for Prototype 7e (Ben, Dec 22: "make the skies more interesting and dynamic using WebGL and/or shaders").
   Three new skies to compare with the current one. All of them keep 7e's rule: DAY7E gives the colors for the hour and
   the sun travels when you change section; a brief's own weather (wx7e) still takes over in Weather in action.

   How it draws: each sky is its own small shader, drawn into a texture (the "sky pass"). SKY7E in index.html then puts
   that texture behind the glass, and blurs it inside the glass so text stays readable.
   The air reacts: a touch stirs it, and changing section sends a gust across. That comes from AIR7E, a small fluid
   simulation on a 96 x 54 grid that runs on the CPU and sleeps when the air is still.
   Falls back by itself: if frames arrive late it lowers the sky's resolution, then returns to the current sky.
   If WebGL2 is missing, SKY7E shows a plain gradient. */
/* res: the share of full resolution each sky needs. Soft skies look the same at half size, for a quarter of the work */
const LOOKS7E=[
 {id:'now',name:'Current',res:1},
 {id:'halo',name:'Ice halo',res:.75},
 {id:'air',name:'Moving air',res:.5},
 {id:'pressure',name:'Pressure',res:1}];

/* ---------- the air: a small fluid. x, y is how far the air has been pushed, z is light left by a touch ---------- */
const AIR7E=(()=>{
 const W=96,H=54,n=W*H,F=()=>new Float32Array(n),D=W/1.7778; /* cells per stage height */
 let vx=F(),vy=F(),dx=F(),dy=F(),li=F(),a=F(),b=F(),c=F();const pr=F(),dv=F(),out=new Float32Array(n*4);
 let energy=0,last=0,gustT=-1e9,gustDir=1;
 const smp=(f,x,y)=>{x=x<0?0:x>W-1.001?W-1.001:x;y=y<0?0:y>H-1.001?H-1.001:y;const i=x|0,j=y|0,u=x-i,v=y-j,k=j*W+i;return (f[k]*(1-u)+f[k+1]*u)*(1-v)+(f[k+W]*(1-u)+f[k+W+1]*u)*v};
 /* p in stage pixels, push in stage heights a second */
 function splat(px,py,ux,uy,r,light){const cx=px/1080*D,cy=py/1080*D,R=r*D;
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const d=((i-cx)**2+(j-cy)**2)/(R*R);if(d>9)continue;const w=Math.exp(-d),k=j*W+i;vx[k]+=ux*w;vy[k]+=uy*w;li[k]=Math.min(1,li[k]+light*w)}energy=1}
 function step(t){let dt=Math.min(.05,(t-last)/1000);last=t;if(energy<.002)return false;if(dt<=0)return true;
  /* a gust: a soft front that crosses in 1.6 s */
  const g=(t-gustT)/1600;if(g<1){const fx=(gustDir>0?g*1.5-.25:1.25-g*1.5)*W,amp=Math.sin(Math.PI*Math.max(0,g))*1.5*dt*gustDir;for(let j=0;j<H;j++)for(let i=0;i<W;i++){const e=(i-fx-6*Math.sin(j*.11+gustT))/16,w=Math.exp(-e*e);vx[j*W+i]+=amp*w;vy[j*W+i]+=amp*w*.5*Math.sin(i*.13+j*.09+gustT*.001)}energy=1}
  const k=dt*D;
  for(let j=0,q=0;j<H;j++)for(let i=0;i<W;i++,q++){const x=i-vx[q]*k,y=j-vy[q]*k;a[q]=smp(vx,x,y);b[q]=smp(vy,x,y)}
  [vx,a]=[a,vx];[vy,b]=[b,vy];
  for(let j=1;j<H-1;j++)for(let i=1,q=j*W+1;i<W-1;i++,q++)dv[q]=.5*(vx[q+1]-vx[q-1]+vy[q+W]-vy[q-W]);
  pr.fill(0);for(let s=0;s<14;s++)for(let j=1;j<H-1;j++)for(let i=1,q=j*W+1;i<W-1;i++,q++)pr[q]=(pr[q-1]+pr[q+1]+pr[q-W]+pr[q+W]-dv[q])*.25;
  for(let j=1;j<H-1;j++)for(let i=1,q=j*W+1;i<W-1;i++,q++){vx[q]-=.5*(pr[q+1]-pr[q-1]);vy[q]-=.5*(pr[q+W]-pr[q-W])}
  const dv1=Math.exp(-dt*1.1),dd=Math.exp(-dt*.55),dl=Math.exp(-dt*1.3);let e=0;
  for(let j=0,q=0;j<H;j++)for(let i=0;i<W;i++,q++){const x=i-vx[q]*k,y=j-vy[q]*k;a[q]=(smp(dx,x,y)+vx[q]*dt)*dd;b[q]=(smp(dy,x,y)+vy[q]*dt)*dd;c[q]=smp(li,x,y)*dl;vx[q]*=dv1;vy[q]*=dv1;
   e=Math.max(e,Math.abs(a[q])+Math.abs(b[q])+c[q]*.3+Math.abs(vx[q])*.3)}
  [dx,a]=[a,dx];[dy,b]=[b,dy];[li,c]=[c,li];energy=e;
  if(e<.002){[vx,vy,dx,dy,li].forEach(f=>f.fill(0))}
  for(let q=0;q<n;q++){const o=q*4;out[o]=dx[q];out[o+1]=dy[q];out[o+2]=li[q]}
  return true}
 return {W,H,out,step,splat,gust(dir){gustDir=dir;gustT=performance.now();last=gustT;energy=1},wake(){last=performance.now()},get moving(){return energy>=.002}};
})();

/* ---------- the skies ---------- */
const SKYFS7E=(()=>{
 const head=`#version 300 es
precision highp float;out vec4 o;uniform float uT;uniform vec2 uR;uniform vec4 uG[4];uniform sampler2D uW;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float n=6.2832*h(p);return vec2(cos(n),sin(n));}
// smooth gradient noise, about -.7 to .7
float gn(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+1.),f-1.),u.x),u.y);}
// the air, read smoothly from its coarse grid
vec3 air(vec2 uv){vec2 z=vec2(${AIR7E.W}.,${AIR7E.H}.),s=uv*z-.5,i=floor(s),f=s-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,a=(i-.5+w1/g0)/z,b=(i+1.5+w3/g1)/z;
  return (texture(uW,a).xyz*g0.x+texture(uW,vec2(b.x,a.y)).xyz*g1.x)*g0.y+(texture(uW,vec2(a.x,b.y)).xyz*g0.x+texture(uW,b).xyz*g1.x)*g1.y;}
// the hour's colors from top to horizon
vec3 day(float y){vec3 c=mix(uG[0].rgb,uG[1].rgb,smoothstep(-.05,.56,y));float k=smoothstep(.42,1.04,y);c=mix(c,uG[2].rgb,k);
  return mix(c,vec3(1.,.955,.965),1.7*k*(1.-k)*smoothstep(0.,.12,uG[2].r-uG[2].b));}
// the same sun as the current sky, brought a little inside the frame. In stage heights
vec2 sun(){return vec2(960.+(uG[3].x-960.)*.74,900.+(uG[3].y-900.)*.70)/1080.;}
vec3 lit(vec3 c,vec3 l,float a){return c+(l-c)*clamp(a,0.,1.);}
// passing shade for overcast and chilly briefs
vec3 shade(vec3 c,vec2 q){return c*(1.-uG[3].w*vec3(.20,.155,.08)*smoothstep(-.25,.35,gn(vec2(q.x*.8-uT*.07,q.y*.35+4.))));}
vec3 look(vec2 q,vec3 w);
void main(){vec2 uv=vec2(gl_FragCoord.x/uR.x,1.-gl_FragCoord.y/uR.y),q=uv*vec2(1.7778,1.);vec3 w=air(uv);
  // never darker than the current noon sky, so small navy and gray text stays readable on it
  vec3 c=clamp(look(q,w),0.,1.);c=mix(c,vec3(1.),.62*smoothstep(.47,.20,dot(c*c,vec3(.2126,.7152,.0722))));
  o=vec4(c+(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*.004,1.);}
`;
 return {
 /* Ice halo: sunlight through high, thin ice. A ring stands around the sun with a bright sundog on each side,
    and faint streaks of ice stream overhead in perspective. */
 halo:head+`
float streaks(vec2 s){vec2 r=mat2(.94,-.34,.34,.94)*s;r+=.55*vec2(gn(s*.55+3.),gn(s*.5+9.));
  float a=gn(r*vec2(.55,2.1)),b=gn(r*vec2(1.2,5.4)+4.+a),c=gn(r*vec2(2.6,13.)+b*1.4);return smoothstep(-.12,.62,a*.72+b*.42+c*.20+.06);}
vec3 look(vec2 q,vec3 w){
  vec2 l=sun();float t=uT;vec2 e=q-w.xy*.55;
  vec3 c=shade(day(e.y+.10*gn(e*vec2(.7,.9)+vec2(t*.03,-t*.02))),q);
  // a high ceiling of ice, streaming toward us from the horizon
  float z=1./(1.34-e.y*.92);vec2 s=vec2((e.x-.89)*z*1.25,z*2.3)+vec2(t*.030,t*.052);
  float ice=streaks(s)*smoothstep(1.02,.55,e.y);
  c=lit(c,vec3(1.,.992,.975),ice*.68*(1.-.35*uG[3].w));
  vec2 d=q-l;float r=length(d),R=.50,th=atan(d.y,d.x),g=uG[1].w;
  // sunlight: a wide bloom, a bright heart, soft shafts that turn slowly
  c=lit(c,vec3(1.,.955,.87),g*.58*exp(-r*r*2.4));c=lit(c,vec3(1.,.995,.97),g*.96*exp(-r*r*26.));
  vec2 m=normalize(vec2(.889,.62)-l);float an=atan(m.x*d.y-m.y*d.x,dot(m,d));
  float sh=smoothstep(-.12,.5,gn(vec2(an*3.4+t*.05,t*.05))*.8+gn(vec2(an*9.-t*.04,7.))*.45);
  c=lit(c,vec3(1.,.985,.94),uG[3].z*.85*sh*exp(-r*1.0)*smoothstep(.05,.35,r)*smoothstep(2.9,1.7,abs(an)));
  // the ring: darker sky inside, a crisp red inner edge, then gold, green and blue, fading outward
  float k=.55+.45*smoothstep(-.35,.35,gn(vec2(th*1.3+t*.04,t*.07)))+ice*.5,x=r-R+.010*gn(e*3.+t*.1);k*=.35+.65*g;
  c*=vec3(1.)-vec3(.055,.045,.02)*k*smoothstep(.0,-.10,x)*smoothstep(.10,.34,r);
  vec3 band=vec3(exp(-pow((x-.003)/.012,2.)),exp(-pow((x-.013)/.013,2.)),exp(-pow((x-.025)/.017,2.)));
  float br=max(band.r,max(band.g,band.b));
  vec3 tint=band/(br+1e-3);
  c=lit(c,mix(vec3(1.),tint,.26),br*.56*k);
  c=lit(c,vec3(1.,.99,.97),.34*k*exp(-max(x-.02,0.)*7.)*smoothstep(.0,.03,x));
  // sundogs, level with the sun, each with a white tail pointing away from it
  float ax=abs(d.x)-R*1.05,ds=exp(-(ax*ax*620.+d.y*d.y*330.)),tl=exp(-max(ax,0.)*7.)*step(0.,ax)*exp(-d.y*d.y*1500.),p=(.75+.25*sin(t*.4+d.x))*g;
  c=lit(c,mix(vec3(1.),vec3(1.,.80,.55),smoothstep(.02,-.05,ax)),ds*.9*p);c=lit(c,vec3(1.),tl*.55*p*smoothstep(0.,.04,ax));
  // a touch lights the ice, with a small ring of its own
  c=lit(c,vec3(1.,.985,.95),w.z*.55);vec3 tw=vec3(exp(-pow((w.z-.30)/.06,2.)),exp(-pow((w.z-.22)/.05,2.)),exp(-pow((w.z-.15)/.04,2.)));c=lit(c,mix(vec3(1.),tw,.25),max(tw.r,max(tw.g,tw.b))*.35);
  return c;}`,
 /* Moving air: the hour's colors fold over each other like silk in a slow wind, with the sun raking across the folds. */
 air:head+`
float fold(vec2 q,out float m){float t=uT*.055;vec2 v=mat2(.95,-.31,.31,.95)*q*vec2(1.,1.);v*=vec2(.62,1.25);
  vec2 a=vec2(gn(v+vec2(t,-t*.6)),gn(v+vec2(5.2-t*.7,1.3+t*.4)));
  vec2 b=vec2(gn(v*1.15+1.7*a+vec2(1.7,9.2+t)),gn(v*1.15+1.7*a+vec2(8.3-t*.8,2.8)));
  m=a.x;return gn(v*vec2(1.05,1.2)+1.45*b+vec2(-t*.5,3.))+.5*b.y;}
vec3 look(vec2 q,vec3 w){
  vec2 l=sun(),e=q-w.xy*.60;float m,m1,f=fold(e,m),E=.03;
  vec2 n=vec2(fold(e+vec2(E,0.),m1)-f,fold(e+vec2(0.,E),m1)-f)/E;
  vec2 d=l-q;float r=length(d),g=uG[1].w,calm=1.-.45*uG[3].w;vec2 s=normalize(d+vec2(.0001));
  float y=q.y+(f*.62+m*.22)*calm;vec3 c=shade(day(y),q);
  // the sun rakes the folds: warm on the side that faces it, the sky's own blue on the side that turns away
  float a=dot(n,-s)/sqrt(1.+dot(n,n)*.5),up=max(-a,0.),dn=max(a,0.);
  c=mix(c,c*mix(uG[0].rgb,vec3(1.),.42)*1.02,dn*.52*calm);
  c=lit(c,mix(vec3(1.),uG[2].rgb,.45)+.03,up*.52*calm);
  c=lit(c,vec3(1.,.995,.98),pow(up,3.)*.55*calm);
  // where folds crest, a trace of pearl
  c=lit(c,vec3(1.,.93,.97),smoothstep(.25,.6,f)*.22);
  c=lit(c,vec3(1.,.955,.87),g*.55*exp(-r*r*2.0));c=lit(c,vec3(1.,.995,.97),g*.85*exp(-r*r*13.));
  return lit(c,vec3(1.,.99,.96),w.z*.38);}`,
 /* Pressure: the sky as a forecaster sees it. Broad layers of air slide over each other, each with a fine lit edge
    like an isobar. A touch builds a high under your finger. */
 pressure:head+`
float field(vec2 q){float t=uT*.030;vec2 v=q*vec2(.72,.95);vec2 a=vec2(gn(v*.8+vec2(t,3.)),gn(v*.8+vec2(7.,-t)));return gn(v+a*.8+vec2(-t*1.3,t*.6))+.34*gn(v*2.1+a+vec2(t*1.5,9.-t));}
vec3 look(vec2 q,vec3 w){
  vec2 l=sun(),e=q-w.xy*.42;float N=9.+4.*uG[3].w,H=field(e)+smoothstep(0.,1.,w.z)*.80;
  float E=.0025;vec2 n=vec2(field(e+vec2(E,0.))-field(e-vec2(E,0.)),field(e+vec2(0.,E))-field(e-vec2(0.,E)))/(2.*E);
  float v=H*N+40.,i=floor(v),f=v-i,G=max(length(n)*N,.6);
  // distance to the edges of this layer, in stage heights
  float lo=f/G,hi=(1.-f)/G;vec2 d=l-q;float r=length(d),g=uG[1].w;
  float y=q.y+(i-40.)/N*.62;vec3 c=shade(day(y),q);
  // the layer above throws a soft shadow; each layer lifts toward its own edge
  c*=mix(vec3(1.),vec3(.80,.89,1.),.46*exp(-hi*20.));
  c=lit(c,vec3(1.),.34*exp(-lo*8.));
  // the edge itself, brightest where it faces the sun
  float px=1.6/1080.,face=.5+.5*dot(normalize(n+1e-4),-normalize(d+1e-4)),wd=mod(i,4.)<.5?1.7:1.;
  c=lit(c,vec3(1.,.998,.985),smoothstep(px*(wd+.9),px*wd*.35,lo)*(.45+.55*face));
  c=lit(c,vec3(1.,.955,.87),g*.52*exp(-r*r*2.2));c=lit(c,vec3(1.,.995,.97),g*.80*exp(-r*r*15.));
  return lit(c,vec3(1.,.99,.96),w.z*.25);}`};
})();

/* ---------- the sky pass ---------- */
const PASS7E=g=>{
 let tex,fbo,air,w=0,hh=0,bad={};const progs={};
 const VS=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
 const T=(mag,min)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);[[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_MAG_FILTER,mag],[g.TEXTURE_MIN_FILTER,min]].forEach(([k,v])=>g.texParameteri(g.TEXTURE_2D,k,v));return t};
 function prog(id){if(progs[id]||bad[id])return progs[id];
  const mk=(t,s)=>{const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);return x},p=g.createProgram();
  g.attachShader(p,mk(g.VERTEX_SHADER,VS));const fs=mk(g.FRAGMENT_SHADER,SKYFS7E[id]);g.attachShader(p,fs);g.linkProgram(p);
  if(!g.getProgramParameter(p,g.LINK_STATUS)){if(!g.isContextLost()){bad[id]=1;console.warn('Sky "'+id+'" could not run here: '+g.getShaderInfoLog(fs))}return}
  const u={};['uT','uR','uG[0]','uW'].forEach(n=>u[n]=g.getUniformLocation(p,n));return progs[id]={p,u}}
 /* draws sky `id` for the colors and light G at time t, k times the full resolution. False if it can't */
 return {draw(id,G,t,k,now){const P=prog(id);if(!P)return false;
  const nw=Math.round(1920*k),nh=Math.round(1080*k);g.activeTexture(g.TEXTURE4);
  if(nw!==w){if(tex){g.deleteTexture(tex);g.deleteFramebuffer(fbo)}w=nw;hh=nh;tex=T(g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
   g.texStorage2D(g.TEXTURE_2D,6,g.RGB10_A2,w,hh);fbo=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0)}
  g.activeTexture(g.TEXTURE5);const first=!air;if(first)air=T(g.LINEAR,g.LINEAR);g.bindTexture(g.TEXTURE_2D,air);
  if(AIR7E.step(now)||first||AIR7E.stale){g.texImage2D(g.TEXTURE_2D,0,g.RGBA16F,AIR7E.W,AIR7E.H,0,g.RGBA,g.FLOAT,AIR7E.out);AIR7E.stale=0}
  g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.viewport(0,0,w,hh);g.useProgram(P.p);
  g.uniform1f(P.u.uT,t);g.uniform2f(P.u.uR,w,hh);g.uniform4fv(P.u['uG[0]'],G);g.uniform1i(P.u.uW,5);g.drawArrays(g.TRIANGLES,0,3);
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,tex);g.generateMipmap(g.TEXTURE_2D);return true}}};

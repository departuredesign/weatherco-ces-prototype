/* Sky directions for Prototype 7e, round 2 (Ben, Dec 22: the first three "felt less like sky or weather and more like
   topography or oil on water"). These start from how a real sky works. Sunlight scatters through air, haze and ozone, so the
   color of every point follows from where the sun is. Any cloud is lit by that same sun and fades into the same haze.
   All of them keep 7e's rules: one day runs through the kiosk (DAY7E), and a brief's own weather (wx7e) takes over in
   Weather in action. Gradients and light lead; cloud is an accent; no rain or snow.

   Motion is time-lapse. Clouds drift all the time, and when you change section the hours run by: the sun travels and the
   clouds race with it (cloud time depends on the hour, see `clock` in SKY7E).

   How it draws: a sky is a shader drawn into a texture (the "sky pass"). SKY7E in index.html puts that texture behind the
   glass and blurs it inside the glass. Falls back by itself: if frames arrive late it lowers the sky's resolution, then
   returns to the current sky. Without WebGL2, SKY7E shows a plain gradient. */
/* res: the share of full resolution each sky needs. Skies are soft, so they look the same at half size */
const LOOKS7E=[
 {id:'now',name:'Current',res:1},
 {id:'clear',name:'Clear light',res:.5},
 {id:'cirrus',name:'High cirrus',res:.66},
 {id:'distant',name:'Distant clouds',res:.5}];

const SKYFS7E=(()=>{
 const noise=`#version 300 es
precision highp float;precision highp int;out vec4 o;
uint hu(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v.x^v.z;}
vec3 h3(ivec3 p){uint n=hu(uvec3(p));return vec3(uvec3(n,n*16807u,n*48271u)>>8u)/16777215.;}
ivec3 wr(ivec3 p,int n){return ((p%n)+n)%n;}
// gradient and cell noise that repeat every n cells, so the textures tile
float pn(vec3 p,int n,int s){ivec3 i=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;
  for(int k=0;k<8;k++){ivec3 c=ivec3(k&1,(k>>1)&1,k>>2);vec3 g=h3(wr(i+c,n)+s*97)*2.-1.;vec3 w=mix(1.-u,u,vec3(c));r+=dot(normalize(g+1e-4),f-vec3(c))*w.x*w.y*w.z;}return r;}
float wn(vec3 p,int n,int s){ivec3 i=ivec3(floor(p));vec3 f=fract(p);float d=9.;for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec3 c=ivec3(x,y,z);vec3 r=vec3(c)+h3(wr(i+c,n)+s*31)-f;d=min(d,dot(r,r));}return 1.-min(1.,sqrt(d));}
float pf(vec3 p,int n,int s,int oc){float r=0.,a=.5;for(int i=0;i<oc;i++){r+=a*pn(p*float(n),n,s+i);n*=2;a*=.5;}return r;}
float wf(vec3 p,int n,int s){return wn(p*float(n),n,s)*.625+wn(p*float(n*2),n*2,s+1)*.25+wn(p*float(n*4),n*4,s+2)*.125;}
`;
 const head=`#version 300 es
precision highp float;out vec4 o;uniform float uT,uH;uniform vec2 uR;uniform vec4 uG[4];uniform sampler2D uN;
const float PI=3.14159;
// screen (in stage heights) to a direction. The horizon sits just under the bottom of the screen
const float HZ=1.05,FL=1.12;
vec3 dir(vec2 q){return normalize(vec3((q.x-.889)*FL,(HZ-q.y)*FL,1.));}
// the sun of the hour (day7e), brought inside the frame: low on the left at dawn, high at noon, low on the right in the evening
vec2 sun(){float x=(uG[3].x-960.)/1040.,y=(900.-uG[3].y)/1120.;return vec2(.889+x*.70,.955-y*.93);}
vec3 lit(vec3 c,vec3 l,float a){return c+(l-c)*clamp(a,0.,1.);}
// the hour's approved colors, top to horizon
vec3 day(float y){vec3 c=mix(uG[0].rgb,uG[1].rgb,smoothstep(-.05,.56,y));float k=smoothstep(.42,1.04,y);return mix(mix(c,uG[2].rgb,k),vec3(1.,.90,.91),1.7*k*(1.-k)*smoothstep(0.,.12,uG[2].r-uG[2].b));}
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(4.*PI*k*sqrt(k));}
// how much air sunlight crosses, relative to straight down
float mass(float s){float a=degrees(asin(clamp(s,0.,1.)));return 1./(s+.50572*pow(a+6.07995,-1.6364));}
const vec3 BR=vec3(5.8,13.5,33.1)*1e-3,BO=vec3(.65,1.88,.085)*1e-3;
vec3 sunlight(vec3 s,float h,float mie){float m=mass(s.y*.62+.012);return exp(-m*(BR*8.*exp(-h/8.)+mie*1.2*exp(-h/1.2)*1.1+BO*18.));}
// light scattered toward us along rd: blue from the air (Rayleigh), white glare from haze (Mie)
vec3 atmo(vec3 rd,vec3 s,float mie){float c=dot(rd,s),L=min(60./max(rd.y,.02),420.);vec3 od=vec3(0.),sum=vec3(0.);float t0=0.;
  float pr=3./(16.*PI)*(1.+c*c),pm=hg(c,.74)*.8+hg(c,.2)*.2;
  for(int i=0;i<14;i++){float u=(float(i)+1.)/14.,t=L*u*u*u,dt=t-t0,m=.5*(t+t0);t0=t;float h=m*rd.y+m*m/12742.;
    float r=exp(-h/8.),a=exp(-h/1.2)*mie;vec3 e=BR*r+a*1.1+BO*max(0.,1.-abs(h-25.)/15.);vec3 T=exp(-(od+e*dt*.5));od+=e*dt;
    vec3 S=sunlight(s,h,mie);sum+=T*dt*(S*(BR*r*pr+a*pm)+(S*.5+vec3(.32,.40,.55)*.35)*(BR*r+a*.8)*.075);}
  return sum;}
vec3 expose(vec3 c,float low){return pow(1.-exp(-c*mix(21.,36.,low)),vec3(1./2.2));}
`;
 /* shared by the three: air first, then what is in it, then the sun's glare over everything */
 const main=body=>head+body+`
void main(){vec2 uv=vec2(gl_FragCoord.x/uR.x,1.-gl_FragCoord.y/uR.y),q=uv*vec2(1.7778,1.),l=sun();vec3 rd=dir(q),s=dir(l);
  float dull=uG[3].w,mie=mix(.0045,.012,dull)+.004*smoothstep(.5,.1,s.y);
  vec3 air=atmo(rd,s,mie),S=sunlight(s,2.,mie);
  vec3 c=expose(air,smoothstep(.45,.10,s.y));
  // stay close to the approved colors of the hour, and light enough for navy text
  c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.35);c=mix(c,day(q.y),.50);
  // never darker than the current sky, so small navy and gray text stays readable. Cloud and glare only add light to this
  float low=smoothstep(.45,.10,s.y);c=mix(c,vec3(1.),.64*smoothstep(mix(.47,.62,low),mix(.20,.26,low),dot(c*c,vec3(.2126,.7152,.0722))));
  float mu=dot(rd,s);vec3 warm=mix(vec3(1.),pow(S/max(S.r,1e-3),vec3(.45)),.8);
  vec4 cl=cloud(q,rd,s,mu,S,c,warm);c=c*(1.-cl.a)+cl.rgb;
  float g=uG[1].w*(1.-.55*dull)*(1.-.35*cl.a),r=acos(clamp(mu,-1.,1.));
  // the sun: a wide glow in the haze, then the glare around the disc. It breathes very slightly
  g*=.97+.03*sin(uT*.31);
  c=1.-(1.-c)*(1.-mix(vec3(1.),warm,.8)*g*mix(1.,.72,smoothstep(.40,.10,s.y))*(.42*exp(-r*2.6)+.34*exp(-r*r*7.)));c=lit(c,vec3(1.,.995,.97),g*(exp(-r*r*150.)*.75+exp(-r*17.)*.55));
  c=clamp(c,0.,1.);
  o=vec4(c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.003,1.);}`;
 return {
 noise2:noise+`uniform vec2 uR;void main(){vec3 p=vec3(gl_FragCoord.xy/uR,.0);
  o=vec4(.5+.75*pf(p+vec3(0.,0.,.37),4,1,7),.5+.75*pf(p+vec3(0.,0.,.11),4,20,7),wf(p+vec3(0.,0.,.2),6,40),.5+.8*pf(p+vec3(0.,0.,.7),8,60,6));}`,
 /* Clear light: no cloud. Only air, haze and the sun. Banks of haze slide along the horizon and long beams turn slowly */
 clear:main(`vec4 cloud(vec2 q,vec3 rd,vec3 s,float mu,vec3 S,vec3 sky,vec3 warm){
  float e=rd.y/rd.z,x=rd.x/rd.z;float n=texture(uN,vec2(x*.10+uH*.004,e*.55)).r*.6+texture(uN,vec2(x*.23-uH*.006,e*1.1+.4)).g*.4;
  float bank=smoothstep(.40,.66,n)*exp(-e*3.6);
  vec2 l=sun(),d=q-l,m=normalize(vec2(.889,.50)-l);float an=atan(m.x*d.y-m.y*d.x,dot(m,d));
  float b=texture(uN,vec2(an*.16+uT*.0010,.13+uT*.0014)).r*.65+texture(uN,vec2(an*.37-uT*.0013,.71)).g*.35;
  float beam=smoothstep(.44,.66,b)*exp(-length(d)*1.25)*smoothstep(.04,.30,length(d))*uG[3].z*.70*smoothstep(3.0,1.9,abs(an));
  float a=clamp(bank*.75+beam,0.,.8);return vec4(mix(vec3(.99,.985,.98),warm,.35)*a,a);}`),
 /* High cirrus: thin ice cloud far up, combed out by the wind and streaming toward the horizon in true perspective */
 cirrus:main(`float dens(vec2 p){
  vec2 w=mat2(.88,-.47,.47,.88)*p;
  vec2 k=texture(uN,w*.045+uH*.0006).rg-.5,k2=texture(uN,w*.16+.3).rg-.5;w+=k*2.4+k2*.55;
  float cover=smoothstep(.34,.66,texture(uN,w*vec2(.030,.052)+vec2(.2,.6)+uH*.0004).r+uG[3].w*.10);
  float a=texture(uN,w*vec2(.045,.30)).r,b=texture(uN,w*vec2(.11,.95)+.37).g,c=texture(uN,w*vec2(.31,1.9)+.11).a,m=texture(uN,w*.42).r;
  float f=a*.50+b*.27+c*.12+m*.11;return cover*pow(smoothstep(.36-.10*cover,.84,f),1.35);}
vec4 cloud(vec2 q,vec3 rd,vec3 s,float mu,vec3 S,vec3 sky,vec3 warm){
  float e=rd.y+.035;vec2 p=rd.xz/e*1.9+vec2(uH*.050,-uH*.085);
  float d=dens(p),ds=dens(p+normalize(s.xz+1e-4)*.10);
  float far=smoothstep(.05,.30,rd.y);
  float a=(1.-exp(-d*3.6))*far*.92;
  // thin cloud glows when it is near the sun, and shades itself a little on the far side
  float glow=.80+.9*hg(mu,.55)+.25*clamp(d-ds,-.5,.5);
  vec3 c=mix(vec3(.955,.970,1.),warm,.35+.35*smoothstep(.2,1.,mu))*min(glow,1.06);
  c=max(mix(sky*.35+.65,c,.75),sky*.70+.30);return vec4(min(c,1.)*a,a);}`),
 /* Distant clouds: long banks of soft cloud lying far off toward the horizon, in layers, under a wide clear sky.
    The sun lights their edges, and the farthest ones pale into the haze */
 distant:main(`
const float B=4.2,TP=6.2;
// a sheet of cloud with real thickness: thick in the middle of each bank, ragged and thin at its edges
float dens(vec3 p,float lod){float h=(p.y-B)/(TP-B);if(h<0.||h>1.)return 0.;vec2 w=p.xz*vec2(.8,1.25)+vec2(uH*.16,-uH*.10);
  w+=(textureLod(uN,w*.021,1.).rg-.5)*5.;
  float cv=textureLod(uN,w*.0085+.31,1.).r;cv=smoothstep(.40,.64,cv+uG[3].w*.09);
  float n=textureLod(uN,w*.034,lod).g*.55+textureLod(uN,w*.095+p.y*.05,lod).b*.30+textureLod(uN,w*.26-p.y*.09,lod).a*.15;
  float th=cv*1.15*(n*2.0-.34),up=smoothstep(0.,.10,h)*(1.-smoothstep(max(th-.45,0.),max(th,.02),h));
  return clamp(th*1.4,0.,1.)*up;}
vec4 cloud(vec2 q,vec3 rd,vec3 s,float mu,vec3 S,vec3 sky,vec3 warm){
  float y=max(rd.y,1e-3);if(y>.42)return vec4(0.);float t0=B/y,t1=TP/y;if(t0>150.)return vec4(0.);
  const int N=22;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),T=1.;vec3 L=vec3(0.);
  vec3 ls=normalize(vec3(s.x,max(s.y,.30),s.z));float dt=(t1-t0)/float(N),lod=clamp(log2(t0*.10),0.,3.);
  float sil=.62*hg(mu,.60)*3.+.55;vec3 sc=mix(vec3(1.),warm,.85);
  for(int i=0;i<N;i++){vec3 p=rd*(t0+dt*(float(i)+j));float d=dens(p,lod);if(d<.004)continue;
    float od=dens(p+ls*.16,lod+.5)*.22+dens(p+ls*.45,lod+1.)*.40+dens(p+ls*1.0,lod+1.)*.6;
    float lt=max(exp(-od*2.4),.5*exp(-od*.7)),k=exp(-d*min(dt,.55)*2.6);
    vec3 c=sc*lt*min(sil,1.5)*1.0+mix(vec3(.76,.83,.94),vec3(.96,.98,1.),(p.y-B)/(TP-B))*mix(vec3(1.),warm,.35)*.66;L+=T*(1.-k)*c;T*=k;if(T<.02)break;}
  float a=1.-T;if(a<.003)return vec4(0.);vec3 c=min(L/a,1.);
  c=mix(c,sky,1.-exp(-t0/60.));a*=smoothstep(.42,.20,y)*smoothstep(150.,70.,t0);return vec4(c*a,a);}`)};
})();

/* ---------- the sky pass ---------- */
const PASS7E=g=>{
 let tex,fbo,w=0,n2;const progs={},bad={};
 const VS=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
 function prog(id){if(progs[id]||bad[id])return progs[id];
  const mk=(t,s)=>{const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);return x},p=g.createProgram();
  g.attachShader(p,mk(g.VERTEX_SHADER,VS));const fs=mk(g.FRAGMENT_SHADER,SKYFS7E[id]);g.attachShader(p,fs);g.linkProgram(p);
  if(!g.getProgramParameter(p,g.LINK_STATUS)){if(!g.isContextLost()){bad[id]=1;console.warn('Sky "'+id+'" could not run here: '+g.getShaderInfoLog(fs))}return}
  const u={};['uT','uH','uR','uG[0]','uN'].forEach(n=>u[n]=g.getUniformLocation(p,n));return progs[id]={p,u}}
 const wrap=(T,m)=>[g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T].forEach(k=>g.texParameteri(T,k,m));
 /* the noise the clouds are cut from: drawn once on the graphics chip, then only looked up */
 function bake(){const A=prog('noise2');if(!A)return false;const f=g.createFramebuffer(),S=512;g.bindFramebuffer(g.FRAMEBUFFER,f);
  g.activeTexture(g.TEXTURE5);n2=g.createTexture();g.bindTexture(g.TEXTURE_2D,n2);g.texStorage2D(g.TEXTURE_2D,10,g.RGBA8,S,S);wrap(g.TEXTURE_2D,g.REPEAT);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,n2,0);g.viewport(0,0,S,S);g.useProgram(A.p);g.uniform2f(A.u.uR,S,S);g.drawArrays(g.TRIANGLES,0,3);g.generateMipmap(g.TEXTURE_2D);
  g.deleteFramebuffer(f);return true}
 /* draws sky `id` for the colors and light G at time t (seconds) and cloud time h, k times the full resolution. False if it can't */
 return {draw(id,G,t,h,k){const P=prog(id);if(!P||(!n2&&!bake()))return false;
  const nw=Math.round(1920*k),nh=Math.round(1080*k);g.activeTexture(g.TEXTURE4);
  if(nw!==w){if(tex){g.deleteTexture(tex);g.deleteFramebuffer(fbo)}w=nw;tex=g.createTexture();g.bindTexture(g.TEXTURE_2D,tex);wrap(g.TEXTURE_2D,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
   g.texStorage2D(g.TEXTURE_2D,6,g.RGB10_A2,nw,nh);fbo=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0)}
  g.activeTexture(g.TEXTURE5);g.bindTexture(g.TEXTURE_2D,n2);
  g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.viewport(0,0,nw,nh);g.useProgram(P.p);
  g.uniform1f(P.u.uT,t);g.uniform1f(P.u.uH,h);g.uniform2f(P.u.uR,nw,nh);g.uniform4fv(P.u['uG[0]'],G);g.uniform1i(P.u.uN,5);g.drawArrays(g.TRIANGLES,0,3);
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,tex);g.generateMipmap(g.TEXTURE_2D);return true}}};

'use strict';
/* BrainWave's octahedron. One shape, three jobs:
   1. the large wireframe behind the landing page (WebGL, with a canvas 2D fallback)
   2. the transition, where that wireframe shrinks into the first BrainWave AI icon
   3. the small SVG mark, which turns at a low frame rate while the AI is thinking */
(()=>{
const VERTS=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const EDGES=[];
for(let a=0;a<6;a++)for(let b=a+1;b<6;b++)if(a>>1!==b>>1)EDGES.push([a,b]);
const PITCH=.34,ROLL=-.2,CAMERA=4.6;
const TURN=Math.PI*2/30;          // landing: one full turn in 30 s
const THINK_TURN=Math.PI*2/5,THINK_FPS=12;
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const inOut=t=>t<.5?8*t**4:1-(-2*t+2)**4/2;
const out=t=>1-(1-t)**4;
let yaw=.5;

function pose(angle,pitch=PITCH,roll=ROLL){
 const cy=Math.cos(angle),sy=Math.sin(angle),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 return VERTS.map(([x,y,z])=>{
  const x1=x*cy+z*sy,z1=z*cy-x*sy,y2=y*cp-z1*sp,z2=y*sp+z1*cp;
  return [x1*cr-y2*sr,x1*sr+y2*cr,z2];
 });
}
// Screen space: y points down. A unit vertex at z=0 lands on the radius.
const project=([x,y,z],cx,cy,r)=>{const k=CAMERA/(CAMERA-z);return [cx+x*r*k,cy-y*r*k]};

/* ---------- small mark ---------- */
const NS='http://www.w3.org/2000/svg';
function draw(svg,angle){
 const pts=pose(angle),lines=svg.children;
 EDGES.forEach(([a,b],i)=>{
  const p=project(pts[a],12,12,9.6),q=project(pts[b],12,12,9.6),l=lines[i];
  l.setAttribute('x1',p[0].toFixed(2));l.setAttribute('y1',p[1].toFixed(2));
  l.setAttribute('x2',q[0].toFixed(2));l.setAttribute('y2',q[1].toFixed(2));
  l.setAttribute('opacity',(pts[a][2]+pts[b][2]>0?1:.34));
 });
}
function mark(cls=''){
 const svg=document.createElementNS(NS,'svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 svg.setAttribute('class',('octa '+cls).trim());
 for(let i=0;i<EDGES.length;i++)svg.append(document.createElementNS(NS,'line'));
 draw(svg,.5);
 return svg;
}
const spinning=new Set();let ticker=0;
function tick(){
 if(!stage.active)yaw+=THINK_TURN/THINK_FPS;
 for(const s of spinning){if(s.isConnected)draw(s,yaw);else spinning.delete(s)}
 if(!spinning.size){clearInterval(ticker);ticker=0}
}
function spin(svg,on){
 if(!svg)return;
 svg.classList.toggle('turning',on);
 if(on&&!calm.matches){spinning.add(svg);if(!ticker)ticker=setInterval(tick,1000/THINK_FPS)}
 else{spinning.delete(svg);draw(svg,.5)}
}

/* ---------- landing stage ---------- */
const VS='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS=`
precision highp float;
uniform vec2 size;uniform vec3 bg;
uniform vec4 seg[12];   // edge endpoints in pixels
uniform vec2 depth[12]; // brightness at each endpoint, from distance
uniform vec4 spec[12];  // position and strength of two highlights on the edge
uniform float radius,px,grow,light,home;
uniform vec4 quiet;     // centre and half size of the headline
uniform vec2 centre;
float rand(vec2 c){return fract(sin(dot(c,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
 float line=0.,halo=0.,air=0.,hot=0.;
 float reach=clamp(radius/(260.*px),.10,1.4);
 for(int i=0;i<12;i++){
  vec2 a=seg[i].xy,d=seg[i].zw-a;
  float len=max(length(d),.001);
  float t=clamp(dot(p-a,d)/(len*len),0.,1.);
  // Every edge grows outward from its middle on arrival.
  float g=clamp(abs(t-.5)*2.,0.,1.);
  t=.5+sign(t-.5)*min(g,grow)*.5;
  float e=length(p-a-d*t);
  float z=mix(depth[i].x,depth[i].y,t);
  float w=(.45+.5*z)*px;
  float core=clamp(w*.5+.5-e+.25*px,0.,1.);
  float s1=(t-spec[i].x)*len/(radius*.085),s2=(t-spec[i].z)*len/(radius*.06);
  float glint=spec[i].y*exp(-s1*s1)+spec[i].w*exp(-s2*s2);
  line+=core*z*.55;
  halo+=z*exp(-e/(5.5*px*reach))*.15;
  air+=z*exp(-e/(52.*px*reach))*.034;
  hot+=glint*(core*.75+exp(-e/(3.2*px*reach))*.30+exp(-e/(20.*px*reach))*.07);
 }
 // Edges dim as they pass behind the headline.
 vec2 q=max(abs(p-quiet.xy)-quiet.zw,0.);
 float hush=mix(1.,mix(.2,1.,smoothstep(0.,120.*px,length(q))),home);
 vec3 c=line*vec3(.46,.62,.86)+halo*vec3(.30,.50,.82)+air*vec3(.24,.42,.74)+hot*vec3(.78,.89,1.);
 c*=light*hush;
 // A soft shaft of light from the upper left, and a little haze inside the shape.
 vec2 uv=p/size.y;
 float shaft=exp(-pow(length((uv-vec2(-.05,-.12))*vec2(1.,1.25))/.62,2.));
 float haze=exp(-pow(length(p-centre)/(radius*.95),2.));
 vec3 room=bg*mix(1.,.6,home)+home*(shaft*vec3(.046,.062,.088)+haze*vec3(.007,.013,.026));
 c=1.-(1.-room)*(1.-min(c,1.));
 gl_FragColor=vec4(c+(rand(gl_FragCoord.xy)-.5)/255.*1.4,1.);
}`;

const stage={
 active:false,canvas:null,gl:null,ctx:null,u:null,raf:0,last:0,scale:1,slow:0,
 w:0,h:0,dpr:1,attend:0,alert:0,   // the edges brighten a little while the chat box has focus
 k:{r:1,light:0,grow:0,home:1},flight:null,arrival:null,bg:[.043,.067,.114],

 init(){
  const c=this.canvas=document.createElement('canvas');c.id='stage';c.setAttribute('aria-hidden','true');
  document.body.prepend(c);
  const rgb=getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);
  if(rgb)this.bg=rgb.slice(0,3).map(v=>v/255);
  const gl=c.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});
  if(!gl||!this.compile(gl)){
   // A canvas keeps its first context type, so the 2D fallback needs a fresh one.
   if(gl){const n=c.cloneNode();c.replaceWith(n);this.canvas=n}
   this.ctx=this.canvas.getContext('2d');
  }
  this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(this.raf);this.raf=0});
  this.canvas.addEventListener('webglcontextrestored',()=>{this.compile(this.gl);if(this.active)this.start()});
  document.fonts?.ready.then(()=>{if(this.active)this.measure()});
  const field=document.querySelector('#prompt');
  for(const e of ['focus','blur'])field.addEventListener(e,()=>{this.attend=e==='focus'?1:0;if(this.active&&calm.matches){this.alert=this.attend;this.paint()}});
  addEventListener('resize',()=>{if(this.active){this.measure();if(calm.matches)this.paint()}});
  new ResizeObserver(()=>{if(this.active&&!this.flight)this.measure()}).observe(document.querySelector('footer'));
  calm.addEventListener('change',()=>{if(this.active)this.start()});
  this.enter(true);
 },
 compile(gl){
  const prog=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){
   const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn('Octahedron shader:',gl.getShaderInfoLog(s));return false}
   gl.attachShader(prog,s);
  }
  gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return false;
  gl.useProgram(prog);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const p=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
  this.u={};for(const n of ['size','bg','seg','depth','spec','radius','px','grow','light','home','quiet','centre'])this.u[n]=gl.getUniformLocation(prog,n);
  this.gl=gl;return true;
 },
 measure(){
  this.w=document.documentElement.clientWidth;this.h=innerHeight;
  this.dpr=Math.min(devicePixelRatio||1,2)*this.scale;
  const W=Math.round(this.w*this.dpr),H=Math.round(this.h*this.dpr);
  if(this.canvas.width!==W||this.canvas.height!==H){this.canvas.width=W;this.canvas.height=H;this.gl?.viewport(0,0,W,H)}
  this.full=Math.min(this.h*.475,this.w*.62);
  const h=document.querySelector('#welcome h1')?.getBoundingClientRect();
  if(h?.width)this.quiet=[h.left+h.width/2,h.top+h.height/2,h.width/2,h.height/2];
 },
 start(){cancelAnimationFrame(this.raf);this.last=0;this.measure();if(calm.matches&&!this.flight)this.paint();else this.raf=requestAnimationFrame(t=>this.frame(t))},
 enter(first=false){
  this.active=true;this.flight=null;this.canvas.hidden=false;this.canvas.style.opacity=1;
  this.k={r:1,light:1,grow:1,home:1};
  this.arrival=calm.matches?null:{t:0,length:first?2.2:1.5};
  if(this.arrival)this.k={r:.9,light:0,grow:0,home:first?1:0};
  this.start();
 },
 // Fly the wireframe into a small mark. target() is read every frame because the page is still settling.
 leave(target,done){
  if(calm.matches){done();this.stop();return}
  this.arrival=null;
  this.flight={t:0,length:1.15,target,done,from:{...this.k}};
 },
 stop(){cancelAnimationFrame(this.raf);this.raf=0;this.active=false;this.flight=null;this.canvas.hidden=true},
 frame(now){
  const raw=this.last?(now-this.last)/1000:0;this.last=now;const dt=Math.min(raw,.034);
  // If the GPU cannot keep up, render fewer pixels before dropping smoothness.
  this.slow=raw>.026&&raw<.2?this.slow+1:Math.max(0,this.slow-1);
  if(this.slow>40&&this.scale>.5){this.scale*=.75;this.slow=0;this.measure()}
  let boost=1;
  if(this.arrival){
   const a=this.arrival;a.t+=dt;const p=clamp(a.t/a.length);
   this.k.grow=smooth(p/.85);this.k.light=smooth(p*1.5);this.k.r=lerp(.9,1,out(p));this.k.home=Math.max(this.k.home,smooth(p*1.6));
   if(p===1)this.arrival=null;
  }
  const f=this.flight;
  if(f){f.t+=dt;boost=1+9*Math.sin(Math.PI*clamp(f.t/f.length))}
  yaw+=TURN*boost*dt;this.alert+=(this.attend-this.alert)*Math.min(1,dt*3.2);
  this.paint(now/1000);
  if(f&&f.t>=f.length){const done=f.done;this.stop();done();return}
  this.raf=requestAnimationFrame(t=>this.frame(t));
 },
 paint(time=0){
  let cx=this.w/2,cy=this.h/2,r=this.full*this.k.r,{light,grow,home}=this.k;
  const f=this.flight;let sway=1;
  if(f){
   const p=clamp(f.t/f.length),e=inOut(p),rect=f.target()?.getBoundingClientRect();
   if(rect?.width){
    const r1=rect.width*.4;
    cx=lerp(cx,rect.left+rect.width/2,e);cy=lerp(cy,rect.top+rect.height/2,inOut(clamp(p*1.06)));
    r=r*Math.pow(r1/r,e);              // constant zoom rate, so the shrink feels physical
   }
   sway=1-e;home=f.from.home*(1-smooth(p*1.5));
   light=lerp(f.from.light,1,smooth(p*3))*(1-smooth((p-.9)/.1)*.4);grow=lerp(f.from.grow,1,smooth(p*3));
  }
  const pts=pose(yaw,PITCH+.09*sway*Math.sin(time*.13),ROLL+.07*sway*Math.sin(time*.097+1));
  const d=this.dpr,flat=pts.map(v=>project(v,cx,cy,r)),seg=[],depth=[],spec=[];
  const bright=v=>lerp(.22,1,smooth((v[2]+1)/2));
  for(const [a,b] of EDGES){
   seg.push(flat[a][0]*d,flat[a][1]*d,flat[b][0]*d,flat[b][1]*d);
   depth.push(bright(pts[a]),bright(pts[b]));
   spec.push(...highlight(pts[a],pts[b],[-2.6,2.4,2.8],.95),...highlight(pts[a],pts[b],[2.8,-.6,1.6],.5));
  }
  if(!this.gl)return this.flatPaint(flat,depth,light,home);
  const gl=this.gl,u=this.u;
  gl.uniform2f(u.size,this.canvas.width,this.canvas.height);gl.uniform3fv(u.bg,this.bg);
  gl.uniform4fv(u.seg,seg);gl.uniform2fv(u.depth,depth);gl.uniform4fv(u.spec,spec);
  gl.uniform1f(u.radius,r*d);gl.uniform1f(u.px,d);gl.uniform1f(u.grow,grow);gl.uniform1f(u.light,light*(1+.34*this.alert*(f?0:1)));gl.uniform1f(u.home,home);
  gl.uniform4fv(u.quiet,(this.quiet||[0,0,0,0]).map(v=>v*d));gl.uniform2f(u.centre,cx*d,cy*d);
  gl.drawArrays(gl.TRIANGLES,0,3);
 },
 flatPaint(flat,depth,light,home){
  const c=this.ctx,d=this.dpr;if(!c)return;
  c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,this.w,this.h);c.lineCap='round';
  EDGES.forEach(([a,b],i)=>{
   const z=(depth[i*2]+depth[i*2+1])/2*light*lerp(1,.6,home);
   for(const [w,o] of [[9,.04],[4,.08],[1.1,.55]]){
    c.strokeStyle=`rgba(143,184,234,${o*z})`;c.lineWidth=w;
    c.beginPath();c.moveTo(...flat[a]);c.lineTo(...flat[b]);c.stroke();
   }
  });
 }
};
/* Where would a thin polished rod catch this light? At the point where the half
   vector between light and camera is perpendicular to it. The glints therefore
   slide along the edges by themselves as the shape turns. */
function highlight(a,b,L,strength){
 const dir=[0,1,2].map(i=>b[i]-a[i]);
 const f=t=>{let s=0,nl=0,nv=0;const l=[],v=[];
  for(let i=0;i<3;i++){const p=a[i]+dir[i]*t;l[i]=L[i]-p;v[i]=(i===2?CAMERA:0)-p;nl+=l[i]**2;nv+=v[i]**2}
  nl=Math.sqrt(nl);nv=Math.sqrt(nv);for(let i=0;i<3;i++)s+=(l[i]/nl+v[i]/nv)*dir[i];return s};
 let lo=0,hi=1;const f0=f(0),f1=f(1);
 const miss=f0<0?-f0:f1>0?f1:0;
 if(miss)return [f0<0?0:1,strength*Math.exp(-((miss/.16)**2))*.6];
 for(let i=0;i<12;i++){const m=(lo+hi)/2;if(f(m)>0)lo=m;else hi=m}
 const t=(lo+hi)/2,z=a[2]+dir[2]*t;
 return [t,strength*lerp(.3,1,smooth((z+1)/2))];
}

/* ---------- landing <-> conversation ---------- */
// Same capped clock as the stage: if the browser stalls, the composer waits instead of jumping.
let gliding=0;
function glide(change,duration){
 const box=document.querySelector('.composer-stack'),from=box.getBoundingClientRect();
 cancelAnimationFrame(gliding);box.style.transform='';
 change();
 if(calm.matches)return;
 let t=0,last=0,dx=0,dy=0;
 const step=now=>{
  if(!last){const to=box.getBoundingClientRect();dx=from.left+from.width/2-to.left-to.width/2;dy=from.top-to.top}
  else t+=Math.min(now-last,34);
  last=now;const left=1-inOut(clamp(t/duration));
  box.style.transform=left>.0005?`translate(${dx*left}px,${dy*left}px)`:'';
  if(t<duration)gliding=requestAnimationFrame(step);else box.style.transform='';
 };
 gliding=requestAnimationFrame(step);
}
function leave(){
 const heading=document.querySelector('#welcome h1'),r=heading.getBoundingClientRect();
 const target=()=>document.querySelector('.message.assistant .octa');
 if(!calm.matches&&r.width){
  const ghost=heading.cloneNode(true);ghost.className='ghost';ghost.setAttribute('aria-hidden','true');
  Object.assign(ghost.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px'});document.body.append(ghost);
  ghost.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-22px) scale(.985)'}],{duration:420,easing:'ease-in',fill:'forwards'}).finished.finally(()=>ghost.remove());
 }
 const body=document.body;
 glide(()=>body.classList.remove('home'),900);
 body.classList.add('landing');      // hides the icon until the wireframe reaches it
 stage.leave(target,()=>body.classList.remove('landing'));
}
function enter(){
 glide(()=>document.body.classList.add('home'),800);
 document.body.classList.remove('landing');stage.enter();
 if(!calm.matches)document.querySelector('#welcome h1').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:700,delay:260,fill:'backwards',easing:'cubic-bezier(.2,.7,.2,1)'});
}
window.BWOcta={mark,spin,leave,enter};
document.querySelectorAll('[data-octa]').forEach(n=>n.replaceChildren(mark()));
stage.init();
})();

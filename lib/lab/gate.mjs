// Trusted module. Inputs must be parsed JSON, never markup or executable code.
export function solve(s){
 if(!s || Object.keys(s).sort().join()!=='angle,depth,length,rise,wet' ||
 !['left','right'].includes(s.wet)||!['left','right'].includes(s.rise)||
 ![s.angle,s.depth,s.length].every(Number.isFinite)||s.angle<25||s.angle>85||
 s.length<0.1||s.length>20||s.depth<0||s.depth>s.length)throw Error('Unsupported gate')
 const a=s.angle*Math.PI/180, h=s.length*Math.sin(a),sign=s.wet==='left'?1:-1
 const dx=(s.rise==='right'?1:-1)*Math.cos(a),dy=-Math.sin(a)
 // Screen y increases downwards. Normal points from wet to dry.
 const nx=-dy*sign,ny=dx*sign
 const cp=(s.depth/2+h/3)/(s.depth+h/2)
 return {dx,dy,nx,ny,cp,load:9.81*s.length*(s.depth+h/2)}
}
export function draw(s){
 const {dx,dy,nx,ny,cp,load}=solve(s)
 const scale=200/(s.depth/s.length-dy),L=Math.min(164,scale)
 const x=178+dx*L/2,y=54+s.depth/s.length*L
 const P=t=>[x-dx*t*L,y-dy*t*L]
 const [u,v]=P(cp),[b,c]=P(1),[m,n]=P(.5),edge=s.wet==='left'?10:346
 const X=u+nx*58,Y=v+ny*58
 // Top seal extends vertically to surface. Endpoints are sealed.
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 356 320" role="img" aria-label="Water on ${s.wet}. Force on gate at centre of pressure." style="width:100%;max-width:510px;background:#101923;font:15px system-ui">
 <path fill="#194f70" d="M${edge} 54 H${x} V${y} L${b} ${c} H${edge}Z"/>
 <path stroke="#75ddff" stroke-width="2" d="M${edge} 54 H${x}"/>
 <path fill="none" stroke="#8395a5" stroke-width="3" d="M${x} 54 V${y} M${b} ${c} H${edge}"/>
 <path stroke="#f3f6fa" stroke-width="5" d="M${x} ${y} L${b} ${c}"/>
 <g stroke="#ffbb61" stroke-width="3" fill="none"><path d="M${u} ${v} L${X} ${Y} l${-10*nx+5*ny} ${-10*ny-5*nx} M${X} ${Y} l${-10*nx-5*ny} ${-10*ny+5*nx}"/></g>
 <circle cx="${m}" cy="${n}" r="6" stroke="#69ffce" stroke-width="3" fill="#101923"/>
 <circle cx="${u}" cy="${v}" r="3.5" fill="#ffbb61"/>
 <text x="12" y="26" fill="#81dfff">Water · ${s.wet}</text>
 <text x="344" y="26" text-anchor="end" fill="#eee">${s.angle}° to horizontal</text>
 <text x="12" y="286" fill="#69ffce">○ CG · 50%</text><text x="344" y="286" text-anchor="end" fill="#ffbb61">● CP · ${(100*cp).toFixed(1)}%</text>
 <text x="12" y="309" fill="#eee">From top · Force ${+load.toPrecision(4)} kN/m</text></svg>`
}

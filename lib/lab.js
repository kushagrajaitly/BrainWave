'use strict';
// Private test page for the diagram engine in lib/lab. It is separate from lessons and chat.
// BW_DIAGRAM_LAB is both the switch and the owner's password. Without it, or on the live site, the
// page answers "Not found". See docs/DECISIONS.md.
const crypto=require('node:crypto');
const {createAccess}=require('./access');
const {MODELS,keysFromEnv,ask}=require('./models');
const HOME='/admin/diagram-lab',MIN=16,LIMIT_SECONDS=240,TICKET_MINUTES=30;
// The live site shares the daily free requests, so the last few are left for students.
const RESERVE=10;
const MODEL=MODELS[0];
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const strip=s=>s.trim().replace(/^```(?:json)?\s*|\s*```$/g,'');
function setting(env=process.env){
 const value=(env.BW_DIAGRAM_LAB||'').trim();
 return value.length>=MIN&&env.VERCEL_ENV!=='production'?value:'';
}
const shell=(title,body,script='')=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>
*{box-sizing:border-box}body{max-width:1120px;margin:auto;background:#111316;color:#eef1f4;font:16px/1.5 system-ui;padding:16px}h1{font-size:1.5rem;margin:.3em 0}p{margin:.5em 0}small,.soft{color:#a9b4bf}
button,input{font:inherit;min-height:44px;border-radius:10px;border:1px solid #46525e;background:#1b2026;color:inherit;padding:8px 16px}button{background:#9cc0f0;color:#0d1216;border:0;font-weight:600}button:disabled{opacity:.5}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,328px),1fr));gap:22px;margin-top:20px}article{min-width:0}img{display:block;width:100%;max-width:510px;border-radius:8px}.ok{color:#7ef1cd}.bad{color:#ffab91}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#1b2026;padding:10px;border-radius:8px;font-size:13px}
</style></head><body>${body}${script}</body></html>`;
const loginPage=shell('Private page','<h1>Private page</h1><p>Enter the test page password.</p><form id="enter"><input id="password" type="password" aria-label="Password" autocomplete="current-password" maxlength="200" required> <button>Open</button></form><p id="say" role="alert"></p>',`<script src="${HOME}/login.js"></script>`);
const LOGIN=`'use strict';document.getElementById('enter').onsubmit=async e=>{e.preventDefault();const say=document.getElementById('say');say.textContent='';try{const r=await fetch('${HOME}/enter',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:document.getElementById('password').value})});if(r.ok)location.reload();else say.textContent=(await r.json()).error;}catch{say.textContent='Could not connect. Try again.';}};`;
const labPage=ticket=>shell('Diagram lab',`<h1>Diagram lab</h1><p>Private test. Students cannot see this, and lessons do not use it.</p><p class="soft">One click asks ${esc(MODEL.label)} to read 15 fixed questions about a flat gate under water. That is one of the day's 50 free requests. The site's own code then draws only the answers that match the held-back key.</p><p><button id="run" data-ticket="${esc(ticket)}">Run the 15-question test once</button></p><p id="say" role="status"></p><main id="out"></main>`,`<script src="${HOME}/lab.js"></script>`);
const LAB=`'use strict';(()=>{const run=document.getElementById('run'),say=document.getElementById('say'),out=document.getElementById('out');
const add=(p,tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;p.append(n);return n;};
function show(r){const s=r.stats;say.textContent=r.error?'Failed: '+r.error:'Finished.';
const box=add(out,'article');box.style.gridColumn='1/-1';
if(!r.error){add(box,'p','','Gates read correctly and drawn: '+s.drawn+' of '+s.gates+'. Correctly skipped: '+s.skipped+' of '+s.skips+'.');}
add(box,'p','soft',s.model+' · '+s.requests+' request · '+(s.ms/1000).toFixed(1)+' s · '+(s.usage?s.usage.total_tokens+' tokens ('+s.usage.prompt_tokens+' in, '+s.usage.completion_tokens+' out)':'tokens not reported')+(s.remaining==null?'':' · '+s.remaining+' free requests were left before this run'));
if(r.raw)add(box,'pre','',r.raw);
(r.results||[]).forEach((x,i)=>{const a=add(out,'article');add(a,'strong',x.match?'ok':'bad',(i+1)+' · '+(x.match?(x.skip?'Correctly skipped':'Matched'):'Wrong, so not drawn'));add(a,'p','',x.question);
if(x.image){const im=add(a,'img');im.src=x.image;im.alt=x.alt;add(a,'p','soft',x.alt);}
if(!x.match)add(a,'pre','','AI answered: '+x.answer);});}
run.onclick=async()=>{run.disabled=true;out.replaceChildren();const t=Date.now(),tick=setInterval(()=>{say.textContent='Running… '+Math.round((Date.now()-t)/1000)+' s';},1000);
try{const r=await fetch('${HOME}/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:run.dataset.ticket})});const text=(await r.text()).trim();clearInterval(tick);let data;try{data=JSON.parse(text);}catch{throw Error('The connection closed early');}
if(data.stats)show(data);else say.textContent=data.error;}catch(e){clearInterval(tick);say.textContent=e.message+'. The request may still have been used. Reload the page before trying again.';}};})();`;
function createLab({fetcher=globalThis.fetch,getKeys=keysFromEnv,env=()=>process.env,now=Date.now,limitSeconds=LIMIT_SECONDS}={}){
 const access=createAccess({secret:()=>setting(env()),name:'bw_lab',days:1,now});
 const used=new Map();let busy=false;
 const reply=(res,status,body,type='application/json')=>{res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'});res.end(typeof body==='string'?body:JSON.stringify(body));};
 // A page load gives one ticket, and a ticket pays for one run, so a repeated or replayed request cannot run again.
 const sign=s=>crypto.createHmac('sha256','diagram-lab:'+setting(env())).update(s).digest('hex');
 const ticket=()=>{const body=now()+TICKET_MINUTES*60000+'.'+crypto.randomBytes(12).toString('hex');return body+'.'+sign(body);};
 function spend(t){
  if(typeof t!=='string'||t.length>200)return false;
  const at=t.lastIndexOf('.'),body=t.slice(0,at),given=Buffer.from(t.slice(at+1)),real=Buffer.from(sign(body));
  if(at<0||given.length!==real.length||!crypto.timingSafeEqual(given,real)||!(Number(body.split('.')[0])>now()))return false;
  for(const [k,until] of used)if(until<now())used.delete(k);
  if(used.has(body))return false;used.set(body,Number(body.split('.')[0]));return true;
 }
 async function left(key){
  try{const r=await fetcher('https://openrouter.ai/api/v1/key',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)});const n=(await r.json())?.data?.free_model_daily_requests?.remaining;return Number.isFinite(n)?n:null;}catch{return null;}
 }
 async function batch(){
  const {prompt,grade}=await import('./lab/bench.mjs'),keys=getKeys(),stats={model:MODEL.id,requests:0,ms:0,usage:null,remaining:null};
  const stop=(error,raw)=>({error,raw:raw?String(raw).slice(0,4000):undefined,stats});
  if(!keys[MODEL.provider])return stop('The site has no OpenRouter key here.');
  stats.remaining=await left(keys[MODEL.provider]);
  if(stats.remaining===null)return stop('Could not check how many free requests are left, so nothing was sent.');
  if(stats.remaining<=RESERVE)return stop(`Only ${stats.remaining} free requests are left today. They are kept for students.`);
  const started=now();let text='',finish='';
  try{
   stats.requests=1;
   const r=await ask(fetcher,keys,MODEL,{messages:[{role:'user',content:prompt}],signal:AbortSignal.timeout(limitSeconds*1000),stream:false,max_completion_tokens:MODEL.service.output,reasoning_effort:MODEL.service.effort});
   if(!r.ok){
    stats.ms=now()-started;const detail=(await r.text().catch(()=>'')).slice(0,1500).replaceAll(keys[MODEL.provider],'[key]');
    return stop(r.status===429?/free-models-per-day/i.test(detail)?'The free requests for today are used up.':MODEL.label+' is busy right now. Try again later.':'The AI service answered with error '+r.status+'.',detail);
   }
   const body=await r.json();stats.ms=now()-started;
   const u=body.usage;if(u)stats.usage={prompt_tokens:u.prompt_tokens,completion_tokens:u.completion_tokens,total_tokens:u.total_tokens};
   text=body.choices?.[0]?.message?.content||'';finish=body.choices?.[0]?.finish_reason||'';
   if(body.error||!text)return stop('The AI service sent no answer'+(finish==='length'?' before its length limit.':'.'));
  }catch(e){stats.ms=now()-started;return stop(e.name==='TimeoutError'?`No answer within ${limitSeconds} seconds.`:'The connection to the AI service failed.');}
  let data,graded;
  try{data=JSON.parse(strip(text));graded=grade(data);}catch{return stop(finish==='length'?'The answer was cut off at the length limit.':'The answer was not a list of 15 items, so nothing was drawn.',text);}
  const {solve}=await import('./lab/gate.mjs');
  const results=graded.map((g,i)=>{
   const out={question:g.question,match:g.match,skip:g.expectedSkip};
   if(!g.match)out.answer=JSON.stringify(data[i])?.slice(0,600)??'nothing';
   if(g.svg){const s=data[i],{cp,load}=solve(s);out.image='data:image/svg+xml;base64,'+Buffer.from(g.svg).toString('base64');
    out.alt=`Water on the ${s.wet}. The gate slopes up to the ${s.rise} at ${s.angle}° to the horizontal. The water pushes it towards the ${s.wet==='left'?'right':'left'} with ${+load.toPrecision(4)} kN per metre of width, at the centre of pressure, ${(100*cp).toFixed(1)}% of the way down the gate. The centroid is at 50%.`;}
   return out;
  });
  const gates=results.filter(r=>!r.skip),skips=results.filter(r=>r.skip);
  return {stats:{...stats,gates:gates.length,drawn:gates.filter(r=>r.match).length,skips:skips.length,skipped:skips.filter(r=>r.match).length},results};
 }
 async function readJson(req){const parts=[];let n=0;for await(const c of req){n+=c.length;if(n>2048)return null;parts.push(c);}try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return null;}}
 return async(req,res,route)=>{
  if(!setting(env()))return reply(res,404,{error:'Not found.'});
  const open=access.state(req)==='open';
  if(req.method==='GET'){
   if(route===HOME)return reply(res,open?200:401,open?labPage(ticket()):loginPage,'text/html');
   if(route===HOME+'/login.js')return reply(res,200,LOGIN,'text/javascript');
   if(route===HOME+'/lab.js')return open?reply(res,200,LAB,'text/javascript'):reply(res,401,{error:'Sign in first.'});
   return reply(res,404,{error:'Not found.'});
  }
  if(req.method!=='POST'||![HOME+'/enter',HOME+'/run'].includes(route))return reply(res,404,{error:'Not found.'});
  // Every browser names the page that sent a request like this, so one without a name is refused too.
  const host=req.headers.host;
  if(![`https://${host}`,...(process.env.VERCEL?[]:[`http://${host}`])].includes(req.headers.origin))return reply(res,403,{error:'Invalid request origin.'});
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(res,415,{error:'JSON required.'});
  if(route===HOME+'/enter'){
   if(access.throttled())return reply(res,429,{error:'Too many tries. Wait a minute, then try again.'});
   const cookie=access.enter((await readJson(req))?.password);
   if(!cookie)return reply(res,403,{error:'That password didn’t match.'});
   res.setHeader('Set-Cookie',cookie.replace('SameSite=Lax','SameSite=Strict').replace('Path=/;',`Path=${HOME};`));return reply(res,200,{ok:true});
  }
  if(!open)return reply(res,401,{error:'Sign in first.'});
  const body=await readJson(req);
  if(busy)return reply(res,409,{error:'A test is already running. Wait for it to finish.'});
  if(!spend(body?.ticket))return reply(res,409,{error:'This page has already run its test, or is too old. Reload it to run again.'});
  busy=true;
  // Spaces keep a phone's connection open while the AI thinks. JSON ignores them.
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'});res.write(' ');
  const beat=setInterval(()=>{if(!res.destroyed)res.write(' ');},5000);
  try{const result=await batch();if(!res.destroyed)res.end(JSON.stringify(result));}
  catch(e){console.error('diagram lab: '+e.message);if(!res.destroyed)res.end(JSON.stringify({error:'The test could not run.'}));}
  finally{clearInterval(beat);busy=false;}
 };
}
module.exports={createLab};

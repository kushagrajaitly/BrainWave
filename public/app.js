'use strict';
const $=s=>document.querySelector(s);
const list=$('#messages'),welcome=$('#welcome'),input=$('#prompt'),send=$('#send'),stop=$('#stop'),model=$('#model'),status=$('#status'),feedback=$('#feedback'),newChat=$('#new-chat');
let history=[], controller=null, configured=false;
const normalFeedback='';
function setBusy(busy){send.disabled=busy||(typeof resourceBusy!=='undefined'&&resourceBusy);stop.hidden=!busy;model.disabled=busy;newChat.disabled=busy;feedback.textContent=busy?'Retrieving resources and generating response…':normalFeedback;if(typeof lockResources==='function')lockResources(busy);}
function message(role,text=''){
  welcome.hidden=true;document.body.classList.remove('home');const node=document.createElement('article');node.className='message '+role;
  const label=document.createElement('div');label.className='role';label.textContent=role==='user'?'YOU':'AI TUTOR';
  const content=document.createElement('div');content.className='content';content.textContent=text;node.append(label,content);list.append(node);return {node,content};
}
function notice(node,text){const n=document.createElement('div');n.className='notice';n.textContent=text;node.append(n);}
function scrollEnd(){window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});}
function nearEnd(){return document.documentElement.scrollHeight-window.scrollY-window.innerHeight<240;}
async function check(){try{const r=await fetch('/api/status');const d=await r.json();configured=d.configured;status.textContent=configured?'● API key configured · local session':'Source search only · Add Groq key to .env.local for tutoring.';status.className=configured?'ready':'error';status.hidden=configured;}catch{status.textContent='Local server unavailable. Open Start.bat again.';status.className='error';status.hidden=false;}setBusy(false);}
async function submit(ready=false){
 const text=input.value.trim();if(interview&&text)return respond(text);if(!text||controller||resourceBusy)return;
 if(!configured||$('#inspect').checked)return explore(text);
 if(!ready&&!history.length&&!localStorage.getItem(profileKey())&&/teach|study|learn|module|revise|explain|compare/i.test(text))return personalise(text,true);
 const requestMessages=[...history.slice(-20),{role:'user',content:text}];
 panel.hidden=true;manage.setAttribute('aria-expanded','false');
 if(!ready)message('user',text);input.value='';const {node,content}=message('assistant');scrollEnd();
 controller=new AbortController();setBusy(true);let answer='',finished=false,reason=null,renderTimer=null;
 function scheduleRender(){if(!content.children.length){content.innerHTML='<span class="thinking">Preparing your explanation…</span>'}}
 function finishRender(){if(answer.trim())showLesson(content,answer,text)}
  try{
  const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fallback:true,planner:$('#planner').checked,...profile(),model:model.value,messages:requestMessages,courseId:coursesSelect.value}),signal:controller.signal});
  if(!response.ok){const data=await response.json();throw new Error(data.error||'Request failed.');}
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  function event(line){if(!line.trim())return;const data=JSON.parse(line);if(data.type==='usage')count(data.kind||'Lessons',data);else if(data.type==='text'){answer+=data.text;scheduleRender();}else if(data.type==='status'){feedback.textContent=data.text;}else if(data.type==='exam'){content.exam=data.profile;node.querySelector('.weight-card')?.remove();node.insertBefore(BWRender.weightage(data),content);}else if(data.type==='calculation'){let box=node.querySelector('.calculations');if(!box){box=document.createElement('details');box.className='calculations';const summary=document.createElement('summary');summary.textContent='Local calculation results';box.append(summary);node.append(box);}for(const result of data.results){const line=document.createElement('div');line.textContent=result.error?'Calculation error: '+result.error:result.results.map(r=>r.name+' = '+Number(r.value.toPrecision(9))).join(' · ');box.append(line);}}else if(data.type==='sources'){node.querySelector('.sources')?.remove();const box=document.createElement('details');box.className='sources';const summary=document.createElement('summary');summary.textContent=data.sources.length?`Retrieved ${data.sources.length} source excerpts (${data.sources[0].mode==='hybrid'?'hybrid':'keyword search'})`:'No matching course excerpts';box.append(summary);for(const source of data.sources){const line=document.createElement('div');line.textContent=`[${source.id}] ${source.name} — ${source.location}${source.category?` · ${source.category}`:""}`;box.append(line);}node.append(box);}else if(data.type==='done'){finished=true;reason=data.reason;}else if(data.type==='error')throw new Error(data.error);}
  while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let i;while((i=buffer.indexOf('\n'))!==-1){event(buffer.slice(0,i));buffer=buffer.slice(i+1);}}
  buffer+=decoder.decode();if(buffer.trim())event(buffer);if(!finished)throw new Error('Response was interrupted.');if(!answer.trim())throw new Error('The model returned no visible text. Try a shorter question.');
  history=[...requestMessages,{role:'assistant',content:cleanReply(answer)}];if(reason==='length')notice(node,'Automatic continuation reached its safety limit. Your partial answer is saved; type Continue to resume.');
 }catch(err){
  if(!answer.trim())content.textContent='No complete response.';
  if(answer.trim()){history=[...requestMessages,{role:'assistant',content:cleanReply(answer)}];notice(node,`${err.name==='AbortError'?'Stopped.':err.message} Partial answer saved. Type Continue when ready.`);input.value='Continue';}else{notice(node,err.name==='AbortError'?'Stopped.':err.message);input.value=text;}
 }finally{finishRender();controller=null;setBusy(false);input.focus({preventScroll:true});}
}
$('#composer').addEventListener('submit',e=>{e.preventDefault();submit();});
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit();}});
stop.addEventListener('click',()=>controller?.abort());
function resetChat(){if(controller)return;interview=null;input.placeholder=originalHint;clearThreads();history=[];$('#clarify').hidden=true;list.querySelectorAll('.message').forEach(n=>n.remove());welcome.hidden=false;document.body.classList.add('home');input.value='';input.focus();}
newChat.addEventListener('click',resetChat);
document.querySelectorAll('.example').forEach(b=>b.addEventListener('click',()=>{input.value=b.textContent;input.focus();}));
check();

const tools=document.querySelector('.controls');
$('.composer-stack').append(tools);$('header').replaceWith($('.brand'));
tools.insertAdjacentHTML('beforeend','<label><input type="checkbox" id="inspect"> Sources only</label><button id="stats" aria-label="Settings and usage">⚙</button>');
const profileKey=()=> 'bw-profile-'+coursesSelect.value;
const profile=()=>JSON.parse(localStorage.getItem(profileKey())||'{}');
function count(kind,d){const k='bw-'+kind;localStorage.setItem(k,String(Number(localStorage.getItem(k)||0)+d.tokens))}
$('#stats').onclick=()=>{$('#counts').textContent=['Lessons','Clarify','Routing'].map(k=>k+' · '+(localStorage.getItem('bw-'+k)||0)).join('  /  ')+' tokens reported by Groq on this browser. Missing usage is excluded.';$('#progress').textContent='Exam coverage · '+(localStorage.getItem('coverage-'+coursesSelect.value)||'No topics marked complete');$('#settings').showModal()};
$('#dismiss').onclick=()=>$('#settings').close();
$('#edit').onclick=()=>{$('#settings').close();if(!controller&&!interview)personalise('',false)};
$('#forget').onclick=()=>{localStorage.removeItem(profileKey());$('#settings').close()};
function present(target,text){
 const slides=text.split(/(?=^## Module \d+\b)/im).filter(s=>s.trim());
 const intro=slides.length&& !/^## Module /i.test(slides[0])?slides.shift():'';
 if(slides.length<2||slides.length>3||!slides.every(s=>/^## Module /i.test(s)))return BWRender.render(target,text);
 const nav=document.createElement('div'),body=document.createElement('div');target.replaceChildren(nav,body);if(intro){const pre=document.createElement('div');target.prepend(pre);BWRender.render(pre,intro)}
 slides.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s.match(/^## (Module \d+)/i)[1];nav.append(b);b.onclick=()=>{nav.querySelectorAll('button').forEach(x=>x.disabled=false);b.disabled=true;BWRender.render(body,s);priorityTags(body,target.exam)};if(!i)b.click()})
}
async function explore(text){
 if(!coursesSelect.value){panel.hidden=false;resourceStatus.textContent='Select a course with files first.';return}
 controller=new AbortController();setBusy(true);panel.hidden=true;message('user',text);const {content}=message('assistant');scrollEnd();input.value='';
 try{const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({mode:'sources',model:model.value,courseId:coursesSelect.value,messages:[{role:'user',content:text}],...profile()})});const d=await r.json();if(!r.ok)throw Error(d.error);
 if(d.examProfile)content.append(BWRender.weightage({...d,profile:d.examProfile}));
 if(d.missing?.length)notice(content,'Check coverage · '+d.missing.join(', '));
 notice(content,d.ambiguous?'Which case do you mean — pipe flow, a flat plate, or another geometry?':d.sources.length?'Local search · Check these passages against the original.':'No matches. Try a topic name or add resources.');
 for(const [i,s] of d.sources.entries()){const box=document.createElement('details'),title=document.createElement('summary'),p=document.createElement('p');title.textContent=s.location+' · '+s.name;p.textContent=s.text;box.open=i===d.sources.findIndex(x=>x.category!=='handout');box.append(title,p);content.append(box)}
 }catch(e){notice(content,e.message)}finally{controller=null;setBusy(false)}
}
$('#planner').checked=localStorage.getItem('bw-planner')==='true';
$('#planner').onchange=()=>localStorage.setItem('bw-planner',$('#planner').checked);

// Compact composer controls. Keep native form elements for keyboard access.
{
 const icon=path=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
 send.innerHTML=icon('<path d="M12 20V4m-7 7 7-7 7 7"/>');
 newChat.innerHTML=icon('<path d="M12 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-6M17 4l3 3M10 14l1-4 8-8 3 3-8 8Z"/>');
 newChat.title='New chat';newChat.setAttribute('aria-label',newChat.title);
 $('#stats').innerHTML=icon('<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>');
 $('#stats').title='Settings and usage';
 $('.resource-icon').innerHTML=icon('<path d="m20 11-8.5 8.5a6 6 0 1 1-8.5-8.5l8.5-8.5a4 4 0 1 1 5.7 5.7l-8.5 8.5a2 2 0 1 1-2.8-2.8l8-8"/>');
 $('#manage-resources').title='Add or manage course resources';
 $('#inspect').parentElement.title='Sources only';
 $('#inspect').parentElement.className='sourceMode';
 const picker=document.createElement('div');picker.className='picker';model.before(picker);picker.append(model);picker.insertAdjacentHTML('beforeend',icon('<path d="m6 9 6 6 6-6"/>'));
}

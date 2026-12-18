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
 const text=input.value.trim();if(!text||controller||resourceBusy)return;
 if(!configured||$('#inspect').checked)return explore(text);
 if(!ready&&!localStorage.getItem(profileKey())&&/teach|study|learn|module|revise|explain/i.test(text))return personalise(text,true);
 const requestMessages=[...history.slice(-20),{role:'user',content:text}];
 panel.hidden=true;manage.setAttribute('aria-expanded','false');
 message('user',text);input.value='';const {node,content}=message('assistant');scrollEnd();
 controller=new AbortController();setBusy(true);let answer='',finished=false,reason=null,renderTimer=null;
 let shown=0;
 function scheduleRender(){if(renderTimer)return;renderTimer=setTimeout(()=>{renderTimer=null;const end=answer.lastIndexOf('\n\n');if(end>shown&&answer.slice(0,end).split('```').length%2===1){shown=end;BWRender.render(content,answer.slice(0,end),{final:false})}},550)}
 function finishRender(){clearTimeout(renderTimer);renderTimer=null;if(answer.trim())present(content,answer);}
 try{
  const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fallback:true,planner:$('#planner').checked,...profile(),model:model.value,messages:requestMessages,courseId:coursesSelect.value}),signal:controller.signal});
  if(!response.ok){const data=await response.json();throw new Error(data.error||'Request failed.');}
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  function event(line){if(!line.trim())return;const data=JSON.parse(line);if(data.type==='usage')count(data.kind||'Lessons',data);else if(data.type==='text'){answer+=data.text;scheduleRender();}else if(data.type==='status'){feedback.textContent=data.text;}else if(data.type==='exam'){node.querySelector('.weight-card')?.remove();node.insertBefore(BWRender.weightage(data),content);}else if(data.type==='calculation'){let box=node.querySelector('.calculations');if(!box){box=document.createElement('details');box.className='calculations';const summary=document.createElement('summary');summary.textContent='Local calculation results';box.append(summary);node.append(box);}for(const result of data.results){const line=document.createElement('div');line.textContent=result.error?'Calculation error: '+result.error:result.results.map(r=>r.name+' = '+Number(r.value.toPrecision(9))).join(' · ');box.append(line);}}else if(data.type==='sources'){node.querySelector('.sources')?.remove();const box=document.createElement('details');box.className='sources';const summary=document.createElement('summary');summary.textContent=data.sources.length?`Retrieved ${data.sources.length} source excerpts (${data.sources[0].mode==='hybrid'?'hybrid':'keyword search'})`:'No matching course excerpts';box.append(summary);for(const source of data.sources){const line=document.createElement('div');line.textContent=`[${source.id}] ${source.name} — ${source.location}${source.category?` · ${source.category}`:""}`;box.append(line);}node.append(box);}else if(data.type==='done'){finished=true;reason=data.reason;}else if(data.type==='error')throw new Error(data.error);}
  while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let i;while((i=buffer.indexOf('\n'))!==-1){event(buffer.slice(0,i));buffer=buffer.slice(i+1);}}
  buffer+=decoder.decode();if(buffer.trim())event(buffer);if(!finished)throw new Error('Response was interrupted.');if(!answer.trim())throw new Error('The model returned no visible text. Try a shorter question.');
  history=[...requestMessages,{role:'assistant',content:answer}];if(reason==='length')notice(node,'Automatic continuation reached its safety limit. Your partial answer is saved; type Continue to resume.');
 }catch(err){
  if(!answer.trim())content.textContent='No complete response.';
  if(answer.trim()){history=[...requestMessages,{role:'assistant',content:answer}];notice(node,`${err.name==='AbortError'?'Stopped.':err.message} Partial answer saved. Type Continue when ready.`);input.value='Continue';}else{notice(node,err.name==='AbortError'?'Stopped.':err.message);input.value=text;}
 }finally{finishRender();controller=null;setBusy(false);input.focus({preventScroll:true});}
}
$('#composer').addEventListener('submit',e=>{e.preventDefault();submit();});
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit();}});
stop.addEventListener('click',()=>controller?.abort());
function resetChat(){if(controller)return;history=[];$('#clarify').hidden=true;list.querySelectorAll('.message').forEach(n=>n.remove());welcome.hidden=false;document.body.classList.add('home');input.value='';input.focus();}
newChat.addEventListener('click',resetChat);
document.querySelectorAll('.example').forEach(b=>b.addEventListener('click',()=>{input.value=b.textContent;input.focus();}));
check();

const tools=document.querySelector('.controls');
$('.composer-stack').append(tools);$('header').remove();
tools.insertAdjacentHTML('beforeend','<label><input type="checkbox" id="inspect"> Sources only</label><button id="stats" aria-label="Settings and usage">⚙</button>');
const profileKey=()=> 'bw-profile-'+coursesSelect.value;
const profile=()=>JSON.parse(localStorage.getItem(profileKey())||'{}');
function personalise(text,sendAfter){
 const old=profile(),numeric=/calculat|flow|numerical|beam|cycle|equation|stress|reynold/i.test(text);
 $('#difficulty').hidden=!numeric&&sendAfter;$('#diagrams').hidden=numeric&&sendAfter;
 $('#exam').value=old.exam||'compre';$('#level').value=old.level??2;$('#step').checked=!!old.step;$('#weak').selectedIndex=old.weak||0;
 $('#prefs').returnValue='';
 $('#prefs').onclose=()=>{
 const save=$('#prefs').returnValue==='save';
 if(save){let level=$('#level').value,step=!$('#diagrams').hidden&&$('#step').checked,weak=$('#weak').selectedIndex,exam=$('#exam').value;
 localStorage.setItem(profileKey(),JSON.stringify({level,weak,step,exam,preferences:'Default exam if unspecified '+exam+', prerequisite familiarity '+level+'/4. '+($('#difficulty').hidden?'':'Difficulty: '+$('#weak').value)+(step?' Explain diagrams step by step.':'')}))}
 if(sendAfter&&(save||$('#prefs').returnValue==='skip'))submit(true)
 };$('#prefs').showModal()
}
function count(kind,d){const k='bw-'+kind;localStorage.setItem(k,String(Number(localStorage.getItem(k)||0)+d.tokens))}
$('#stats').onclick=()=>{$('#counts').textContent=['Lessons','Clarify','Routing'].map(k=>k+' · '+(localStorage.getItem('bw-'+k)||0)).join('  /  ')+' tokens reported by Groq on this browser. Missing usage is excluded.';$('#progress').textContent='Exam coverage · '+(localStorage.getItem('coverage-'+coursesSelect.value)||'No topics marked complete');$('#settings').showModal()};
$('#dismiss').onclick=()=>$('#settings').close();
$('#edit').onclick=()=>{$('#settings').close();personalise('',false)};
$('#forget').onclick=()=>{localStorage.removeItem(profileKey());$('#settings').close()};
function present(target,text){
 const slides=text.split(/(?=^## Module \d+\b)/im).filter(s=>s.trim());
 const intro=slides.length&& !/^## Module /i.test(slides[0])?slides.shift():'';
 if(slides.length<2||slides.length>3||!slides.every(s=>/^## Module /i.test(s)))return BWRender.render(target,text);
 const nav=document.createElement('div'),body=document.createElement('div');target.replaceChildren(nav,body);if(intro){const pre=document.createElement('div');target.prepend(pre);BWRender.render(pre,intro)}
 slides.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s.match(/^## (Module \d+)/i)[1];nav.append(b);b.onclick=()=>{nav.querySelectorAll('button').forEach(x=>x.disabled=false);b.disabled=true;BWRender.render(body,s)};if(!i)b.click()})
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
let selected='';
document.addEventListener('selectionchange',()=>{const s=getSelection(),b=$('#clarify');if(!s.rangeCount||!s.anchorNode?.parentElement?.closest('.assistant .content')||s.isCollapsed){b.hidden=true;return}
 selected=s.toString().trim().slice(0,1200);const r=s.getRangeAt(0).getBoundingClientRect();b.style.top=Math.max(5,Math.min(innerHeight-60,r.top-46))+'px';b.style.left=Math.max(5,Math.min(innerWidth-125,r.left))+'px';b.hidden=!configured||!selected});
$('#clarify').onmousedown=e=>e.preventDefault();
$('#clarify').onclick=()=>{$('#quote').textContent=selected;$('#reply').textContent='';$('#doubt').value='';$('#aside').showModal();$('#doubt').focus()};
$('#exit').onclick=()=>$('#aside').close();
$('#ask').onsubmit=async e=>{e.preventDefault();const reply=$('#reply'),b=$('#ask button');b.disabled=true;reply.textContent='Thinking…';
 try{const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fallback:true,mode:'clarify',model:'openai/gpt-oss-20b',courseId:coursesSelect.value,messages:[{role:'user',content:'Selected: '+$('#quote').textContent+'\nQuestion: '+$('#doubt').value}]})});
 if(!r.ok)throw Error((await r.json()).error);let a='';for(const line of (await r.text()).trim().split('\n')){const d=JSON.parse(line);if(d.type==='usage')count('Clarify',d);if(d.type==='text')a+=d.text;if(d.type==='error')throw Error(d.error)}BWRender.render(reply,a||'Please try again.')}catch(err){reply.textContent=err.message}finally{b.disabled=false}};
$('#planner').checked=localStorage.getItem('bw-planner')==='true';
$('#planner').onchange=()=>localStorage.setItem('bw-planner',$('#planner').checked);

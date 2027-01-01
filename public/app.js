'use strict';
const $=s=>document.querySelector(s);
const list=$('#messages'),welcome=$('#welcome'),input=$('#prompt'),send=$('#send'),stop=$('#stop'),model=$('#model'),status=$('#status'),feedback=$('#feedback'),newChat=$('#new-chat');
let history=[], controller=null, configured=false;
const normalFeedback='';
function setBusy(busy){send.disabled=busy||(typeof resourceBusy!=='undefined'&&resourceBusy);stop.hidden=!busy;model.disabled=busy;newChat.disabled=busy;feedback.textContent=busy?'Retrieving resources and generating response…':normalFeedback;if(typeof lockResources==='function')lockResources(busy);}
function message(role,text=''){
  if(document.body.classList.contains('home'))BWOcta.leave();welcome.hidden=true;const node=document.createElement('article');node.className='message '+role;
  const label=document.createElement('div');label.className='role';if(role==='user')label.textContent='You';else label.append(BWOcta.mark(),'BrainWave AI');
  const content=document.createElement('div');content.className='content';content.textContent=text;node.append(label,content);list.append(node);return {node,content};
}
function thinking(node,on){node.classList.toggle('is-thinking',on);BWOcta.spin(node.querySelector('.role .octa'),on);}
const explain=err=>err instanceof TypeError?'BrainWave can’t be reached. Check your internet connection, then try again.':err.message;
// A failed reply says what happened and offers the same question again.
function failed(content,err,again){
 const stopped=err.name==='AbortError',p=document.createElement('p'),b=document.createElement('button');
 p.className='failure';p.textContent=stopped?'You stopped this answer.':explain(err);
 b.type='button';b.className='retry';b.textContent='Try again';b.onclick=()=>{if(!controller)again()};content.replaceChildren(p,b);
}
function notice(node,text){const n=document.createElement('div');n.className='notice';n.textContent=text;node.append(n);}
function scrollEnd(){window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});}
function nearEnd(){return document.documentElement.scrollHeight-window.scrollY-window.innerHeight<240;}
// Every request goes through here, so an expired invite asks for the password again.
async function request(url,options){const r=await fetch(url,options);if(r.status===401)askInvite();return r;}
function askInvite(){const box=$('#invite');if(!box.open)box.showModal();}
$('#invite').addEventListener('cancel',e=>e.preventDefault());
$('#invite-form').addEventListener('submit',async e=>{
 e.preventDefault();const field=$('#invite-password'),error=$('#invite-error'),button=$('#invite-form button');error.textContent='';button.disabled=true;
 try{
  const r=await fetch('/api/enter',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:field.value})});
  if(!r.ok)throw Error((await r.json()).error);
  field.value='';$('#invite').close();await check();await openCourses();input.focus({preventScroll:true});
 }catch(err){error.textContent=explain(err);field.select();}finally{button.disabled=false;}
});
// A paused answer can end inside a diagram block. Drop that part; the next one starts it again.
function wholeBlocks(text){return (text.match(/^```/gm)||[]).length%2?text.slice(0,text.lastIndexOf('```')).trimEnd():text;}
function offerContinue(node,text){notice(node,text);const b=document.createElement('button');b.type='button';b.className='retry';b.textContent='Continue';b.onclick=()=>{if(!controller&&!interview){input.value='Continue';submit();}};node.append(b);}
async function check(){
 let problem='';
 try{const d=await(await fetch('/api/status')).json();configured=d.configured;BWPhoto.allow(d.pictures);if(d.access==='locked')askInvite();
  problem=!d.library?'The course library is not connected yet.':!configured?'Teaching is not set up yet. You can still search the course sources.':'';
 }catch{problem='BrainWave can’t be reached. Check your internet connection.';}
 status.textContent=problem;status.className=problem?'error':'ready';status.hidden=!problem;setBusy(false);
}
async function submit(ready=false){
 const text=input.value.trim()||(BWPhoto.current()&&!interview&&!$('#inspect').checked?'Explain this picture.':'');if(interview&&text)return respond(text);if(!text||controller||resourceBusy)return;
 if(!configured||$('#inspect').checked)return explore(text);
 if(!ready&&!BWPhoto.current()&&newLesson(text))return personalise(text,true);
 list.querySelectorAll('.retry').forEach(b=>b.remove());
 const requestMessages=[...history.slice(-20),{role:'user',content:text}];
 panel.hidden=true;manage.setAttribute('aria-expanded','false');
 const resuming=/^continue$/i.test(text)&&history.length>0,photo=BWPhoto.take(resuming);
 const mine=ready?[...list.querySelectorAll('.message.user')].at(-1):message('user',text).node;
 if(photo&&!resuming&&mine&&!mine.querySelector('.photo'))mine.append(BWPhoto.thumbnail(photo));
 input.value='';const {node,content}=message('assistant');thinking(node,true);scrollEnd();
 controller=new AbortController();setBusy(true);let answer='',finished=false,reason=null,renderTimer=null;
 const stream=BWStream.lesson(content,{clean:cleanReply});
 function scheduleRender(){if(!content.children.length){content.innerHTML='<span class="thinking">Preparing your explanation…</span>'}stream.push(answer)}
 function finishRender(){thinking(node,false);if(answer.trim())showLesson(content,answer,text,stream)}
  try{
  const response=await request('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fallback:true,resume:resuming,...(photo?{image:photo}:{}),planner:$('#planner').checked,...profile(),model:model.value,messages:requestMessages,courseId:coursesSelect.value}),signal:controller.signal});
  if(!response.ok){const data=await response.json();throw new Error(data.error||'Request failed.');}
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  function event(line){if(!line.trim())return;const data=JSON.parse(line);if(data.type==='usage')count(data.kind||'Lessons',data);else if(data.type==='text'){answer+=data.text;scheduleRender();}else if(data.type==='picture'){requestMessages.at(-1).content+='\n\n[Reading of the attached picture]\n'+data.text;let box=node.querySelector('.reading');if(!box){box=document.createElement('details');box.className='sources reading';const summary=document.createElement('summary');summary.textContent='How your picture was read';const body=document.createElement('div');body.style.whiteSpace='pre-wrap';body.textContent=data.text;box.append(summary,body);node.append(box);}}else if(data.type==='status'){feedback.textContent=data.text;}else if(data.type==='exam'){content.exam=data.profile;node.querySelector('.weight-card')?.remove();node.insertBefore(BWRender.weightage(data),content);}else if(data.type==='calculation'){let box=node.querySelector('.calculations');if(!box){box=document.createElement('details');box.className='calculations';const summary=document.createElement('summary');summary.textContent='Local calculation results';box.append(summary);node.append(box);}for(const result of data.results){const line=document.createElement('div');line.textContent=result.error?'Calculation error: '+result.error:result.results.map(r=>r.name+' = '+Number(r.value.toPrecision(9))).join(' · ');box.append(line);}}else if(data.type==='sources'){node.querySelector('.sources:not(.reading)')?.remove();const box=document.createElement('details');box.className='sources';const summary=document.createElement('summary');summary.textContent=data.sources.length?`Retrieved ${data.sources.length} source excerpts (${data.sources[0].mode==='hybrid'?'hybrid':'keyword search'})`:'No matching course excerpts';box.append(summary);for(const source of data.sources){const line=document.createElement('div');line.textContent=`[${source.id}] ${source.name} — ${source.location}${source.category?` · ${source.category}`:""}`;box.append(line);}node.append(box);}else if(data.type==='done'){finished=true;reason=data.reason;}else if(data.type==='error')throw new Error(data.error);}
  while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let i;while((i=buffer.indexOf('\n'))!==-1){event(buffer.slice(0,i));buffer=buffer.slice(i+1);}}
  buffer+=decoder.decode();if(buffer.trim())event(buffer);if(!finished)throw new Error('Response was interrupted.');if(!answer.trim())throw new Error('The model returned no visible text. Try a shorter question.');
  const paused=reason==='length'||reason==='time';if(paused)answer=wholeBlocks(answer)||answer;history=[...requestMessages,{role:'assistant',content:cleanReply(answer)}];if(paused)offerContinue(node,'This lesson is longer than one answer. Pick up where it paused.');
 }catch(err){
  if(answer.trim()){history=[...requestMessages,{role:'assistant',content:cleanReply(answer)}];offerContinue(node,`${err.name==='AbortError'?'Stopped.':explain(err)} The part above is saved.`);}else{BWPhoto.restore(resuming?null:photo);failed(content,err,()=>{node.remove();input.value=text;submit(true)});input.value=text;}
 }finally{finishRender();controller=null;setBusy(false);input.focus({preventScroll:true});}
}
$('#composer').addEventListener('submit',e=>{e.preventDefault();submit();});
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit();}});
stop.addEventListener('click',()=>controller?.abort());
function resetChat(){if(controller)return;interview=null;chosen={};BWPhoto.clear();input.placeholder=originalHint;clearThreads();history=[];$('#clarify').hidden=true;list.querySelectorAll('.message').forEach(n=>n.remove());welcome.hidden=false;if(!document.body.classList.contains('home'))BWOcta.enter();input.value='';input.focus({preventScroll:true});}
newChat.addEventListener('click',resetChat);
document.querySelectorAll('.example').forEach(b=>b.addEventListener('click',()=>{input.value=b.textContent;input.focus();}));
check();

const tools=document.querySelector('.controls');
$('.composer-stack').append(tools);$('header').replaceWith($('.brand'));
tools.insertAdjacentHTML('beforeend','<label><input type="checkbox" id="inspect"> Sources only</label><button id="stats" aria-label="Settings and usage">⚙</button>');
// Answers last for one chat, so a new chat never assumes an exam or a topic.
let chosen={};
for(const k of Object.keys(localStorage))if(k.startsWith('bw-profile-'))localStorage.removeItem(k);
const saved=()=>chosen;
const profile=()=>{const {exam,preferences}=chosen;return {...(exam?{exam}:{}),...(preferences?{preferences}:{})}};
// Ask before the first lesson of a chat, and again when the student moves to another topic.
const topicWords=t=>new Set((t.toLowerCase().match(/[a-z]{4,}|\d+/g)||[]).filter(w=>!/^(?:teach|study|learn|revise|revision|explain|compare|module|chapter|please|about|with|from|scratch|compre|comprehensive|midsem|exam|want|understand|prepare|next|this|that|what|lesson|topic)$/.test(w)));
function newLesson(text){
 if(!history.length)return /teach|study|learn|module|chapter|revis|explain|compare|understand|prepare/i.test(text);
 const words=topicWords(text);return /\b(?:teach|study|learn|revise)\b/i.test(text)&&words.size>0&&![...words].some(w=>topicWords(chosen.topic||'').has(w));
}
function count(kind,d){const k='bw-'+kind;localStorage.setItem(k,String(Number(localStorage.getItem(k)||0)+d.tokens))}
$('#stats').onclick=()=>{
 const p=saved(),pairs=(box,rows)=>{box.replaceChildren();for(const [k,v] of rows){const t=document.createElement('dt'),d=document.createElement('dd');t.textContent=k;d.textContent=v;box.append(t,d)}};
 const box=document.createElement(p.answers?.length?'dl':'p');
 if(p.answers?.length){box.className='answers';pairs(box,p.answers)}else box.textContent=p.preferences||'None in this chat yet. BrainWave asks before each new lesson.';
 $('#prefs').replaceChildren(box);$('#forget').hidden=!p.preferences;
 $('#progress').textContent=localStorage.getItem('coverage-'+coursesSelect.value)||'Nothing marked complete yet. Use “Mark module complete” under a lesson’s exam importance.';
 pairs($('#counts'),[['Lessons','Lessons'],['Clarify','Clarify'],['Pictures','Pictures'],['Search','Routing']].map(([k,id])=>[k,Number(localStorage.getItem('bw-'+id)||0).toLocaleString()+' tokens']));
 $('#settings').showModal()};
$('#settings').addEventListener('click',e=>{if(e.target===$('#settings'))$('#settings').close()});
$('#dismiss').onclick=()=>$('#settings').close();
$('#edit').onclick=()=>{$('#settings').close();if(!controller&&!interview)personalise('',false)};
$('#forget').onclick=()=>{chosen={topic:chosen.topic};$('#settings').close()};
function present(target,text){
 const slides=text.split(/(?=^## Module \d+\b)/im).filter(s=>s.trim());
 const intro=slides.length&& !/^## Module /i.test(slides[0])?slides.shift():'';
 if(slides.length<2||slides.length>3||!slides.every(s=>/^## Module /i.test(s)))return BWRender.render(target,text);
 const nav=document.createElement('div'),body=document.createElement('div');target.replaceChildren(nav,body);if(intro){const pre=document.createElement('div');target.prepend(pre);BWRender.render(pre,intro)}
 slides.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s.match(/^## (Module \d+)/i)[1];nav.append(b);b.onclick=()=>{nav.querySelectorAll('button').forEach(x=>x.disabled=false);b.disabled=true;BWRender.render(body,s);priorityTags(body,target.exam)};if(!i)b.click()})
}
async function explore(text){
 if(!coursesSelect.value){panel.hidden=false;resourceStatus.textContent='Choose a course first.';return}
 controller=new AbortController();setBusy(true);panel.hidden=true;message('user',text);const asked=list.lastElementChild,{node,content}=message('assistant');thinking(node,true);scrollEnd();input.value='';
 try{const r=await request('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({mode:'sources',model:model.value,courseId:coursesSelect.value,messages:[{role:'user',content:text}],...profile()})});const d=await r.json();if(!r.ok)throw Error(d.error);
 if(d.examProfile)content.append(BWRender.weightage({...d,profile:d.examProfile}));
 if(d.missing?.length)notice(content,'Check coverage · '+d.missing.join(', '));
 notice(content,d.ambiguous?'Which case do you mean — pipe flow, a flat plate, or another geometry?':d.sources.length?'Local search · Where this topic appears in the course material.':'No matches. Try a topic name.');
 for(const [i,s] of d.sources.entries()){const box=document.createElement('details'),title=document.createElement('summary'),p=document.createElement('div');p.className='passage';title.textContent=s.location+' · '+s.name;p.textContent=s.text;box.open=i===d.sources.findIndex(x=>x.category!=='handout');box.append(title,p);content.append(box)}
 }catch(e){failed(content,e,()=>{node.remove();asked.remove();explore(text)})}finally{thinking(node,false);controller=null;setBusy(false)}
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
 $('.resource-icon').innerHTML=icon('<path d="M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2zm0 15a2 2 0 0 0 2 1h14"/>');
 $('#manage-resources').title='Choose a course and see its files';
 $('#inspect').parentElement.title='Sources only';
 $('#inspect').parentElement.className='sourceMode';
 const picker=document.createElement('div');picker.className='picker';model.before(picker);picker.append(model);picker.insertAdjacentHTML('beforeend',icon('<path d="m6 9 6 6 6-6"/>'));
}

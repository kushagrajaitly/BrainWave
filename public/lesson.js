'use strict';
const originalHint=input.placeholder,side=$('#aside'),hand=$('#clarify');
let interview=null,context="",selectionText="";
function el(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
const examIn=t=>/mid.?sem/i.test(t)?'midsem':/\bcompre/i.test(t)?'compre':'';
async function personalise(text,start){
 if(start){message('user',text);input.value=''}
 panel.hidden=true;
 const topic=text||chosen.topic||currentCourse()?.name||'',named=examIn(text)||(start&&history.length?chosen.exam:''),{content}=message('assistant');
 const i=interview={text,start,topic,content,qs:[],exam:named,draft:input.value,wait:new AbortController()};input.value='';
 content.append(el('span','Thinking about what to ask…','thinking'));scrollEnd();
 let found=null;
 try{const r=await request('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.any([i.wait.signal,AbortSignal.timeout(18000)]),body:JSON.stringify({mode:'questions',model:model.value,courseId:coursesSelect.value,...(named?{exam:named}:{}),messages:[{role:'user',content:topic||'General study'}]})});if(r.ok)found=await r.json()}catch{}
 if(interview!==i)return;
 if(found?.tokens)count('Questions',found);
 if(!named)i.qs.push(['Which exam is this for?',['Compre','Midsem','Just to understand it']]);
 for(const {q,choices} of found?.questions||[])if(i.qs.length<3)i.qs.push([q,choices]);
 if(!i.qs.length)i.qs.push(['How well do you know this already?',['New to me','Seen it in class','Confident']]);
 content.replaceChildren();askAll()
}
// Every question sits in one card. Each is optional, and one button sends them together.
function askAll(){
 const i=interview,{content}=i,card=el('form','','questions');i.card=card;i.picked=i.qs.map(()=>'');
 i.qs.forEach(([q,choices],n)=>{
 const set=el('fieldset'),row=el('div','','chips');set.append(el('legend',q),row);card.append(set);
 for(const c of choices){
 const b=el('button',c);b.type='button';b.setAttribute('aria-pressed','false');
 b.onclick=()=>{i.picked[n]=i.picked[n]===c?'':c;row.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x.textContent===i.picked[n])))};
 row.append(b)
 }
 });
 const actions=el('div','','question-actions'),go=el('button',i.start?'Start learning':'Save','primary'),skip=el('button','Skip?','skip');
 go.type='submit';skip.type='button';skip.onclick=()=>respond('',true);actions.append(go,skip);card.append(actions);
 card.onsubmit=e=>{e.preventDefault();respond()};
 content.append(card);input.placeholder='Or type anything else I should know…';scrollEnd()
}
// note: text typed in the composer instead of, or as well as, the card.
function respond(note='',skip=false){
 const i=interview;if(!i)return;interview=null;i.wait.abort();
 if(!i.card){i.card=el('span');i.content.replaceChildren(i.card);i.picked=[]}
 const answers=skip?[]:i.qs.map(([q],n)=>i.picked[n]&&[q,i.picked[n]]).filter(Boolean);
 if(answers.length){const sum=el('dl','','answers');for(const [q,v] of answers)sum.append(el('dt',q),el('dd',v));i.card.replaceWith(sum)}
 else i.card.replaceWith(el('span',note?'Noted.':'Skipped.','muted'));
 if(note)message('user',note);
 const told=examIn(answers.map(x=>x[1]).join(' ')+' '+note)||i.exam;
 const prefs=[note.slice(0,200),...answers.map(([q,v])=>q+' '+v+'.')].filter(Boolean);
 if(i.start||prefs.length)chosen={topic:i.topic,...(told?{exam:told}:{}),preferences:prefs.join(' ').slice(0,700),answers:[...answers,...(note?[['You added',note.slice(0,200)]]:[])]};
 input.placeholder=originalHint;input.value=i.start?i.text:i.draft;
 if(i.start)submit(true);else message('assistant',prefs.length?'Preferences saved.':'Preferences unchanged.')
}
// The weightage file is already named under the answer, so its mark is not repeated in the text.
function hideWeightageMarks(s){return s.replace(/[ \t]*\[([^\]\n]*\bS0\b[^\]\n]*)\]/g,(all,ids)=>{if(/^\s*S0\b(?!\s*[,;]\s*S\d)[^,;]{1,40}$/.test(ids))return '';if(!/^\s*S\d+(?:\s*[,;]\s*S\d+)*\s*$/.test(ids))return all;const rest=ids.match(/S\d+/g).filter(x=>x!=='S0');return rest.length?' ['+rest.join(', ')+']':''})}
function cleanReply(raw){
 raw=hideWeightageMarks(raw);
 const vars=Object.create(null);
 function convert(s){
 let d;try{d=JSON.parse(s)}catch{return ''}
 if(!Array.isArray(d?.steps))return '';
 try{return d.steps.slice(0,10).map(t=>{
 if(!/^[a-zA-Z][a-zA-Z0-9_]{0,22}$/.test(t.name))throw Error();
 const exp=t.expression.replaceAll('**','^');const v=BWMath.evaluate(exp,vars);vars[t.name]=v;
 return '\\['+t.name+' = '+exp.replaceAll('*',' \\times ').replace(/\^(-?\d+)/g,'^{$1}')+' = '+Number(v.toPrecision(6))+'\\]'
 }).join('\n')}catch{return 'Calculation could not be verified.'}
 }
 return raw.replace(/^`{3}(?!brainwave)[^\n]*\n([\s\S]*?)^`{3}/gim,(all,s)=>/"(?:steps|result|results|expression|arguments)"\s*:/.test(s)&&!/"type"\s*:\s*"practice"/.test(s)?convert(s):all)
 .replace(/^\s*(?:Calculate|Compute|Result|Output|Calculation)\s*:\s*$/gim,'')
 .replace(/^\s*\{\s*"(?:steps|result|results)"\s*:[\s\S]*?^\s*\}\s*$/gm,s=>convert(s))
 .replace(/^\s*\{\s*"(?:steps|result|results)"[^\n]*$/gm,s=>convert(s))
 .trim()
}
function showLesson(target,raw,prompt,stream){
 const text=cleanReply(raw);
 if(stream?.begun)stream.finish(raw);
 else{present(target,text||'I couldn’t verify that calculation. Please try again.');stream?.show([...target.children])}
 priorityTags(target,target.exam);
 if(!target.querySelector('figure,.visual-card svg')){
 const pattern=/buoy|archimedes|sink|float|submerged|flat.plate|boundary.layer|pipe flow|flow in a pipe|water jet|jet impact|hydrostatic|fluid statics|bernoulli/i;
 const anchor=[...target.querySelectorAll('p,h2,h3,h4')].find(p=>pattern.test(p.textContent));const first=(anchor?.nextElementSibling?.matches('p')&&anchor.matches('h2,h3,h4')?anchor.nextElementSibling:anchor)||target.querySelector('p,h2,.math-block');
 const topic=(anchor?.textContent||prompt+' '+text).match(pattern)?.[0]||(/module\s*2\b/i.test(prompt)&&/fluid mechanics/i.test(currentCourse()?.name)?'hydrostatic':'');
 if(topic&&first)first.after(/plate|boundary/i.test(topic)?BWVisual.render({type:'plate'}):illustrate(topic))
 }
}
const draft=$('#doubt'),log=$('#reply'),bodyLog=el('div'),launcher=$('#resume');
log.append(bodyLog);
let pending=null,dragging=false,run=null,turns=[];
function closeSide(){
 side.hidden=true;hand.hidden=true;document.body.classList.remove('clarifying','wide');launcher.setAttribute('aria-expanded','false')
}
function detach(){pending=null;$('#attachment').hidden=true;$('#previewQuote').replaceChildren()}
$('#detach').onclick=detach;
function clearThreads(){
 run?.abort();run=null;turns=[];detach();closeSide();draft.value='';bodyLog.replaceChildren();$('#ask button').disabled=false
}
function reveal(){
 const opening=side.hidden;
 side.hidden=false;hand.hidden=true;document.body.classList.add('clarifying');launcher.setAttribute('aria-expanded','true');
 // A short slide: from the side on a computer, from below on a phone.
 if(opening&&!matchMedia('(prefers-reduced-motion: reduce)').matches)side.animate([{opacity:0,transform:innerWidth<=800?'translateY(56px)':'translateX(48px)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.2,.8,.3,1)'});
 draft.focus({preventScroll:true})
}
launcher.onclick=reveal;
function choose(txt,rect,node){
 selectionText=txt.trim();if(!selectionText)return;
 const p=node.closest('p,li,tr,.math-block')||node;
 context=[p.previousElementSibling,p,p.nextElementSibling].map(x=>x?.innerText||'').join(' ').slice(0,650);
 hand.hidden=false;hand.style.top=Math.min(innerHeight-55,rect.top>60?rect.top-52:rect.bottom+5)+'px';hand.style.left=Math.max(5,Math.min(innerWidth-130,rect.left))+'px'
}
function pick(){
 if(dragging)return;
 const s=getSelection();hand.hidden=true;
 if(!s.rangeCount||s.isCollapsed)return;
 const r=s.getRangeAt(0),node=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement;
 const root=node?.closest('.assistant .content');if(!root||!root.contains(r.endContainer))return;
 const frag=r.cloneContents();
 frag.querySelectorAll('[data-tex]').forEach(n=>n.replaceWith('\\('+n.dataset.tex+'\\)'));
 frag.querySelectorAll('.priority,.reason').forEach(n=>n.remove());
 frag.querySelectorAll('p,li,tr,td,th').forEach(n=>n.after(' '));
 choose(frag.textContent||s.toString(),r.getBoundingClientRect(),node)
}
list.addEventListener('pointerdown',()=>{dragging=true;hand.hidden=true});
for(const name of ['pointerup','pointercancel'])document.addEventListener(name,()=>{if(dragging){dragging=false;requestAnimationFrame(pick)}});
document.addEventListener('selectionchange',pick);
window.addEventListener('scroll',()=>hand.hidden=true);
function openSide(){
 pending={quote:selectionText,ctx:context};reveal();$('#attachment').hidden=false;
 BWRender.render($('#previewQuote'),pending.quote,{allowVisuals:false});getSelection().removeAllRanges()
}
hand.onpointerdown=e=>e.preventDefault();hand.onclick=openSide;
list.addEventListener('click',e=>{const eq=e.target.closest('[data-tex]');if(!eq||!getSelection().isCollapsed)return;choose('\\('+eq.dataset.tex+'\\)',eq.getBoundingClientRect(),eq);openSide()});
$('#exit').onclick=closeSide;
$('#expand').onclick=()=>document.body.classList.toggle('wide');
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!side.hidden)closeSide()});
draft.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#ask').requestSubmit()}};
$('#ask').onsubmit=async e=>{
 e.preventDefault();const q=draft.value.trim();if(run||!q)return;
 const out=el('div','','content'),selected=pending,spinner=BWOcta.mark(),wait=el('span','','thinking');wait.append(spinner,'Thinking…');out.append(wait);
 if(selected){
 const d=el('details'),quote=el('div',null,'excerpt');d.append(el('summary','1 selection'),quote);bodyLog.append(d);
 BWRender.render(quote,selected.quote,{allowVisuals:false});detach()
 }
 bodyLog.append(el('div',q,'my-doubt'),out);BWOcta.spin(spinner,true);
 const ac=run=new AbortController();$('#ask button').disabled=true;draft.value='';log.scrollTop=log.scrollHeight;
 const lesson=list.querySelector('.message.assistant:last-child .content')?.innerText||'';
 const content=(selected?'Context: '+selected.ctx+'\nSelected: '+selected.quote.slice(0,3500):'Lesson: '+lesson.slice(0,550))+'\nQuestion: '+q;
 try{
 const resp=await request('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:ac.signal,body:JSON.stringify({mode:'clarify',model:'openai/gpt-oss-120b',fallback:true,courseId:coursesSelect.value,messages:[...turns.slice(-10),{role:'user',content}]})});
 if(!resp.ok)throw Error((await resp.json()).error);let answer='';
 for(const line of (await resp.text()).trim().split('\n')){const x=JSON.parse(line);if(x.type==='usage')count('Clarify',x);if(x.type==='text')answer+=x.text;if(x.type==='error')throw Error(x.error)}
 if(ac.signal.aborted)return;answer=cleanReply(answer)||'Please rephrase that question.';BWRender.render(out,answer,{allowVisuals:false});BWStream.sentences(out);
 turns.push({role:'user',content:selected?'Selected: '+selected.quote.slice(0,800)+'\nQuestion: '+q:q},{role:'assistant',content:answer})
 }catch(err){if(ac.signal.aborted)return;out.textContent=explain(err);if(!draft.value)draft.value=q}finally{if(run===ac){run=null;$('#ask button').disabled=false;log.scrollTop=log.scrollHeight}}
};
function illustrate(topic){
 const f=el('figure',null,'sketch');
 let caption,body;
 if(/pipe|bernoulli/i.test(topic)){
 caption='For steady incompressible flow, the same volume passes through both sections each second. A narrower section means faster flow.';
 body=`<path d="M20 54H200Q255 54 310 93H524V157H310Q255 196 200 196H20" fill="#1b3150" stroke="#8fb0d8" stroke-width="3"/>
 <path d="M55 125h60M325 125h130" class="mint"/><text x="48" y="33">Larger area</text><text x="320" y="73">Higher speed</text><text x="190" y="233">A₁V₁ = A₂V₂</text>`
 }else if(/jet/i.test(topic)){
 caption='A jet strikes a stationary plate. Outgoing water has no normal velocity, so the plate receives the incoming normal momentum flux.';
 body=`<path d="M25 110H295Q330 110 330 36M25 140H295Q330 140 330 214" stroke="#73b8ef" fill="none" stroke-width="14"/><rect x="342" y="25" width="14" height="200" fill="#ccc"/><path d="M60 125H220" class="mint"/><path d="M356 125H490" class="gold"/><text x="45" y="83">Incoming jet</text><text x="365" y="103">Force on plate</text>`
 }else if(/hydrostatic|fluid statics/i.test(topic)){
 caption='Gauge pressure increases linearly with depth. Longer arrows show greater pressure against the wall.';
 body=`<rect x="38" y="45" width="268" height="170" fill="#1b3150"/><path d="M38 45H306" stroke="#8fb8ea" stroke-width="3"/><path d="M306 22V215H38" stroke="#adbfc9" stroke-width="6" fill="none"/>${[1,2,3,4].map(i=>'<path class="mint" d="M'+(290-42*i)+' '+(45+i*38)+'H292"/>').join('')}<text x="42" y="32">Free surface</text><text x="331" y="136">p = ρgh</text>`
 }else{
 caption='A fully immersed block. Compare the upward force from displaced water with the block’s weight. Arrows show direction only.';
 body=`<path fill="#1b3150" d="M24 75H516V230H24Z"/><path d="M24 75H516" stroke="#79c8f7" stroke-width="2"/><text x="40" y="61">Water</text><path d="M220 98H310L330 85H240Z" fill="#bdd7eb"/><path d="M310 98L330 85V158L310 171Z" fill="#536885"/><rect x="220" y="98" width="90" height="73" fill="#869eb9"/><path d="M266 134V24" class="mint"/><path d="M266 134V217" class="gold"/><circle cx="266" cy="134" r="5" fill="white"/><text x="289" y="39">Buoyancy</text><text x="289" y="214">Weight</text>`
 }
 const id='v'+crypto.randomUUID();
 f.innerHTML=`<svg viewBox="0 0 540 250" fill="#dfebf4" font-size="17" aria-hidden="true"><defs>${['#9cc0f0','#d8be93'].map((col,i)=>'<marker id="'+id+i+'" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path fill="'+col+'" d="M0 0L6 3L0 6Z"/></marker>').join('')}</defs>${body}</svg>`;
 f.querySelectorAll('.mint,.gold').forEach(n=>{const g=n.classList.contains('gold');n.setAttribute('stroke',g?'#d8be93':'#9cc0f0');n.setAttribute('stroke-width',4);n.setAttribute('marker-end','url(#'+id+Number(g)+')')});
 f.append(el('figcaption',caption));return f
}

function priorityTags(root,profile){
 const norm=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const aliases=[
 [/hydrostatic pressure|pressure in a static fluid|pressure variation with depth/,'Hydrostatic gates',true],
 [/hydrostatic force|relief gate|hydrostatic gate/,'Hydrostatic gates'],
 [/buoyan|archimedes|floatation|flotation/,'Buoyancy'],
 [/manomet/,'Manometry'],[/rankine oval/,'Rankine oval'],[/half body/,'Rankine half body'],
 [/angular momentum|moment of momentum/,'Angular momentum'],[/linear momentum|jet impact/,'Linear momentum'],
 [/moody|pipe friction/,'Pipe friction and Moody chart'],[/siphon/,'Siphons'],[/buckingham/,'Buckingham Pi'],
 [/rotating cylinder/,'Rotating cylinder'],[/displacement thickness/,'Displacement thickness'],[/skin friction/,'Skin friction drag']
 ];
 for(const h of root.querySelectorAll('h2,h3,h4,h5,h6,p:has(>strong:only-child)')){
 if(h.closest('.visual-card, .weight-card')||h.querySelector('.priority')||h.matches('p')&&h.textContent.trim()!==h.querySelector('strong').textContent.trim())continue;
 const title=norm(h.textContent).replace(/^\d+\s*/,'');
 if(!title||/^(?:module \d|practice|guided|worked|example|solution|step |summary|recap|quick check|try |key |takeaway|takeaways|check your|what you|why |before you|next |overview|introduction|conclusion|in short|references|revision|exam tips|common mistakes)/.test(title))continue;
 const link=aliases.find(([r])=>r.test(title));
 const base=/fluid properties|properties of fluids|units and dimensions|basic units/.test(title);
 const t=profile?.topics?.find(x=>norm(x.topic)===title||link&&x.topic===link[1]);
 if(profile?.counted&&(!t||!t.importance)&&!base)continue;
 let label=base?'Foundation':'Limited evidence',note=base?'Prerequisite. No standalone mark allocation established.':'No separate marks verified for this heading.',tone='neutral';
 if(t?.papers&&profile.parsed&&t.importance!=='Unknown'){
 const related=link?.[2]&&t.topic===link[1];
 label=t.importance+' · '+(related?'used in ':'')+t.papers+'/'+profile.parsed+' papers';
 if(!related&&Number.isFinite(t.share))label+=profile.counted?' · '+t.share+'%':' · ≈'+t.share.toFixed(1)+'%';
 note=profile.label+' · '+t.topic+' · '+(t.refs||[]).map(r=>r.paper+' Q'+r.q).join(', ')+(related?'. Application evidence only. No separate marks for pressure.':profile.counted?'Average share of past papers, not predicted marks.':'. Historical estimate, not predicted marks.');
 tone=t.importance.toLowerCase().replace(' ','-')
 }
 const tag=el('button',label,'priority '+tone);tag.type='button';tag.title=note;tag.setAttribute('aria-expanded','false');
 tag.onclick=()=>{if(tag.nextElementSibling?.classList.contains('reason')){tag.nextElementSibling.remove();tag.setAttribute('aria-expanded','false')}else{tag.after(el('span',note,'reason'));tag.setAttribute('aria-expanded','true')}};
 h.append(' ',tag)
 }
}

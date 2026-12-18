'use strict';
const originalHint=input.placeholder,side=$('#aside'),hand=$('#clarify');
let quoteText='',quoteContext='',interview=null,context='',selectionText='',sideRun=null,turns=[];
function el(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
function personalise(text,start){
 if(start){message('user',text);input.value=''}
 panel.hidden=true;
 const qs=[];
 if(!/compre\b|mid.?sem/i.test(text))qs.push(['Which exam are you preparing for?',['Compre','Midsem','Learning for understanding']]);
 if(!/from scratch|beginner/i.test(text))qs.push(['How familiar are you with the prerequisites?']);
 qs.push(/flow|cycle|beam|force|numerical|buoy|stress|fluid|reynold/i.test(text+' '+currentCourse()?.name)?['Where do you usually get stuck?',['Choosing a formula','Calculations','Concepts']]:['Would real-life examples help?',['Yes','Only if needed','No']]);
 interview={text,start,qs,answers:[],exam:/mid.?sem/i.test(text)?'midsem':'compre',draft:input.value};input.value='';askNext()
}
function askNext(){
 const [q,choices]=interview.qs[0],{content}=message('assistant',q),row=el('div','','chips');interview.row=row;content.append(row);
 const add=(s,fn)=>{const b=el('button',s);b.onclick=fn;row.append(b);return b};
 if(choices)choices.forEach(c=>add(c,()=>respond(c)));else{
 const range=el('input');range.type='range';range.min=0;range.max=4;range.value=2;range.setAttribute('aria-label',q);row.append(range);
 const b=add('',()=>respond(b.textContent));range.oninput=()=>b.textContent=['From scratch','A little','Know the basics','Comfortable','Very confident'][range.value];range.oninput()
 }
 add('Skip?',()=>respond('',true));input.placeholder='Or type your answer…';scrollEnd()
}
function respond(a,skip=false){
 const i=interview;if(!i)return;i.row.remove();const [q]=i.qs.shift();
 if(!skip){message('user',a);i.answers.push(q+' '+a.slice(0,110));if(/mid.?sem/i.test(a))i.exam='midsem'}
 input.value='';if(!skip&&i.qs.length)return askNext();
 if(i.answers.length)localStorage.setItem(profileKey(),JSON.stringify({exam:i.exam,preferences:i.answers.join(' ').slice(0,250)}));
 interview=null;input.placeholder=originalHint;input.value=i.start?i.text:i.draft;
 if(i.start)submit(true);else message('assistant',i.answers.length?'Preferences saved.':'Preferences unchanged.')
}
function cleanReply(raw){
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
function showLesson(target,raw,prompt){
 const text=cleanReply(raw);
 present(target,text||'I couldn’t verify that calculation. Please try again.');
 if(!target.querySelector('figure,.visual-card svg')){
 const pattern=/buoy|archimedes|sink|float|submerged|flat.plate|boundary.layer|pipe flow|flow in a pipe|water jet|jet impact|hydrostatic|fluid statics|bernoulli/i;
 const first=[...target.querySelectorAll('p')].find(p=>pattern.test(p.textContent))||target.querySelector('p,h2,.math-block');
 const topic=(prompt+' '+text).match(pattern)?.[0]||(/module\s*2\b/i.test(prompt)&&/fluid mechanics/i.test(currentCourse()?.name)?'hydrostatic':'');
 if(topic&&first)first.after(/plate|boundary/i.test(topic)?BWVisual.render({type:'plate'}):illustrate(topic))
 }
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
 let delay=0;
 for(const p of target.querySelectorAll(':scope > p')){
 if(p.children.length||p.textContent.length<95)continue;
 const pieces=p.textContent.match(/(?:\S+\s*){1,12}/g)||[];
 p.replaceChildren(...pieces.map(x=>el('span',x,'phrase')))
 }
 for(const child of target.querySelectorAll(':scope > :not(p:has(.phrase)), :scope > p > .phrase')){child.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:350,delay,fill:'backwards',easing:'ease-out'});delay+=Math.min(450,130+child.textContent.length*1.3);delay=Math.min(delay,6000)}
 }
}
function closeSide(){sideRun?.abort();sideRun=null;side.hidden=true;hand.hidden=true;document.body.classList.remove('clarifying');turns=[];$('#ask button').disabled=false}
function choose(txt,rect,node){
 selectionText=txt.slice(0,1400);context=(node.closest('p,li,.math-block')?.parentElement?.innerText||'').slice(0,450);
 hand.hidden=false;hand.style.top=Math.min(innerHeight-55,rect.top>55?rect.top-48:rect.bottom+5)+'px';hand.style.left=Math.max(5,Math.min(innerWidth-125,rect.left))+'px'
}
document.addEventListener('selectionchange',()=>{
 const s=getSelection();if(!s.rangeCount||s.isCollapsed){hand.hidden=true;return}
 const r=s.getRangeAt(0),node=r.startContainer.parentElement;
 if(!node?.closest('.assistant .content')||!configured){hand.hidden=true;return}
 const frag=r.cloneContents();frag.querySelectorAll('[data-tex]').forEach(n=>n.replaceWith('\\('+n.dataset.tex+'\\)'));choose(frag.textContent.trim()||s.toString(),r.getBoundingClientRect(),node)
});
function openSide(){
 quoteText=selectionText;quoteContext=context;closeSide();side.hidden=false;document.body.classList.add('clarifying');$('#reply').replaceChildren();$('#doubt').value='';BWRender.render($('#quote'),selectionText,{allowVisuals:false});$('#doubt').focus({preventScroll:true})
}
hand.onpointerdown=e=>e.preventDefault();hand.onclick=openSide;
list.addEventListener('click',e=>{const eq=e.target.closest('[data-tex]');if(!eq||!configured||!getSelection().isCollapsed)return;choose('\\('+eq.dataset.tex+'\\)',eq.getBoundingClientRect(),eq);openSide()});
$('#exit').onclick=closeSide;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!side.hidden)closeSide()});
$('#doubt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#ask').requestSubmit()}};
$('#ask').onsubmit=async e=>{
 e.preventDefault();if(sideRun)return;
 const q=$('#doubt').value.trim();if(!q)return;
 const r=$('#reply'),out=el('div','Thinking…','content');r.append(el('div',q,'my-doubt'),out);r.scrollTop=r.scrollHeight;
 const ac=sideRun=new AbortController();$('#ask button').disabled=true;$('#doubt').value='';
 try{
 const resp=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:ac.signal,body:JSON.stringify({mode:'clarify',model:'openai/gpt-oss-20b',fallback:true,courseId:coursesSelect.value,messages:[...turns.slice(-4),{role:'user',content:'Context: '+quoteContext+'\nSelected: '+quoteText+'\nQuestion: '+q}]})});
 if(!resp.ok)throw Error((await resp.json()).error);let answer='';
 for(const line of (await resp.text()).trim().split('\n')){const x=JSON.parse(line);if(x.type==='usage')count('Clarify',x);if(x.type==='text')answer+=x.text;if(x.type==='error')throw Error(x.error)}
 if(ac.signal.aborted)return;answer=cleanReply(answer);BWRender.render(out,answer||'Please rephrase that question.',{allowVisuals:false});turns.push({role:'user',content:q},{role:'assistant',content:answer||'No answer'});r.scrollTop=r.scrollHeight
 }catch(err){out.textContent=err.message}finally{if(sideRun===ac){sideRun=null;$('#ask button').disabled=false}}
};
function illustrate(topic){
 const f=el('figure',null,'sketch');
 let caption,body;
 if(/pipe|bernoulli/i.test(topic)){
 caption='For steady incompressible flow, the same volume passes through both sections each second. A narrower section means faster flow.';
 body=`<path d="M20 54H200Q255 54 310 93H524V157H310Q255 196 200 196H20" fill="#193e50" stroke="#83cadf" stroke-width="3"/>
 <path d="M55 125h60M325 125h130" class="mint"/><text x="48" y="33">Larger area</text><text x="320" y="73">Higher speed</text><text x="190" y="233">A₁V₁ = A₂V₂</text>`
 }else if(/jet/i.test(topic)){
 caption='A jet strikes a stationary plate. Outgoing water has no normal velocity, so the plate receives the incoming normal momentum flux.';
 body=`<path d="M25 110H295Q330 110 330 36M25 140H295Q330 140 330 214" stroke="#73b8ef" fill="none" stroke-width="14"/><rect x="342" y="25" width="14" height="200" fill="#ccc"/><path d="M60 125H220" class="mint"/><path d="M356 125H490" class="gold"/><text x="45" y="83">Incoming jet</text><text x="365" y="103">Force on plate</text>`
 }else if(/hydrostatic|fluid statics/i.test(topic)){
 caption='Gauge pressure increases linearly with depth. Longer arrows show greater pressure against the wall.';
 body=`<rect x="38" y="45" width="268" height="170" fill="#193e50"/><path d="M38 45H306" stroke="#65c9e5" stroke-width="3"/><path d="M306 22V215H38" stroke="#adbfc9" stroke-width="6" fill="none"/>${[1,2,3,4].map(i=>'<path class="mint" d="M'+(290-42*i)+' '+(45+i*38)+'H292"/>').join('')}<text x="42" y="32">Free surface</text><text x="331" y="136">p = ρgh</text>`
 }else{
 caption='A fully immersed block. Compare the upward force from displaced water with the block’s weight. Arrows show direction only.';
 body=`<path fill="#193e50" d="M24 75H516V230H24Z"/><path d="M24 75H516" stroke="#79c8f7" stroke-width="2"/><text x="40" y="61">Water</text><path d="M220 98H310L330 85H240Z" fill="#bdd7eb"/><path d="M310 98L330 85V158L310 171Z" fill="#536885"/><rect x="220" y="98" width="90" height="73" fill="#869eb9"/><path d="M266 134V24" class="mint"/><path d="M266 134V217" class="gold"/><circle cx="266" cy="134" r="5" fill="white"/><text x="289" y="39">Buoyancy</text><text x="289" y="214">Weight</text>`
 }
 const id='v'+crypto.randomUUID();
 f.innerHTML=`<svg viewBox="0 0 540 250" fill="#dfebf4" font-size="17" aria-hidden="true"><defs>${['#77efd0','#ffc17d'].map((col,i)=>'<marker id="'+id+i+'" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path fill="'+col+'" d="M0 0L6 3L0 6Z"/></marker>').join('')}</defs>${body}</svg>`;
 f.querySelectorAll('.mint,.gold').forEach(n=>{const g=n.classList.contains('gold');n.setAttribute('stroke',g?'#ffc17d':'#77efd0');n.setAttribute('stroke-width',4);n.setAttribute('marker-end','url(#'+id+Number(g)+')')});
 f.append(el('figcaption',caption));return f
}

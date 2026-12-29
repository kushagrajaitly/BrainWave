'use strict';
(()=>{
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
function math(parent,tex,display,ready){const node=make(display?'div':'span',display?'math-block':'math-inline');const text=String(tex).trim();node.dataset.tex=text;node.dataset.display=String(display);node.textContent=ready?'Rendering equation…':text;parent.append(node);}
// The Markdown subset is intentionally DOM-based: untrusted model text never becomes HTML.
// Explicit math delimiters are handled before other inline formatting.
function inline(parent,s,ready=true,depth=0){if(depth>8){parent.append(document.createTextNode(s));return;}s=s.replace(/\\\[([^\n]*?)\\\]/g,(_m,t)=>'\\('+t+'\\)');const re=/\\\(([^\n]*?)\\\)|(?<![\\$])\$(?!\$)([^\n$]+?)\$(?!\$)|`([^`\n]+)`|\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|(?<!\*)\*([^*\n]+?)\*|(?<![\w_])_([^_\n]+?)_(?![\w_])|~~([^~\n]+?)~~/g;let last=0;for(const m of s.matchAll(re)){parent.append(document.createTextNode(s.slice(last,m.index)));if(m[1]!==undefined||m[2]!==undefined)math(parent,m[1]??m[2],false,ready);else if(m[3]!==undefined)parent.append(make('code','inline-code',m[3]));else{const n=make(m[4]!==undefined||m[5]!==undefined?'strong':m[8]!==undefined?'s':'em');inline(n,m[4]??m[5]??m[6]??m[7]??m[8],ready,depth+1);parent.append(n);}last=m.index+m[0].length;}parent.append(document.createTextNode(s.slice(last)));}
function cells(s){s=s.trim();if(s.startsWith('|'))s=s.slice(1);if(s.endsWith('|')&&!s.endsWith('\\|'))s=s.slice(0,-1);const out=[];let part='',escaped=false,inCode=false,inMath=false;for(let i=0;i<s.length;i++){const c=s[i];if(c==='\\'&&s[i+1]==='|'){part+='|';i++;continue;}if(!inCode&&c==='\\'&&(s[i+1]==='('||s[i+1]===')')){inMath=s[i+1]==='(';part+=c+s[++i];escaped=false;continue;}if(c==='`'&&!escaped)inCode=!inCode;if(c==='$'&&!escaped&&!inCode)inMath=!inMath;if(c==='|'&&!inCode&&!inMath&&!escaped){out.push(part.trim());part='';}else part+=c;escaped=c==='\\'&&!escaped;}out.push(part.trim());return out;}
const separator=s=>cells(s).length>=2&&cells(s).every(c=>/^:?-{3,}:?$/.test(c));
function table(parent,rows,ready){const wrap=make('div','table-wrap');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Study table');const t=make('table'),head=make('thead'),body=make('tbody');const cols=Math.max(2,Math.min(20,rows[0].length));for(let r=0;r<rows.length;r++){const tr=make('tr');for(let c=0;c<cols;c++){const cell=make(r?'td':'th');if(!r)cell.scope='col';inline(cell,rows[r][c]||'',ready);tr.append(cell);} (r?body:head).append(tr);}t.append(head,body);wrap.append(t);parent.append(wrap);}
function recoverVisual(root,raw,text){
 const title=[...root.querySelectorAll('h2,h3,h4,h5')].at(-1)?.textContent||'';
 let s={};try{s=JSON.parse(raw)||{}}catch{}
 const topic=title+' '+String(s.title||'')+' '+String(s.type||'');
 const flat=/flat.plate|boundary.layer|Re_?x|laminar thickness/i.test(text);
 const box=make('section','visual-card');
 const add=(v,parent=box)=>{const p=make('p','');inline(p,v,true);parent.append(p)};
 if(/practice|quiz|exercise/i.test(topic)){
 const items=s.questions||s.items||s.steps||[s];
 for(const item of (Array.isArray(items)?items:[]).slice(0,10)){
 if(!item)continue;
 const q=item.question||item.prompt||item.problem;if(typeof q!=='string')continue;add(q);
 for(const [key,v] of [['Hint',item.hint],['Show solution',item.solution??item.answer]]){
 if(typeof v!=='string'&&typeof v!=='number')continue;
 const d=make('details','');d.append(make('summary','',key));add(String(v),d);box.append(d)}
 }
 if(!box.childNodes.length&&flat){
 add('Try it · Air flows at 3 m/s over a smooth flat plate. At x = 0.5 m, take ν = 1.5 × 10⁻⁵ m²/s. Estimate the laminar boundary layer thickness at zero pressure gradient.');
 for(const [k,v] of [['Hint','Find the local Reynolds number first.'],['Show solution','Reₓ = 3 × 0.5 / (1.5 × 10⁻⁵) = 100,000. At 99% of free-stream speed, δ ≈ 5x/√Reₓ ≈ 7.9 mm.']]){
 const d=make('details','');d.append(make('summary','',k));add(v,d);box.append(d)}
 }
 }else if(/formula|reference|equation/i.test(topic)){
 if(flat){add('Smooth flat plate · laminar, zero pressure gradient');math(box,String.raw`Re_x=\frac{U_\infty x}{\nu},\qquad \delta_{99}\approx\frac{5x}{\sqrt{Re_x}}`,true,true)}
 else for(const n of [...root.querySelectorAll('.math-block')].slice(-3))math(box,n.dataset.tex,true,true)
 }else if(flat&&/profile|laminar|velocity/i.test(topic)){
 box.innerHTML='<svg viewBox="0 0 480 240" role="img" aria-label="Approximate flat plate velocity profile"><path d="M60 20V200H435" stroke="#abbac3" fill="none"/><path d="M60 58H398V200" stroke="#7793ac" stroke-dasharray="5 5" fill="none"/><path d="M60 200 Q398 129 398 58 V22" stroke="#9cc0f0" stroke-width="4" fill="none"/><g fill="#d4e4ef" font-size="15"><text x="31" y="26">y</text><text x="30" y="61">δ</text><text x="38" y="218">0</text><text x="385" y="222">1</text><text x="215" y="225">u / U∞</text><text x="75" y="183">Wall</text><text x="210" y="42">Free stream</text></g></svg>';
 add('At a fixed distance downstream, speed rises from zero at the wall toward the free stream. This quadratic sketch approximates the laminar profile.')
 }else if(flat)return BWVisual.render({type:'plate'});
 else if(/hydrostat|buoyan|pipe flow|bernoulli|jet impact/i.test(topic))return illustrate(topic);
 if(!box.childNodes.length){
 const desc=s.caption||s.description||s.question;
 if(typeof desc==='string')add(desc);else add('This illustration was incomplete. '+(flat?'Use the flat-plate relations above.':'Check the source figure before using its dimensions.'))
 }
 return box
}
function render(target,text,{final=true,allowVisuals=true}={}){
 const root=document.createDocumentFragment(),lines=String(text).replace(/\r\n?/g,'\n').split('\n');let i=0,visualCount=0;const heading=/^\s{0,3}(#{1,6})\s+(.+)$/;const bullet=/^(\s*)([-+*]|\d+[.)])\s+(.+)$/;const rule=/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;const startBlock=(j)=>{const l=lines[j]||'';return !l.trim()||heading.test(l)||bullet.test(l)||rule.test(l)||/^\s*```/.test(l)||/^\s*(?:\\\[|\$\$)/.test(l)||/^\s*>/.test(l)||(l.includes('|')&&separator(lines[j+1]||''));};
 while(i<lines.length){const l=lines[i];if(!l.trim()){i++;continue;}
 const fence=l.match(/^\s*```\s*([\w-]*)\s*$/);if(fence){const lang=fence[1].toLowerCase();let j=i+1;while(j<lines.length&&!/^\s*```\s*$/.test(lines[j]))j++;const closed=j<lines.length;const raw=lines.slice(i+1,j).join('\n');i=closed?j+1:j;let visualSpec=null;if(lang==='json'&&closed&&raw.length<=90000)try{const v=JSON.parse(raw);if(typeof v?.type==='string')visualSpec=v;}catch{}if(lang==='brainwave'||visualSpec){if(!allowVisuals){root.append(make('div','visual-error','Nested visual specifications are not supported.'));continue;}if(!final){root.append(make('div','visual-pending','Preparing interactive visual…'));continue;}if(!closed||raw.length>90000){root.append(recoverVisual(root,'',text));continue;}try{if(++visualCount>8)throw Error('Visual limit reached');const visual=window.BWVisual.render(visualSpec||JSON.parse(raw));root.append(visual.classList.contains('visual-error')||visual.textContent.includes("Which principle applies here, and what units")?recoverVisual(root,raw,text):visual);}catch(e){root.append(recoverVisual(root,raw,text));}continue;}if(lang==='math'||lang==='latex'){math(root,raw,true,final);continue;}const pre=make('pre','code-block');pre.append(make('code','',raw));root.append(pre);continue;}
 const disp=l.trim().match(/^(\\\[|\$\$)(.*)$/);if(disp){const end=disp[1]==='$$'?'$$':'\\]';let remaining=disp[2],j=i;while(!remaining.includes(end)&&j+1<lines.length){if(heading.test(lines[j+1])||/^\s*```/.test(lines[j+1]))break;remaining+='\n'+lines[++j];}const pos=remaining.indexOf(end);if(pos<0){root.append(make('div','visual-pending',final?'Incomplete equation: '+remaining:'Preparing equation…'));i=j+1;continue;}math(root,remaining.slice(0,pos),true,final);const tail=remaining.slice(pos+end.length).trim();if(tail){const p=make('p');inline(p,tail,final);root.append(p);}i=j+1;continue;}
 const h=l.match(heading);if(h){const n=make('h'+Math.min(6,h[1].length+1));inline(n,h[2].replace(/\s+#+$/,''),final);root.append(n);i++;continue;}
 if(rule.test(l)){root.append(make('hr'));i++;continue;}
 if(l.includes('|')&&separator(lines[i+1]||'')){const rows=[cells(l)];i+=2;while(i<lines.length&&lines[i].includes('|')&&lines[i].trim()&&!heading.test(lines[i])){const row=cells(lines[i]);if(row.length!==rows[0].length)break;rows.push(row);i++;}table(root,rows,final);continue;}
 if(bullet.test(l)){const m=l.match(bullet),ordered=/^\d/.test(m[2]),lst=make(ordered?'ol':'ul');if(ordered)lst.start=Number.parseInt(m[2],10);let j=i;while(j<lines.length){const item=lines[j].match(bullet);if(!item||/^\d/.test(item[2])!==ordered)break;const li=make('li');inline(li,item[3],final);j++;while(j<lines.length&&/^\s{2,}\S/.test(lines[j])&&!bullet.test(lines[j])&&!startBlock(j)){li.append(document.createTextNode(' '));inline(li,lines[j].trim(),final);j++;}lst.append(li);}root.append(lst);i=j;continue;}
 if(/^\s*>/.test(l)){const block=make('blockquote');while(i<lines.length&&/^\s*>/.test(lines[i])){const p=make('p');inline(p,lines[i++].replace(/^\s*>\s?/,''),final);block.append(p);}root.append(block);continue;}
 const p=make('p');const ps=[l];i++;while(i<lines.length&&!startBlock(i))ps.push(lines[i++]);inline(p,ps.join(' ').trim(),final);root.append(p);
 }
 target.replaceChildren(root);if(final)typeset(target);
}
const bad=/\\(?:href|url|class|style|cssId|html\w*|require|includegraphics|input|unicode|def|gdef|edef|xdef|newcommand|renewcommand|let|catcode|csname|special|bbox|colorbox|fcolorbox)\b/i;
async function typeset(target){const nodes=[...target.querySelectorAll('[data-tex]')];if(!nodes.length)return;try{await window.MathJax.startup.promise;}catch{}for(const node of nodes){if(!node.isConnected||node.dataset.typesetStarted)continue;node.dataset.typesetStarted='1';const tex=node.dataset.tex;try{if(tex.length>5000||bad.test(tex)||!window.MathJax?.tex2svgPromise)throw Error('Unsupported equation');const svg=await window.MathJax.tex2svgPromise(tex,{display:node.dataset.display==='true'});if(svg.querySelector('g[data-mml-node="merror"], [data-mjx-error], merror'))throw Error('Invalid equation');if(!node.isConnected)continue;node.replaceChildren(svg);node.setAttribute('aria-label',tex);node.classList.add('math-ready');}catch{node.textContent=tex;node.classList.add('math-fallback');node.title='This equation could not be rendered.';}}}
// Precomputed weightage as one ranked table. Bars compare rows with each other, so the top row is full.
function rankTable(p){
 const box=make('section','weight-card'),modules=p.topics.some(t=>/^Module/.test(t.code)),rated=p.topics.some(t=>t.importance&&t.importance!=='Not asked');
 const head=make('div','rank-head');head.append(make('h3','weight-title',p.label+' weightage'),make('p','rank-scope',p.scope+(p.overallShare===null?'':' · '+p.overallShare+'% of an average paper')));box.append(head);
 const top=Math.max(...p.topics.map(t=>t.share),0),t=make('table','rank'),tr=make('tr');
 for(const [name,cls] of [['#','rank-n'],[modules?'Module':'Topic',''],['Average share','rank-share'],['Papers','rank-papers']]){const h=make('th',cls,name);h.scope='col';tr.append(h);}
 const th=make('thead'),body=make('tbody');th.append(tr);t.append(th,body);
 p.topics.forEach((x,i)=>{
  const r=make('tr',x.share?'':'rank-none'),name=make('td','rank-name'),code=make('span','rank-code',/^\d/.test(x.code)?'Topic '+x.code:x.code),share=make('td','rank-share');
  if(rated&&x.importance&&x.share)code.append(make('span','importance '+x.importance.toLowerCase(),x.importance));
  name.append(code,make('span','rank-title',x.title));
  share.append(make('strong','',x.share+'%'));if(x.share){const track=make('span','rank-track'),bar=make('span','rank-bar');bar.style.width=100*x.share/top+'%';track.append(bar);share.append(track);}
  r.append(make('td','rank-n',x.share?i+1:'–'),name,share,make('td','rank-papers',x.papers+' of '+p.parsed));body.append(r);
 });
 box.append(t,make('p','visual-caption','Counted from '+p.parsed+' past '+p.label+' papers. Each question counts once, under its main topic. Past averages, not predictions.'));return box;
}
function weightage(event){const p=event.profile;if(p?.counted&&p.topics.length)return rankTable(p);const box=make('section','weight-card');box.append(make('h3','weight-title','Exam importance'));if(!p)return document.createDocumentFragment();
 if(!p.parsed){box.append(make('p','visual-caption',p.papers?'Papers found, but marks could not be verified.':'No matching papers for this exam in the selected course.'));return box;}
 const top=make('div','weight-summary'),overall=make('div','weight-overall',p.counted&&p.overallShare===null?'Ranked':p.overallShare===null?'Limited evidence':(p.counted?p.overallShare:p.overallShare.toFixed(1))+'%');const desc=make('div','weight-description');desc.append(make('strong','',p.scope||'Requested topic'),make('div','',p.counted&&p.overallShare===null?'by average share of a '+p.label+' paper':p.overallShare===null?'Historical share unavailable':p.counted?'of an average '+p.label+' paper':'of historical marks in matching questions · estimated'));top.append(overall,desc);box.append(top);
 if(p.overallShare!==null){const track=make('div','weight-track'),bar=make('div','weight-fill');bar.style.width=Math.max(0,Math.min(100,p.overallShare))+'%';track.append(bar);box.append(track);}
 const list=make('div','weight-topics');for(const t of (p.topics||[]).slice(0,8)){const row=make('div','weight-topic');row.append(make('span','',t.topic));const rating=t.importance==='Unknown'?'Limited evidence':t.importance;const badge=make('span','importance '+(rating||'').toLowerCase().replace(/ /g,'-'),rating);const detail=make('small','',t.share!==null&&t.share!==undefined?`${p.counted?t.share:t.share.toFixed(1)}% · ${t.papers}/${p.parsed} papers`:t.questions?`${t.questions} matches · ${t.papers}/${p.parsed} papers`:'No verified match');if(rating)row.append(badge);row.append(detail);list.append(row);}if(list.children.length){const extra=make('details','');if(list.children.length>3){extra.append(make('summary','',p.counted?'Show all':'All subtopics'));while(list.children.length>3)extra.append(list.children[3])}box.append(list);if(extra.children.length)box.append(extra)}
 box.append(make('p','visual-caption',`${p.parsed}/${p.papers} papers ${p.counted?'counted':'parsed'} · ${p.label}. ${p.counted?'Average share of a paper. Each past question counts once, under its main topic':'Ratings based on matched paper frequency'}, not predicted marks.${p.mixed?' Mixed exam types; no combined share.':''}`));const more=make('details','weight-details');more.append(make('summary','','Evidence & limitations'));for(const l of event.lines||[])more.append(make('div','',l));box.append(more);if(p.coverage?.length){const b=make('button','complete','Mark module complete');const key='coverage-'+coursesSelect.value; b.onclick=()=>{const ids='questions-'+key+'-'+p.years.join('-'),all=new Map(JSON.parse(localStorage.getItem(ids)||'[]'));for(const pair of p.coverage)all.set(...pair);localStorage.setItem(ids,JSON.stringify([...all]));const n=[...all.values()].reduce((a,b)=>a+b,0),label=n+' / '+p.totalVerified+' historical marks · '+(100*n/p.totalVerified).toFixed(1)+'% · '+p.label;localStorage.setItem(key,label);b.textContent='Exam coverage · '+label};box.append(b)}return box;}
window.BWRender={render,weightage,typeset};
})();

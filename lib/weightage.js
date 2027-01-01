'use strict';
// Reads the ranking tables of a course's weightage file, whose marks were counted by hand from past
// papers. They are the only source of exam importance on the site.
const {queryFor}=require('./rag');
const STOP=new Set('teach explain learn study revise revision crash course from scratch basics basic briefly brief short quick quickly list only all one two some any me my you your the and for with please want need give show tell make time minutes hours exam exams examination compre comprehensive midsem midsemester mid sem quiz test past previous year years paper papers pyq pyqs weightage importance important most more highest top rank ranked ranking marks mark carry carries carried common commonly repeated asked frequently likely topic topics module modules chapter chapters section unit units syllabus numerical numericals problem problems question questions solve practice worked example examples style what which how why where when are was were did does can should would first focus prioritise prioritize priority matter matters plan whole entire everything equation equations method theory law formula number value'.split(' '));
const BROAD=/\b(?:most|highest|top|important|importance|weightage|focus|priorit\w*|rank\w*|frequent\w*|repeated|likely|matters?|plan|whole|entire|everything|marks)\b/i;
const words=s=>[...new Set((String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>2&&!/^\d+$/.test(w)&&!STOP.has(w)).map(w=>w.length>4?w.replace(/(?<!s)s$/,''):w))];
// Passages overlap by up to 180 characters and can break in the middle of a table row.
function sections(chunks){
 const out=[];
 for(const c of chunks){
  const last=out.at(-1);if(last?.label!==c.label){out.push({...c});continue;}
  let k=Math.min(180,c.text.length,last.text.length);while(k>=15&&!last.text.endsWith(c.text.slice(0,k)))k--;
  last.text+=k>=15?c.text.slice(k):'\n'+c.text;
 }
 return out;
}
const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(s=>s.trim());
const share=s=>Number(/([\d.]+)\s*%/.exec(s)?.[1]),papers=s=>(/(\d+) of (\d+)/.exec(s)||[]).slice(1).map(Number);
function parse(doc){
 if(!doc?.chunks?.length)return null;
 const all=sections(doc.chunks),table=label=>(all.find(s=>s.label.toLowerCase()===label)?.text||'').split('\n').filter(l=>/^\|\s*\d+\s*\|/.test(l)).map(cells);
 const modules=table('modules, highest first').flatMap(r=>{const m=/^MODULE (\d+):\s*(.+)$/i.exec(r[1]);return m&&r.length===5?[{number:m[1],name:m[2],midsem:{share:share(r[3]),papers:papers(r[3])},compre:{share:share(r[4]),papers:papers(r[4])}}]:[];});
 const topics=exam=>table(`topics for ${exam}, highest first`).flatMap(r=>{const m=/^TOPIC ((\d+)\.\d+)\s+(.+)$/i.exec(r[1]);return m&&r.length===7?[{number:m[1],module:m[2],name:m[3],label:r[2],share:share(r[3]),papers:papers(r[4]),marks:Number(r[5])}]:[];});
 // The contents table names every topic, including those no paper asked as a main topic.
 const names=(all.find(s=>/^contents\b/i.test(s.label))?.text||'').split('\n').map(cells).filter(r=>r.length===2&&/^MODULE \d+:/i.test(r[0])).flatMap(r=>r[1].split(/;\s*(?=\d+\.\d+\s)/)).flatMap(t=>{const m=/^((\d+)\.\d+)\s+(.+)$/.exec(t.trim());return m?[{number:m[1],module:m[2],name:m[3]}]:[];});
 // Topic sections, for an AI that cannot take the whole file.
 const blocks=new Map(all.filter(s=>/^MODULE \d/i.test(s.label)).flatMap(s=>s.text.split(/\n(?=#### TOPIC )/).slice(1)).map(b=>[/^#### TOPIC (\d+\.\d+)/.exec(b)?.[1],b.trim()]));
 const data={name:doc.name,sections:all,blocks,modules,names,compre:topics('compre'),midsem:topics('midsem')};
 // Half-read tables would mislead, so an unexpected layout counts as no weightage file.
 const sound=r=>Number.isFinite(r.share)&&r.papers.length===2;
 return modules.length&&data.compre.length&&data.midsem.length&&modules.every(m=>sound(m.compre)&&sound(m.midsem))&&[...data.compre,...data.midsem].every(sound)?data:null;
}
const examOf=(text,saved)=>/\bquiz/i.test(text)?null:/\bcompre|end.?sem|final exam/i.test(text)?'compre':/\bmid.?(?:sem|term)/i.test(text)?'midsem':saved==='midsem'?'midsem':'compre';
const title=exam=>exam==='compre'?'Compre':'Midsem',pct=n=>n+'%',of=p=>p[0]+' of '+p[1]+' papers';
const ranked=(data,exam)=>data.modules.slice().sort((a,b)=>b[exam].share-a[exam].share);
// Which part of the course a question is about: named modules, matching topics, or the whole course.
function find(data,text,exam,course=''){
 const named=[...new Set([...text.matchAll(/\bmodules?\s+(\d+(?:\s*(?:,|and|&)\s*(?:module\s*)?\d+)*)/gi)].flatMap(m=>m[1].match(/\d+/g)))].filter(n=>data.modules.some(m=>m.number===n));
 if(named.length)return {modules:named};
 const skip=new Set(words(course)),asked=words(text).filter(w=>!skip.has(w));
 const rows=[...data[exam],...[...new Map([...data.names,...data[exam==='compre'?'midsem':'compre']].map(t=>[t.number,t])).values()].filter(t=>!data[exam].some(x=>x.number===t.number)).map(t=>({...t,share:0,papers:[0,data[exam][0].papers[1]],marks:0}))]
  .map(t=>({...t,own:new Set(words(t.name)),parent:new Set(words(data.modules.find(m=>m.number===t.module)?.name))}));
 // Modules with no asked topic still need an answer, such as a module worth 0%.
 for(const m of data.modules)if(!rows.some(r=>r.module===m.number))rows.push({number:m.number,module:m.number,name:m.name,share:0,papers:[0,data[exam][0].papers[1]],marks:0,own:new Set(words(m.name)),parent:new Set()});
 const weight=w=>Math.log(1+rows.length/(1+rows.filter(r=>r.own.has(w)).length));
 const score=r=>asked.reduce((n,w)=>n+(r.own.has(w)?weight(w):r.parent.has(w)?weight(w)/2:0),0);
 const scored=rows.map(r=>({...r,score:score(r),hits:asked.filter(w=>r.own.has(w)||r.parent.has(w)).length})),best=Math.max(...scored.map(r=>r.score));
 const topics=scored.filter(r=>r.score>0&&r.score>=best*.6&&r.hits>=asked.length*.34);
 return topics.length?{topics}:BROAD.test(text)&&asked.length<4?{whole:true}:null;
}
const row=t=>({topic:t.name,code:t.code||t.number,title:t.title||t.name,papers:t.papers[0],share:t.share,importance:!t.papers[0]?'Not asked':t.label?t.label[0]+t.label.slice(1).toLowerCase():null});
// What the page shows. Every number and label is copied from the file. Nothing is added up or rated here.
function profile(data,messages,{saved,course}={}){
 if(!data)return null;
 const text=queryFor(messages).text,exam=examOf(text,saved);if(!exam)return null;
 const hit=find(data,text,exam,course);if(!hit)return null;
 const total=data[exam][0].papers[1],base={counted:true,exam,hit,file:data.name,label:title(exam),papers:total,parsed:total,overallShare:null};
 if(hit.whole)return {...base,scope:'Whole course, by module',topics:ranked(data,exam).map(m=>row({name:'Module '+m.number+' · '+m.name,code:'Module '+m.number,title:m.name,...m[exam]}))};
 if(hit.modules){
  const ms=hit.modules.map(n=>data.modules.find(m=>m.number===n));
  return {...base,scope:ms.map(m=>'Module '+m.number+' · '+m.name+(ms.length>1?' ('+pct(m[exam].share)+')':'')).join(' + '),overallShare:ms.length===1?ms[0][exam].share:null,topics:data[exam].filter(t=>hit.modules.includes(t.module)).map(row)};
 }
 const topics=hit.topics.sort((a,b)=>b.score-a.score).slice(0,5).sort((a,b)=>b.share-a.share);
 return {...base,scope:topics.length===1?topics[0].name:'Topics that match your question',overallShare:topics.length===1?topics[0].share:null,topics:topics.map(row)};
}
function lines(p){
 return [`Copied from ${p.file}, which counts ${p.papers} ${p.label} papers.`,
  ...p.topics.map(t=>`${t.topic}: ${pct(t.share)} of an average ${p.label} paper, ${t.papers?'asked in '+of([t.papers,p.papers]):'not the main topic of any question in these papers'}.${t.importance?' '+t.importance+'.':''}`),
  'These are past averages, not predictions. A topic never asked before can still appear.'];
}
const table=(data,exam)=>{const n=data[exam][0].papers[1];return `${title(exam)}: average share of a paper, and how many of the ${n} papers asked it.\nModules, highest first:\n`+ranked(data,exam).map(m=>`Module ${m.number} ${m.name}: ${pct(m[exam].share)}, ${m[exam].papers[0]}`).join('\n')
 +'\nTopics, highest first:\n'+data[exam].map(t=>`${t.number} ${t.name}: ${pct(t.share)}, ${t.papers[0]}, ${t.label}, ${t.marks} marks`).join('\n');};
// The weightage text for one AI: the whole file if it fits the budget, otherwise complete parts in
// order of use. No part is ever cut short, and the AI is told what was left out.
function pack(data,exam,hit,budget,count){
 const whole=data.sections.map(s=>s.text).join('\n\n');
 if(count(whole)<=budget)return {text:whole,given:['the whole file'],left:[]};
 const other=exam==='midsem'?'compre':'midsem',main=exam||'compre',asked=hit?.topics||[],numbers=hit?.modules||[...new Set(asked.map(t=>t.module))];
 const parts=[[title(main)+' ranking of every module and topic',table(data,main)]];
 for(const t of asked.slice(0,2)){const block=data.blocks.get(t.number);if(block)parts.push(['the section on topic '+t.number,block]);}
 parts.push([title(other)+' ranking of every module and topic',table(data,other)]);
 for(const n of numbers){const s=data.sections.find(x=>new RegExp('^MODULE '+n+':','i').test(x.label));if(s)parts.push(['the section on module '+n,s.text]);}
 if(hit?.whole)for(const [name,test] of [['the module by paper grid',/^(?:4\. |midsem$|compre$)/i],['the recent papers section',/^5\. /]]){const t=data.sections.filter(s=>test.test(s.label)).map(s=>s.text).join('\n');if(t)parts.push([name,t]);}
 const given=[],left=[],out=[];let room=budget;
 for(const [name,text] of parts){const cost=count(text)+4;if(cost>room){left.push(name);continue;}room-=cost;given.push(name);out.push(text);}
 return {text:out.join('\n\n'),given,left:[...left,'the question-by-question table and other details']};
}
const touches=text=>queryFor([{role:'user',content:text}]).exam||BROAD.test(text);
const RULE='\nWeightage rule: marks, percentages, rankings and importance come only from the precomputed weightage below [S0]. Copy the numbers exactly. Never calculate, add, average, convert or estimate them, and never use the calculator for them. Never give a combined share for two or more topics, not even as an approximate or rounded figure: give each topic its own number. Say a topic came in every paper only when its papers count is full, such as 6 of 6; otherwise write the count as given, such as 5 of 6. Add no marks, frequencies, minutes or hours that are not in the file. If a number is not there, say it has not been counted. Quizzes are not counted: say so if asked, and give no quiz weightage. Do not write the mark [S0] in your answer, least of all in tables. Call it the weightage file.';
const NONE='\nThis subject has no precomputed weightage. If asked about marks, weightage or importance, say it has not been counted yet. Never estimate it from papers or general knowledge.';
module.exports={words,parse,profile,lines,pack,touches,RULE,NONE};

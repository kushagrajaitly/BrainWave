'use strict';
// Students may name a textbook chapter instead of a module. Chapter numbers follow the textbook and
// often differ from module numbers, so this finds the modules that teach the chapter.
const {words}=require('./weightage');
const SPELLED=['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const NUMBER='(?:\\d{1,2}|'+SPELLED.join('|')+')(?![\\d.]*\\d)\\b',ONE='(?:chapters?|chap\\.?|ch\\.?)\\s*(?:no\\.?\\s*)?[-:#]?\\s*';
const NAMED=new RegExp('\\b'+ONE+NUMBER+'(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+(?:and|&)\\s+|\\s*&\\s*)(?:'+ONE+')?'+NUMBER+')*','gi');
const numbers=s=>[...new Set((s.toLowerCase().match(new RegExp('\\d{1,2}|\\b(?:'+SPELLED.join('|')+')\\b','g'))||[]).map(x=>/\d/.test(x)?Number(x):SPELLED.indexOf(x)+1))];
// Which chapters the handout line of each module names, whole ones first, then single sections.
function links(data){
 return data.modules.map(m=>{
  const text=data.sections.find(s=>new RegExp('^MODULE '+m.number+':','i').test(s.label))?.text||'',line=(/^Handout:.*$/m.exec(text)?.[0]||'').replace(/\b(?:lectures?|sections?)\s+[\d.]+(?:\s*(?:,|to|and)\s*[\d.]+)*/gi,'').replace(/\bModule \d+( in [\d-]+)?/gi,'').replace(/\b20\d\d-\d\d\b/g,'');
  const whole=[...line.matchAll(/\bChapters?\s+(\d{1,2}(?:\s*(?:,|and|to)\s*\d{1,2}(?!\.?\d))*)/gi)].flatMap(x=>x[1].match(/\d+/g).map(Number));
  return {...m,whole,part:[...line.matchAll(/\b(\d{1,2})\.\d+/g)].map(x=>Number(x[1]))};
 });
}
const titleOf=(docs,n)=>{for(const d of docs||[]){const m=/\bCh(?:apter)?\.? 0*(\d{1,2}) - (.+?)(?:\.\w{2,4})?$/i.exec(d.name||'');if(m&&Number(m[1])===n)return m[2];}return '';};
function find(data,docs,n){
 const all=links(data),whole=all.filter(m=>m.whole.includes(n)),named=whole.length?whole:all.filter(m=>m.part.includes(n));
 if(named.length)return named;
 // No module names the chapter: compare its title with what each module teaches.
 const title=words(titleOf(docs,n));if(!title.length)return [];
 const scored=all.filter(m=>!m.whole.length&&!m.part.length).map(m=>{const own=new Set(words([m.name,...[...data.names,...data.compre,...data.midsem].filter(t=>t.module===m.number).map(t=>t.name)].join(' ')));return {m,hits:title.filter(w=>own.has(w)).length/title.length};}).filter(x=>x.hits>=.4).sort((a,b)=>b.hits-a.hits);
 return scored.length&&(scored.length===1||scored[0].hits>scored[1].hits)?[scored[0].m]:[];
}
// Rewrites the chapters in a question as modules, for searching. Returns null when it names none.
function resolve(text,data,docs){
 if(!data||/\bmodules?\s*\d/i.test(text))return null;
 const found=[];
 text=text.replace(/\b(\d{1,2})(?:st|nd|rd|th)\s+chapter\b/gi,'chapter $1');
 const out=text.replace(NAMED,said=>{
  const list=numbers(said).slice(0,3).map(n=>({number:n,title:titleOf(docs,n),modules:find(data,docs,n)}));found.push(...list);
  const ms=[...new Set(list.flatMap(c=>c.modules.map(m=>m.number)))].slice(0,3);
  return ms.length?ms.map(n=>'Module '+n).join(' and '):said;
 });
 return found.length?{text:out,chapters:found}:null;
}
function inMessages(messages,data,docs){return messages.map(m=>{const r=m.role==='user'&&resolve(m.content,data,docs);return r?{...m,content:r.text}:m;});}
function note(chapters,say=true){
 return '\nChapter numbers mean the textbook. '+chapters.map(c=>`Textbook chapter ${c.number}${c.title?' ('+c.title+')':''} `+(c.modules.length?'is taught in '+c.modules.map(m=>`Module ${m.number}: ${m.name}`).join(' and ')+' of this course.':'is not linked to any module in this course’s plan, so say that and do not guess its module or weightage.')).join(' ')+(say?' Say this match in one short line at the start.':'');
}
module.exports={resolve,inMessages,note,find};

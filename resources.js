'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const MAX_FILE=100*1024*1024;
const extensions=new Set(['.pdf','.txt','.md','.csv','.docx','.pptx']);
const idOk=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
function fail(message,status=400){const e=new Error(message);e.status=status;throw e;}
function clean(s){return String(s||'').replace(/\u0000/g,'').replace(/\r/g,'').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();}
function xmlText(s){return s.replace(/&#(x[0-9a-f]+|\d+);|&(amp|lt|gt|quot|apos);/gi,(m,n,k)=>{if(n){const v=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return v<=0x10ffff?String.fromCodePoint(v):m;}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[k.toLowerCase()];});}
function extractXml(s,prefix){const paras=s.match(new RegExp(`<${prefix}:p(?:\\s[^>]*)?>[\\s\\S]*?<\\/${prefix}:p>`,'g'))||[];return paras.map(p=>[...p.matchAll(new RegExp(`<${prefix}:t(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${prefix}:t>`,'g'))].map(m=>xmlText(m[1])).join('')).join('\n');}
async function extract(name,buffer){
 const ext=path.extname(name).toLowerCase();
 if(['.txt','.md','.csv'].includes(ext))return [{label:'Text',text:buffer.toString('utf8')}];
 if(ext==='.pdf'){
  if(!buffer.subarray(0,1024).includes(Buffer.from('%PDF-')))fail('Not a valid PDF file.');
  const {PDFParse}=require('pdf-parse'); const parser=new PDFParse({data:new Uint8Array(buffer)});
  try{const result=await parser.getText();return result.pages.map((p,i)=>({label:`Page ${p.num||i+1}`,text:p.text}));}finally{await parser.destroy();}
 }
 if(ext==='.docx'||ext==='.pptx'){
  const JSZip=require('jszip');const zip=await JSZip.loadAsync(buffer);
  if(ext==='.docx'){const item=zip.file('word/document.xml');if(!item)fail('Invalid DOCX document.');return [{label:'Document',text:extractXml(await item.async('string'),'w')}];}
  const slides=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>Number(a.match(/(\d+)\.xml$/)[1])-Number(b.match(/(\d+)\.xml$/)[1]));
  if(!slides.length)fail('No slides found.');
  const sections=[];for(const slide of slides){sections.push({label:`Slide ${slide.match(/(\d+)\.xml$/)[1]}`,text:extractXml(await zip.file(slide).async('string'),'a')});}return sections;
 }
 fail('Supported files: PDF, DOCX, PPTX, TXT, MD and CSV.');
}
function chunkSections(sections){const chunks=[];for(const section of sections){const text=clean(section.text);if(!text)continue;let start=0;while(start<text.length){let end=Math.min(text.length,start+1400);if(end<text.length){const cut=Math.max(text.lastIndexOf('\n',end),text.lastIndexOf(' ',end));if(cut>start+900)end=cut;}const part=text.slice(start,end).trim();if(part)chunks.push({label:section.label,text:part});if(end===text.length)break;start=Math.max(start+1,end-180);}}return chunks;}
const stop=new Set('a an the is are was were be been being to of for and or in on at by as with this that it its from me my you your i we our they them what which who when where how why please teach explain tell give show do does did can could would should have has had about into just more all some now next again example examples topic topics question questions solve learn study exam examination prepare preparation numerical numericals important'.split(' '));
function terms(s){return (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!stop.has(w)&&w.length>=2||/^\d+$/.test(w));}
function choose(docs,messages,budget=7200){
 const latest=messages.at(-1).content;const q=terms(latest);const prior=messages.filter(m=>m.role==='user').slice(-3,-1).flatMap(m=>terms(m.content));
 const query=[...new Set([...q,...prior])].slice(0,60);const latestSet=new Set(q);const rows=docs.flatMap(doc=>doc.chunks.map((c,i)=>({doc,c,i,words:terms(c.text),name:terms(doc.name)})));
 const df=new Map(query.map(w=>[w,rows.reduce((n,r)=>n+(r.words.includes(w)?1:0),0)]));
 const exam=/\b(p y q|pyqs?|past papers?|previous|compre|exam|marks|weightage|midsem|quiz)\b/i.test(latest);
 const ranked=rows.map(r=>{const freq=new Map();for(const w of r.words)freq.set(w,(freq.get(w)||0)+1);let score=0;for(const w of query){const tf=freq.get(w)||0;const idf=Math.log(1+(rows.length-(df.get(w)||0)+.5)/((df.get(w)||0)+.5));const weight=latestSet.has(w)?1:.35;if(tf)score+=weight*idf*(tf*2.2/(tf+1.2*(.5+.5*r.words.length/170)));if(r.name.includes(w))score+=weight*idf*.65;}if(score>0&&exam&&/paper|pyq|compre|exam|midsem|quiz|solution/i.test(r.doc.name))score*=1.18;return {...r,score};}).filter(r=>r.score>0).sort((a,b)=>b.score-a.score);
 // Prefer variety while preserving relevance. Limit repeated excerpts from a single file on first pass.
 const picks=[],counts=new Map();let remaining=budget;
 function add(r){const label=`[S${picks.length+1}] ${r.doc.name} — ${r.c.label}`;const max=remaining-label.length-8;if(max<180)return false;const text=r.c.text.slice(0,max);picks.push({id:`S${picks.length+1}`,name:r.doc.name,location:r.c.label,text,ref:r});remaining-=label.length+text.length+8;counts.set(r.doc.id,(counts.get(r.doc.id)||0)+1);return true;}
 const seen=new Set();for(const r of ranked){const key=r.doc.id+':'+r.i;if((counts.get(r.doc.id)||0)>=2)continue;if(!add(r))break;seen.add(key);}
 for(const r of ranked){if(remaining<250)break;const key=r.doc.id+':'+r.i;if(seen.has(key))continue;if(!add(r))break;seen.add(key);}
 return picks.map(({ref,...p})=>p);
}
function createResourceStore(root,{extractor=extract}={}){
 const dir=id=>{if(!idOk(id))fail('Invalid course.');return path.join(root,id);};
 async function course(id){try{return JSON.parse(await fs.readFile(path.join(dir(id),'course.json'),'utf8'));}catch(e){if(e.status)throw e;if(e.code==='ENOENT')fail('Course not found.',404);throw e;}}
 async function docs(id){await course(id);const base=dir(id);const names=await fs.readdir(base);return Promise.all(names.filter(n=>/^doc-[a-f0-9]{64}\.json$/.test(n)).map(n=>fs.readFile(path.join(base,n),'utf8').then(JSON.parse)));}
 const summary=({chunks,...d})=>({...d,chunkCount:chunks.length});
 async function list(){await fs.mkdir(root,{recursive:true});const entries=await fs.readdir(root,{withFileTypes:true});const courses=[];for(const e of entries){if(!e.isDirectory()||!idOk(e.name))continue;const c=await course(e.name);courses.push({...c,files:(await docs(c.id)).map(summary)});}return courses.sort((a,b)=>a.name.localeCompare(b.name));}
 async function create(name){name=typeof name==='string'?name.trim():'';if(!name||name.length>100)fail('Enter a course name (up to 100 characters).');const id=crypto.randomUUID();const data={id,name};await fs.mkdir(dir(id),{recursive:true});await fs.writeFile(path.join(dir(id),'course.json'),JSON.stringify(data));return {...data,files:[]};}
 async function upload(id,name,buffer){await course(id);name=String(name||'').split(/[\\/]/).pop();if(!name||name.length>240||!extensions.has(path.extname(name).toLowerCase()))fail('Supported files: PDF, DOCX, PPTX, TXT, MD and CSV.');if(!buffer.length||buffer.length>MAX_FILE)fail('Empty file or exceeds 100 MB.',413);const hash=crypto.createHash('sha256').update(buffer).digest('hex');const base=dir(id);const index=path.join(base,`doc-${hash}.json`);try{const old=JSON.parse(await fs.readFile(index,'utf8'));return {...summary(old),duplicate:true};}catch(e){if(e.code!=='ENOENT')throw e;}
 let sections;try{sections=await extractor(name,buffer);}catch(e){if(e.status)throw e;fail(`Could not extract text from ${name}. It may be encrypted, damaged, or the parser is unavailable.`);}
 const chunks=chunkSections(sections);if(!chunks.length||!chunks.some(c=>/[\p{L}\p{N}]{2}/u.test(c.text)))fail('No searchable text found. Scanned/image-only documents need OCR before import.');
 const empty=sections.filter(s=>clean(s.text).length<20).length;const data={id:hash,name,size:buffer.length,sections:sections.length,emptySections:empty,chunks};const original=path.join(base,`original-${hash}${path.extname(name).toLowerCase()}`);
 await fs.writeFile(original,buffer);const temp=index+'.'+crypto.randomUUID()+'.tmp';await fs.writeFile(temp,JSON.stringify(data));await fs.rename(temp,index);return summary(data);}
 async function remove(id,docId){await course(id);if(!/^[a-f0-9]{64}$/.test(docId))fail('Invalid resource.');const base=dir(id);const index=path.join(base,`doc-${docId}.json`);try{await fs.unlink(index);}catch(e){if(e.code==='ENOENT')fail('Resource not found.',404);throw e;}for(const n of await fs.readdir(base))if(n.startsWith(`original-${docId}.`))await fs.unlink(path.join(base,n));}
 return {list,create,upload,remove,course,docs,retrieve:async(id,messages)=>choose(await docs(id),messages)};
}
module.exports={createResourceStore,MAX_FILE,choose,chunkSections,extract,extractXml};

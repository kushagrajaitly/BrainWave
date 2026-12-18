'use strict';
// Local hybrid retrieval: deterministic classification, BM25, optional local embeddings,
// intent-aware category selection and bounded page-neighbour expansion.
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const STOP=new Set('a an the is are was were be been being to of for and or in on at by as with this that it its from me my you your i we our they them what which who when where how why please teach explain tell give show do does did can could would should have has had about into just more all some now next again example examples topic topics question questions solve learn study exam examination prepare preparation numerical numericals important minute minutes scratch course module chapter compre midsem pyq pyqs previous paper papers marks time difference differences compare comparison versus vs between contrast distinguish different'.split(' '));
function terms(s){return (String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!STOP.has(w)&&w.length>=2||/^\d+$/.test(w));}
function classify(doc){if(doc.driveId&&doc.sourceType)return doc.sourceType;const n=(doc.relativePath||doc.name).toLowerCase().replace(/[_-]/g,' '),head=doc.chunks.slice(0,2).map(c=>c.text).join(' ').slice(0,1800).toLowerCase();
 if(/hand\s*out|syllabus|course\s*(?:outline|plan|structure)/.test(n)||/course (?:handout|outline)|(?:course content|course plan)[\s\S]{0,300}module/.test(head))return 'handout';
 if(/solutions?|answer\s*keys?|solved\s*papers?|marking\s*scheme/.test(n))return 'solution';
 if(/\b(?:pyqs?|compre\w*|mid\s*sem\w*|midterm\w*|end\s*sem\w*|quiz\w*|past\s*papers?|question\s*papers?|examinations?|exams?)\b/.test(n)||/\b(?:comprehensive|mid.?semester|end.?semester)\s+(?:exam|test)|maximum marks|total marks\s*[:=]/.test(head))return 'paper';
 if(/text\s*books?|reference\s*books?|\btb\b|\btextbook\b|\b(?:cengel|çengel|b o n d|callister|moran|white|hibbeler)\b/.test(n)||/table of contents|all rights reserved|isbn\s*[:\d]/.test(head))return 'textbook';
 if(/lectures?|slides?|class\s*notes?|tutorials?|module\s*topic\s*wise|\b(?:pptx)\b/.test(n))return 'lecture';
 return 'other';
}
function splitTopics(text){
 const modules=String(text).match(/\bmodules?\s+\d+(?:(?:\s*,\s*|\s+(?:and|&)\s+)(?:module\s*)?\d+)+/i);
 if(modules)return modules[0].match(/\d+/g).slice(0,3).map(n=>'Module '+n);
 let s=String(text).trim().replace(/[?!.]+$/,'');
 const comp=/\b(?:difference(?:s)?\s+between|distinguish\s+between|compar(?:e|ison of)|contrast)\s+(.+)/i.exec(s);
 let parts=comp?comp[1].split(/\s+(?:and|with|versus|vs\.?)\s+|\s*,\s*/i):/\s+(?:vs\.?|versus)\s+/i.test(s)?s.split(/\s+(?:vs\.?|versus)\s+/i):/\b(?:teach|explain|revise|study|cover)\b/i.test(s)?s.replace(/^.*?\b(?:teach|explain|revise|study|cover)\s+(?:me\s+)?/i,'').split(/\s+and\s+|\s*,\s*/i):[];
 parts=parts.map(t=>t.replace(/\s+(?:for|in)\s+(?:my\s+|the\s+)?(?:compre|exam|midsem|quiz|\d+\s*(?:minutes?|hours?)).*$/i,'').replace(/\s+from scratch.*$/i,'').trim()).filter(t=>terms(t).filter(w=>!/^\d+$/.test(w)).length>0&&t.length<=100);
 return parts.length>=2&&parts.length<=5?parts:[];
}
function queryFor(messages){const last=messages.at(-1).content;const previous=messages.filter(m=>m.role==='user').slice(-3,-1).map(m=>m.content);const follow=/^(?:continue|go on|next|more|why\??|how\??)\s*$/i.test(last.trim())||/\b(?:this|that|it|above|same|previous|again|continue|next|those)\b/i.test(last)&&terms(last).length<8;const context=follow?previous.slice(-1).join(' '):'';const text=(context+' '+last).trim();const exam=/\b(?:pyqs?|past papers?|previous (?:year|exam|paper)|compre\w*|exam\w*|marks|weightage|mid\s*sem\w*|quiz\w*|test|revision|crash)\b/i.test(text);const explicitExam=/\b(?:pyqs?|past papers?|previous (?:year|exam|paper)|compre\w*|exam\w*|marks|weightage|mid\s*sem\w*|quiz\w*|test|revision|crash)\b/i.test(last);const lesson=explicitExam||(!follow&&/\b(?:teach|study|learn|revise|explain|compare|revision|summary|summarize|modules?\s*\d+|chapter\s*\d+|crash course|prepare)\b/i.test(last));return {last,text,follow,exam,lesson,topics:splitTopics(follow?context:last),module:(last.match(/\bmodule\s*(?:no\.?\s*)?(\d{1,2})\b/i)||context.match(/\bmodule\s*(?:no\.?\s*)?(\d{1,2})\b/i))?.[1],chapter:(last.match(/\bchapter\s*(\d{1,2})\b/i)||context.match(/\bchapter\s*(\d{1,2})\b/i))?.[1]};}
function moduleScope(docs,q){if(!q.module)return null;for(const doc of docs.filter(d=>d.type==='handout')){for(const c of doc.chunks){const re=new RegExp('\\bmodule\\s*(?:no\\.?\\s*)?'+q.module+'\\b','i');const m=re.exec(c.text);if(!m)continue;let scope=c.text.slice(m.index,m.index+700);const next=/\bmodule\s*(?:no\.?\s*)?\d+\b/i.exec(scope.slice(m[0].length));if(next)scope=scope.slice(0,m[0].length+next.index);const chapters=[...scope.matchAll(/\b(?:chapter|chap\.?|ch\.?)\s*(\d{1,2})\b/gi)].map(x=>x[1]);return {doc,chunk:c,text:scope,chapters};}}return null;}
function dot(a,b){if(!a||!b||a.length!==b.length)return 0;let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;}
function compact(text,n){if(text.length<=n)return text;const cut=text.lastIndexOf(' ',n);return text.slice(0,cut>n*.75?cut:n).trim();}
function mergePage(doc,i){const c=doc.chunks[i];let text=c.text; // retain the best match, then restore nearby text where space allows
 const prev=doc.chunks[i-1],next=doc.chunks[i+1];
 if(prev?.label===c.label&&text.length<1500){let p=prev.text;for(let k=Math.min(180,p.length,text.length);k>=25;k--)if(p.endsWith(text.slice(0,k))){p=p.slice(0,-k);break;}text=p.slice(-Math.max(0,Math.min(350,1700-text.length)))+'\n'+text;}
 if(next?.label===c.label&&text.length<1700){let n=next.text;for(let k=Math.min(180,n.length,text.length);k>=25;k--)if(text.endsWith(n.slice(0,k))){n=n.slice(k);break;}text+='\n'+compact(n,1700-text.length);}
 return text.trim();}
function rankSingle(docs,messages,{vectors=new Map(),queryVector=null,budget=7600}={}){
 if(docs.some(d=>d.name==='ME-F212_Handout_2025-26.pdf')&&!/2023|2024/.test(messages.at(-1).content))docs=docs.filter(d=>!/^ME-F212_Handout_202[34]/.test(d.name));
 docs=docs.map(d=>({...d,type:classify(d)}));const q=queryFor(messages),scope=moduleScope(docs,q);
 const route=require('./intent')(q.text);const explicit=terms(q.text+' '+route.expand),expanded=scope?terms(scope.text):[];const query=[...new Set([...explicit,...expanded])].filter(w=>!/^\d+$/.test(w)).slice(0,70);const explicitSet=new Set(explicit);
 const rows=docs.flatMap(doc=>doc.chunks.map((c,i)=>({doc,c,i,words:terms(c.text),name:terms(doc.relativePath||doc.name)})));
 if(!rows.length)return [];const df=new Map(query.map(w=>[w,0]));const avg=rows.reduce((n,r)=>n+r.words.length,0)/rows.length||1;
 for(const r of rows){const unique=new Set(r.words);for(const w of query)if(unique.has(w))df.set(w,df.get(w)+1);}
 const targetChapters=new Set([q.chapter,...(scope?.chapters||[])].filter(Boolean));
 const scored=rows.map(r=>{const freq=new Map();for(const w of r.words)freq.set(w,(freq.get(w)||0)+1);let lex=0;for(const w of query){const tf=freq.get(w)||0,idf=Math.log(1+(rows.length-df.get(w)+.5)/(df.get(w)+.5));const weight=explicitSet.has(w)?1:.70;if(tf)lex+=weight*idf*(tf*2.2/(tf+1.2*(.25+.75*r.words.length/avg)));if(r.name.includes(w))lex+=weight*idf*.35;}
 const exactModule=q.module&&new RegExp('\\bmodule\\s*'+q.module+'\\b','i').test(r.c.text+' '+r.doc.name);const exactChapter=[...targetChapters].some(n=>new RegExp('\\b(?:chapter|ch\\.?)\\s*'+n+'\\b','i').test(r.c.text+' '+r.doc.name));if(exactModule)lex+=4;if(exactChapter)lex+=2.5;
 const sem=dot(queryVector,vectors.get(r.doc.id)?.[r.i]);return {...r,lex,sem};});
 const specific=query.filter(w=>!['cycle','system','process','equation','theory','method','law','model','energy','heat','fluid','gas'].includes(w));
 const lexical=scored.filter(r=>r.lex>0&&(!specific.length||scope||q.chapter||specific.some(w=>r.words.includes(w)||r.name.includes(w)))).sort((a,b)=>b.lex-a.lex),semantic=scored.filter(r=>r.sem>=.32).sort((a,b)=>b.sem-a.sem);const lr=new Map(lexical.map((r,i)=>[r,i])),sr=new Map(semantic.map((r,i)=>[r,i]));
 function contextScore(r){
 if(r.doc.id.startsWith('ed5825eb4d85')&&Number(r.c.label.split(' ').at(-1))>=865)return -1;
 const t=r.c.text, norm=t.toLowerCase().replace(/[\s-]+/g,' ');
 let score=route.score(t);
 if(/pipe/i.test(q.text)&&!/plate|external/i.test(q.text)&&/external flow|flat.plate|immersed bodies/i.test(t))score-=.25;
 if(/plate|external flow/i.test(q.text)&&!/pipe/i.test(q.text)&&/pipe flow|ducts/i.test(t)&&!/flat.plate/i.test(t))score-=.16;
 
 if(/reynolds/i.test(q.text)&&/transition reynolds number|critical reynolds number/i.test(norm))score+=.098;
 if(/pipe/i.test(q.text)&&/circular pipe/i.test(norm))score+=.035;
 if(/rankine oval/i.test(q.text)&&/the rankine oval|rankine oval parameters/i.test(norm))score+=.095;
 if(/manomet/i.test(q.text)&&/\d\.\d\s+manomet/i.test(t))score+=.09;
 
 const original=[...new Set(terms(q.text))].filter(w=>w.length>2);
 if(original.length)score+=.065*original.filter(w=>r.words.includes(w)).length/original.length;
 for(const phrase of ['rankine oval','flat plate','pipe flow','boundary layer','head loss','critical reynolds','control volume'])
 if(q.text.toLowerCase().includes(phrase)&&norm.includes(phrase))score+=.04;
 if(r.doc.type==='textbook'&&!/problem|exercise/i.test(q.text)){
 if(/\b[PC]\d+\.\d+|problem distribution|^problems\b/im.test(t))score-=.135;
 if(/reynolds/i.test(q.text)&&/transition|critical|laminar/i.test(t))score+=.035;
 if(/pipe/i.test(q.text)&&/viscous flow in ducts|pipe flow|flow in pipes/i.test(t))score+=.05;
 if(/flat plate/i.test(q.text)&&/flat.plate boundary layer|flow past immersed bodies/i.test(t))score+=.045;
 }
 return score
 }
 const ranked=scored.filter(r=>lr.has(r)||sr.has(r)).map(r=>({...r,score:contextScore(r)+(lr.has(r)?1/(20+lr.get(r)):0)+(sr.has(r)?1/(20+sr.get(r)):0)})).sort((a,b)=>b.score-a.score);
 const picks=[],used=new Set(),counts=new Map();let remaining=budget;
 function add(r,{general=false}={}){if(!r||(!general&&r.score<-.1))return false;const key=r.doc.id+'|'+r.c.label+'|'+(r.c.label==='Text'||r.c.label==='Document'?Math.floor(r.i/2):'page');if(used.has(key))return false;const header=r.doc.name.length+r.c.label.length+60;let text=general?compact(r.c.text,650):mergePage(r.doc,r.i);const cap=Math.min(remaining-header, picks.length<4?1300:1700);if(cap<160)return false;if(text.length>cap){let best=-1,at=0;for(let pos=0;pos<text.length;pos+=180){const fragment=text.slice(pos,pos+cap),words=new Set(terms(fragment)),value=query.filter(w=>words.has(w)).length+route.score(fragment)*35;if(value>best){best=value;at=pos}}text=text.slice(at)}text=compact(text,cap);if(!text)return false;used.add(key);counts.set(r.doc.id,(counts.get(r.doc.id)||0)+1);picks.push({id:'S'+(picks.length+1),name:r.doc.name,location:r.c.label,text,category:r.doc.type,mode:queryVector&&vectors.size?'hybrid':'keyword'});remaining-=header+text.length;return true;}
 // Start with the exact module handout if available; otherwise best matching handout.
 if(scope){const i=scope.doc.chunks.indexOf(scope.chunk);add({doc:scope.doc,c:{...scope.chunk,text:scope.text},i},{general:true});}else {const h=docs.find(d=>d.type==='handout');add(ranked.find(r=>r.doc.type==='handout')||(ranked.length&&h?.chunks[0]?{doc:h,c:h.chunks[0],i:0}:null),{general:true});}
 // Reserve space for source diversity before taking repeated textbook passages.
 const categories=q.exam?['textbook','paper','solution','lecture','other']:['textbook','lecture','other'];
 for(const type of categories)add(ranked.find(r=>r.doc.type===type));
 for(const r of ranked){if(remaining<250)break;if(!q.exam&&['paper','solution'].includes(r.doc.type))continue;if((counts.get(r.doc.id)||0)>=3)continue;add(r);}
 // A short course overview is useful even if it contains no exact topic match. Do not treat it as topic evidence.
 if(picks.length&&!picks.some(p=>p.category==='handout')){const h=docs.find(d=>d.type==='handout');if(h?.chunks[0])add({doc:h,c:h.chunks[0],i:0},{general:true});}
 return picks;
}
function rank(docs,messages,options={}){
 const q=queryFor(messages);if(q.topics.length<2)return rankSingle(docs,messages,options);
 const budget=options.budget||7600;const groups=q.topics.map((topic,i)=>rankSingle(docs,[{role:'user',content:topic+(q.exam?' for exam':'')}],{...options,queryVector:options.queryVectors?.[i]||null,budget:Math.max(1800,Math.floor(budget/q.topics.length))}));
 const out=[],seen=new Set();let remaining=budget;
 function add(s,topic){if(!s)return;const key=s.name+'|'+s.location+'|'+s.text.slice(0,80);if(seen.has(key)||remaining<180)return;const text=compact(s.text,Math.min(1300,remaining-s.name.length-80));if(!text.trim())return;seen.add(key);out.push({...s,id:'S'+(out.length+1),text,topic});remaining-=text.length+s.name.length+80;}
 add(groups.flat().find(s=>s.category==='handout'),'course scope');
 // Each independent topic gets its strongest substantive source before filling more slots.
 for(let i=0;i<groups.length;i++)add(groups[i].find(s=>s.category!=='handout')||groups[i][0],q.topics[i]);
 for(let j=0;j<Math.max(0,...groups.map(g=>g.length));j++)for(let i=0;i<groups.length;i++){const s=groups[i][j];if(s?.category!=='handout')add(s,q.topics[i]);}
 return out;
}
const MODEL='Xenova/all-MiniLM-L6-v2',VERSION='minilm-q8-1';
function createEmbedder(cacheDir){let pipePromise;return async texts=>{if(!pipePromise){pipePromise=(async()=>{const {pipeline,env}=await import('@huggingface/transformers');env.cacheDir=cacheDir;env.allowLocalModels=false;return pipeline('feature-extraction',MODEL,{dtype:'q8',device:'cpu'});})();}const pipe=await pipePromise;const out=[];for(let i=0;i<texts.length;i+=12){const result=await pipe(texts.slice(i,i+12),{pooling:'mean',normalize:true});out.push(...result.tolist());}return out;};}
function createRetriever(root,{embedder=createEmbedder(path.join(root,'.model-cache'))}={}){let failed=false;const active=new Map();const sidecar=(id,doc)=>path.join(root,id,`emb-${doc.id}.json`);async function vectorize(id,doc){if(!embedder||failed)return null;const file=sidecar(id,doc);if(active.has(file))return active.get(file);const task=(async()=>{try{const saved=JSON.parse(await fs.readFile(file,'utf8'));if(saved.version===VERSION&&saved.vectors.length===doc.chunks.length&&saved.vectors.every(v=>Array.isArray(v)&&v.length>0))return saved.vectors;}catch{}try{const vectors=await embedder(doc.chunks.map(c=>c.text));if(vectors.length!==doc.chunks.length||vectors.some(v=>!Array.isArray(v)||!v.length||v.some(x=>!Number.isFinite(x))))throw Error('Invalid embedding output');const temp=file+'.'+crypto.randomUUID()+'.tmp';await fs.writeFile(temp,JSON.stringify({version:VERSION,vectors}));await fs.rename(temp,file);return vectors;}catch(e){failed=true;console.warn('Local semantic indexing unavailable; using keyword retrieval:',e.message);return null;}})();active.set(file,task);try{return await task;}finally{active.delete(file);}}
 return {index:vectorize,async retrieve(id,docs,messages){if(!docs.length)return [];const vectors=new Map();let queryVector=null,queryVectors=null;if(embedder&&!failed&&process.env.BW_LEXICAL!=='1'){for(const doc of docs){if((doc.driveId||doc.id.startsWith('ed5825eb4d85'))&&process.env.BW_EMBED_ALL!=='1')continue;const v=await vectorize(id,doc);if(v)vectors.set(doc.id,v);if(failed)break;}if(vectors.size&&!failed){try{const q=queryFor(messages);const scope=moduleScope(docs.map(d=>({...d,type:classify(d)})),q);const v=await embedder([q.text+(scope?' '+scope.text:''),...q.topics]);queryVector=v[0];queryVectors=v.slice(1);}catch(e){failed=true;console.warn('Semantic query unavailable; using keyword retrieval:',e.message);}}}return rank(docs,messages,{vectors,queryVector,queryVectors});}};
}
module.exports={classify,queryFor,rank,createRetriever,moduleScope,splitTopics};

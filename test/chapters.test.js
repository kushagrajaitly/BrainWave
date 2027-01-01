'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer,using}=require('./helpers'),{resolve,note}=require('../lib/chapters'),{parse}=require('../lib/weightage'),{pages}=require('../lib/markdown'),{chunkSections}=require('../lib/extract');
// A made-up course whose module numbers differ from the textbook's chapter numbers.
const MODULES=[['Drives','Handout: Module 1, lectures 1 to 3, Smith 2.1 to 2.7.'],['Joints','Handout: Module 2, lectures 4.1 and 5.2, textbook Chapters 3 and 4.'],['Slow flows of oil','Handout: Module 3, lectures 6 and 7.'],['Heat','Handout: Module 4 in 2024-25 (Module 6 in 2023-24), textbook Chapter 11 and 4.8.']];
const row=(n,i)=>`| ${i+1} | MODULE ${i+1}: ${n[0]} | 25% | 25% (4 of 4) | 25% (4 of 4) |`,topics=e=>`### Topics for ${e}, highest first\n\n| Rank | Topic | Label | Average share | Papers asked in | Total marks | When asked |\n|---|---|---|---|---|---|---|\n`+MODULES.map((n,i)=>`| ${i+1} | TOPIC ${i+1}.1 ${n[0]} basics | HIGH | 25% | 4 of 4 | 20 | 10 (8 to 12) |`).join('\n')+'\n\n';
const FILE='# Weightage\n\n## Rankings\n\n### Modules, highest first\n\n| Rank | Module | Both | Midsem | Compre |\n|---|---|---|---|---|\n'+MODULES.map(row).join('\n')+'\n\n'+topics('midsem')+topics('compre')+MODULES.map((n,i)=>`### MODULE ${i+1}: ${n[0]}\n\n${n[1]}\n\nHow it is asked.\n\n`).join('');
const doc={id:'a'.repeat(64),name:'W - Weightage.md',category:'weightage',chunks:chunkSections(pages(FILE))},docs=['ME X100 - Ch 02 - Belts.md','ME X100 - Ch 08 - Oil Flows.md','ME X100 - Ch 09 - Welding Robots.md'].map(name=>({name}));
const data=parse(doc),to=q=>resolve(q,data,docs)?.text;
test('a textbook chapter becomes the module that teaches it',()=>{
 assert.equal(to('Teach me chapter 2 for midsem'),'Teach me Module 1 for midsem');assert.equal(to('explain ch. 11'),'explain Module 4');
 assert.equal(to('Teach me the 3rd chapter'),'Teach me the Module 2');assert.equal(to('chapter two'),'Module 1');
 assert.equal(to('Teach chapters 2 and 3'),'Teach Module 1 and Module 2');assert.equal(to('Teach chapters 3 and 4'),'Teach Module 2');
});
test('a chapter the plan does not name is matched by its title, or not at all',()=>{
 assert.equal(to('chapter 8'),'Module 3');assert.equal(to('chapter 9'),'chapter 9');
 assert.match(note(resolve('chapter 9',data,docs).chapters),/Welding Robots\) is not linked to any module/);
});
test('module numbers, section numbers and other words are left alone',()=>{
 for(const q of ['Teach Module 2','Module 3 from chapter 2','explain section 3.4','ch 3.4 energy','which 2 topics matter?','March 3 exam'])assert.equal(resolve(q,data,docs),null,q);
 assert.equal(resolve('chapter 2',null,docs),null);
});
test('the AI, the ranked table and the search all get the matched module',async()=>{
 const COURSE='11111111-2222-4333-8444-555555555555';let prompt,searched;
 const store={course:async()=>({id:COURSE,name:'ME X100 · Machine Design'}),docs:async()=>docs.map((d,i)=>({...d,id:String(i).repeat(64),chunks:[]})),weightage:async()=>doc,retrieve:async(_,m)=>{searched=m.at(-1).content;return [];}};
 await using(createServer({store,getKeys:()=>({openrouter:'o'}),fetcher:async(_,o)=>{prompt=JSON.parse(o.body).messages;return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');}}),async url=>{
  const r=await(await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'z-ai/glm-5.3:free',courseId:COURSE,exam:'midsem',messages:[{role:'user',content:'Teach me chapter 3'}]})})).text();
  const card=JSON.parse(r.split('\n').find(l=>/"type":"exam"/.test(l)));assert.match(JSON.stringify(card.profile),/Joints/);
 });
 assert.match(searched,/Module 2.*chapter 3/);assert.match(prompt[0].content,/Textbook chapter 3 is taught in Module 2: Joints/);assert.match(prompt.at(-1).content,/^Teach me chapter 3/);
});

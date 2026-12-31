'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {database,createServer,using}=require('./helpers'),{createSupabaseStore}=require('../lib/store-supabase'),{publish}=require('../sync/library');
const {parse,profile,pack}=require('../lib/weightage'),{pages}=require('../lib/markdown'),{chunkSections}=require('../lib/extract');
const COURSE='11111111-2222-4333-8444-555555555555',ask=content=>[{role:'user',content}];
// A made-up course in the layout of the real weightage files. Long rows make the tables span passages.
const pad=' with several extra words so that the row is long';
const names=['Gears','Springs','Bearings','Belts','Clutches','Brakes','Shafts','Keys','Couplings','Screws','Rivets','Welds'];
const shares=[20,15,12,10,9,8,7,6,5,4,3,1];
const topics=(exam,list)=>`### Topics for ${exam}, highest first\n\n| Rank | Topic | Label | Average share | Papers asked in | Total marks | When asked: average (lowest to highest) |\n|---|---|---|---|---|---|---|\n`+list.map(([i,s],n)=>`| ${n+1} | TOPIC ${i<6?1:2}.${i%6+1} ${names[i]}${pad} | ${s>=10?'HIGH':s>=4?'MEDIUM':'LOW'} | ${s}% | 3 of 4 | ${s*2} | 10 (8 to 12) |`).join('\n')+'\n\n';
const FILE='# Weightage\n\n## Contents and how to look something up\n\n| Module | Topics |\n|---|---|\n| MODULE 1: Drives | 1.1 Gears'+pad+' |\n| MODULE 3: Lubrication | 3.1 Oil films; 3.2 Grease |\n\n## 3. The short answer\n\n### Modules, highest first\n\n| Rank | Module | Both exams: average share | Midsem: average share (papers) | Compre: average share (papers) |\n|---|---|---|---|---|\n| 1 | MODULE 1: Drives | 60% | 46% (4 of 4) | 74% (4 of 4) |\n| 2 | MODULE 2: Joints | 40% | 54% (4 of 4) | 26% (4 of 4) |\n| 3 | MODULE 3: Lubrication | 0% | 0% (0 of 4) | 0% (0 of 4) |\n\n'+topics('midsem',shares.map((s,i)=>[11-i,s]))+topics('compre',shares.map((s,i)=>[i,s]))+'## 4. Module by paper grid\n\nNothing here.\n';
const weights={id:'a'.repeat(64),name:'W - Weightage.md',relativePath:'05 Weightage/W - Weightage.md',category:'weightage',size:1,sections:1,chunks:chunkSections(pages(FILE))};
const data=parse(weights),p=q=>profile(data,ask(q),{course:'ME X100 · Machine Design'});
test('ranking tables are read whole even when they span passages',()=>{
 assert.ok(weights.chunks.filter(c=>/^Topics for compre/.test(c.label)).length>1);
 assert.deepEqual(data.compre.map(t=>t.share),shares);assert.equal(data.midsem[0].name,'Welds'+pad);assert.equal(data.modules.length,3);
 assert.equal(parse({name:'x',chunks:[{label:'Start',text:'No tables'}]}),null);
});
test('broad, topic, module and never-asked questions each get the right numbers',()=>{
 const broad=p('Which topics carry the most marks in the compre?');assert.equal(broad.hit.whole,true);assert.match(broad.topics[0].topic,/Module 1/);
 assert.match(p('What should I focus on for midsem?').topics[0].topic,/Module 2/);
 const gears=p('Teach gears');assert.equal(gears.overallShare,20);assert.equal(gears.topics[0].importance,'High');
 assert.equal(p('Is grease important for compre?').overallShare,0);assert.equal(p('Teach Module 2 for compre').overallShare,26);
 assert.equal(p('Which quiz topics matter most?'),null);assert.equal(p('Who won the cricket match?'),null);
});
test('an AI with little room gets complete parts and is told what is missing',()=>{
 const hit=p('Teach gears').hit,count=s=>s.length,full=pack(data,'compre',hit,1e6,count);assert.deepEqual(full.given,['the whole file']);
 const some=pack(data,'compre',hit,1300,count);assert.equal(some.given[0],'Compre ranking of every module and topic');assert.ok(some.left.some(x=>/^Midsem/.test(x)));assert.match(some.text,/2\.6 Welds.*: 1%, 3, LOW, 2 marks$/);
 assert.deepEqual(pack(data,'compre',hit,10,count).given,[]);
});
test('a quiz question gets no numbers, and nothing is added up',()=>{
 assert.equal(p('How much quiz weightage do gears have?'),null);
 assert.equal(p('Teach gears and springs').overallShare,null);assert.equal(p('Compare Module 1 and Module 2').overallShare,null);
});
test('the live search path gives the AI the full ranking, and the card shows it',async()=>{
 const d=await database();try{
  await d.call('bw_put_course',{p_id:COURSE,p_name:'ME X100 · Machine Design'});
  const book={id:'b'.repeat(64),name:'Book.md',relativePath:'01 Textbook/Book.md',category:'textbook',size:1,sections:1,chunks:[{label:'Page 1',text:'Rivets carry most of the load in this chapter and are the most important fasteners.'}]};
  for(const x of [weights,book])await publish(d.call,COURSE,x);
  let prompt='';const store=createSupabaseStore(d.call);
  await using(createServer({store,getKeys:()=>({openrouter:'o'}),fetcher:async(_,o)=>{prompt=JSON.parse(o.body).messages[0].content;return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');}}),async url=>{
   const r=await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'z-ai/glm-5.3:free',courseId:COURSE,messages:ask('Which topics carry the most marks in the compre?')})});
   const e=(await r.text()).trim().split('\n').map(JSON.parse);
   assert.equal(e[0].profile.hit.whole,true);assert.match(e[0].lines[0],/counts 4 Compre papers/);
   assert.ok(prompt.includes('Included: the whole file'));assert.match(prompt,/Never give a combined share/);assert.match(prompt,/exactly four columns/);assert.ok(prompt.includes('TOPIC 2.6 Welds'+pad+' | LOW | 1%'));
   assert.deepEqual(e.find(x=>x.type==='sources').sources.map(s=>s.id),['S0']);
  });
 }finally{await d.close();}
});
test('the weightage mark is hidden and other source marks stay',()=>{
 const code=require('node:fs').readFileSync(__dirname+'/../public/lesson.js','utf8'),at=code.indexOf('function hideWeightageMarks'),hide=new Function(code.slice(at,code.indexOf('\n',at))+';return hideWeightageMarks')();
 assert.equal(hide('| 1 | TOPIC 4.2 Jets [S0] | 23.3% [S0] | 6 of 6 [S0] |'),'| 1 | TOPIC 4.2 Jets | 23.3% | 6 of 6 |');
 assert.equal(hide('Pumps matter **(4.2) [S0]** most [S0, S2]. See [S1].'),'Pumps matter **(4.2)** most [S2]. See [S1].');
 assert.equal(hide('A gate is common [S0 patterns], see [S1].'),'A gate is common, see [S1].');
});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {database,createServer,using}=require('./helpers');
const {rank,classify,searches}=require('../lib/rag'),{chunkSections,extract,extractXml}=require('../lib/extract');
const {createSupabaseStore}=require('../lib/store-supabase'),{publish}=require('../sync/library'),{syncCourse}=require('../sync/upload'),{openFolder,subject,category}=require('../sync/folder'),{pages}=require('../lib/markdown'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const COURSE='11111111-2222-4333-8444-555555555555',hash=s=>crypto.createHash('sha256').update(s).digest('hex'),ask=content=>[{role:'user',content}];
const doc=(relativePath,parts)=>{const name=relativePath.split('/').pop(),d={id:hash(relativePath),name,relativePath,size:1,sections:parts.length,emptySections:0,chunks:chunkSections(parts.map((text,i)=>({label:'Page '+(i+1),text})))};return {...d,category:classify(d)};};
// A made-up course with uneven pages, so ranking has real choices to make.
const TOPICS=['pipe flow friction factor and head loss','flat plate boundary layer thickness','rankine oval potential flow','hydrostatic pressure on a gate','manometer reading','linear momentum of a jet on a vane','buoyancy of floating bodies','reynolds number transition','dimensional analysis and similitude','couette flow between plates'];
const filler='the velocity of water in this system depends on viscosity density gravity and geometry for steady flow'.split(' ');
let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
const makePage=k=>Array.from({length:4+Math.floor(random()*14)},()=>{const t=random()<.6?TOPICS[k%10]:TOPICS[Math.floor(random()*10)];return t+' '+Array.from({length:12},()=>filler[Math.floor(random()*filler.length)]).join(' ')+'.';}).join(' ');
const makePages=(n,k=0)=>Array.from({length:n},(_,i)=>makePage(i+k));
const docs=[doc('Course Handout/Handout.pdf',['Module 1: hydrostatic pressure; manometer; Chapter 2.\nModule 2: pipe flow; boundary layer; Chapter 6.']),doc('Textbooks/White.pdf',makePages(160)),doc('Lecture Slides/Slides A.pdf',makePages(40,3)),doc('Lecture Slides/Slides B.pdf',makePages(30,6)),doc('Study Notes/Notes.pdf',makePages(12,1)),doc('Previous Year Questions/Compre/2023_Compre.pdf',['Total marks: 20\nQ1. Explain pipe flow head loss. (10 marks)\nQ2. Find the force on a hydrostatic gate. (10 marks)'])];
test('Supabase search returns the same excerpts as searching every passage locally',async()=>{
 const d=await database();try{
  await d.call('bw_put_course',{p_id:COURSE,p_name:'Fluids'});for(const x of docs)await publish(d.call,COURSE,x);
  const store=createSupabaseStore(d.call),local=docs.map(x=>({...x,sourceType:x.category}));let same=0,total=0;
  for(const q of ['Teach pipe flow for my compre','Compare pipe flow and flat plate boundary layer','manometer','Rankine oval','Teach Module 2 for compre','Teach Module 1','reynolds number for pipe flow','water jet on a vane','chapter 6 friction','buoyancy, similitude and couette flow','zebra']){
   const a=rank(local,ask(q)),b=await store.retrieve(COURSE,ask(q)),key=s=>s.name+s.location;
   assert.equal(b.length,a.length,q);total+=a.length;same+=b.filter((s,i)=>key(s)===key(a[i])&&s.text===a[i].text).length;
  }
  assert.ok(same/total>=.95,`${same}/${total} identical`);
  const list=await store.list();assert.equal(list[0].files.length,docs.length);assert.equal(list[0].files[0].chunks,undefined);
  await assert.rejects(store.course('99999999-2222-4333-8444-555555555555'),{status:404});
  await using(createServer({store,getKeys:()=>({groq:'fake'}),fetcher:async(_,o)=>{const s=JSON.parse(o.body).messages[0].content;assert.match(s,/Selected course: Fluids/);assert.match(s,/White\.pdf/);return new Response('data: {"choices":[{"delta":{"content":"Answer [S1]"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');}}),async url=>{
   const r=await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'openai/gpt-oss-120b',courseId:COURSE,messages:ask('Teach pipe flow for my compre')})});
   const e=(await r.text()).trim().split('\n').map(JSON.parse);assert.equal(e[0].type,'exam');assert.equal(e[1].type,'sources');assert.equal(e.at(-1).reason,'stop');
  });
 }finally{await d.close();}
});
test('visitors cannot read or change anything directly; half-sent documents stay hidden',async()=>{
 const d=await database();try{
  const open=(await d.db.query("select p.proname from pg_proc p, unnest(array['anon','authenticated']) r where p.proname like 'bw\\_%' and has_function_privilege(r,p.oid,'execute')")).rows;assert.deepEqual(open,[]);
  for(const t of ['bw_courses','bw_documents','bw_passages'])for(const r of ['anon','authenticated'])assert.equal((await d.db.query('select has_table_privilege($1,$2,$3) v',[r,'public.'+t,'select'])).rows[0].v,false);
  await d.call('bw_put_course',{p_id:COURSE,p_name:'Fluids'});const x=docs[3];
  await assert.rejects(publish((name,args)=>name==='bw_add_passages'?null:d.call(name,args),COURSE,x),e=>e.status===503&&/Expected \d+ passages/.test(e.detail)&&!/Expected/.test(e.message));
  assert.equal((await createSupabaseStore(d.call).list())[0].files.length,0);
  await publish(d.call,COURSE,x);assert.equal((await createSupabaseStore(d.call).list())[0].files.length,1);
 }finally{await d.close();}
});
test('upload adds, updates, moves, skips and removes files safely',async()=>{
 const d=await database(),root=fs.mkdtempSync(path.join(os.tmpdir(),'bw-'));try{
  const at=f=>path.join(root,'ME F999 - Test Subject',f),put=(f,body)=>{fs.mkdirSync(path.dirname(at(f)),{recursive:true});fs.writeFileSync(at(f),body);},drop=f=>fs.rmSync(at(f));
  const folder=openFolder(root),long=' Water flows through a pipe at a steady rate in this example.';let sent=[];
  put('README.md','List of files'+long);put('01 Textbook/T - Index.md','Index'+long);put('01 Textbook/T - About this version.md','About'+long);
  put('01 Textbook/T - Ch 01 - Pipes.md','# Chapter 1: Pipes\n\n**[Page 5]**\n\nPipe flow'+long+'\n\n![Figure 1](images/f%201.png)\n\n**[Page 6]**\n\nHead loss'+long);
  put('01 Textbook/images/f 1.png','picture');put('03 Past Papers/Compre/T - Compre 2023-24 - Question Paper.txt','Buoyancy'+long);put('03 Past Papers/Quiz/T - Quiz - Answer Key.txt',' ');put('03 Past Papers/Midsem/photo.jpg','x');put('06 Lab/run.exe','x');
  const [course]=await folder.subjects(),run=(o={})=>syncCourse({course,folder,call:async(n,a)=>{sent.push(n);return d.call(n,a);},log:()=>{},...o}),stored=()=>createSupabaseStore(d.call).list().then(l=>l[0].files);
  let r=await run({dryRun:true});assert.equal(r.added.length,2);assert.deepEqual(await d.call('bw_library'),[]);
  r=await run();assert.deepEqual([r.added.length,r.needsText.length,r.unsupported.length,r.failed],[2,2,1,[]]);
  assert.deepEqual((await stored()).map(f=>f.category).sort(),['paper','textbook']);
  const found=(await createSupabaseStore(d.call).retrieve(course.id,ask('pipe flow'))).find(s=>s.location==='Page 5');assert.match(found.text,/Figure 1/);assert.doesNotMatch(found.text,/images/);
  sent=[];r=await run();assert.equal(r.unchanged,2);assert.deepEqual(sent,['bw_library','bw_put_course'],'unchanged files are not sent again');
  fs.appendFileSync(at('01 Textbook/T - Ch 01 - Pipes.md'),'\n\nOne more line.');put('03 Past Papers/Quiz/T - Compre 2023-24 - Question Paper.txt',fs.readFileSync(at('03 Past Papers/Compre/T - Compre 2023-24 - Question Paper.txt')));drop('03 Past Papers/Compre/T - Compre 2023-24 - Question Paper.txt');
  r=await run();assert.equal(r.updated.length,1,'a changed chapter replaces the old one');assert.equal(r.moved.length,1);assert.equal(r.removed.length,0);assert.equal((await stored()).length,2);
  drop('03 Past Papers/Quiz/T - Compre 2023-24 - Question Paper.txt');r=await run();assert.equal(r.removed.length,1);assert.equal((await stored()).length,1);
  for(let i=0;i<9;i++)put(`02 Slides/n${i}.txt`,'Lecture number '+i+long);await run();put('02 Slides/n0.txt',' ');
  r=await run();assert.equal(r.removed.length,0);assert.equal((await stored()).length,10,'a file that became unreadable keeps its stored copy');
  fs.rmSync(at('02 Slides'),{recursive:true});r=await run();assert.equal(r.heldBack.length,9);assert.equal((await stored()).length,10,'a missing folder does not empty the library');
  assert.ok(await d.call('bw_size')>0);
 }finally{await d.close();fs.rmSync(root,{recursive:true});}
});
test('subjects and file types come from the folder names',()=>{
 assert.equal(subject('ME F212 - Fluid Mechanics').id,'1c594b80-6546-4a25-b6ef-72e736e255d2');assert.equal(subject('MATH F211 - Mathematics III').name,'MATH F211 · Mathematics III');
 assert.equal(subject('MATH F211 - Maths 3').id,subject('MATH F211 - Mathematics III').id);assert.match(subject('Notes').id,/^[a-f0-9-]{36}$/);
 for(const [file,type] of [['04 Course Handout/H.pdf','handout'],['01 Textbook/Ch 01.md','textbook'],['01 Textbook/Solutions Manual/Ch 01.md','solution'],['01 Textbook/Answers to Problems (Ch 01 to 10).md','solution'],['02 Slides/S.md','lecture'],['06 Lab/L.md','lecture'],['03 Past Papers/Compre/C - Question Paper.pdf','paper'],['03 Past Papers/Compre/C - Question Paper and Answer Key.pdf','solution'],['03 Past Papers/Quiz/Q - Question Paper with Student Answers.pdf','other'],['05 Weightage/W.md','weightage']])assert.equal(category(file),type,file);
});
test('converted books split into their original pages',()=>{
 const book=pages('# Chapter 9: Laplace\n\n[Back to the index](x.md)\n\n<a id="page-447"></a>\n\n**[Page 447]**\n\nFirst\n\n**[Page 448]**\n\nSecond');assert.deepEqual(book.map(p=>p.label),['Start','Page 447','Page 448']);assert.doesNotMatch(book.map(p=>p.text).join(''),/index|<a/);
 assert.deepEqual(pages('Intro\n\n---\n\n## Page 1 / 48\n\nA\n\n## Page 2 / 48\n\nB').map(p=>p.label),['Start','Page 1','Page 2']);
 assert.deepEqual(pages('# Title\n\n## Heat *engines*\n\nText\n').map(p=>p.label),['Title','Heat engines']);
});
test('older handouts are skipped unless their year is asked for',()=>{
 const {plan}=require('../lib/rag'),h=y=>doc(`04 Course Handout/ME F212 - Course Handout ${y}.pdf`,['Module 1: pipes']),all=[h('2023-24'),h('2024-25'),h('2025-26')];
 assert.equal(plan(all,ask('Teach Module 1')).skip.length,2);assert.equal(plan(all,ask('What did the 2023 handout say?')).skip.length,0);
});
test('text extraction for Word, PowerPoint and PDF',async()=>{
 assert.equal(extractXml('<w:p><w:r><w:t>Heat &amp; work</w:t></w:r></w:p>','w'),'Heat & work');
 const Zip=require('../lib/vendor/jszip.js'),slides=new Zip();slides.file('ppt/slides/slide1.xml','<a:p><a:r><a:t>Rankine cycle</a:t></a:r></a:p>');assert.match((await extract('a.pptx',await slides.generateAsync({type:'nodebuffer'})))[0].text,/Rankine/);
 const content='BT /F1 12 Tf 72 720 Td (Otto cycle) Tj ET',objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
 let pdf='%PDF-1.4\n';const at=[];objects.forEach((o,i)=>{at.push(pdf.length);pdf+=`${i+1} 0 obj\n${o}\nendobj\n`;});const xref=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+at.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
 const result=await extract('test.pdf',Buffer.from(pdf));assert.equal(result[0].label,'Page 1');assert.match(result[0].text,/Otto cycle/);
});
test('a scan is left out when its converted text sits beside it, and an older stored copy is removed',async()=>{
 const {textVersion}=require('../sync/folder'),all=['03 Past Papers/A.pdf','03 Past Papers/A.md','06 Lab/L - Original.pdf','06 Lab/L.md','01 Textbook/B.pdf','02 Slides/A.pdf'];
 assert.deepEqual(all.filter(f=>textVersion(f,all)),['03 Past Papers/A.pdf','06 Lab/L - Original.pdf']);
 const calls=[],stored=[1,2,3,4,5].map(i=>({id:'old'+i,relativePath:`P${i}.pdf`,sourceType:'other'})),files=stored.flatMap((_,i)=>[`P${i+1}.pdf`,`P${i+1}.md`]);
 const folder={files:async()=>files,read:async(_,f)=>{assert.match(f,/\.md$/,'scans are not even opened');return Buffer.from('Converted question text '.repeat(9)+f);}};
 const r=await syncCourse({course:{id:COURSE,name:'T'},folder,log:()=>{},call:async(n,a)=>{calls.push(n);return n==='bw_library'?[{id:COURSE,files:stored}]:null;}});
 assert.equal(r.added.length,5);assert.equal(r.textUsed.length,5);assert.equal(r.removed.length,5);assert.deepEqual(r.heldBack,[]);assert.deepEqual(r.failed,[]);
});

const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),fm=require('../lib/fluid'),{rank}=require('../lib/rag'),route=require('../lib/intent');
// Uses the prepared V0.75 course files, which are never copied into this folder.
const root=require('node:path').resolve(process.env.BW_LOCAL_COURSES||__dirname+'/../../BrainWave-V0.75'),dir=root+'/resources/1c594b80-6546-4a25-b6ef-72e736e255d2',ready=fs.existsSync(dir);
const docs=!ready?[]:fs.readdirSync(dir).filter(n=>n.startsWith('doc-')).map(n=>JSON.parse(fs.readFileSync(dir+'/'+n)));
if(!ready)test('Fluid Mechanics course files',{skip:'V0.75 folder not found'},()=>{});else{
for(const r of fm.rows)test(r.year+' Q'+r.q+' mapped to original page',()=>{
 const s=fm.question(r,docs.find(d=>d.id===r.doc));a.ok(s.text.startsWith(r.q+'.'));a.ok(s.text.length>55);a.ok(fs.existsSync(root+'/figures/'+r.year+'-'+r.page+'.png'))
});
for(const [year,total] of Object.entries({2022:80,2023:90,2024:90}))test('Reconcile '+year,()=>a.equal(fm.rows.filter(x=>x.year===year).reduce((n,x)=>n+x.marks,0),total));
for(const [q,n] of [['Module 4',46],['Module 7',41],['Modules 4 and 7',87],['Module 4 and module 4',46],['Rankine oval',41],['skin friction',32],['pipe flow',22],['module 5',35]])test(q+' parent share',()=>{const p=fm.profile(docs,q);a.equal(p.matchedMarks,n);a.equal(p.totalVerified,260)});
test('Midsem is isolated',()=>a.equal(fm.profile(docs,'Module 4 midsem'),null));
test('No papers no percentage',()=>a.equal(fm.profile([],'Module 4'),null));
test('Underspecified Reynolds number',()=>a.ok(route('Reynolds number').ambiguous));
for(const [q,min,max] of [['Reynolds number on a flat plate',474,528],['Reynolds number for pipe flow',362,473],['Rankine oval',565,567],['water jet on a vane',150,215],['manometer',70,110]]){
 test('Textbook search '+q,()=>{const s=rank(docs,[{role:'user',content:q}]).filter(x=>x.category==='textbook');a.ok(s.some(x=>{const page=Number(x.location.split(' ').at(-1));return page>=min&&page<=max}),JSON.stringify(s.map(x=>x.location)))})
}
test('Two topic retrieval reserves both textbook chapters',()=>{let refs=rank(docs,[{role:'user',content:'Compare pipe flow and flat plate boundary layer'}]).filter(x=>x.category==='textbook').slice(0,2).map(x=>Number(x.location.split(' ').at(-1)));a.ok(refs[0]>=362&&refs[0]<474&&refs[1]>=474&&refs[1]<529)})
}
const plan=require('../lib/planner');
test('Reject unsafe routing text and retain metering',async()=>{
const r=await plan(async()=>Response.json({usage:{total_tokens:17},choices:[{message:{content:JSON.stringify({topics:['pipe friction','<script>','flat plate']})}}]}),{groq:'test'},'test',new AbortController().signal);
a.deepEqual(r,{tokens:17,model:'openai/gpt-oss-20b',topics:['pipe friction','flat plate']})
});
test('Planner failure preserves local search',async()=>a.deepEqual((await plan(async()=>{throw Error('offline')},{gemini:'test'},'test',new AbortController().signal)).topics,[]));
if(ready){
const cases=[
 ['2022','sphere','Newtonian','hinged','cruise ship','source','cylinder','vertical plate'],
 ['2023','gate AB','tank','annular','ship','bubble','Rankine oval','Moody','wind tunnel'],
 ['2024','relief gate','elbow','Couette','propeller tube','propeller','half body','siphon','boat']
];
for(const [year,...anchors] of cases)anchors.forEach((phrase,i)=>test('Exact paper lookup '+year+' Q'+(i+1)+' · '+phrase,()=>{
 const first=fm.enrich([],docs,year+' Q'+(i+1))[0];
 a.ok(first.text.toLowerCase().includes(phrase.toLowerCase()),first.text.slice(0,120))
}));
}

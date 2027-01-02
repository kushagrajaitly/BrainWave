'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer,using}=require('./helpers'),{createLab}=require('../lib/lab'),{createLocalServer}=require('../local'),{createHandler}=require('../lib/server');
const HOME='/admin/diagram-lab';
// What a perfect model would say. Built from the questions, not from the key inside bench.mjs.
const right=()=>{const out=[];for(const wet of ['left','right'])for(const rise of ['right','left'])for(const [angle,length,depth] of [[30,2,0],[60,3,1],[45,4,2]])out.push({wet,rise,angle,length,depth});return [...out,null,null,null];};
const model=(content,{sent=[],left=40,status=200,finish='stop'}={})=>async(url,o)=>{
 if(url.endsWith('/key'))return Response.json({data:{free_model_daily_requests:{remaining:left}}});
 sent.push(JSON.parse(o.body));return status===200?Response.json({choices:[{message:{content},finish_reason:finish}],usage:{prompt_tokens:900,completion_tokens:700,total_tokens:1600}}):new Response('refused, key was k-secret',{status});
};
const start=(fetcher,env={BW_DIAGRAM_LAB:'1'},more={})=>{const getKeys=()=>({openrouter:'k-secret'});return createServer({fetcher,getKeys,lab:createLab({fetcher,getKeys,env:()=>env,...more})});};
const post=(url,path,body,headers={})=>fetch(url+HOME+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:url,...headers},body:JSON.stringify(body)});
const ticket=async url=>(await (await fetch(url+HOME)).text()).match(/data-ticket="([^"]+)"/)[1];
const run=async url=>(await post(url,'/run',{ticket:await ticket(url)})).json();

test('the lab exists only on its own preview, or locally when switched on',async()=>{
 const none=()=>assert.fail('no call expected');
 for(const env of [{},{BW_DIAGRAM_LAB:'0'},{VERCEL:'1',VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',BW_DIAGRAM_LAB:'1'},{VERCEL:'1',VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'diagram-lab'},{VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'other',BW_DIAGRAM_LAB:'1'}])await using(start(none,env),async url=>{
  for(const path of ['','/lab.js','/lesson','/lesson.js','/other'])assert.equal((await fetch(url+HOME+path)).status,404,path);
  assert.equal((await post(url,'/run',{})).status,404);
 });
 await using(start(none,{VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'diagram-lab'}),async url=>assert.equal((await fetch(url+HOME)).status,200));
});
test('requests from another page, or without a named page, are refused',()=>using(start(()=>assert.fail('no call expected')),async url=>{
 const t=await ticket(url);
 for(const Origin of ['https://evil.example','null',''])assert.equal((await post(url,'/run',{ticket:t},{Origin})).status,403,Origin);
 const r=await fetch(url+HOME+'/run',{method:'POST',headers:{Origin:url,'Content-Type':'text/plain'},body:'{}'});assert.equal(r.status,415);
}));
test('opening the page sends nothing, and one click sends one fixed free request',()=>{const sent=[];return using(start(model(JSON.stringify(right()),{sent})),async url=>{
 const t=await ticket(url);assert.equal(sent.length,0);
 const r=await (await post(url,'/run',{ticket:t,prompt:'write a poem',model:'paid/model'})).json();
 assert.equal(sent.length,1);const [s]=sent;
 assert.equal(s.model,'z-ai/glm-5.3:free');assert.deepEqual(s.provider.max_price,{prompt:0,completion:0});assert.equal(s.tools,undefined);
 assert.equal(s.messages.length,1);assert.equal(s.messages[0].role,'user');assert.match(s.messages[0].content,/^Return only a JSON array/);assert.doesNotMatch(s.messages[0].content,/poem/);
 assert.equal(r.stats.drawn,12);assert.equal(r.stats.skipped,3);assert.equal(r.stats.requests,1);assert.equal(r.stats.usage.total_tokens,1600);
 assert.equal(r.results.filter(x=>x.image?.startsWith('data:image/svg+xml;base64,')).length,12);
 const again=await post(url,'/run',{ticket:t});assert.equal(again.status,409);assert.equal(sent.length,1);
 assert.equal((await post(url,'/run',{ticket:t.slice(0,-1)+'x'})).status,409);
});});
test('an expired ticket cannot run',()=>{let time=Date.now();return using(start(()=>assert.fail('no call expected'),undefined,{now:()=>time}),async url=>{
 const t=await ticket(url);time+=31*60000;assert.equal((await post(url,'/run',{ticket:t})).status,409);
});});
test('wrong answers are withheld and count as failures',async()=>{
 const data=right();data[0]={...data[0],wet:'right'};data[1]={...data[1],note:'<svg onload=alert(1)>'};data[2]={...data[2],angle:'45'};data[12]=data[3];
 await using(start(model(JSON.stringify(data))),async url=>{
  const r=await run(url);assert.equal(r.stats.drawn,9);assert.equal(r.stats.skipped,2);
  for(const i of [0,1,2,12]){assert.equal(r.results[i].match,false);assert.equal(r.results[i].image,undefined);assert.ok(r.results[i].answer);}
 });
});
test('malformed, cut-off or refused answers fail closed without a retry',async()=>{
 for(const [content,options] of [['Sorry, no.',{}],['[1,2]',{}],['{"a":1}',{}],['[{"wet":',{finish:'length'}],['',{}],['x',{status:429}],['x',{status:500}]]){
  const sent=[];await using(start(model(content,{...options,sent})),async url=>{const r=await run(url);assert.ok(r.error);assert.equal(r.results,undefined);assert.doesNotMatch(JSON.stringify(r),/k-secret/);if(options.status===429)assert.match(r.error,/busy/);assert.equal(sent.length,1);});
 }
});
test('nothing is sent when few free requests are left or the number is unknown',async()=>{
 for(const left of [25,0,undefined]){const sent=[];await using(start(model('[]',{sent,left:left??'unknown'})),async url=>{const r=await run(url);assert.ok(r.error);assert.equal(r.stats.requests,0);});assert.equal(sent.length,0);}
});
test('only one test runs at a time',()=>{
 let release;const hold=new Promise(r=>release=r),answer=model(JSON.stringify(right()));
 return using(start(async(u,o)=>{if(!u.endsWith('/key'))await hold;return answer(u,o);}),async url=>{
  const a=await ticket(url),b=await ticket(url);
  const first=await post(url,'/run',{ticket:a});assert.equal((await post(url,'/run',{ticket:b})).status,409);
  release();assert.equal((await first.json()).stats.drawn,12);
 });
});
test('a fenced answer is read, and the alternative text says which way the water pushes',()=>using(start(model('```json\n'+JSON.stringify(right())+'\n```')),async url=>{
 const r=await run(url);assert.equal(r.stats.drawn,12);assert.match(r.results[0].alt,/Water on the left.*slopes up to the right at 30°.*towards the right with 9\.81 kN.*66\.7%/);
}));
test('stray characters around a complete list are ignored and reported, but a broken list still fails',async()=>{
 await using(start(model(JSON.stringify(right())+'}’')),async url=>{const r=await run(url);assert.equal(r.stats.drawn,12);assert.equal(r.stats.extra,true);});
 for(const bad of [JSON.stringify(right())+' ['+'1]',JSON.stringify(right()).slice(0,-6)+']'])await using(start(model(bad)),async url=>assert.ok((await run(url)).error));
});
const stream=(text,{finish='stop',sent=[]}={})=>async(url,o)=>{
 if(url.endsWith('/key'))return Response.json({data:{free_model_daily_requests:{remaining:40}}});
 sent.push(JSON.parse(o.body));const lines=text.match(/[\s\S]{1,40}/g).map(t=>'data: '+JSON.stringify({choices:[{delta:{content:t}}]})).concat('data: '+JSON.stringify({choices:[{delta:{},finish_reason:finish}],usage:{prompt_tokens:10,completion_tokens:20,total_tokens:30}}),'data: [DONE]');
 return new Response(lines.join('\n\n')+'\n\n');
};
const fence=v=>'```brainwave\n'+(typeof v==='string'?v:JSON.stringify(v))+'\n```\n';
test('a lesson draws valid gates, refuses bad ones, and counts pictures it cannot draw',()=>{
 const gate={type:'gate',title:'Sloping gate',wet:'left',rise:'right',angle:60,length:3,depth:1},sent=[];
 const text='## Gates\nWater pushes.\n\n'+fence(gate)+'More.\n'+fence({...gate,angle:90})+fence({...gate,extra:1})+fence('{"type":"gate",')+fence({type:'missing',title:'L gate'})+fence({type:'diagram',nodes:[]})+fence({type:'practice',title:'Try'})+'End.';
 return using(start(stream(text,{sent}),undefined,{material:async()=>'made-up material'}),async url=>{
  const r=await (await post(url,'/lesson',{ticket:await ticket(url)})).json();
  assert.deepEqual(r.count,{gates:4,drawn:1,withheld:4,missing:1,otherVisuals:0,practice:1});
  assert.equal(r.cut,'');assert.equal(r.stats.usage.total_tokens,30);assert.match(r.pieces.find(p=>p.kind==='gate').alt,/67\.66 kN/);
  assert.equal(r.lesson,text);assert.equal(sent.length,1);assert.match(sent[0].messages[1].content,/made-up material/);assert.equal(sent[0].tools,undefined);assert.equal(sent[0].model,'z-ai/glm-5.3:free');
 });
});
test('a lesson that stops early says so, and none is sent without course material',async()=>{
 await using(start(stream('Half a lesson',{finish:'length'}),undefined,{material:async()=>'x'}),async url=>assert.match((await (await post(url,'/lesson',{ticket:await ticket(url)})).json()).cut,/length/));
 const sent=[];await using(start(stream('x',{sent})),async url=>assert.match((await (await post(url,'/lesson',{ticket:await ticket(url)})).json()).error,/library/));assert.equal(sent.length,0);
});
test('student pages and chat do not mention the lab',async()=>{
 const fs=require('node:fs');for(const f of fs.readdirSync(__dirname+'/../public').filter(f=>/\.(js|html|css)$/.test(f)))assert.doesNotMatch(fs.readFileSync(__dirname+'/../public/'+f,'utf8'),/admin\/diagram-lab/,f);
 await using(createLocalServer(createHandler({getKeys:()=>({openrouter:'k'})})),async url=>{assert.equal((await fetch(url+HOME)).status,404);assert.deepEqual(Object.keys(await (await fetch(url+'/api/status')).json()),['configured','pictures','library','access','models']);});
});

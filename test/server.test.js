'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer,using}=require('./helpers'),{createAccess}=require('../lib/access'),{createLocalServer}=require('../local'),{createHandler}=require('../lib/server');
const request={model:'openai/gpt-oss-120b',messages:[{role:'user',content:'Hello'}]};
const post=(url,body=request,headers={},route='/api/chat')=>fetch(url+route,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
const events=async r=>(await r.text()).trim().split('\n').map(JSON.parse);
const line=(content,finish_reason)=>'data: '+JSON.stringify({choices:[{delta:{content},finish_reason}]})+'\n\n';
const reply=(content,reason='stop')=>new Response(line(content,reason)+'data: [DONE]\n\n');
test('streams visible text only and never the key',()=>using(createServer({getKeys:()=>({groq:'fake-secret'}),fetcher:async(url,o)=>{
 assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(o.headers.Authorization,'Bearer fake-secret');
 return new Response('data: {"choices":[{"delta":{"reasoning":"hidden","content":"Hello "}}]}\n\n'+line('world','stop')+'data: [DONE]\n\n');
}}),async url=>{
 const status=await(await fetch(url+'/api/status')).json();assert.equal(status.configured,true);assert.ok(!JSON.stringify(status).includes('secret'));
 assert.deepEqual(await events(await post(url)),[{type:'text',text:'Hello '},{type:'text',text:'world'},{type:'done',reason:'stop'}]);
}));
test('missing key, other origins, bad models and quota errors',async()=>{
 await using(createServer({getKeys:()=>({})}),async url=>{assert.equal((await post(url)).status,400);assert.equal((await post(url,request,{Origin:'https://other.example'})).status,403);assert.equal((await post(url,request,{Origin:url})).status,400);});
 await using(createServer({getKeys:()=>({groq:'fake'}),fetcher:async()=>new Response('rate limit',{status:429})}),async url=>{const r=await post(url);assert.equal(r.status,429);assert.match((await r.json()).error,/quota/);assert.equal((await post(url,{...request,model:'invalid'})).status,400);});
});
test('courses are read only',()=>using(createServer({store:{list:async()=>[]}}),async url=>{
 for(const [method,route] of [['POST','/api/resources/course'],['POST','/api/resources/upload'],['DELETE','/api/resources/file']])assert.equal((await fetch(url+route,{method,headers:{'Content-Type':'application/json'},body:'{}'})).status,404);
}));
test('invite password guards courses and Groq',async()=>{
 let groq=0;const access=createAccess({secret:()=>'correct horse battery',hosted:()=>true});
 await using(createServer({access,getKeys:()=>({groq:'fake'}),fetcher:async()=>{groq++;return reply('Hi');},store:{list:async()=>[]}}),async url=>{
  assert.equal((await(await fetch(url+'/api/status')).json()).access,'locked');
  for(const route of ['/api/resources'])assert.equal((await fetch(url+route)).status,401);
  assert.equal((await post(url)).status,401);assert.equal((await post(url,{...request,mode:'sources'})).status,401);assert.equal(groq,0);
  assert.equal((await post(url,{password:'wrong'},{},'/api/enter')).status,403);
  assert.equal((await post(url,{password:'correct horse battery'},{Origin:'https://evil.example'},'/api/enter')).status,403);
  const ok=await post(url,{password:' correct horse battery '},{},'/api/enter'),set=ok.headers.get('set-cookie');assert.equal(ok.status,200);assert.match(set,/HttpOnly/);assert.match(set,/Secure/);
  const Cookie=set.split(';')[0];assert.equal((await fetch(url+'/api/resources',{headers:{Cookie}})).status,200);
  assert.equal((await post(url,request,{Cookie})).status,200);assert.equal(groq,1);
  assert.equal((await post(url,request,{Cookie:Cookie.replace(/=\d/,'=9')})).status,401,'changed expiry is refused');
  for(let i=0;i<10;i++)await post(url,{password:'guess'+i},{},'/api/enter');assert.equal((await post(url,{password:'correct horse battery'},{},'/api/enter')).status,429);
 });
});
test('expired or old invites stop working; a hosted site without a password is open',async()=>{
 let now=1e12,key='first password';const access=createAccess({secret:()=>key,hosted:()=>false,now:()=>now}),cookie=access.enter(key).split(';')[0],req={headers:{cookie}};
 assert.equal(access.state(req),'open');now+=31*86400000;assert.equal(access.state(req),'locked');now=1e12;key='second password';assert.equal(access.state(req),'locked');
 await using(createServer({access:createAccess({secret:()=>'',hosted:()=>true}),getKeys:()=>({groq:'fake'}),fetcher:async()=>reply('Hi')}),async url=>{assert.equal((await(await fetch(url+'/api/status')).json()).access,'open');assert.equal((await post(url)).status,200);});
});
test('time limit pauses a long answer and keeps what was written',()=>using(createServer({getKeys:()=>({groq:'fake'}),maxSeconds:.4,fetcher:async(_,o)=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(line('First part.')));o.signal.addEventListener('abort',()=>c.error(o.signal.reason));}}))}),async url=>{
 const started=Date.now(),e=await events(await post(url));assert.ok(Date.now()-started<2000);assert.deepEqual(e,[{type:'text',text:'First part.'},{type:'done',reason:'time'}]);
}));
test('a rate limit wait that cannot fit pauses instead of overrunning',async()=>{
 let n=0;const waits=[];await using(createServer({getKeys:()=>({groq:'fake'}),maxSeconds:60,wait:async ms=>waits.push(ms),fetcher:async()=>++n===1?reply('Part one.','length'):new Response('tokens per minute',{status:429,headers:{'retry-after':'55'}})}),async url=>assert.equal((await events(await post(url))).at(-1).reason,'time'));
 assert.deepEqual(waits,[]);
 await using(createServer({getKeys:()=>({groq:'fake'}),maxSeconds:60,fetcher:async()=>new Response('tokens per minute',{status:429,headers:{'retry-after':'55'}})}),async url=>{const r=await post(url);assert.equal(r.status,429);assert.match((await r.json()).error,/56 seconds/);});
});
test('Continue asks the model to carry on from the stopping point',()=>using(createServer({getKeys:()=>({groq:'fake'}),fetcher:async(_,o)=>{const m=JSON.parse(o.body).messages;assert.match(m.at(-1).content,/^Continue\nContinue your previous answer from its exact stopping point/);assert.match(m.at(-2).content,/STOPPED HERE/);return reply('Rest.');}}),async url=>{
 const r=await post(url,{...request,resume:true,messages:[{role:'user',content:'Teach buoyancy'},{role:'assistant',content:'Lesson STOPPED HERE'},{role:'user',content:'Continue'}]});assert.equal((await events(r)).at(-1).reason,'stop');
}));
test('local runner serves the page but not project files',()=>using(createLocalServer(createHandler()),async url=>{
 const page=await fetch(url);assert.match(await page.text(),/BrainWave/);assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 for(const p of ['/.env.local','/..%2f.env.example','/%2e%2e/package.json','/lib/server.js'])assert.equal((await fetch(url+p)).status,404,p);
}));

test('the scheduled wake-up reaches the library without a password and shows nothing',async()=>{
 let reads=0;const access=createAccess({secret:()=>'correct horse battery',hosted:()=>true});
 await using(createServer({access,store:{list:async()=>{reads++;return [{name:'Secret course'}];}}}),async url=>{const r=await fetch(url+'/api/awake?run=1');assert.deepEqual(await r.json(),{ok:true});assert.equal(reads,1);});
});

test('course files cannot be opened or downloaded, and search shows only a short snippet',async()=>{
 const text='Pipe flow head loss depends on friction. '.repeat(40),course='11111111-2222-4333-8444-555555555555';
 const store={list:async()=>[{id:course,name:'Fluids',files:[{name:'Book.md',chunkCount:1}]}],course:async()=>({id:course,name:'Fluids'}),docs:async()=>[],retrieve:async()=>[{id:'S1',name:'Book.md',location:'Page 1',category:'textbook',mode:'keyword',text}]};
 await using(createServer({store,getKeys:()=>({groq:'fake'})}),async url=>{
  for(const route of ['/figures/2023-1.png','/api/file','/api/resources/Book.md','/resources/Book.md'])assert.equal((await fetch(url+route)).status,404,route);
  const r=await(await post(url,{...request,mode:'sources',courseId:course,messages:[{role:'user',content:'pipe flow'}]})).json();
  assert.equal(r.sources.length,1);assert.ok(r.sources[0].text.length<=161);assert.ok(!JSON.stringify(r).includes(text.slice(0,300)));
 });
});

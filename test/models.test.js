'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer,using}=require('./helpers'),{rank}=require('../lib/rag');
const GLM='z-ai/glm-5.3:free',PARTICLE='particle-ai/particle-1:free',NEMO='nvidia/nemotron-3.5-super-vl:free',OSS='openai/gpt-oss-120b',both={openrouter:'o-key',groq:'q-key'};
const PICTURE='data:image/png;base64,iVBORw0KGgo=';
const chunk=o=>'data: '+JSON.stringify(o)+'\n\n';
const reply=(text,reason='stop')=>new Response(chunk({choices:[{delta:{content:text},finish_reason:reason}]})+'data: [DONE]\n\n');
const quota=()=>new Response(JSON.stringify({error:{code:429,message:'Provider returned error: requests per day'}}),{status:429});
const dayUsed=()=>new Response(JSON.stringify({error:{code:429,message:'Rate limit exceeded: free-models-per-day'}}),{status:429});
// Runs one chat request against a scripted AI and records what each model was sent.
async function chat(script,{keys=both,stallSeconds,firstSeconds=stallSeconds,...body}={}){
 const sent=[];let result;
 await using(createServer({getKeys:()=>keys,stallSeconds,firstSeconds,wait:async()=>{},fetcher:async(url,o)=>{const p=JSON.parse(o.body);sent.push({url,key:o.headers.Authorization,...p});return script(p,sent.length,o.signal);}}),async url=>{
  const r=await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:GLM,fallback:true,messages:[{role:'user',content:'Explain this'}],...body})}),text=(await r.text()).trim();
  result={status:r.status,events:text.split('\n').map(JSON.parse)};
 });
 return {sent,...result,text:result.events.filter(e=>e.type==='text').map(e=>e.text).join('')};
}
test('the free OpenRouter models answer first, then Groq, each with its own address and key',async()=>{
 const r=await chat(p=>p.model===OSS?reply('From the backup.'):quota());
 assert.deepEqual(r.sent.map(s=>s.model),[GLM,PARTICLE,NEMO,OSS]);assert.equal(r.text,'From the backup.');
 assert.match(r.sent[0].url,/^https:\/\/openrouter\.ai\/api\/v1\//);assert.equal(r.sent[0].key,'Bearer o-key');
 assert.match(r.sent[3].url,/^https:\/\/api\.groq\.com\//);assert.equal(r.sent[3].key,'Bearer q-key');
 assert.ok(r.sent[0].max_tokens>r.sent[3].max_completion_tokens,'Groq keeps its smaller limit');
 for(const s of r.sent.slice(0,3)){assert.match(s.model,/:free$/);assert.deepEqual(s.provider,{max_price:{prompt:0,completion:0}});assert.deepEqual(s.reasoning,{effort:'low'});assert.equal(s.reasoning_effort,undefined);}
 assert.equal(r.sent[3].provider,undefined);
});
test('when the shared daily limit is used up, the other OpenRouter models are skipped',async()=>{
 const r=await chat(p=>p.model===OSS?reply('ok'):dayUsed());assert.deepEqual(r.sent.map(s=>s.model),[GLM,OSS]);assert.equal(r.text,'ok');
});
test('an error inside a reply that has not started moves on to the next model',async()=>{
 const r=await chat((p,n)=>n===1?new Response(chunk({error:{code:502,message:'busy'}})):reply('ok'));assert.deepEqual(r.sent.map(s=>s.model),[GLM,PARTICLE]);assert.equal(r.text,'ok');
});
test('a missing key skips that service, and a lost connection moves on',async()=>{
 assert.deepEqual((await chat(()=>reply('ok'),{keys:{groq:'q'}})).sent.map(s=>s.model),[OSS]);
 const r=await chat((p,n)=>{if(n===1)throw new TypeError('fetch failed');return reply('ok');});assert.equal(r.text,'ok');assert.equal(r.sent[1].model,PARTICLE);
});
test('when every free quota is used up the student gets a plain message',async()=>{
 const r=await chat(()=>quota());assert.equal(r.sent.length,5);assert.match(r.events.at(-1).error,/quota is used up/);
});
test('a rejected OpenRouter key names the setting to fix',async()=>{
 const r=await chat(()=>new Response('[{"error":{"message":"API key not valid."}}]',{status:401}),{keys:{openrouter:'bad'}});assert.match(r.events.at(-1).error,/OPENROUTER_API_KEY/);assert.ok(!JSON.stringify(r.events).includes('bad"'));
});
test('a picture becomes text first, and the answering model never gets the picture',async()=>{
 const seen=()=>Response.json({usage:{total_tokens:9},choices:[{message:{content:'A beam, load 5 kN down at the right end.\nTopic: beam bending'}}]}),keys={...both,gemini:'g'};
 const r=await chat(p=>p.model.startsWith('gemini')?seen():reply('M = 5L'),{image:PICTURE,keys});
 assert.deepEqual(r.sent.map(s=>s.model),['gemini-3.5-flash-lite',GLM]);assert.equal(r.sent[0].key,'Bearer g');assert.equal(r.sent[0].messages[1].content[1].image_url.url,PICTURE);
 assert.ok(!JSON.stringify(r.sent[1]).includes('image_url'));assert.match(r.sent[1].messages.at(-1).content,/load 5 kN down/);assert.match(r.sent[1].messages[0].content,/sent a picture/);
 assert.match(r.events.find(e=>e.type==='picture').text,/5 kN/);assert.equal(r.text,'M = 5L');
 const backup=await chat((p,n)=>n===1?new Response('busy',{status:503}):p.model.startsWith('gemini')?seen():reply('ok'),{image:PICTURE,keys});assert.equal(backup.sent[1].model,'gemini-3.8-flash');assert.equal(backup.text,'ok');
 const none=await chat(()=>new Response('busy',{status:503}),{image:PICTURE,keys});assert.equal(none.status,503);assert.equal(none.sent.length,2);assert.match(none.events[0].error,/could not be read/);
 const off=await chat(()=>reply('x'),{image:PICTURE});assert.equal(off.status,400);assert.equal(off.sent.length,0);
});
test('only real picture data is accepted, never a link',async()=>{
 for(const image of ['https://example.com/a.png','data:text/html;base64,PGI+','data:image/svg+xml;base64,PHN2Zz4=',42,null])assert.equal((await chat(()=>reply('x'),{image,keys:{...both,gemini:'g'}})).status,400,String(image));
});
const call=id=>({index:0,id,type:'function',function:{name:'calculate',arguments:JSON.stringify({steps:[{name:id,expression:'2+3'}]})}});
test('two calculator calls in one reply stay apart',async()=>{
 const r=await chat((p,n)=>n===1?new Response(chunk({choices:[{delta:{tool_calls:[call('a')]}}]})+chunk({choices:[{delta:{tool_calls:[call('b')]},finish_reason:'tool_calls'}]})+'data: [DONE]\n\n'):reply('5'));
 const [turn,...results]=r.sent[1].messages.slice(-3);
 assert.deepEqual(turn.tool_calls.map(c=>c.id),['a','b']);assert.equal(results.length,2);assert.equal(r.text,'5');
});
test('text after a calculation starts on a new line',async()=>{
 const r=await chat((p,n)=>n===1?new Response(chunk({choices:[{delta:{content:'First.'}}]})+chunk({choices:[{delta:{tool_calls:[call('a')]},finish_reason:'tool_calls'}]})+'data: [DONE]\n\n'):reply('## Next'));
 assert.equal(r.text,'First.\n\n## Next');
});
const WRITTEN='<tool_call>calculate\n<arg_key>steps</arg_key>\n<arg_value>[{"name":"F","expression":"2+3"}]</arg_value>\n</tool_call>';
const pieces=(text,reason='stop')=>new Response(text.match(/[\s\S]{1,7}/g).map((t,i,all)=>chunk({choices:[{delta:{content:t},finish_reason:i===all.length-1?reason:null}]})).join('')+'data: [DONE]\n\n');
test('a calculator request written as text is run, not shown',async()=>{
 const r=await chat((p,n)=>n===1?pieces('If a < b then:\n'+WRITTEN):reply('F = 5 N'));
 assert.equal(r.text,'If a < b then:\nF = 5 N');assert.equal(JSON.parse(r.sent[1].messages.at(-1).content).results[0].value,5);
});
test('a model that keeps asking for the calculator still finishes the answer',async()=>{
 const r=await chat((p,n)=>n<5?pieces(`Part ${n}. `+WRITTEN):reply('The end.'));
 assert.equal(r.sent.length,5);assert.match(r.sent[4].messages[0].content,/calculator is not available/);assert.match(r.text,/Part 4\.[\s\S]*The end\./);assert.doesNotMatch(r.text,/tool_call|arg_/);assert.equal(r.events.at(-1).reason,'stop');
});
test('a running token total is counted once',async()=>{
 const r=await chat(()=>new Response([10,20,30].map(t=>chunk({choices:[{delta:{content:'x'},finish_reason:t===30?'stop':null}],usage:{total_tokens:t}})).join('')+'data: [DONE]\n\n'));
 assert.deepEqual(r.events.filter(e=>e.type==='usage'),[{type:'usage',tokens:30,model:GLM}]);
});
test('weightage files come first for exam questions only',()=>{
 const doc=(id,sourceType,text)=>({id,name:id+'.md',relativePath:id+'.md',sourceType,chunks:[{label:'Page 1',text}]});
 const docs=[doc('book','textbook','Pipe flow and friction factor explained. '.repeat(8)),doc('weights','weightage','Pipe flow: 24 marks across three compre papers. '.repeat(8)),doc('slides','lecture','Pipe flow slides. '.repeat(10))];
 const top=q=>rank(docs,[{role:'user',content:q}]).map(s=>s.category);
 assert.equal(top('Teach pipe flow for my compre')[0],'weightage');assert.equal(top('What is pipe flow?')[0],'textbook');
});
test('a model that goes silent is replaced, before or after it starts replying',async()=>{
 const never=signal=>new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason)));
 const hangs=signal=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(': waiting\n'));signal.addEventListener('abort',()=>c.error(signal.reason));}}));
 const r=await chat((p,n,signal)=>n===1?never(signal):n===2?hangs(signal):reply('ok'),{stallSeconds:.05});
 assert.deepEqual(r.sent.map(s=>s.model),[GLM,PARTICLE,NEMO]);assert.equal(r.text,'ok');assert.equal(r.events.at(-1).type,'done');
});
test('a model that just failed is not tried first by the next question',async()=>{
 const sent=[];await using(createServer({getKeys:()=>both,fetcher:async(_,o)=>{const {model}=JSON.parse(o.body);sent.push(model);return model===GLM?new Response('busy',{status:503}):reply('ok');}}),async url=>{
  for(let i=0;i<2;i++)await(await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:GLM,fallback:true,messages:[{role:'user',content:'Hi'}]})})).text();
 });
 assert.deepEqual(sent,[GLM,PARTICLE,PARTICLE]);
});
test('a model gets a short wait to start and a longer one once it is replying',async()=>{
 const slow=signal=>new Response(new ReadableStream({async start(c){const e=new TextEncoder();c.enqueue(e.encode(': working\n\n'));await new Promise(r=>setTimeout(r,300));if(!signal.aborted){c.enqueue(e.encode(chunk({choices:[{delta:{content:'Slow but fine.'},finish_reason:'stop'}]})+'data: [DONE]\n\n'));c.close();}}}));
 const silent=signal=>new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason)));
 const a=await chat((p,n,signal)=>slow(signal),{firstSeconds:.1,stallSeconds:2});assert.equal(a.text,'Slow but fine.');assert.equal(a.sent.length,1);
 const b=await chat((p,n,signal)=>n===1?silent(signal):reply('Backup.'),{firstSeconds:.1,stallSeconds:60});assert.equal(b.text,'Backup.');assert.equal(b.sent[1].model,PARTICLE);
});
test('the calculator accepts readable names and explains a repeated one',()=>{
 const {execute}=require('../public/calculator'),run=steps=>JSON.parse(execute({function:{name:'calculate',arguments:JSON.stringify({steps})}}));
 assert.deepEqual(run([{name:'Net force (N)',expression:'2*3'},{name:'2nd',expression:'4'},{name:'sum',expression:'v2nd+1'}]).results.map(x=>x.value),[6,4,5]);
 assert.match(run([{name:'F',expression:'1'},{name:'F',expression:'2'}]).error,/F is used twice/);assert.match(run([{name:'pi',expression:'3'}]).error,/taken/);
});

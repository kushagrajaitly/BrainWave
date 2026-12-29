'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer,using}=require('./helpers'),{rank}=require('../lib/rag');
const FLASH='gemini-3.8-flash',LITE='gemini-3.5-flash-lite',OSS='openai/gpt-oss-120b',both={gemini:'g-key',groq:'q-key'};
const PICTURE='data:image/png;base64,iVBORw0KGgo=';
const chunk=o=>'data: '+JSON.stringify(o)+'\n\n';
const reply=(text,reason='stop')=>new Response(chunk({choices:[{delta:{content:text},finish_reason:reason}]})+'data: [DONE]\n\n');
const quota=()=>new Response(JSON.stringify([{error:{code:429,details:[{quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]}}]),{status:429});
// Runs one chat request against a scripted AI and records what each model was sent.
async function chat(script,{keys=both,stallSeconds,firstSeconds=stallSeconds,...body}={}){
 const sent=[];let result;
 await using(createServer({getKeys:()=>keys,stallSeconds,firstSeconds,wait:async()=>{},fetcher:async(url,o)=>{const p=JSON.parse(o.body);sent.push({url,key:o.headers.Authorization,...p});return script(p,sent.length,o.signal);}}),async url=>{
  const r=await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:FLASH,fallback:true,messages:[{role:'user',content:'Explain this'}],...body})}),text=(await r.text()).trim();
  result={status:r.status,events:text.split('\n').map(JSON.parse)};
 });
 return {sent,...result,text:result.events.filter(e=>e.type==='text').map(e=>e.text).join('')};
}
test('Gemini answers first, then Flash-Lite, then Groq, each with its own address and key',async()=>{
 const r=await chat(p=>p.model===OSS?reply('From the backup.'):quota());
 assert.deepEqual(r.sent.map(s=>s.model),[FLASH,LITE,OSS]);assert.equal(r.text,'From the backup.');
 assert.match(r.sent[0].url,/^https:\/\/generativelanguage\.googleapis\.com\//);assert.equal(r.sent[0].key,'Bearer g-key');
 assert.match(r.sent[2].url,/^https:\/\/api\.groq\.com\//);assert.equal(r.sent[2].key,'Bearer q-key');
 assert.ok(r.sent[0].max_completion_tokens>r.sent[2].max_completion_tokens,'Groq keeps its smaller limit');
});
test('a missing key skips that service, and a lost connection moves on',async()=>{
 assert.deepEqual((await chat(()=>reply('ok'),{keys:{groq:'q'}})).sent.map(s=>s.model),[OSS]);
 const r=await chat((p,n)=>{if(n===1)throw new TypeError('fetch failed');return reply('ok');});assert.equal(r.text,'ok');assert.equal(r.sent[1].model,LITE);
});
test('when every free quota is used up the student gets a plain message',async()=>{
 const r=await chat(()=>quota());assert.equal(r.sent.length,4);assert.match(r.events.at(-1).error,/quota is used up/);
});
test('a rejected Gemini key names the setting to fix',async()=>{
 const r=await chat(()=>new Response('[{"error":{"message":"API key not valid."}}]',{status:400}),{keys:{gemini:'bad'}});assert.match(r.events.at(-1).error,/GEMINI_API_KEY/);assert.ok(!JSON.stringify(r.events).includes('bad"'));
});
test('pictures go to Gemini only and never to a model that cannot see them',async()=>{
 const r=await chat(p=>p.model===LITE?reply('A beam.'):quota(),{image:PICTURE});
 assert.deepEqual(r.sent.map(s=>s.model),[FLASH,LITE]);
 assert.deepEqual(r.sent[1].messages.at(-1).content.map(c=>c.type),['text','image_url']);assert.equal(r.sent[1].messages.at(-1).content[1].image_url.url,PICTURE);
 assert.match(r.sent[1].messages[0].content,/attached a picture/);
 const none=await chat(()=>quota(),{image:PICTURE});assert.equal(none.sent.length,2);assert.match(none.events.at(-1).error,/cannot see pictures/);
 const groqOnly=await chat(()=>reply('x'),{image:PICTURE,keys:{groq:'q'}});assert.equal(groqOnly.status,400);assert.equal(groqOnly.sent.length,0);
});
test('only real picture data is accepted, never a link',async()=>{
 for(const image of ['https://example.com/a.png','data:text/html;base64,PGI+','data:image/svg+xml;base64,PHN2Zz4=',42,null])assert.equal((await chat(()=>reply('x'),{image})).status,400,String(image));
});
const call=(id,extra)=>({index:0,id,type:'function',function:{name:'calculate',arguments:JSON.stringify({steps:[{name:id,expression:'2+3'}]})},...extra});
const SIGNED={extra_content:{google:{thought_signature:'signed'}}};
test('calculator calls keep Gemini’s signature, and two calls in one reply stay apart',async()=>{
 const r=await chat((p,n)=>n===1?new Response(chunk({choices:[{delta:{tool_calls:[call('a',SIGNED)]}}]})+chunk({choices:[{delta:{tool_calls:[call('b')]},finish_reason:'tool_calls'}]})+'data: [DONE]\n\n'):reply('5'));
 const [turn,...results]=r.sent[1].messages.slice(-3);
 assert.deepEqual(turn.tool_calls.map(c=>c.id),['a','b']);assert.deepEqual(turn.tool_calls[0].extra_content,SIGNED.extra_content);assert.equal(results.length,2);assert.equal(r.text,'5');
});
test('switching to Groq after a calculation drops the signature Groq would refuse',async()=>{
 const r=await chat((p,n)=>n===1?new Response(chunk({choices:[{delta:{tool_calls:[call('a',SIGNED)]},finish_reason:'tool_calls'}]})+'data: [DONE]\n\n'):p.model===OSS?reply('5'):quota());
 assert.equal(r.sent.at(-1).model,OSS);assert.ok(!JSON.stringify(r.sent.at(-1)).includes('extra_content'));assert.equal(r.text,'5');
});
test('a running token total is counted once',async()=>{
 const r=await chat(()=>new Response([10,20,30].map(t=>chunk({choices:[{delta:{content:'x'},finish_reason:t===30?'stop':null}],usage:{total_tokens:t}})).join('')+'data: [DONE]\n\n'));
 assert.deepEqual(r.events.filter(e=>e.type==='usage'),[{type:'usage',tokens:30,model:FLASH}]);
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
 assert.deepEqual(r.sent.map(s=>s.model),[FLASH,LITE,OSS]);assert.equal(r.text,'ok');assert.equal(r.events.at(-1).type,'done');
});
test('a model that just failed is not tried first by the next question',async()=>{
 const sent=[];await using(createServer({getKeys:()=>both,fetcher:async(_,o)=>{const {model}=JSON.parse(o.body);sent.push(model);return model===FLASH?new Response('busy',{status:503}):reply('ok');}}),async url=>{
  for(let i=0;i<2;i++)await(await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:FLASH,fallback:true,messages:[{role:'user',content:'Hi'}]})})).text();
 });
 assert.deepEqual(sent,[FLASH,LITE,LITE]);
});
test('a model gets a short wait to start and a longer one once it is replying',async()=>{
 const slow=signal=>new Response(new ReadableStream({async start(c){const e=new TextEncoder();c.enqueue(e.encode(': working\n\n'));await new Promise(r=>setTimeout(r,300));if(!signal.aborted){c.enqueue(e.encode(chunk({choices:[{delta:{content:'Slow but fine.'},finish_reason:'stop'}]})+'data: [DONE]\n\n'));c.close();}}}));
 const silent=signal=>new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason)));
 const a=await chat((p,n,signal)=>slow(signal),{firstSeconds:.1,stallSeconds:2});assert.equal(a.text,'Slow but fine.');assert.equal(a.sent.length,1);
 const b=await chat((p,n,signal)=>n===1?silent(signal):reply('Backup.'),{firstSeconds:.1,stallSeconds:60});assert.equal(b.text,'Backup.');assert.equal(b.sent[1].model,LITE);
});

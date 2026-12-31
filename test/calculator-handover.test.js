'use strict';
const test=require('node:test'),assert=require('node:assert');
const {createServer,using}=require('./helpers');
const sse=events=>new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')+'data: [DONE]\n\n');
test('A model that keeps misusing the calculator hands the question to the next model',async()=>{
 const used=[];
 const fetcher=async(url,o)=>{
  const body=JSON.parse(o.body);used.push(body.model);
  if(body.model==='openai/gpt-oss-120b')return sse([{choices:[{delta:{tool_calls:[{index:0,id:'a',function:{name:'calculate',arguments:'{"steps":[{"name":"Q"}]}'}}]},finish_reason:'tool_calls'}]}]);
  assert.ok(!body.messages.some(m=>m.role==='tool'));
  return sse([{choices:[{delta:{content:'3.93 L/s'},finish_reason:'stop'}]}]);
 };
 await using(createServer({fetcher,getKeys:()=>({openrouter:'o',groq:'q'})}),async base=>{
  const r=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'clarify',model:'openai/gpt-oss-120b',fallback:true,messages:[{role:'user',content:'Flow rate?'}]})});
  const out=await r.text();assert.match(out,/3\.93 L\/s/);assert.doesNotMatch(out,/"type":"error"/);
  assert.deepEqual(used,['openai/gpt-oss-120b','openai/gpt-oss-120b','z-ai/glm-5.3:free']);
 });
});

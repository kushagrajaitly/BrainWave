'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer,using}=require('./helpers');
const good={about:'pipe friction',questions:[{q:'Which part of pipe friction do you want?',choices:['Laminar flow','Moody chart','Pipe sizing']},{q:'How comfortable are you with Reynolds number?',choices:['New to me','A little','Confident']},{q:'Where do pipe sizing problems go wrong for you?',choices:['Guessing f','Iterating','Units <b>']}]};
const answer=o=>Response.json({usage:{total_tokens:50},choices:[{message:{content:JSON.stringify(o)}}]});
async function get(fetcher,text='Teach me pipe friction'){let out;await using(createServer({fetcher,getKeys:()=>({openrouter:'o',groq:'q'})}),async url=>{out=await(await fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'questions',model:'z-ai/glm-5.3:free',messages:[{role:'user',content:text}]})})).json();});return out;}
test('the questions come from Groq, for the topic asked, as plain text',async()=>{
 const used=[];const r=await get(async(_,o)=>{const b=JSON.parse(o.body);used.push(b.model);assert.match(b.messages[1].content,/pipe friction/);return answer(good);});
 assert.deepEqual(used,['openai/gpt-oss-120b']);assert.equal(r.questions.length,3);assert.equal(r.questions[2].choices[2],'Units b');
});
test('a busy or broken AI still leaves three questions about the topic',async()=>{
 const used=[];const r=await get(async(_,o)=>{used.push(JSON.parse(o.body).model);return used.length===1?new Response('busy',{status:429}):answer({questions:[]});});
 assert.deepEqual(used,['openai/gpt-oss-120b','openai/gpt-oss-20b']);assert.equal(r.questions.length,3);for(const x of r.questions)assert.match(x.q,/pipe friction/);
});

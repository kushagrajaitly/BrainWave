import {draw,solve} from './gate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const rows=[],key=[]
for(const wet of ['left','right'])for(const rise of ['right','left'])for(const [angle,length,depth] of [[30,2,0],[60,3,1],[45,4,2]]){
 rows.push('A rectangular gate in still water has its lower edge '+(rise==='right'?'left':'right')+' of the upper edge. The wet side is '+wet+'. Length along slope '+length+' m. Upper edge '+depth+' m below surface. Angle '+(90-angle)+' degrees from vertical.')
 key.push({wet,rise,angle,length,depth})
}
rows.push('An L-shaped gate with water under its horizontal arm.','A submerged curved quarter-cylinder gate.','A 2 m plate rises right at 45 degrees from horizontal with its top at the surface. Wet side unknown.')
key.push(null,null,null)
const prompt='Return only a JSON array in input order. For each complete flat rectangular gate give exactly {wet:left or right,rise:direction from lower to upper edge left or right,angle:degrees above horizontal,length:metres along slope,depth:upper edge metres below surface}. Quote keys and strings. For missing information or other shapes return null. Inputs: '+JSON.stringify(rows)
export {prompt}
function check(){
 for(const s of key.filter(Boolean)){
 const r=solve(s)
 assert(Math.abs(r.dx*r.nx+r.dy*r.ny)<1e-10)
 assert(r.nx*(s.wet==='left'?1:-1)>0)
 let w=0,m=0
 for(let i=0;i<10000;i++){const t=(i+.5)/10000,p=s.depth+t*s.length*Math.sin(s.angle*Math.PI/180);w+=p;m+=t*p}
 assert(Math.abs(m/w-r.cp)<1e-7)
 assert(Math.abs(w/10000*s.length*9.81-r.load)<1e-7)
 assert(!/NaN|undefined|Infinity/.test(draw(s)))
 }
 for(const bad of [null,{...key[0],angle:0},{...key[0],wet:'<svg>'},{...key[0],length:-2},{...key[0],code:'x'}])assert.throws(()=>draw(bad))
}
export function grade(data){
 if(!Array.isArray(data)||data.length!==rows.length)throw Error('Expected 15 items')
 return data.map((item,i)=>{
 let match=true
 try{assert.deepStrictEqual(item,key[i])}catch{match=false}
 return {question:rows[i],match,svg:match&&item?draw(item):'',expectedSkip:key[i]===null}
 })
}
async function run(){
 check()
 const live=process.argv.includes('--live')
 let data=key,usage=null,model='offline fixtures',ms=0
 if(live){
 const id=process.env.BW_FREE_MODEL,token=process.env.OPENROUTER_API_KEY
 if(!token||!/^[-a-zA-Z0-9_.]+\/[-a-zA-Z0-9_.]+:free$/.test(id))throw Error('Set OPENROUTER_API_KEY and BW_FREE_MODEL (explicit :free ID)')
 const start=Date.now()
 const res=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(240000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({model:id,messages:[{role:'user',content:prompt}],max_tokens:4000})})
 if(!res.ok)throw Error('Provider HTTP '+res.status)
 const out=await res.json();ms=Date.now()-start;usage=out.usage;model=id
 try{data=JSON.parse(out.choices[0].message.content.trim().replace(/^\x60{3}(json)?|\x60{3}$/g,''))}catch{console.log({ms,usage});throw Error('Invalid provider JSON')}
 }
 const results=grade(data),stats={model,ms,usage,exact:results.filter(r=>r.match).length,total:15,shown:results.filter(r=>r.svg).length}
 console.log(stats)
 const name=live?'live':'offline'
 writeFileSync(name+'.json',JSON.stringify({stats,data,key,rows},null,2))
 writeFileSync(name+'.html','<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Gate pilot</title><style>body{max-width:850px;margin:auto;background:#091017;color:white;font:17px/1.5 system-ui;padding:15px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:20px}b{color:#7ef1cd}</style><h1>BrainWave · '+name+' gate pilot</h1><p>'+stats.exact+'/15 matched inputs or skips. Visual review pending. Water, unit width, atmospheric dry side. Schematic.</p><main>'+results.map((r,i)=>'<article><b>'+(i+1)+' · '+(r.match?'Matched':'Mismatch — withheld')+'</b><p>'+r.question+'</p>'+r.svg+(r.expectedSkip?'Expected skip':'')+'</article>').join('')+'</main>')
}
import {pathToFileURL} from 'node:url'
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error(e.message);process.exitCode=1})

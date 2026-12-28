'use strict';
const catalog=require('./inventory.json');
const names=['','Mathematical preliminaries','Fluid statics','Flow theorems','Integral relations for a control volume','Differential relations','Dimensional analysis and similitude','Incompressible inviscid flows','Viscous flow in ducts','Flow past immersed bodies','Compressible flow'];
const labels=[[],['Vectors and tensors','Gradient divergence and curl'],['Hydrostatic gates','Buoyancy','Manometry'],['Reynolds transport theorem','Material derivative'],['Linear momentum','Angular momentum','Mass and energy balances'],['Exact viscous flow solutions','Continuity and boundary conditions'],['Ship model similarity','Non-dimensionalization','Buckingham Pi'],['Rankine oval','Rotating cylinder','Rankine half body','Bernoulli equation'],['Pipe friction and Moody chart','Siphons','Minor losses'],['Boundary layer thickness','Displacement thickness','Skin friction drag'],['Mach number','Normal and oblique shocks']];
const paperMap={
 2022:[[2,1,12],[5,0,12],[4,0,12],[6,0,14],[7,0,10],[7,1,10],[9,0,10]],
 2023:[[2,0,12],[4,0,11],[5,0,12],[6,0,12],[6,1,11],[7,0,10],[8,0,11],[9,1,11]],
 2024:[[2,0,12],[4,0,11],[5,0,11],[4,1,12],[6,2,11],[7,2,11],[8,1,11],[9,2,11]]
};
const rows=Object.entries(paperMap).flatMap(([year,a])=>a.map(([m,k,marks],i)=>({year,module:m,topic:labels[m][k],marks,q:i+1,page:i<(year==='2024'?3:4)?1:2,doc:catalog.find(d=>d.name==='ME-F212_Compre_'+year+'_Paper.pdf').hash})));
const patterns=[null,/tensor|divergence|gradient and curl/i,/fluid properties|properties of fluids|buoy|archimedes|floating|submerged|pressure distribution|hydrostat|fluid statics|manomet|submerged gate|buoyan/i,/material derivative|reynolds transport|flow theorem/i,/jet impact|water jet|momentum equation|control volume|angular momentum|linear momentum|jet.*vane|elbow/i,/couette|navier.stokes|differential relations|poiseuille/i,/similitude|dimensional analysis|buckingham|ship model|non.?dimensional/i,/rankine (oval|half)|potential flow|inviscid flow|rotating cylinder|bernoulli/i,/moody|pipe|duct flow|siphon|minor loss/i,/flat.plate|boundary.layer|immersed bod|displacement thickness|skin friction/i,/mach number|\bcompressible flow|shock wave/i];
function modules(t){
 const a=[...t.matchAll(/\b(?:module|mod)\s*[-:]?\s*0?(10|[1-9])\b/gi)].map(x=>+x[1]);
 const multi=t.match(/modules?\s+\d+(?:(?:\s*,\s*|\s+(?:and|&)\s+)(?:module\s*)?\d+)+/i);
 if(multi)a.push(...multi[0].match(/\d+/g).map(Number));
 return [...new Set(a.length?a:patterns.flatMap((r,i)=>r?.test(t)?[i]:[]))].filter(i=>names[i]).slice(0,3)
}
function profile(docs,t){
 if(/mid\s*sem|quiz/i.test(t))return null;
 const ms=modules(t),available=new Set(docs.map(d=>d.id)),all=rows.filter(x=>available.has(x.doc));
 if(!all.length||!ms.length)return null;
 const years=[...new Set(all.map(x=>x.year))],sum=a=>a.reduce((n,r)=>n+r.marks,0),total=sum(all),selected=all.filter(x=>ms.includes(x.module));
 const topics=ms.flatMap(m=>labels[m].map(topic=>{
 const refs=selected.filter(x=>x.topic===topic),papers=new Set(refs.map(x=>x.year)).size;
 return {topic,questions:refs.length,papers,knownMarks:sum(refs),marked:refs.length,types:{numerical:refs.length},refs:refs.map(x=>({paper:x.year+' Compre',q:x.q})),share:refs.length?100*sum(refs)/total:null,importance:!papers?'Limited evidence':papers/years.length>=.75?'Very High':papers/years.length>=.5?'High':papers/years.length>=.25?'Medium':'Low'}
 })).sort((a,b)=>b.knownMarks-a.knownMarks);
 return {curated:true,scope:ms.map(m=>'Module '+m+' · '+names[m]).join(' + '),label:'Compre '+years.join(', '),papers:years.length,parsed:years.length,questions:all.length,topics,handout:[],format:['Open book'],rankBy:'primary question marks',totalVerified:total,overallShare:selected.length?100*sum(selected)/total:null,coverage:selected.map(r=>[r.year+' Q'+r.q,r.marks]),matchedMarks:sum(selected),years};
}
module.exports={rows,names,labels,modules,profile};

// Select the question at its actual start, keeping nearby figures traceable.
function question(r,doc){
 const page=doc.chunks.filter(c=>c.label.endsWith(' '+r.page)).map(c=>c.text).join('\n');
 const m=new RegExp('(?:^|\\n)\\s*'+r.q+'\\.\\s+[A-Z]').exec(page);
 if(!m)return null;
 const text=page.slice(m.index).trim().split(/\n\s*\d+\.\s+[A-Z]/)[0].slice(0,950);
 return {category:'paper',name:doc.name,location:'PDF p. '+r.page+' · Q'+r.q,mode:'mapped',text,topic:r.topic}
}
function enrich(sources,docs,text){
 const ms=modules(text),year=text.match(/\b(202[234])\b/)?.[1],num=text.match(/\bq(?:uestion)?\s*([1-8])\b/i)?.[1];
 const found=rows.filter(r=>(!year||r.year===year)&&(!num||r.q==num)&&(year&&num||ms.includes(r.module))&&docs.some(d=>d.id===r.doc)).sort((a,b)=>b.year-a.year);
 const pyqs=[];
 for(const m of (year&&num?[found[0]?.module]:ms)){
 const best=found.filter(r=>r.module===m).sort((a,b)=>overlap(b.topic)-overlap(a.topic))[0];
 function overlap(topic){return topic.toLowerCase().split(' ').filter(w=>text.toLowerCase().includes(w)).length}
 if(best){const s=question(best,docs.find(d=>d.id===best.doc));if(s)pyqs.push(s)}
 }
 if(!pyqs.length)return sources;
 const other=sources.filter(s=>s.category!=='paper');
 other.splice(year&&num?0:Math.min(1+ms.length,other.length),0,...pyqs);
 return other.map((s,i)=>({...s,id:'S'+(i+1)}))
}
module.exports.enrich=enrich;module.exports.question=question;

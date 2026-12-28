'use strict';
// Read-only course library. Supabase scores every passage for a question and returns the best
// ones per source type; the V0.75 ranking then makes the final pick from those.
const {rank,plan,searches}=require('./rag');
const {idOk,fail,summary}=require('./store-common');
const PER_CATEGORY=200,FRESH=5*60*1000;
function createSupabaseStore(call,{perCategory=PER_CATEGORY,now=Date.now}={}){
 const cache=new Map();
 function remember(key,load){
  const hit=cache.get(key);if(hit&&hit.until>now())return hit.value;
  const value=load();cache.set(key,{value,until:now()+FRESH});value.catch(()=>cache.delete(key));return value;
 }
 const library=()=>remember('library',()=>call('bw_library'));
 async function course(id){if(!idOk(id))fail('Invalid course.');const c=(await library()).find(x=>x.id===id);if(!c)fail('Course not found.',404);return {id:c.id,name:c.name};}
 // Handouts and papers arrive whole because exam evidence needs all of them. Others arrive without text.
 async function docs(id){await course(id);return remember('docs-'+id,()=>call('bw_course_documents',{p_course:id}));}
 async function find(id,all,messages){
  const p=plan(all,messages);if(!p.query.length)return {corpus:null,chunks:[]};
  const r=await call('bw_search',{p_course:id,p_words:p.query,p_weights:p.query.map(w=>p.explicitSet.has(w)?1:.7),p_module:p.q.module||null,p_chapters:[...p.chapters],p_skip:p.skip,p_limit:perCategory});
  return {corpus:{rows:r.rows,avg:r.avg,df:r.df},chunks:r.chunks};
 }
 return {
  async list(){return (await library()).map(c=>({...c,files:c.files.map(f=>summary({...f,chunks:[]}))}));},
  course,docs,
  async retrieve(id,messages){
   const all=await docs(id),found=await Promise.all(searches(messages).map(m=>find(id,all,m)));
   const copy=new Map(all.map(d=>[d.id,{...d,chunks:d.chunks.slice()}]));
   // Passages keep their original position, so neighbouring text on the same page still joins up.
   for(const f of found)for(const c of f.chunks){const d=copy.get(c.doc);if(d)d.chunks[c.idx]={label:c.label,text:c.text};}
   return rank([...copy.values()],messages,{corpora:found.map(f=>f.corpus)});
  }
 };
}
module.exports={createSupabaseStore};

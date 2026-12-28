'use strict';
// Writes one prepared document to Supabase. It becomes visible only when complete.
const {terms}=require('../lib/rag');
const meta=doc=>({name:doc.name,relativePath:doc.relativePath||doc.name,nameTerms:terms(doc.relativePath||doc.name),category:doc.category});
async function publish(call,course,doc){
 await call('bw_begin_document',{p_course:course,p_doc:{...meta(doc),id:doc.id,size:doc.size||0,sections:doc.sections||0,emptySections:doc.emptySections||0,chunkCount:doc.chunks.length}});
 for(let i=0;i<doc.chunks.length;i+=200)await call('bw_add_passages',{p_course:course,p_doc:doc.id,p_rows:doc.chunks.slice(i,i+200).map((c,k)=>({idx:i+k,label:c.label,text:c.text,terms:terms(c.text)}))});
 await call('bw_publish_document',{p_course:course,p_doc:doc.id});
}
module.exports={publish,meta};

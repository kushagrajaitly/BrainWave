'use strict';
// Reads the course files that V0.75 already prepared. Used only when running on your computer
// without Supabase. Never writes.
const fs=require('node:fs/promises');
const path=require('node:path');
const {classify,rank}=require('./rag');
const {fail,idOk,summary}=require('./store-common');
function createLocalStore(root){
 const resources=path.join(root,'resources'),cache=new Map();
 async function load(id){
  if(!idOk(id))fail('Invalid course.');
  if(!cache.has(id))cache.set(id,(async()=>{
   const dir=path.join(resources,id);let course;
   try{course=JSON.parse(await fs.readFile(path.join(dir,'course.json'),'utf8'));}catch(e){if(e.code==='ENOENT')fail('Course not found.',404);throw e;}
   const names=(await fs.readdir(dir)).filter(n=>/^doc-[a-f0-9]{64}\.json$/.test(n));
   const docs=await Promise.all(names.map(async n=>{const d=JSON.parse(await fs.readFile(path.join(dir,n),'utf8'));return {...d,sourceType:classify(d)};}));
   return {course,docs};
  })().catch(e=>{cache.delete(id);throw e;}));
  return cache.get(id);
 }
 return {
  async list(){
   let names;try{names=(await fs.readdir(resources)).filter(idOk);}catch(e){if(e.code==='ENOENT')return [];throw e;}
   const all=await Promise.all(names.map(load));
   return all.map(({course,docs})=>({...course,files:docs.map(summary)})).sort((a,b)=>a.name.localeCompare(b.name));
  },
  course:async id=>(await load(id)).course,
  docs:async id=>(await load(id)).docs,
  weightage:async id=>(await load(id)).docs.find(d=>d.sourceType==='weightage')||null,
  retrieve:async(id,messages)=>rank((await load(id)).docs,messages)
 };
}
module.exports={createLocalStore};

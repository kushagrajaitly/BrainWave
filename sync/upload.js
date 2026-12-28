'use strict';
// Makes Supabase match the "BrainWave Upload" folder: adds, updates, moves and removes files.
// Run with: npm run upload        Preview without writing: npm run upload -- --dry-run
const path=require('node:path');
const crypto=require('node:crypto');
const {extract,chunkSections,clean}=require('../lib/extract');
const {pages}=require('../lib/markdown');
const {openFolder,category,textVersion}=require('./folder');
const {publish,meta}=require('./library');
const TEXT=new Set(['.pdf','.docx','.pptx','.txt','.md','.csv']),PICTURE=/\.(?:jpe?g|png|webp|gif|heic)$/i,FREE_MB=500;
const sha=buffer=>crypto.createHash('sha256').update(buffer).digest('hex');
const prepare=(file,buffer)=>/\.md$/i.test(file)?pages(buffer.toString('utf8')):extract(file,buffer);
async function syncCourse({course,folder,call,dryRun=false,log=console.log}){
 const report={added:[],updated:[],moved:[],unchanged:0,removed:[],needsText:[],unsupported:[],failed:[],heldBack:[],textUsed:[]};
 const all=await folder.files(course),replaced=new Set(all.filter(f=>textVersion(f,all)));
 const files=all.filter(f=>!replaced.has(f));report.textUsed=[...replaced];
 const stored=new Map(((await call('bw_library')).find(c=>c.id===course.id)?.files||[]).map(f=>[f.id,f]));
 if(!files.length&&!stored.size){log(course.name+': empty so far, skipped.');return report;}
 if(!dryRun)await call('bw_put_course',{p_id:course.id,p_name:course.name});
 const paths=new Map([...stored.values()].map(f=>[f.relativePath,f])),kept=new Set(),here=new Set(files);
 for(const file of files){
  if(!TEXT.has(path.extname(file).toLowerCase())){(PICTURE.test(file)?report.needsText:report.unsupported).push(file);continue;}
  try{
   const buffer=await folder.read(course,file),id=sha(buffer);
   if(kept.has(id)){report.unchanged++;continue;} // the same file saved twice
   const base={id,name:file.split('/').pop(),relativePath:file,category:category(file)},same=stored.get(id);
   if(same){
    kept.add(id);
    if(same.relativePath===file&&same.sourceType===base.category){report.unchanged++;continue;}
    report.moved.push(file);if(!dryRun)await call('bw_rename_document',{p_course:course.id,p_doc:id,p_meta:meta(base)});continue;
   }
   const sections=await prepare(file,buffer),chunks=chunkSections(sections);
   if(chunks.reduce((n,c)=>n+c.text.length,0)<Math.max(40,20*sections.length)){report.needsText.push(file);continue;}
   if(!dryRun)await publish(call,course.id,{...base,size:buffer.length,sections:sections.length,emptySections:sections.filter(s=>clean(s.text).length<20).length,chunks});
   kept.add(id);(paths.has(file)?report.updated:report.added).push(file);
  }catch(e){report.failed.push(file+': '+(e.detail||e.message));}
 }
 // Files that could not be read are still in the folder, so their stored copy stays. Many files
 // vanishing at once usually means a moved folder, and must not empty the library.
 const gone=[...stored.values()].filter(f=>!kept.has(f.id)&&!here.has(f.relativePath)),missing=gone.filter(f=>!replaced.has(f.relativePath)),holding=missing.length>Math.max(3,stored.size*.2);
 if(holding)report.heldBack=missing.map(f=>f.relativePath);
 for(const f of gone){
  if(holding&&!replaced.has(f.relativePath))continue;
  try{if(!dryRun)await call('bw_remove_document',{p_course:course.id,p_doc:f.id});report.removed.push(f.relativePath);}
  catch(e){report.failed.push('Removing '+f.relativePath+': '+(e.detail||e.message));}
 }
 log(`${course.name}${dryRun?' (preview, nothing sent)':''}\n  Unchanged: ${report.unchanged}`);
 for(const [label,key] of [['Added','added'],['Updated','updated'],['Moved or renamed','moved'],['Removed','removed'],['Left out: a text version with the same name is used instead','textUsed'],['Left out: scan or photo with no readable text','needsText'],['Left out: unsupported type','unsupported'],['Failed','failed'],['NOT removed, because too many files disappeared at once. Check the folder','heldBack']])
  if(report[key].length)log(`  ${label}: ${report[key].length}\n    `+report[key].join('\n    '));
 return report;
}
async function main(){
 require('../lib/env')();
 const dryRun=process.argv.includes('--dry-run');
 const root=path.resolve(process.env.BW_UPLOAD_FOLDER||path.join(__dirname,'..','..','BrainWave Upload')),folder=openFolder(root);
 const courses=await folder.subjects().catch(()=>[]);if(!courses.length)throw Error('No subject folders found in '+root);
 // A preview works before Supabase is set up: it then treats the library as empty.
 const ready=process.env.SUPABASE_URL&&process.env.SUPABASE_SECRET_KEY;if(!ready&&!dryRun)throw Error('Add SUPABASE_URL and SUPABASE_SECRET_KEY to .env.local first.');
 const call=ready?require('../lib/supabase').createClient({timeout:60000}):async()=>[];
 // A half-converted subject would teach from gaps, so only subjects named in ready.json are sent.
 const finished=require('./ready.json');let bad=false;
 for(const course of courses){
  if(!finished.some(code=>course.folder.startsWith(code+' '))){console.log(course.name+': not marked as ready yet, so nothing is sent.'+(dryRun?' Preview of what is there:':''));if(!dryRun)continue;}
  try{const r=await syncCourse({course,folder,call,dryRun});if(r.failed.length||r.heldBack.length)bad=true;}
  catch(e){console.error(course.name+': '+(e.detail||e.message));bad=true;}
 }
 if(ready){const mb=Math.round(await call('bw_size')/1048576);console.log(`Supabase is using ${mb} MB of the free ${FREE_MB} MB.${mb>FREE_MB*.8?' Nearly full.':''}`);}
 if(bad)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e.detail||e.message);process.exitCode=1;});
module.exports={syncCourse};

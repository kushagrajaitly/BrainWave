'use strict';
// Reads the "BrainWave Upload" folder on this computer. Never changes it.
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
// Subjects that already had an identity in V0.75 keep it, so their exam marks still match.
const KNOWN={'ME F212':'1c594b80-6546-4a25-b6ef-72e736e255d2'};
const SKIP=/^(?:\.|~\$|readme\.md$|desktop\.ini$|thumbs\.db$)|about this version\.md$|\bindex\.md$/i;
const uuid=s=>crypto.createHash('sha256').update('brainwave-course:'+s).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/,'$1-$2-$3-$4-$5');
// The course code decides the subject, so the rest of the folder name can change safely.
function subject(folder){
 const code=folder.match(/^[A-Z]{2,5} [A-Z]\d{3}\b/)?.[0]||folder;
 return {id:KNOWN[code]||uuid(code),name:folder.replace(/\s+-\s+/,' · ').slice(0,100),folder};
}
// A scan and its converted text share a name. Only the text is used then, so nothing counts twice.
// Returns the text version's path, or null when this file has none.
function textVersion(file,files){
 if(!/\.(?:pdf|docx|pptx|jpe?g|png|webp)$/i.test(file))return null;
 const base=file.replace(/\.[^.\/]+$/,'').toLowerCase(),bases=[base,base.replace(/ - original$/,'')];
 return files.find(f=>/\.(?:md|txt)$/i.test(f)&&bases.includes(f.replace(/\.[^.\/]+$/,'').toLowerCase()))||null;
}
function category(file){
 const [top]=file.split('/'),name=file.split('/').pop();
 if(/handout/i.test(top))return 'handout';
 if(/past papers|previous year/i.test(top))return /student answers/i.test(name)?'other':/answer|solution/i.test(name)?'solution':'paper';
 if(/textbook/i.test(top))return /solutions? manual|answers to problems/i.test(file)?'solution':'textbook';
 if(/slides|lab|notes|tutorial/i.test(top))return 'lecture';
 if(/weightage/i.test(top))return 'weightage';
 return 'other';
}
async function walk(dir,prefix=''){
 const out=[];
 for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  if(SKIP.test(e.name))continue;
  if(e.isDirectory()){if(e.name.toLowerCase()!=='images')out.push(...await walk(path.join(dir,e.name),prefix+e.name+'/'));}
  else if(e.isFile())out.push(prefix+e.name);
 }
 return out;
}
function openFolder(root){
 const at=(course,file)=>path.join(root,course.folder,file);
 return {
  async subjects(){return (await fs.readdir(root,{withFileTypes:true})).filter(e=>e.isDirectory()&&!e.name.startsWith('.')).map(e=>subject(e.name)).sort((a,b)=>a.name.localeCompare(b.name));},
  files:course=>walk(path.join(root,course.folder)),
  read:(course,file)=>fs.readFile(at(course,file))
 };
}
module.exports={openFolder,subject,category,textVersion};

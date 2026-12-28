'use strict';
// Course picker. Files are uploaded from the owner's computer, so nothing here can add or remove them.
const coursesSelect=$('#course'),manage=$('#manage-resources'),panel=$('#resource-panel'),resourceStatus=$('#resource-status'),resourceList=$('#resource-list');
let courses=[];const resourceBusy=false;
const currentCourse=()=>courses.find(c=>c.id===coursesSelect.value);
function lockResources(busy){coursesSelect.disabled=busy;}
function renderResources(){
 const c=currentCourse(),count=c?`${c.files.length} file${c.files.length===1?'':'s'}`:'';resourceList.replaceChildren();
 $('#resource-button-label').textContent=c?c.name:'Choose a course';$('#resource-mini').textContent=c?`${c.name} · ${count}`:'';
 $('#resource-count').textContent=c?count+' ready to search':'Pick a course to study from its files.';
 for(const f of c?.files||[]){
  const row=document.createElement('div'),name=document.createElement('div'),title=document.createElement('strong'),info=document.createElement('small');
  row.className='resource-row';title.textContent=f.name;info.textContent=`${f.category} · ${f.chunkCount} excerpt${f.chunkCount===1?'':'s'}`;
  name.append(title,info);row.append(name);resourceList.append(row);
 }
}
async function openCourses(){
 try{
  const r=await request('/api/resources');if(r.status===401)return;
  const d=await r.json();if(!r.ok)throw Error(d.error);
  const wanted=localStorage.getItem('studychat-course')??'1c594b80-6546-4a25-b6ef-72e736e255d2';courses=d.courses;
  coursesSelect.replaceChildren(new Option('General chat (no course)',''),...courses.map(c=>new Option(c.name,c.id)));
  coursesSelect.value=courses.some(c=>c.id===wanted)?wanted:'';resourceStatus.textContent='';renderResources();
 }catch(e){resourceStatus.textContent=explain(e);}
}
manage.addEventListener('click',()=>{panel.hidden=!panel.hidden;manage.setAttribute('aria-expanded',String(!panel.hidden));});
coursesSelect.addEventListener('change',()=>{localStorage.setItem('studychat-course',coursesSelect.value);renderResources();resetChat();});
openCourses();

'use strict';
// One picture of a diagram, graph or question per message. It is shrunk here, sent with the
// question and never saved. Drawing it again also drops hidden details such as the location.
window.BWPhoto=(()=>{
 const box=document.querySelector('#photo'),preview=box.querySelector('img'),button=document.querySelector('#add-photo'),file=document.querySelector('#photo-file'),prompt=document.querySelector('#prompt'),note=document.querySelector('#feedback');
 const MAX_SIDE=1600;let picture=null,last=null,allowed=false;
 function show(url){picture=url;box.hidden=!url;prompt.required=!url;if(url)preview.src=url;else preview.removeAttribute('src');}
 async function add(source){
  if(!allowed||!source)return;note.textContent='';
  try{
   const image=await createImageBitmap(source),scale=Math.min(1,MAX_SIDE/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
   const pen=canvas.getContext('2d');pen.fillStyle='#fff';pen.fillRect(0,0,canvas.width,canvas.height);pen.drawImage(image,0,0,canvas.width,canvas.height);image.close();
   show(canvas.toDataURL('image/jpeg',.85));prompt.focus({preventScroll:true});
  }catch{note.textContent='That picture could not be opened. Try a JPG or PNG, or a screenshot.';}
 }
 button.onclick=()=>file.click();
 file.onchange=()=>{add(file.files[0]);file.value='';};
 document.querySelector('#photo-remove').onclick=()=>{show(null);prompt.focus({preventScroll:true});};
 prompt.addEventListener('paste',e=>{const item=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));if(item&&allowed){e.preventDefault();add(item);}});
 return {
  allow(on){allowed=!!on;button.hidden=!allowed;if(!allowed)show(null);},
  current:()=>picture,
  // "Continue" resends the picture of the answer that paused, because the AI keeps nothing.
  take(resuming){const sent=picture||(resuming?last:null);last=sent;show(null);return sent;},
  restore(url){if(url)show(url);},
  clear(){last=null;show(null);},
  thumbnail(url){const img=document.createElement('img');img.className='photo';img.alt='Picture you sent';img.src=url;return img;}
 };
})();

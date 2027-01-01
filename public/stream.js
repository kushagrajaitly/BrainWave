'use strict';
// Shows an answer block by block while it is still being written. A block is a heading with its
// paragraph, a list, a table, an equation or a visual, and it only appears once it is complete.
window.BWStream=(()=>{
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches,GAP=110;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const item=l=>/^\s*(?:[-+*]|\d+[.)])\s/.test(l);
 // How much of the text is made of finished blocks.
 function ready(text){
  let fence=false,display='',blank=false,list=false,cut=0,at=0;
  const lines=text.split('\n');
  lines.forEach((l,n)=>{
   const start=at,last=n===lines.length-1;at+=l.length+1;
   if(fence){if(!last&&/^\s*```\s*$/.test(l)){fence=false;cut=at;}return;}
   if(display){if(!last&&l.includes(display)){display='';cut=at;}return;}
   if(!l.trim()){if(!last)blank=true;return;}
   if(last&&l.trim().length<4)return;
   if(/^\s*```/.test(l)){cut=start;fence=!last;blank=list=false;return;}
   const open=l.match(/^\s*(\\\[|\$\$)(.*)$/);
   if(open){cut=start;const end=open[1]==='$$'?'$$':'\\]';if(!last&&open[2].includes(end))cut=at;else display=last?'':end;blank=list=false;return;}
   const inList=list&&(item(l)||/^\s{2,}\S/.test(l));
   if(blank&&!inList)cut=start;
   if(blank||!list)list=item(l)||inList;
   blank=false;
  });
  return Math.min(cut,text.length);
 }
 const settled=node=>![node,...node.querySelectorAll('[data-tex]')].some(n=>n.dataset?.tex&&!n.matches('.math-ready,.math-fallback'));
 // Fades blocks in one after another, each only when its equations are drawn.
 function queue(shown=()=>{}){
  const waiting=[];let running=false;
  async function pump(){
   running=true;
   while(waiting.length){
    const node=waiting.shift();
    for(let t=0;t<900&&!settled(node);t+=45)await sleep(45);
    node.style.opacity='';node.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
    shown(node);if(waiting.length)await sleep(GAP);
   }
   running=false;
  }
  return nodes=>{if(calm()){nodes.forEach(shown);return;}for(const n of nodes){n.style.opacity='0';waiting.push(n);}if(!running)pump();};
 }
 function lesson(target,{clean,onFirst=()=>{}}){
  let used=0,begun=false;
  // Keep the student's question near the top while the page grows, until they scroll themselves.
  let follow=true;const stop=()=>{follow=false;};
  // Added a moment later, so the Enter key that sent the question does not count.
  setTimeout(()=>{for(const e of ['wheel','touchmove','keydown'])addEventListener(e,stop,{once:true,passive:true});});
  const show=queue(()=>{if(!follow)return;const box=target.closest('.message'),top=box.getBoundingClientRect().top;if(top<100)follow=false;else scrollTo({top:scrollY+top-80,behavior:calm()?'auto':'smooth'});});
  function add(raw){
   const text=clean(raw);if(!text)return;
   if(!begun){begun=true;target.replaceChildren();onFirst();}
   const box=document.createElement('div');target.append(box);BWRender.render(box,text);
   const nodes=[...box.childNodes];box.replaceWith(...nodes);show(nodes.filter(n=>n.nodeType===1));
  }
  return {
   get begun(){return begun;},
   // Lessons on two or three modules become tabs, so they wait for the whole text.
   push(answer){if(/^## Module \d+/im.test(answer)&&!begun)return;const end=ready(answer);if(end>used&&answer.slice(used,end).trim()){const part=answer.slice(used,end);used=end;add(part);}},
   finish(answer){if(answer.slice(used).trim())add(answer.slice(used));used=answer.length;},
   show
  };
 }
 // Short answers fade in sentence by sentence.
 function sentences(target){
  if(calm())return;
  const parts=[];
  for(const p of target.children){
   if(!p.matches('p')){parts.push(p);continue;}
   const spans=[];let open=null;
   for(const node of [...p.childNodes])for(const bit of node.nodeType===3?node.textContent.split(/(?<=[.!?]\s)/):[node]){
    if(!open)spans.push(open=document.createElement('span'));
    open.append(bit);if(typeof bit==='string'&&/[.!?]\s$/.test(bit))open=null;
   }
   p.replaceChildren(...spans);parts.push(...spans);
  }
  queue()(parts);
 }
 return {lesson,sentences,ready,queue};
})();

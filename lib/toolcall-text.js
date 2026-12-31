'use strict';
// Some models write a calculator request into the answer as text, such as
// <tool_call>calculate<arg_key>steps</arg_key><arg_value>[…]</arg_value></tool_call>.
// This keeps it off the page and turns it back into a normal request.
const OPEN=/<\|?tool_calls?(?:_begin)?\|?>/i,CLOSE=/<\/tool_calls?>|<\|tool_calls?_end\|>/i;
function splitter(){
 let held='',inside=false;const requests=[];
 const partial=s=>{const i=s.lastIndexOf('<');return i>=0&&s.length-i<20&&/^<\|?[a-z_|]*$/i.test(s.slice(i))&&('<tool_calls_begin|>'.startsWith(s.slice(i).toLowerCase())||'<|tool_calls_begin|>'.startsWith(s.slice(i).toLowerCase()))?i:-1;};
 return {
  requests,
  // Returns the part of the text that is safe to show.
  push(text){
   held+=text;let show='';
   for(;;){
    const m=(inside?CLOSE:OPEN).exec(held);
    if(m){if(inside)requests.push(held.slice(0,m.index));else show+=held.slice(0,m.index);held=held.slice(m.index+m[0].length);inside=!inside;continue;}
    if(inside)return show;
    const i=partial(held),cut=i<0?held.length:i;show+=held.slice(0,cut);held=held.slice(cut);return show;
   }
  },
  end(){if(inside){requests.push(held);held='';inside=false;return '';}const rest=held;held='';return rest;}
 };
}
// The arguments as JSON text, or null when the request is broken.
function args(raw){
 const pairs=[...raw.matchAll(/<arg_key>([\s\S]*?)<\/arg_key>\s*<arg_value>([\s\S]*?)<\/arg_value>/g)];
 try{
  if(pairs.length)return JSON.stringify(Object.fromEntries(pairs.map(([,k,v])=>[k.trim(),JSON.parse(v)])));
  const a=raw.indexOf('{'),b=raw.lastIndexOf('}');if(a<0||b<a)return null;
  const o=JSON.parse(raw.slice(a,b+1)),inner=o.arguments??o.parameters??o;return typeof inner==='string'?inner:JSON.stringify(inner);
 }catch{return null;}
}
module.exports={splitter,args};

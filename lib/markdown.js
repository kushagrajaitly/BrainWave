'use strict';
// Splits a converted book or slide file into its original pages, so sources can name the page.
const PAGE=/^(?:\*\*)?\[Page (\d+)\](?:\*\*)?\s*$|^#{1,4}\s+Page (\d+)(?:\s*\/\s*\d+)?\s*$/;
const IMAGE=/!\[([^\]]*)\]\([^)]*\)/g;
// Pictures are not uploaded. Their written descriptions stay in the text for the AI.
function pages(text){
 const body=text.replace(/\r/g,'').replace(/^\uFEFF/,'').replace(/<a id="[^"]*"><\/a>/g,'').replace(/^\[Back to [^\]]*\]\([^)]*\)\s*$/gmi,'')
  .replace(IMAGE,'$1')
  .replace(/\[([^\]]+)\]\([^)\s]*\.md(?:#[^)]*)?\)/g,'$1');
 const lines=body.split('\n'),paged=lines.some(l=>PAGE.test(l)),out=[{label:'Start',text:''}];let fence=false;
 for(const line of lines){
  if(/^```/.test(line))fence=!fence;
  const m=paged?PAGE.exec(line):!fence&&/^#{1,3}\s+(.+?)\s*#*$/.exec(line);
  if(m){const label=paged?'Page '+(m[1]||m[2]):m[1].replace(/[*_$`]/g,'').slice(0,70);out.push({label,text:paged?'':line+'\n'});}
  else out.at(-1).text+=line+'\n';
 }
 return out.filter(s=>s.text.replace(/[-\s]/g,''));
}
module.exports={pages};

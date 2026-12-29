'use strict';
// Conservative estimate, not a model tokenizer. Actual limits remain authoritative.
function tokens(text){return Math.ceil(Buffer.byteLength(String(text),'utf8')/3)+Math.ceil((String(text).match(/[{}\\^|_=]/g)||[]).length/3);}
function cost(m){return tokens(m.content)+16;}
function total(messages){return 64+messages.reduce((n,m)=>n+cost(m),0);}
function clip(text,budget,tail=false){if(budget<=0)return '';if(tokens(text)<=budget)return text;const marker='\n[... text omitted to fit API budget ...]\n';let lo=0,hi=text.length;while(lo<hi){const mid=Math.ceil((lo+hi)/2);const part=tail?marker+text.slice(-mid):text.slice(0,mid)+marker;if(tokens(part)<=budget)lo=mid;else hi=mid-1;}return lo?(tail?marker+text.slice(-lo):text.slice(0,lo)+marker):'';}
function partial(text,budget){if(tokens(text)<=budget)return text;return clip(text,Math.floor(budget*.22))+'\n'+clip(text,Math.floor(budget*.76),true);}
function build({base,sourceIntro,pinned='',sources,history,answer='',limit=7400,scale=1,output=5500}){
 const last=history.at(-1);const continuation=!!answer;
 const resume={role:'user',content:'Continue the immediately preceding answer from its exact stopping point. Do not restart, summarize or repeat completed text. Finish the remaining parts of the original request; stop when the answer is complete.'};
 const system={role:'system',content:base+(sourceIntro?'\n\n'+sourceIntro:'')+pinned};
 const minimumOutput=1800;
 // Leave more room for generation than for context whenever possible.
 const bare=total([system,last,...(continuation?[resume]:[])]);
 if(bare>limit-minimumOutput-100){const e=new Error('This question is too large for the current API request budget. Split the question into smaller parts.');e.status=413;throw e;}
 const inputCap=Math.min(limit-minimumOutput,Math.max(tokens(pinned)+scale*(sources.length?(continuation?4000:3600):(continuation?3300:2700)), bare+(continuation?850:350)));
 let remaining=inputCap-bare;
 const older=[];let resumed=[];
 if(continuation){const room=Math.min(1250*scale,Math.max(100,Math.floor(remaining*.52)));resumed=[{role:'assistant',content:partial(answer,room)},resume];remaining-=cost(resumed[0]);}
 // Keep the latest full question intact; preserve a recent turn for follow-up intent.
 if(history.length>=3){const a=history.at(-2),u=history.at(-3);if(a.role==='assistant'&&u.role==='user'&&remaining>260){const room=Math.min(1050*scale,Math.floor(remaining*.45));const uc=clip(u.content,Math.min(350*scale,Math.floor(room*.33)));const ac=partial(a.content,Math.max(40,room-tokens(uc)-40));if(uc&&ac){older.unshift({role:'user',content:uc},{role:'assistant',content:ac});remaining-=total(older)-64;}}}
 const selected=[];
 // Allocate space across the highest-ranked source types rather than allowing one long
 // textbook excerpt to consume the entire course-context budget.
 const priority=sources.slice(0,5);
 for(let i=0;i<sources.length;i++){
  const s=sources[i],header=`\n\n[${s.id}] ${s.name} — ${s.location}${s.category?' ('+s.category+')':''}\n`;
  const share=i<priority.length?Math.floor((remaining-60)/Math.max(1,priority.length-i)):remaining-60;
  const cap=share-tokens(header)-8;if(cap<70){if(i<priority.length)continue;break;}
  const excerpt=clip(s.text,cap);if(!excerpt)continue;
  system.content+=header+excerpt;selected.push({...s,text:excerpt});remaining-=tokens(header+excerpt)+4;
 }
 if(sourceIntro&&!selected.length)system.content+='\nNo resource excerpts fit or matched this request. Do not make source-specific claims.';
 for(let i=history.length-2-older.length;i>=1;i-=2){const a=history[i],u=history[i-1];if(a.role!=='assistant'||u.role!=='user'||cost(a)+cost(u)>remaining-100)break;older.unshift(u,a);remaining-=cost(a)+cost(u);}
 const messages=[system,...older,last,...resumed];const estimatedInput=total(messages);const maxCompletion=Math.min(output,limit-estimatedInput);if(maxCompletion<minimumOutput){const e=new Error('Not enough API budget to generate a useful answer. Shorten the question.');e.status=413;throw e;}
 return {messages,selected,estimatedInput,maxCompletion};
}
module.exports={build,tokens,total};

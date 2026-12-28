'use strict';
// Which AI writes the answers, and the order to try them in. Both services accept the same
// chat format, so switching between them only changes the address, the key and a few limits.
const PROVIDERS={
 gemini:{name:'Gemini',env:'GEMINI_API_KEY',url:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  limit:30000,scale:3,output:16000,short:2500}, // Output includes the model's hidden thinking.
 groq:{name:'Groq',env:'GROQ_API_KEY',url:'https://api.groq.com/openai/v1/chat/completions',
  limit:7400,scale:1,output:5500,short:650}
};
const MODELS=[
 {id:'gemini-3.8-flash',label:'Gemini Flash',provider:'gemini',vision:true},
 {id:'gemini-3.5-flash-lite',label:'Gemini Flash-Lite',provider:'gemini',vision:true},
 {id:'openai/gpt-oss-120b',label:'GPT-OSS 120B',provider:'groq',vision:false},
 {id:'openai/gpt-oss-20b',label:'GPT-OSS 20B',provider:'groq',vision:false}
].map(m=>({...m,service:PROVIDERS[m.provider]}));
const keysFromEnv=()=>Object.fromEntries(Object.entries(PROVIDERS).map(([id,p])=>[id,(process.env[p.env]||'').trim()]));
// The chosen model first, then the others in the order above. Models without a key are left out.
function chain(id,keys,{fallback=false,vision=false}={}){
 const first=MODELS.find(m=>m.id===id),all=fallback?[first,...MODELS.filter(m=>m!==first)]:[first];
 return all.filter(m=>keys[m.provider]&&(!vision||m.vision));
}
// Gemini signs its tool calls and refuses them back unsigned. Groq refuses the extra field.
const UNSIGNED={google:{thought_signature:'skip_thought_signature_validator'}};
function adapt(messages,model){
 return messages.map(m=>!m.tool_calls?m:{...m,tool_calls:m.tool_calls.map(({extra_content,...call},i)=>
  model.provider!=='gemini'?call:extra_content?{...call,extra_content}:i?call:{...call,extra_content:UNSIGNED})});
}
function ask(fetcher,keys,model,{messages,signal,...options}){
 return fetcher(model.service.url,{method:'POST',signal,headers:{Authorization:`Bearer ${keys[model.provider]}`,'Content-Type':'application/json'},
  body:JSON.stringify({model:model.id,messages:adapt(messages,model),...options})});
}
module.exports={PROVIDERS,MODELS,keysFromEnv,chain,ask};

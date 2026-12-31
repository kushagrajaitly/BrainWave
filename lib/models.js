'use strict';
// Which AI writes the answers, and the order to try them in. Both services accept the same
// chat format, so switching between them only changes the address, the key and a few limits.
const PROVIDERS={
 // Free models only. The price ceiling of 0 makes OpenRouter refuse anything that would cost money.
 openrouter:{name:'OpenRouter',env:'OPENROUTER_API_KEY',url:'https://openrouter.ai/api/v1/chat/completions',wide:true,
  limit:30000,scale:3,output:16000,short:2500, // Output includes the model's hidden thinking.
  options:({reasoning_effort,max_completion_tokens,...rest})=>({...rest,max_tokens:max_completion_tokens,reasoning:{effort:reasoning_effort},provider:{max_price:{prompt:0,completion:0}}})},
 groq:{name:'Groq',env:'GROQ_API_KEY',url:'https://api.groq.com/openai/v1/chat/completions',wide:false,
  limit:7400,scale:1,output:5500,short:650}
};
const MODELS=[
 {id:'z-ai/glm-5.3:free',label:'GLM 5.3',provider:'openrouter',vision:false},
 {id:'particle-ai/particle-1:free',label:'Particle-1',provider:'openrouter',vision:true},
 {id:'nvidia/nemotron-3.5-super-vl:free',label:'Nemotron Super VL',provider:'openrouter',vision:true},
 {id:'openai/gpt-oss-120b',label:'GPT-OSS 120B',provider:'groq',vision:false},
 {id:'openai/gpt-oss-20b',label:'GPT-OSS 20B',provider:'groq',vision:false}
].map(m=>({...m,service:PROVIDERS[m.provider]}));
const keysFromEnv=()=>Object.fromEntries(Object.entries(PROVIDERS).map(([id,p])=>[id,(process.env[p.env]||'').trim()]));
// The chosen model first, then the others in the order above. Models without a key are left out.
function chain(id,keys,{fallback=false,vision=false}={}){
 const first=MODELS.find(m=>m.id===id),all=fallback?[first,...MODELS.filter(m=>m!==first)]:[first];
 return all.filter(m=>keys[m.provider]&&(!vision||m.vision));
}
function ask(fetcher,keys,model,{messages,signal,...options}){
 const {url,options:shape=o=>o}=model.service;
 return fetcher(url,{method:'POST',signal,headers:{Authorization:`Bearer ${keys[model.provider]}`,'Content-Type':'application/json'},
  body:JSON.stringify({model:model.id,messages,...shape(options)})});
}
module.exports={PROVIDERS,MODELS,keysFromEnv,chain,ask};

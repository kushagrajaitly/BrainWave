'use strict';
// Calls the functions in supabase/schema.sql. The secret key stays on the server.
function createClient({url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,fetcher=globalThis.fetch,timeout=20000}={}){
 if(!url||!key)throw Error('SUPABASE_URL and SUPABASE_SECRET_KEY are needed.');
 const base=url.trim().replace(/\/+$/,'')+'/rest/v1/rpc/';key=key.trim();
 // Older service_role keys are JWTs and need both headers; sb_secret_ keys go in apikey only.
 const headers={apikey:key,'Content-Type':'application/json',...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})};
 return async function call(name,args={}){
  let r;
  try{r=await fetcher(base+name,{method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(timeout)});}
  catch(e){const error=new Error('The course library did not respond. Try again in a minute.');error.status=503;error.cause=e;throw error;}
  if(!r.ok){
   const error=new Error('The course library is unavailable right now. Try again in a minute.');error.status=503;
   error.detail=`${name}: HTTP ${r.status} ${(await r.text().catch(()=>'')).slice(0,300)}`;throw error;
  }
  const text=await r.text();return text?JSON.parse(text):null;
 };
}
module.exports={createClient};

'use strict';
// One shared invite password. A correct entry sets a signed cookie for 30 days.
// Changing BW_INVITE signs everyone out.
const crypto=require('node:crypto');
const NAME='bw_invite',DAYS=30;
const digest=s=>crypto.createHash('sha256').update(String(s)).digest();
const sign=(secret,expires)=>crypto.createHmac('sha256',digest('brainwave:'+secret)).update(String(expires)).digest('hex');
const same=(a,b)=>crypto.timingSafeEqual(digest(a),digest(b));
function createAccess({secret=()=>process.env.BW_INVITE||'',hosted=()=>!!process.env.VERCEL,now=Date.now}={}){
 const misses=[];
 return {
  // A hosted site without a password stays shut, so a missed setting never exposes the Groq quota.
  state(req){
   const key=secret();if(!key)return hosted()?'unset':'open';
   const cookie=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(NAME+'='));
   const [expires,signature]=(cookie?.slice(NAME.length+1)||'').split('.');
   return signature&&Number(expires)>now()&&same(signature,sign(key,expires))?'open':'locked';
  },
  // Slows guessing within one server instance. The password itself must still be long.
  throttled(){while(misses.length&&misses[0]<now()-60000)misses.shift();return misses.length>=10;},
  enter(password){
   const key=secret();if(!key||typeof password!=='string'||!same(password.trim(),key)){misses.push(now());return null;}
   const expires=now()+DAYS*86400000;
   return `${NAME}=${expires}.${sign(key,expires)}; Path=/; Max-Age=${DAYS*86400}; HttpOnly; SameSite=Lax${hosted()?'; Secure':''}`;
  }
 };
}
module.exports={createAccess};

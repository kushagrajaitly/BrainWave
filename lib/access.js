'use strict';
// Optional shared invite password. Without BW_INVITE the site is open to anyone with the link.
// With it, a correct entry sets a signed cookie for 30 days.
// Changing BW_INVITE signs everyone out.
const crypto=require('node:crypto');
const NAME='bw_invite',DAYS=30;
const digest=s=>crypto.createHash('sha256').update(String(s)).digest();
const sign=(secret,expires)=>crypto.createHmac('sha256',digest('brainwave:'+secret)).update(String(expires)).digest('hex');
const same=(a,b)=>crypto.timingSafeEqual(digest(a),digest(b));
function createAccess({secret=()=>process.env.BW_INVITE||'',hosted=()=>!!process.env.VERCEL,now=Date.now,name=NAME,days=DAYS}={}){
 const misses=[];
 return {
  state(req){
   const key=secret();if(!key)return 'open';
   const cookie=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='));
   const [expires,signature]=(cookie?.slice(name.length+1)||'').split('.');
   return signature&&Number(expires)>now()&&same(signature,sign(key,expires))?'open':'locked';
  },
  // Slows guessing within one server instance. The password itself must still be long.
  throttled(){while(misses.length&&misses[0]<now()-60000)misses.shift();return misses.length>=10;},
  enter(password){
   const key=secret();if(!key||typeof password!=='string'||!same(password.trim(),key)){misses.push(now());return null;}
   const expires=now()+days*86400000;
   return `${name}=${expires}.${sign(key,expires)}; Path=/; Max-Age=${days*86400}; HttpOnly; SameSite=Lax${hosted()?'; Secure':''}`;
  }
 };
}
module.exports={createAccess};

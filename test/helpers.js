'use strict';
const http=require('node:http');
const fs=require('node:fs');
const {createHandler}=require('../lib/server');
const {createClient}=require('../lib/supabase');
const createServer=options=>http.createServer(createHandler(options));
async function using(server,fn){await new Promise(r=>server.listen(0,'127.0.0.1',r));try{return await fn('http://127.0.0.1:'+server.address().port);}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}}
// A real Postgres in memory running schema.sql, reached through the same client the site uses.
async function database(){
 const {PGlite}=await import('@electric-sql/pglite');const db=new PGlite();
 await db.exec('create role anon;create role authenticated;create role service_role bypassrls;');
 const schema=fs.readFileSync(__dirname+'/../supabase/schema.sql','utf8');await db.exec(schema);await db.exec(schema);
 const calls=[];
 const fetcher=async(url,o)=>{
  const name=url.split('/rpc/')[1],args=JSON.parse(o.body),keys=Object.keys(args);calls.push(name);
  const types=Object.fromEntries((await db.query("select unnest(proargnames) n, unnest(proargtypes::oid[])::regtype::text t from pg_proc where proname=$1",[name])).rows.map(r=>[r.n,r.t]));
  try{
   await db.exec('set role service_role');
   const r=await db.query(`select public.${name}(${keys.map((k,i)=>`${k} => $${i+1}::${types[k]}`).join(",")}) as v`,keys.map(k=>types[k]==='jsonb'?JSON.stringify(args[k]):args[k]));
   return Response.json(r.rows[0]?.v||null);
  }catch(e){return Response.json({message:e.message},{status:400});}finally{await db.exec('reset role');}
 };
 return {db,calls,call:createClient({url:'https://test.supabase.co/',key:'sb_secret_test',fetcher}),close:()=>db.close()};
}
module.exports={createServer,using,database};

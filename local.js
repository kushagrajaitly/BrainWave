'use strict';
// Runs the web version on this computer: npm start, then open http://127.0.0.1:3000
// Uses Supabase when it is set up in .env.local, otherwise the V0.75 course files (read only).
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const PUBLIC=path.join(__dirname,'public');
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const {headers}=require('./vercel.json');
function createLocalServer(handler){
 return http.createServer((req,res)=>{
  for(const {key,value} of headers[0].headers)res.setHeader(key,value);
  const route=req.url.split('?')[0];
  if(route.startsWith('/api/')||route.startsWith('/admin/'))return handler(req,res);
  let file;try{file=path.join(PUBLIC,decodeURIComponent(route==='/'?'/index.html':route));}catch{file='';}
  if(req.method!=='GET'||!file.startsWith(PUBLIC+path.sep)||!TYPES[path.extname(file)]||!fs.existsSync(file)){res.writeHead(404);return res.end('Not found');}
  res.writeHead(200,{'Content-Type':TYPES[path.extname(file)],'Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
 });
}
if(require.main===module){
 require('./lib/env')();
 const {createHandler}=require('./lib/server'),port=Number(process.env.PORT)||3000;
 let store,from;
 if(process.env.SUPABASE_URL&&process.env.SUPABASE_SECRET_KEY){store=require('./lib/store-supabase').createSupabaseStore(require('./lib/supabase').createClient());from='Supabase';}
 else{const folder=path.resolve(process.env.BW_LOCAL_COURSES||path.join(__dirname,'..','BrainWave-V0.75'));store=require('./lib/store-local').createLocalStore(folder);from=folder+' (read only)';}
 const server=createLocalServer(createHandler({store}));
 server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Port ${port} is already in use. Close the other BrainWave window and try again.`:e.message);process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log(`BrainWave web version: http://127.0.0.1:${port}\nCourses from: ${from}\nInvite password: ${process.env.BW_INVITE?'on':'off'}\nPress Ctrl+C to stop.`));
}
module.exports={createLocalServer};

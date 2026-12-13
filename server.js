'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const ROOT = __dirname;
const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const PORT = 3000;
function loadKey() {
  if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY.trim();
  try {
    const line = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').split(/\r?\n/).find(s => /^\s*GROQ_API_KEY\s*=/.test(s));
    return line ? line.slice(line.indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/, '$2') : '';
  } catch { return ''; }
}
function json(res, status, value) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
function createServer({fetcher = globalThis.fetch, getKey = loadKey} = {}) {
  return http.createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.headers.host || '')) return json(res,403,{error:'Local host required.'});
    const route = req.url?.split('?')[0];
    const allowed = ['/','/index.html','/style.css','/app.js'];
    if (req.method === 'GET' && allowed.includes(route)) {
      const file = route === '/' ? '/index.html' : route;
      const type = {'.html':'text/html','.css':'text/css','.js':'text/javascript'}[path.extname(file)];
      res.writeHead(200, {'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});
      return res.end(fs.readFileSync(path.join(ROOT,'public',file)));
    }
    if (req.method === 'GET' && route === '/api/status') return json(res,200,{configured:!!getKey(),models:MODELS});
    if (req.method !== 'POST' || route !== '/api/chat') return json(res,404,{error:'Not found.'});
    const origin = req.headers.origin;
    if (origin && origin !== `http://${req.headers.host}`) return json(res,403,{error:'Invalid request origin.'});
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return json(res,415,{error:'JSON required.'});
    const key = getKey();
    if (!key) return json(res,400,{error:'Add GROQ_API_KEY to .env.local, then try again.'});
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 180000);
    res.on('close',()=> {if(!res.writableEnded) controller.abort();});
    try {
      const chunks = []; let bytes = 0;
      for await (const chunk of req) { bytes += chunk.length; if(bytes > 524288) return json(res,413,{error:'Conversation too long. Start a new chat.'}); chunks.push(chunk); }
      const body = Buffer.concat(chunks).toString('utf8');
      let data;
      try {data = JSON.parse(body);} catch {return json(res,400,{error:'Invalid JSON.'});}
      if (!MODELS.includes(data?.model) || !Array.isArray(data.messages) || !data.messages.length || data.messages.length > 100 || data.messages.at(-1)?.role !== 'user' || data.messages.some(m=>!m || !['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>60000)) return json(res,400,{error:'Invalid messages or model. Start a new chat if necessary.'});
      const instructions = fs.readFileSync(path.join(ROOT,'teaching-prompt.txt'),'utf8').trim();
      const upstream = await fetcher('https://api.groq.com/openai/v1/chat/completions',{
        method:'POST',signal:controller.signal,headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
        body:JSON.stringify({model:data.model,messages:[{role:'system',content:instructions},...data.messages.map(({role,content})=>({role,content}))],stream:true,max_completion_tokens:4096,reasoning_effort:'medium'})
      });
      if (!upstream.ok) {
        const messages={401:'Groq rejected the API key. Check .env.local.',403:'Groq denied access. Check your project permissions.',429:'Groq free-tier or rate limit reached. Try later, shorten your prompt, or switch models.',400:'Groq rejected this request. Try a shorter conversation or another model.',404:'This model is not available for your Groq project.'};
        await upstream.body?.cancel().catch(()=>{});
        return json(res,upstream.status,{error:messages[upstream.status] || `Groq returned HTTP ${upstream.status}. Try again.`});
      }
      if (!upstream.body) return json(res,502,{error:'Groq returned no response stream.'});
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'});
      res.flushHeaders();
      const send = async obj => { if (!res.destroyed && !res.write(JSON.stringify(obj)+'\n')) await once(res,'drain',{signal:controller.signal}); };
      const decoder = new TextDecoder(); let pending=''; let done=false; let reason=null;
      async function line(raw) {
        if(!raw.startsWith('data:')) return;
        const text=raw.slice(5).trim();
        if(text==='[DONE]'){done=true;return;}
        if(!text)return;
        const event=JSON.parse(text);
        if(event.error)throw new Error('Upstream stream error');
        const choice=event.choices?.[0];
        if(choice?.finish_reason)reason=choice.finish_reason;
        if(typeof choice?.delta?.content==='string' && choice.delta.content) await send({type:'text',text:choice.delta.content});
      }
      for await(const chunk of upstream.body){pending+=decoder.decode(chunk,{stream:true});let i;while((i=pending.indexOf('\n'))!==-1){await line(pending.slice(0,i).trimEnd());pending=pending.slice(i+1);}}
      pending+=decoder.decode(); if(pending.trim())await line(pending.trimEnd());
      if(!done && !reason)throw new Error('Incomplete stream');
      await send({type:'done',reason});res.end();
    } catch(err) {
      if(res.destroyed)return;
      const message=controller.signal.aborted?'Request timed out or was stopped.':'Could not complete the AI response. Check your internet connection and try again.';
      if(!res.headersSent)json(res,502,{error:message});else res.end(JSON.stringify({type:'error',error:message})+'\n');
    } finally {clearTimeout(timeout);}
  });
}
if(require.main===module){
  const server=createServer();
  server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port 3000 is already in use. Close the other server and try again.':e.message);process.exitCode=1;});
  server.listen(PORT,'127.0.0.1',()=>console.log(`Study Chat is running: http://127.0.0.1:${PORT}\nLeave this window open. Press Ctrl+C to stop.`));
}
module.exports={createServer};

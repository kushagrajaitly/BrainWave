'use strict';
// Text extraction and chunking, unchanged from V0.75 so excerpts and page labels stay the same.
const path=require('node:path');
function fail(message,status=400){const e=new Error(message);e.status=status;throw e;}
function clean(s){return String(s||'').replace(/\u0000/g,'').replace(/\r/g,'').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();}
function xmlText(s){return s.replace(/&#(x[0-9a-f]+|\d+);|&(amp|lt|gt|quot|apos);/gi,(m,n,k)=>{if(n){const v=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return v<=0x10ffff?String.fromCodePoint(v):m;}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[k.toLowerCase()];});}
function extractXml(s,prefix){const paras=s.match(new RegExp(`<${prefix}:p(?:\\s[^>]*)?>[\\s\\S]*?<\\/${prefix}:p>`,'g'))||[];return paras.map(p=>[...p.matchAll(new RegExp(`<${prefix}:t(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${prefix}:t>`,'g'))].map(m=>xmlText(m[1])).join('')).join('\n');}
async function extract(name,buffer){
 const ext=path.extname(name).toLowerCase();
 if(['.txt','.md','.csv'].includes(ext))return [{label:'Text',text:buffer.toString('utf8')}];
 if(ext==='.pdf'){
  if(!buffer.subarray(0,1024).includes(Buffer.from('%PDF-')))fail('Not a valid PDF file.');
  const {PDFParse}=require('pdf-parse');
  const parser=new PDFParse({data:new Uint8Array(buffer)});
  try{const result=await parser.getText();return result.pages.map((p,i)=>({label:`Page ${p.num||i+1}`,text:p.text}));}finally{await parser.destroy();}
 }
 if(ext==='.docx'||ext==='.pptx'){
  const JSZip=require('./vendor/jszip.js');const zip=await JSZip.loadAsync(buffer);
  if(ext==='.docx'){const item=zip.file('word/document.xml');if(!item)fail('Invalid DOCX document.');return [{label:'Document',text:extractXml(await item.async('string'),'w')}];}
  const slides=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>Number(a.match(/(\d+)\.xml$/)[1])-Number(b.match(/(\d+)\.xml$/)[1]));
  if(!slides.length)fail('No slides found.');
  const sections=[];for(const slide of slides){sections.push({label:`Slide ${slide.match(/(\d+)\.xml$/)[1]}`,text:extractXml(await zip.file(slide).async('string'),'a')});}return sections;
 }
 fail('Supported files: PDF, DOCX, PPTX, TXT, MD and CSV.');
}
function chunkSections(sections){const chunks=[];for(const section of sections){const text=clean(section.text);if(!text)continue;let start=0;while(start<text.length){let end=Math.min(text.length,start+1400);if(end<text.length){const cut=Math.max(text.lastIndexOf('\n',end),text.lastIndexOf(' ',end));if(cut>start+900)end=cut;}const part=text.slice(start,end).trim();if(part)chunks.push({label:section.label,text:part});if(end===text.length)break;start=Math.max(start+1,end-180);}}return chunks;}
module.exports={chunkSections,extract,extractXml,clean};

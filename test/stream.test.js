'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const box={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/stream.js'),'utf8'),box);const {ready}=box.window.BWStream;
const TEXT='## Setup\nWater flows.\n\nNext: \\(a\\).\n\n\\[\nF = ma\n\nx\n\\]\n\n1. One\n\n2. Two\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```brainwave\n{"type":"plate",\n\n"a":1}\n```\n\nThe end.';
test('a block shows only once it is complete, and never goes back',()=>{
 let before=0;for(let n=1;n<=TEXT.length;n++){const cut=ready(TEXT.slice(0,n)),part=TEXT.slice(0,cut);assert.ok(cut>=before);before=cut;
  assert.equal((part.match(/```/g)||[]).length%2,0);assert.equal((part.match(/\\\[/g)||[]).length,(part.match(/\\\]/g)||[]).length);
  if(part.includes('1. One'))assert.ok(part.includes('2. Two'));if(part.includes('| A'))assert.ok(part.includes('| 1 | 2 |'));}
 assert.ok(before>=TEXT.indexOf('The end'));
});

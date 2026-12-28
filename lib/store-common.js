'use strict';
const idOk=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
function fail(message,status=400){const e=new Error(message);e.status=status;throw e;}
const summary=({chunks,sourceType,...rest})=>({...rest,category:sourceType,chunkCount:rest.chunkCount??chunks.length});
module.exports={idOk,fail,summary};

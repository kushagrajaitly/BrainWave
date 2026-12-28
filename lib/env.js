'use strict';
// Loads .env.local on your computer. Hosted runs use their own settings and have no such file.
const path=require('node:path');
module.exports=()=>{try{process.loadEnvFile(path.join(__dirname,'..','.env.local'));}catch(e){if(e.code!=='ENOENT')throw e;}};

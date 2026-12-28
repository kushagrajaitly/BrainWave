'use strict';
const {createHandler}=require('../lib/server');
const {createClient}=require('../lib/supabase');
const {createSupabaseStore}=require('../lib/store-supabase');
const connected=process.env.SUPABASE_URL&&process.env.SUPABASE_SECRET_KEY;
module.exports=createHandler({store:connected?createSupabaseStore(createClient()):undefined});

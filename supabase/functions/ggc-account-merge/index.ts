import {createClient} from 'npm:@supabase/supabase-js@2.105.0';
import {accountMergeHandler} from './handler.js';
const url=Deno.env.get('SUPABASE_URL')||'',key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
Deno.serve(accountMergeHandler(createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})));

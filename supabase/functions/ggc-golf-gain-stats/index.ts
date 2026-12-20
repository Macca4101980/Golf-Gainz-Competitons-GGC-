import {createClient} from 'npm:@supabase/supabase-js@2.105.0';
import {partnerVerifier} from './auth.js';
import {statsRepository} from './repository.js';
import {statsHandler} from './handler.js';

const enabled=Deno.env.get('GGC_GOLF_GAIN_EXPORT_ENABLED')==='true';
let verify;
if(enabled){
 try{verify=partnerVerifier({issuer:Deno.env.get('GOLF_GAIN_JWT_ISSUER'),
  audience:Deno.env.get('GOLF_GAIN_JWT_AUDIENCE'),jwksUrl:Deno.env.get('GOLF_GAIN_JWKS_URL')});}
 catch{console.error('Golf Gain export identity configuration is incomplete');}
}
const client=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',
 {auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(statsHandler({verify,enabled,repository:statsRepository(client)}));

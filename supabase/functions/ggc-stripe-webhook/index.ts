import {billingConfig} from './config.js';
import {createClient} from 'npm:@supabase/supabase-js@2.105.0';
import Stripe from 'npm:stripe@23.3.0';
import {stripeWebhookHandler} from './handler.js';
const client=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false}});
const key=Deno.env.get('GGC_STRIPE_KEY')||'';
const config=billingConfig(name=>Deno.env.get(name));
if(config.appUrl==='https://ggc-isolated-test.vercel.app'&&key&&!key.startsWith('rk_test_')&&!key.startsWith('sk_test_'))throw Error('A sandbox Stripe key is required on the isolated test project.');
Deno.serve(key?stripeWebhookHandler(client,new Stripe(key,{apiVersion:'2026-11-18.endive'}),config):()=>new Response('Billing is not configured',{status:503}));

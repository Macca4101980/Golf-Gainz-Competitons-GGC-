import {createClient} from 'npm:@supabase/supabase-js@2.105.0';
import Stripe from 'npm:stripe@23.3.0';
import {membershipHandler} from './handler.js';
import {createBilling} from './billing.js';
const client=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false}});
const key=Deno.env.get('GGC_STRIPE_KEY')||'';
const config={appUrl:Deno.env.get('GGC_APP_URL')||'',livemode:Deno.env.get('GGC_STRIPE_LIVE')==='true',prices:JSON.parse(Deno.env.get('GGC_STRIPE_PRICES')||'{}')};
Deno.serve(membershipHandler(client,{billing:key&&config.appUrl?createBilling(client,new Stripe(key,{apiVersion:'2026-11-18.endive'}),config):null}));

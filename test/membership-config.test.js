import test from 'node:test';
import assert from 'node:assert/strict';
import {billingConfig,SANDBOX_PROJECT,SANDBOX_PRICES} from '../supabase/functions/ggc-membership/config.js';
const env=values=>name=>values[name];
test('isolated test resolves its sandbox catalog without exposing credentials',()=>{
 const value=billingConfig(env({SUPABASE_URL:SANDBOX_PROJECT,GGC_STRIPE_KEY:'sensitive-fixture'}));
 assert.equal(value.appUrl,'https://ggc-isolated-test.vercel.app');assert.equal(value.livemode,false);
 assert.deepEqual(value.prices,SANDBOX_PRICES);assert.equal(Object.hasOwn(value,'key'),false);
});
test('sandbox defaults cannot bleed into another project',()=>{
 const value=billingConfig(env({SUPABASE_URL:'https://production.example'}));assert.equal(value.appUrl,'');assert.deepEqual(value.prices,{});
});
test('isolated billing rejects live mode, foreign prices and another return URL',()=>{
 for(const extra of [{GGC_STRIPE_LIVE:'true'},{GGC_APP_URL:'https://golfgainzcomps.co.uk'},{GGC_STRIPE_PRICES:'{"2_manual":"foreign_price"}'}])assert.throws(()=>billingConfig(env({SUPABASE_URL:SANDBOX_PROJECT,...extra})));
});
test('production configuration remains explicit',()=>{
 const value=billingConfig(env({SUPABASE_URL:'https://production.example',GGC_STRIPE_LIVE:'true',GGC_APP_URL:'https://golfgainzcomps.co.uk',GGC_STRIPE_PRICES:'{"2_manual":"live_price"}'}));assert.equal(value.livemode,true);assert.equal(value.prices['2_manual'],'live_price');
});

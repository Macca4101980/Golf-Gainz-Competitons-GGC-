// Public configuration only. Credentials must remain in Supabase secrets.
export const SANDBOX_PROJECT='https://omgnfrybqiqgxnpwgfol.supabase.co';
export const SANDBOX_PRICES=Object.freeze({
 '2_manual':'price_1UmgobFa8w7Z1VNAkJjDRMP9',
 '2_automatic':'price_1UmgokFa8w7Z1VNAz18NO4cG',
 '3_manual':'price_1UmgocFa8w7Z1VNAsRmfFLha',
 '3_automatic':'price_1UmgolFa8w7Z1VNAcdAse07O'
});
export function billingConfig(env){
 const isolated=env('SUPABASE_URL')===SANDBOX_PROJECT;
 const livemode=env('GGC_STRIPE_LIVE')==='true';
 if(isolated&&livemode)throw Error('Live Stripe billing cannot run on the isolated test project.');
 const raw=env('GGC_STRIPE_PRICES');
 const prices=raw?JSON.parse(raw):isolated?{...SANDBOX_PRICES}:{};
 const appUrl=env('GGC_APP_URL')||(isolated?'https://ggc-isolated-test.vercel.app':'');
 if(isolated&&(appUrl!=='https://ggc-isolated-test.vercel.app'||Object.entries(prices).some(([k,v])=>SANDBOX_PRICES[k]!==v)))throw Error('Isolated billing must use the approved sandbox catalog and return URL.');
 return {appUrl,livemode,prices,secret:env('GGC_STRIPE_WEBHOOK_SECRET')||''};
}

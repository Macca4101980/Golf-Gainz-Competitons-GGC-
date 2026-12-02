const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
export function accountMergeHandler(admin){return async request=>{
 if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 try{
  const sourceToken=(request.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!sourceToken)return json({error:'Sign in before combining accounts.'},401);
  const {data:source,error:sourceError}=await admin.auth.getUser(sourceToken);
  if(sourceError||!source?.user?.email_confirmed_at)return json({error:'Your current account must have a verified email.'},401);
  const body=await request.json();
  if(typeof body.targetAccessToken!=='string'||body.targetAccessToken.length>12000)return json({error:'Verify the destination email first.'},400);
  const {data:target,error:targetError}=await admin.auth.getUser(body.targetAccessToken);
  if(targetError||!target?.user?.email_confirmed_at)return json({error:'The destination email verification was not accepted.'},401);
  const targetEmail=String(target.user.email||'').trim().toLowerCase();
  if(!targetEmail||targetEmail!==String(body.email||'').trim().toLowerCase())return json({error:'The verified account does not match this email.'},400);
  if(source.user.id===target.user.id)return json({error:'These are already the same account.'},400);
  const signedInAt=Date.parse(target.user.last_sign_in_at||'');
  if(!Number.isFinite(signedInAt)||Date.now()-signedInAt>10*60*1000)return json({error:'Request a fresh email code before combining accounts.'},401);
  const {data,error}=await admin.rpc('ggc_merge_verified_accounts',{p_source_uid:source.user.id,p_target_uid:target.user.id,p_verified_email:targetEmail});
  if(error)return json({error:'The accounts could not be combined. Both accounts and their cards have been retained.'},409);
  let retired=false;
  if(data?.complete){
   // Database retirement already blocks old-token record writes. Disable the
   // old login and revoke refresh sessions; its historical audit ID is retained.
   try{const ban=await admin.auth.admin.updateUserById(source.user.id,{ban_duration:'876000h'});
    const logout=await admin.auth.admin.signOut(sourceToken,'global');
    retired=!ban.error&&!logout.error;}catch{retired=false}
  }
  return json({...data,targetEmail,oldLoginDisabled:retired});
 }catch{return json({error:'The request could not be completed. Please try again.'},400)}
};}

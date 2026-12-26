const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{...headers,...extra}});
const error=(code,status)=>json({api_version:'1',error:{code}},status);
function parameters(url){
 const allowed=new Set(['competition_id','round_key','limit','offset']);
 for(const name of url.searchParams.keys())if(!allowed.has(name)||url.searchParams.getAll(name).length!==1)throw Error('invalid_query');
 const competitionId=url.searchParams.get('competition_id'),roundKey=url.searchParams.get('round_key');
 if(competitionId!==null||roundKey!==null){
  if(!competitionId||!roundKey||competitionId.length>256||roundKey.length>256
   ||/[\x00-\x1f]/.test(competitionId+roundKey)||url.searchParams.has('offset')||url.searchParams.has('limit'))throw Error('invalid_query');
  return {competitionId,roundKey};
 }
 const limit=url.searchParams.get('limit')??'25',offset=url.searchParams.get('offset')??'0';
 if(!/^\d+$/.test(limit)||!/^\d+$/.test(offset)||+limit<1||+limit>100||+offset>100000)throw Error('invalid_query');
 return {limit:+limit,offset:+offset};
}
const sameLink=(a,b)=>b&&a.user_id===b.user_id&&a.provider_user_id===b.provider_user_id
 &&a.consented_at===b.consented_at&&a.linked_at===b.linked_at;
export function statsHandler({verify,repository,enabled=false,now=()=>Date.now()}){
 return async req=>{
  if(req.method!=='GET')return json({api_version:'1',error:{code:'method_not_allowed'}},405,{Allow:'GET'});
  if(!enabled||!verify)return error('integration_not_configured',503);
  const authorization=req.headers.get('Authorization')||'';
  if(!/^Bearer [^\s]+$/i.test(authorization)||authorization.length>8192)return error('unauthorized',401);
  let identity;
  try{identity=await verify(authorization.slice(7));}catch{return error('unauthorized',401);}
  let params;try{params=parameters(new URL(req.url));}catch{return error('invalid_query',400);}
  try{
   const link=await repository.link(identity.subject);
   if(!link)return error('link_required',403);
   const data=params.competitionId?await repository.round(link,params,now()):await repository.list(link,params);
   // A revoke or relink during a read must not return a completed export.
   if(!sameLink(link,await repository.link(identity.subject)))return error('link_required',403);
   if(!data)return error('round_not_found',404);
   return json({api_version:'1',generated_at:new Date(now()).toISOString(),...(params.competitionId?{round:data}:data)});
  }catch{return error('temporarily_unavailable',503);}
 };
}

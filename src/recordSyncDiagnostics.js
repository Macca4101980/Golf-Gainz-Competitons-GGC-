import {saveFailureReason} from './saveFailureReason.js';
/** Bounded, private failure metadata. Never include score or record payloads. */
export function createRecordSyncDiagnostics(client,{now=()=>Date.now(),makeId=()=>crypto.randomUUID()}={}){
 const sent=new Map(),counts=new Map();
 return async function report({userId,error,result,phase='save'}={}){
  if(!client||!userId)return false;
  const codes=[...new Set(String(error?.message||'').match(/GGC_[A-Z_]+/g)||[])].slice(0,8);
  const failedRecords=(error?.failedRecords||[]).slice(0,20).map(({kind,id})=>({kind:String(kind).slice(0,30),id:String(id).slice(0,256)}));
  const conflicts=(result?.conflicts||[]).slice(0,20).map(value=>String(value).slice(0,400));
  const reason=saveFailureReason(error);
  const recordReasons=(error?.recordFailures||[]).slice(0,20).map(({kind,id,reason})=>({kind:String(kind).slice(0,30),id:String(id).slice(0,256),code:reason.code,description:reason.description}));
  const value={reason,recordReasons,build:'sync-recovery-20261209-2',phase:String(phase).slice(0,40),codes,failedRecords,conflicts,savedCount:Number(error?.savedCount)||0};
  const signature=userId+JSON.stringify(value),at=now();
  if((counts.get(userId)||0)>=5||(sent.has(signature)&&at-sent.get(signature)<120000))return false;
  sent.set(signature,at);counts.set(userId,(counts.get(userId)||0)+1);
  const id='user:'+userId+':syncDiagnostic:'+makeId();
  try{
   const response=await client.rpc('ggc_save_record',{p_kind:'appFields',p_id:id,p_data:{id,scope:'user',userId,field:'syncDiagnostic',value:{...value,at:new Date(at).toISOString()}},p_expected_version:null,p_deleted:false});
   return !response?.error;
  }catch{return false;}
 };
}

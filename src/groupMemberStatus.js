// Group joining (invitation response) is separate from GGC signup and Group role.
// An existing/legacy Group member without an invitation must not be labelled "accepted".
export function groupJoinDisplay(invitation,now=Date.now()){
 if(!invitation)return {kind:'existing',label:'IN GROUP',pending:false,accepted:false};
 const status=String(invitation.status||'').toLowerCase();
 if(status==='accepted')return {kind:'accepted',label:'JOINED ✅',pending:false,accepted:true};
 if(status==='pending'){
  const created=Date.parse(invitation.created_at||invitation.createdAt||'');
  const expired=Number.isFinite(created)&&now>=created+7*24*60*60*1000;
  return expired?{kind:'expired',label:'INVITE EXPIRED',pending:true,accepted:false}:{kind:'pending',label:'INVITE PENDING',pending:true,accepted:false};
 }
 if(status==='declined')return {kind:'declined',label:'DECLINED',pending:false,accepted:false};
 return {kind:'existing',label:'IN GROUP',pending:false,accepted:false};
}
export function groupRoleLabel(group,playerId){
 if(group?.ownerId===playerId)return 'OWNER';
 if((group?.admins||[]).includes(playerId))return 'ADMIN';
 return null;
}
export function ggcAccountLabel(player){
 if(player?.authUserId)return 'GGC MEMBER ✅';
 if(player?.membershipStatus==='invite-sent')return 'GGC INVITE SENT';
 if(player?.email)return 'EMAIL ADDED ✅';
 return 'NOT SIGNED UP';
}

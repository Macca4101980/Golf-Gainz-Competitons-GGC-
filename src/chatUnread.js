import{useCallback,useEffect,useMemo,useState}from'react';

// Use the server as the sole authority for chat counts. Unlike Group Updates,
// opening Chats does not clear every group: only viewed messages are marked read.
export function emitChatReadChanged(){if(typeof window!=='undefined')window.dispatchEvent(new Event('ggc-chat-read-changed'))}
export async function applyChatAppBadge(total,nav=globalThis.navigator){
 if(!nav)return;
 const unread=Math.max(0,Number(total)||0);
 try{
  if(unread&&nav.setAppBadge)await nav.setAppBadge(unread);
  else if(!unread&&nav.clearAppBadge)await nav.clearAppBadge();
  else if(!unread&&nav.setAppBadge)await nav.setAppBadge(0);
 }catch{/* iOS badge API may require Home Screen install and notification permission */}
}
export function useChatUnread(client,enabled,accountId){
 const[rows,setRows]=useState([]);
 const[ready,setReady]=useState(false);
 const refresh=useCallback(async()=>{
  if(!enabled||!client||!accountId){setRows([]);setReady(false);return}
  try{
   const{data,error}=await client.rpc('ggc_chat_unread_overview');
   if(error)throw error;
   setRows(data||[]);setReady(true);
  }catch(error){console.warn('Chat unread refresh unavailable:',error.message||error)}
 },[client,enabled,accountId]);
 useEffect(()=>{
  setRows([]);setReady(false);
  if(!enabled||!accountId){void applyChatAppBadge(0);return}
  void refresh();
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},15000);
  const wake=()=>{if(document.visibilityState==='visible')void refresh()};
  window.addEventListener('focus',wake);window.addEventListener('pageshow',wake);
  window.addEventListener('ggc-chat-read-changed',wake);
  document.addEventListener('visibilitychange',wake);
  return()=>{clearInterval(timer);window.removeEventListener('focus',wake);window.removeEventListener('pageshow',wake);window.removeEventListener('ggc-chat-read-changed',wake);document.removeEventListener('visibilitychange',wake)};
 },[enabled,accountId,refresh]);
 const total=useMemo(()=>rows.reduce((n,row)=>n+Number(row.unread_count||0),0),[rows]);
 const byGroup=useMemo(()=>Object.fromEntries(rows.map(row=>[row.group_id,row])),[rows]);
 useEffect(()=>{if(ready)void applyChatAppBadge(total)},[ready,total]);
 return{total,byGroup,refresh,ready};
}

export async function closeReadChatNotifications(groupId,nav=globalThis.navigator){
 if(!groupId||!nav?.serviceWorker)return;
 try{
  const registration=await nav.serviceWorker.getRegistration();
  const notifications=await registration?.getNotifications();
  for(const notice of notifications||[]){
   if(!String(notice.tag||'').startsWith('ggc-chat-'))continue;
   const url=new URL(notice.data?.url||'', 'https://golfgainzcomps.co.uk');
   if(url.searchParams.get('group')===groupId)notice.close();
  }
 }catch{/* Notification Center availability varies by platform */}
}

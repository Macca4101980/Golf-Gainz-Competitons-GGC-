import React,{useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState}from'react';
import{Bell,BellOff,BarChart3,Check,ChevronDown,CornerUpLeft,Megaphone,Plus,Send,Smile,Trash2,X}from'lucide-react';
import{flushPushNotifications}from'./pushNotifications.js';
import{chatMessageError,canModerateGroupChat}from'./groupChatModel.js';
import{emitChatReadChanged,closeReadChatNotifications}from'./chatUnread.js';
import{chatScorecardEntries,readChatScorecards}from'./chatScorecards.js';

const time=x=>x?new Date(x).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';
const shorten=(s,n=100)=>String(s||'').length>n?String(s).slice(0,n)+'…':String(s||'');
const EMOJI=['👍','✅','🏌️','😂','⛳','👏','❤️','🍺'];

function UpdateComposer({kind,onPost,onClose,busy}){
 const[title,setTitle]=useState(''),[body,setBody]=useState(''),[options,setOptions]=useState(['','']),[closes,setCloses]=useState(''),[allowMultiple,setAllowMultiple]=useState(false),[allowAddOptions,setAllowAddOptions]=useState(false);
 const poll=kind==='poll',valid=title.trim()&&(!poll||options.filter(x=>x.trim()).length>=2);
 return <div className="ggcChatSheet">
  <header><b>{poll?'NEW GROUP POLL':'ADMIN ANNOUNCEMENT'}</b><button onClick={onClose} aria-label="Close"><X/></button></header>
  {!poll&&<p>Announcements notify members even if they have muted ordinary Group chat, provided device notifications are enabled.</p>}
  <label>{poll?'Question':'Title'}<input value={title} maxLength={120} onChange={e=>setTitle(e.target.value)} placeholder={poll?'Which tee time suits everyone?':'Important Group update'}/></label>
  {poll?<><label>Voting choices</label>{options.map((choice,i)=><input key={i} maxLength={100} value={choice} onChange={e=>setOptions(old=>old.map((x,j)=>i===j?e.target.value:x))} placeholder={'Choice '+(i+1)}/>)}
   {options.length<10&&<button className="secondary" onClick={()=>setOptions(old=>[...old,''])}><Plus/> ADD CHOICE</button>}<label className="ggcPollSwitch"><input type="checkbox" checked={allowMultiple} onChange={e=>setAllowMultiple(e.target.checked)}/> Allow multiple answers</label><label className="ggcPollSwitch"><input type="checkbox" checked={allowAddOptions} onChange={e=>setAllowAddOptions(e.target.checked)}/> Allow members to add choices</label>
   <label>Closing date (optional)<input type="datetime-local" value={closes} onChange={e=>setCloses(e.target.value)}/></label>
  </>:<label>Message<textarea rows={3} maxLength={4000} value={body} onChange={e=>setBody(e.target.value)} placeholder="Message all Group members…"/></label>}
  <button className="primary" disabled={!valid||busy} onClick={()=>onPost({title:title.trim(),body:body.trim(),options:options.filter(x=>x.trim()).map((x,i)=>({id:String(i+1),label:x.trim()})),closesAt:closes?new Date(closes).toISOString():null,allowMultiple,allowAddOptions})}>{busy?'PUBLISHING…':poll?'POST POLL':'PUBLISH ANNOUNCEMENT'}</button>
 </div>;
}
export function ChatScorecardPost({item,groupId}){
 return <article className="ggcChatAnnouncement ggcChatScorecard">
  <small><Check/> SCORECARD SUBMITTED · {time(item.created_at)}</small>
  <b>{item.title}</b><p>{item.body}</p>
  {!!item.holes?.length&&<details name={'chat-scorecard-'+groupId}>
   <summary><span>Hole-by-hole score</span><ChevronDown aria-hidden="true"/></summary>
   <table aria-label={item.title+' hole-by-hole score'}>
    <thead><tr><th scope="col">Hole</th><th scope="col">Strokes</th>{item.showHolePoints&&<th scope="col">Pts</th>}</tr></thead>
    <tbody>{item.holes.map(hole=><tr key={hole.number}>
     <th scope="row">{hole.number}</th><td>{hole.gross??'—'}</td>{item.showHolePoints&&<td>{hole.points??'—'}</td>}
    </tr>)}</tbody>
   </table>
  </details>}
 </article>;
}
export default function GroupChat({group,me,client,memberCount=0,isAdmin=false,scoringState}){
 const groupId=group?.id,actor=me?.id;
 const [scoreSnapshot,setScoreSnapshot]=useState(null);
 useEffect(()=>{
  setScoreSnapshot(null);
  if(!client||!groupId||!actor||!scoringState)return;
  let stopped=false,busy=false;
  const load=async()=>{
   if(busy||document.visibilityState==='hidden')return;
   busy=true;
   try{const snapshot=await readChatScorecards(client,groupId);if(!stopped)setScoreSnapshot(snapshot)}
   catch{if(!stopped)setScoreSnapshot(null)}
   finally{busy=false}
  };
  void load();
  const timer=setInterval(load,30000);
  document.addEventListener('visibilitychange',load);
  return()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',load)};
 },[client,groupId,actor,!!scoringState]);
 const scorePosts=useMemo(()=>chatScorecardEntries(scoreSnapshot,scoringState||{},groupId),[scoreSnapshot,scoringState,groupId]);
 const[messages,setMessages]=useState([]),[updates,setUpdates]=useState([]),[pollExtras,setPollExtras]=useState({}),[settings,setSettings]=useState({mute_notifications:false,muted_until:null});
 const[text,setText]=useState(''),[reply,setReply]=useState(null),[mode,setMode]=useState(null),[menu,setMenu]=useState(false),[showEmoji,setShowEmoji]=useState(false),[showSystemUpdates,setShowSystemUpdates]=useState(false),[messageMenu,setMessageMenu]=useState(null),[addingChoice,setAddingChoice]=useState(null),[choiceDraft,setChoiceDraft]=useState('');
 const[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[showJumpToLatest,setShowJumpToLatest]=useState(false);
 const pane=useRef(null),first=useRef(true),swipe=useRef(null),holdTimer=useRef(null),nearBottom=useRef(true),userInteracted=useRef(false);
 // iOS Safari otherwise zooms a sub-16px textarea and pans the entire PWA
 // beyond the fixed chat composer when the software keyboard appears.
 useEffect(()=>{
  const viewport=window.visualViewport;
  const root=document.documentElement;
  const active=()=>document.activeElement?.matches?.('.ggcChatScreen textarea, .ggcChatScreen input[type="text"], .ggcChatScreen input:not([type])')===true;
  const sync=()=>{
   const focused=active();
   document.body.classList.toggle('ggcChatKeyboardOpen',focused);
   if(focused&&viewport){
    root.style.setProperty('--ggc-chat-visible-height',viewport.height+'px');
    root.style.setProperty('--ggc-chat-visible-offset',viewport.offsetTop+'px');
   }else{
    root.style.removeProperty('--ggc-chat-visible-height');
    root.style.removeProperty('--ggc-chat-visible-offset');
   }
  };
  const focus=()=>{sync();requestAnimationFrame(sync)};
  const blur=()=>{requestAnimationFrame(sync)};
  document.addEventListener('focusin',focus);
  document.addEventListener('focusout',blur);
  viewport?.addEventListener('resize',sync);
  viewport?.addEventListener('scroll',sync);
  return()=>{
   document.removeEventListener('focusin',focus);
   document.removeEventListener('focusout',blur);
   viewport?.removeEventListener('resize',sync);
   viewport?.removeEventListener('scroll',sync);
   document.body.classList.remove('ggcChatKeyboardOpen');
   root.style.removeProperty('--ggc-chat-visible-height');
   root.style.removeProperty('--ggc-chat-visible-offset');
  };
 },[]);
 const refresh=useCallback(async()=>{
  if(!client||!groupId||!actor)return;
  try{
   const [chat,updateResult,meResult,pollResult]=await Promise.all([
     client.rpc('ggc_group_chat_feed',{p_group_id:groupId,p_limit:120}),
     client.rpc('ggc_group_updates_feed'),
     client.rpc('ggc_group_chat_my_settings',{p_group_id:groupId}),client.rpc('ggc_my_group_poll_enhancements')
   ]);
   if(chat.error||updateResult.error||meResult.error||pollResult.error)throw chat.error||updateResult.error||meResult.error||pollResult.error;
   setMessages(chat.data||[]);
   setUpdates((updateResult.data||[]).filter(u=>u.group_id===groupId).slice(0,100));setPollExtras(pollResult.data||{});
   setSettings(meResult.data?.[0]||{mute_notifications:false,muted_until:null});
   setError('');
   // Scroll after React has rendered the new messages, never before layout.
  }catch(e){setError(chatMessageError(e))}
  finally{setLoading(false)}
 },[client,groupId,actor]);
 useEffect(()=>{first.current=true;nearBottom.current=true;userInteracted.current=false;setShowJumpToLatest(false);setMessages([]);setUpdates([]);setLoading(true);void refresh();
   const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},9000);
   const wake=()=>{if(document.visibilityState==='visible')void refresh()};
   document.addEventListener('visibilitychange',wake);
   return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',wake)};
 },[refresh]);
 useEffect(()=>{
  if(!client||!groupId||!actor||document.visibilityState!=='visible'||loading)return;
  let cancelled=false;
  void client.rpc('ggc_group_chat_mark_read',{p_group_id:groupId}).then(({error})=>{
   if(!error&&!cancelled){emitChatReadChanged();void closeReadChatNotifications(groupId)}
  }).catch(()=>{});
  return()=>{cancelled=true};
 },[client,groupId,actor,loading,messages.length]);
 const systemUpdates=useMemo(()=>updates.filter(item=>item.kind==='announcement'&&item.created_by_name==='GGC'),[updates]);
 const entries=useMemo(()=>[
   ...scorePosts,
   ...messages.map(item=>({...item,eventType:'message',orderTime:item.created_at})),
   ...updates.filter(item=>!(item.kind==='announcement'&&item.created_by_name==='GGC')).map(item=>({...item,eventType:item.kind,orderTime:item.created_at}))
 ].sort((a,b)=>new Date(a.orderTime)-new Date(b.orderTime)||String(a.id).localeCompare(String(b.id))),[messages,updates,scorePosts]);
 const scrollToLatest=useCallback((behavior='auto')=>{
  const el=pane.current;if(!el)return;
  if(behavior==='smooth')el.scrollTo({top:el.scrollHeight,behavior:'smooth'});
  else el.scrollTop=el.scrollHeight;
  nearBottom.current=true;setShowJumpToLatest(false);
 },[]);
 const trackChatScroll=useCallback(()=>{
  const el=pane.current;if(!el)return;
  const atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<70;
  nearBottom.current=atBottom;setShowJumpToLatest(!atBottom);
 },[]);
 // Mobile Safari can settle the chat's flex height after the React layout pass.
 // Do not consume the initial-scroll flag until a post-paint scroll has run.
 useEffect(()=>{
  if(loading||!first.current)return;
  first.current=false;
  let cancelled=false;
  const align=()=>{if(!cancelled&&!userInteracted.current)scrollToLatest()};
  const frame=requestAnimationFrame(()=>{align();requestAnimationFrame(align)});
  const settle1=setTimeout(align,100);
  const settle2=setTimeout(align,320);
  return()=>{cancelled=true;cancelAnimationFrame(frame);clearTimeout(settle1);clearTimeout(settle2)};
 },[loading,groupId,scrollToLatest]);
 useLayoutEffect(()=>{
  if(loading||first.current)return;
  if(nearBottom.current)scrollToLatest();
  else trackChatScroll();
 },[loading,entries.length,systemUpdates.length,showSystemUpdates,scrollToLatest,trackChatScroll]);
 const mutedUntil=settings.muted_until,moderationMuted=!!mutedUntil&&(mutedUntil==='infinity'||mutedUntil.startsWith('9999')||new Date(mutedUntil).getTime()>Date.now());
 const send=async()=>{
  if(busy||moderationMuted||!text.trim())return;
  setBusy(true);
  try{const{error}=await client.rpc('ggc_group_chat_send',{p_group_id:groupId,p_body:text.trim(),p_reply_to:reply?.id||null});if(error)throw error;
    setText('');setReply(null);setMenu(false);await refresh();emitChatReadChanged();
    scrollToLatest();
    void flushPushNotifications(client);
  }catch(e){setError(chatMessageError(e))}finally{setBusy(false)}
 };
 const toggleNotifications=async()=>{
  if(busy)return;setBusy(true);
  try{const{error}=await client.rpc('ggc_group_chat_set_notifications',{p_group_id:groupId,p_muted:!settings.mute_notifications});if(error)throw error;await refresh()}
  catch(e){setError(chatMessageError(e))}finally{setBusy(false)}
 };
 const post=async data=>{
  if(busy)return;setBusy(true);
  try{const result=mode==='poll'?await client.rpc('ggc_group_chat_publish_poll_v2',{p_group_id:groupId,p_question:data.title,p_options:data.options,p_closes_at:data.closesAt,p_allow_multiple:data.allowMultiple,p_allow_add_options:data.allowAddOptions}):await client.rpc('ggc_create_group_update',{p_group_id:groupId,p_kind:'announcement',p_title:data.title,p_body:data.body,p_options:[],p_closes_at:null});
   if(result.error)throw result.error;setMode(null);await refresh();
   scrollToLatest();
   void flushPushNotifications(client);
  }catch(e){setError(chatMessageError(e))}finally{setBusy(false)}
 };
 const vote=async(item,option)=>{
  if(busy)return;
  const extra=pollExtras[item.id]||{},myChoices=extra.my_options||[];
  const next=extra.allow_multiple?(myChoices.includes(option)?myChoices.filter(x=>x!==option):[...myChoices,option]):(myChoices.includes(option)?[]:[option]);
  setBusy(true);
  try{const{error}=await client.rpc('ggc_vote_group_poll_choices',{p_update_id:item.id,p_option_ids:next});if(error)throw error;await refresh()}
  catch(e){setError(chatMessageError(e))}finally{setBusy(false)}
 };
 const addChoice=async item=>{
  if(!choiceDraft.trim()||busy)return;setBusy(true);
  try{const{error}=await client.rpc('ggc_group_poll_add_choice',{p_update_id:item.id,p_label:choiceDraft.trim()});if(error)throw error;setChoiceDraft('');setAddingChoice(null);await refresh()}
  catch(e){setError(chatMessageError(e))}finally{setBusy(false)}
 };
 const removeMessage=async item=>{
  if(!confirm('Delete this message?'))return;
  const{error}=await client.rpc('ggc_group_chat_delete_message',{p_message_id:item.id});
  if(error){setError(chatMessageError(error));return}await refresh();
 };
 const clearHold=()=>{if(holdTimer.current){clearTimeout(holdTimer.current);holdTimer.current=null}};
 const startSwipe=(e,item)=>{const t=e.touches[0];swipe.current={id:item.id,x:t.clientX,y:t.clientY};clearHold();holdTimer.current=setTimeout(()=>{setMessageMenu(item.id);holdTimer.current=null},450)};
 const moveTouch=e=>{if(!swipe.current)return;const t=e.touches[0];if(Math.abs(t.clientX-swipe.current.x)>12||Math.abs(t.clientY-swipe.current.y)>12)clearHold()};
 const endSwipe=(e,item)=>{clearHold();const p=swipe.current,t=e.changedTouches[0];swipe.current=null;if(p?.id!==item.id||!t)return;
  const dx=t.clientX-p.x,dy=t.clientY-p.y;if(dx>65&&Math.abs(dx)>Math.abs(dy)*1.5){setReply(item);setMessageMenu(null)}
 };
 return <section className="ggcGroupChat" aria-label="Group chat">
  <div className="ggcChatTop"><div className="ggcChatLogo">GGC</div><span><b>{group?.name} Chat</b><small>{memberCount} members</small></span>
   <button className="ggcChatNotify" disabled={busy} onClick={toggleNotifications} title="Mute or unmute chat alerts">{settings.mute_notifications?<BellOff/>:<Bell/>}<small>{settings.mute_notifications?'MUTED':'ALERTS'}</small></button>
  </div>
  {settings.mute_notifications&&<p className="ggcChatNotice"><BellOff/> Chat alerts muted. Admin announcements still notify you.</p>}
  <div className="ggcChatScroll" role="log" ref={pane} onScroll={trackChatScroll} onTouchStart={()=>{userInteracted.current=true}} onWheel={()=>{userInteracted.current=true}}>
   {loading&&<p className="ggcChatEmpty">Loading Group chat…</p>}
   {systemUpdates.length>0&&<div className="ggcChatSystemDigest">
    <button className="ggcChatDigestToggle" type="button" aria-expanded={showSystemUpdates} onClick={()=>setShowSystemUpdates(v=>!v)}>
     <Megaphone/><span><b>GGC competition updates</b><small>{systemUpdates.length} automatic update{systemUpdates.length===1?'':'s'} · {showSystemUpdates?'Hide':'View history'}</small></span><span className="ggcChatDigestChevron">{showSystemUpdates?'⌃':'⌄'}</span>
    </button>
    {showSystemUpdates&&<div className="ggcChatDigestHistory">{[...systemUpdates].reverse().map(item=><div className="ggcChatDigestEntry" key={item.id}><small>{time(item.created_at)}</small><b>{item.title}</b>{item.body&&<p>{item.body}</p>}</div>)}</div>}
   </div>}
   {!loading&&!entries.length&&!systemUpdates.length&&<p className="ggcChatEmpty">No messages yet. Say hello to your Group! ⛳</p>}
   {entries.map(item=>{
    if(item.eventType==='scorecard')return <ChatScorecardPost key={item.id} item={item} groupId={groupId}/>;
    if(item.eventType==='announcement')return <article className="ggcChatAnnouncement" key={'u'+item.id}><small><Megaphone/> ANNOUNCEMENT · {item.created_by_name} · {time(item.created_at)}</small><b>{item.title}</b>{item.body&&<p>{item.body}</p>}</article>;
    if(item.eventType==='poll'){
     const extra=pollExtras[item.id]||{},counts=extra.vote_counts||item.vote_counts||{},total=Object.values(counts).reduce((n,v)=>n+Number(v||0),0),myChoices=extra.my_options||[],closed=item.closes_at&&new Date(item.closes_at)<=new Date();
     return <article className="ggcChatPoll" key={'u'+item.id}><small><BarChart3/> POLL · {item.created_by_name} · {time(item.created_at)}</small><b>{item.title}</b>
      {extra.allow_multiple&&<small>Select as many answers as you like</small>}
      {(item.options||[]).map(opt=>{const count=Number(counts[opt.id]||0),selected=myChoices.includes(opt.id);return <button key={opt.id} className={selected?'selected':''} disabled={busy||closed} onClick={()=>vote(item,opt.id)}><span>{selected?<Check/>:<span className="ggcPollEmptyTick"/>} {opt.label}</span><strong>{count}{total?' · '+Math.round(count/total*100)+'%':''}</strong></button>})}
      {extra.allow_add_options&&!closed&&<div className="ggcPollAddChoice">{addingChoice===item.id?<><input aria-label="New poll choice" maxLength={100} value={choiceDraft} onChange={e=>setChoiceDraft(e.target.value)} placeholder="Add a choice…" /><button disabled={busy||!choiceDraft.trim()||item.options?.length>=10} onClick={()=>addChoice(item)}>ADD</button><button onClick={()=>{setAddingChoice(null);setChoiceDraft('')}}>CANCEL</button></>:<button disabled={busy||item.options?.length>=10} onClick={()=>setAddingChoice(item.id)}><Plus/> Add a choice</button>}</div>}
      <small>{extra.voters??total} voter{(extra.voters??total)===1?'':'s'} · {total} selection{total===1?'':'s'} · {closed?'Closed':'Open for voting'}</small></article>;
    }
    const mine=item.sender_player_id===actor,canDelete=mine||canModerateGroupChat(isAdmin,group,actor,item.sender_player_id);
    return <article className={'ggcChatRow '+(mine?'own':'other')} key={'m'+item.id} onTouchStart={e=>startSwipe(e,item)} onTouchMove={moveTouch} onTouchEnd={e=>endSwipe(e,item)} onTouchCancel={clearHold} onContextMenu={e=>{e.preventDefault();clearHold();setMessageMenu(item.id)}}>
      {!mine&&<span className="ggcChatInitial">{String(item.sender_name||'?').slice(0,1)}</span>}
      <div className="ggcChatBubble">{!mine&&<b className="ggcChatSender">{item.sender_name}</b>}
      {item.reply_to&&<blockquote><strong>{item.reply_sender_name}</strong><span>{shorten(item.reply_body)}</span></blockquote>}
      <p>{item.body}</p>
      {messageMenu===item.id&&item.body!=='Message deleted'&&<div className="ggcChatLongPressMenu"><button onClick={()=>{setReply(item);setMessageMenu(null)}}><CornerUpLeft/> Reply</button>{canDelete&&<button onClick={()=>{setMessageMenu(null);void removeMessage(item)}}><Trash2/> Delete</button>}<button onClick={()=>setMessageMenu(null)}>Close</button></div>}<footer><small>{time(item.created_at)}</small>{item.body!=='Message deleted'&&<button onClick={()=>setReply(item)} aria-label={'Reply to '+item.sender_name}><CornerUpLeft/> Reply</button>}{item.body!=='Message deleted'&&canDelete&&<button onClick={()=>removeMessage(item)} title="Delete message"><Trash2/></button>}</footer></div>
    </article>
   })}
  </div>
  {showJumpToLatest&&<button type="button" className="ggcChatJumpLatest" aria-label="Jump to latest messages" onClick={()=>scrollToLatest('smooth')}><ChevronDown/><span>Latest</span></button>}
  {error&&<p className="ggcChatError" role="alert">{error}<button onClick={()=>{setError('');void refresh()}}>Retry</button></p>}
  {moderationMuted&&<p className="ggcChatNotice"><BellOff/> You have been muted in this Group{mutedUntil==='infinity'?' until an admin unmutes you':' until '+new Date(mutedUntil).toLocaleString()}.</p>}
  {mode?<UpdateComposer kind={mode} busy={busy} onPost={post} onClose={()=>setMode(null)}/>:<div className="ggcChatComposerWrap">
   {reply&&<div className="ggcChatReply"><span><b>Reply to {reply.sender_name}</b><small>{shorten(reply.body)}</small></span><button aria-label="Cancel reply" onClick={()=>setReply(null)}><X/></button></div>}
   {menu&&<div className="ggcChatMenu" role="menu"><button role="menuitem" onClick={()=>{setMenu(false);setMode('poll')}}><BarChart3/> Poll</button>{isAdmin&&<button role="menuitem" onClick={()=>{setMenu(false);setMode('announcement')}}><Megaphone/> Announcement</button>}</div>}
   {showEmoji&&<div className="ggcChatEmoji">{EMOJI.map(x=><button key={x} onClick={()=>{setText(t=>t+x);setShowEmoji(false)}}>{x}</button>)}</div>}
   <div className="ggcChatComposer">
    <button aria-label="Chat actions" disabled={busy||moderationMuted} onClick={()=>{setMenu(v=>!v);setShowEmoji(false)}} aria-expanded={menu} title="Poll or announcement"><Plus/></button>
    <label className="ggcChatTextInput"><textarea rows={1} maxLength={4000} disabled={moderationMuted} placeholder="Message group…" aria-label="Message group" value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send()}}}/><button type="button" aria-label="Insert emoji" onClick={()=>setShowEmoji(v=>!v)}><Smile/></button></label>
    <button className="ggcChatSend" aria-label="Send" disabled={busy||moderationMuted||!text.trim()} onClick={send}><Send/></button>
   </div>
  </div>}
 </section>;
}

// Foreground polling and demand-driven work, with injectable clocks for tests.
// This module never gates direct writes or aborts an in-flight save.
export function startVisiblePoll(work,interval,{doc=globalThis.document,win=globalThis.window,timers=globalThis,immediate=true,events=[],onError=()=>{}}={}){
 let stopped=false,busy=false,timer=null,queued=false;
 const visible=()=>doc?.visibilityState!=='hidden';
 const clear=()=>{if(timer!==null){timers.clearTimeout(timer);timer=null}};
 function arm(){clear();if(!stopped&&!busy&&visible())timer=timers.setTimeout(()=>{timer=null;void run()},typeof interval==='function'?interval():interval)}
 async function run(){
  if(stopped||!visible())return;
  if(busy){queued=true;return}
  clear();busy=true;
  try{await work()}catch(error){onError(error)}
  finally{busy=false;if(!stopped&&visible()&&queued){queued=false;void run()}else{queued=false;arm()}}
 }
 const wake=()=>{if(!visible()){clear();queued=false;return}void run()};
 doc?.addEventListener('visibilitychange',wake);
 for(const event of events)win?.addEventListener(event,wake);
 if(immediate&&visible())void run();else arm();
 return ()=>{stopped=true;clear();doc?.removeEventListener('visibilitychange',wake);for(const event of events)win?.removeEventListener(event,wake)}
}

// Only arm a retry timer while actual queued work exists. Incoming records may
// wait while hidden; failed outbound writes are intentionally allowed to retry.
export function startPendingWork(work,hasWork,{delay=1500,allowHidden=false,doc=globalThis.document,win=globalThis.window,timers=globalThis,onError=()=>{}}={}){
 let stopped=false,busy=false,timer=null;
 const allowed=()=>!stopped&&(allowHidden||doc?.visibilityState!=='hidden')&&hasWork();
 function clear(){if(timer!==null){timers.clearTimeout(timer);timer=null}}
 function schedule(wait=delay){if(allowed()&&!busy&&timer===null)timer=timers.setTimeout(()=>{timer=null;void run()},wait)}
 async function run(){
  if(!allowed()||busy)return;
  clear();busy=true;
  try{await work()}catch(error){onError(error)}finally{busy=false;schedule()}
 }
 const request=()=>{if(allowed()&&!busy){clear();void run()}};
 const wake=()=>{if(!allowed())clear();else request()};
 doc?.addEventListener('visibilitychange',wake);win?.addEventListener('online',wake);
 schedule();
 return {request,schedule,stop(){stopped=true;clear();doc?.removeEventListener('visibilitychange',wake);win?.removeEventListener('online',wake)}};
}

// Coalesce simultaneous reads of the same side-match feed, scoped to the
// authenticated client, actor and group. Explicit invitation writes invalidate.
const sideFeeds=new WeakMap();
export function sharedSideFeed(client,actor,group,loader,{now=Date.now,ttl=1500}={}){
 let feeds=sideFeeds.get(client);if(!feeds){feeds=new Map();sideFeeds.set(client,feeds)}
 const key=JSON.stringify([actor,group]),old=feeds.get(key);
 if(old&&(old.pending||now()-old.at<ttl))return old.promise;
 const entry={pending:true,at:0,promise:null};
 entry.promise=Promise.resolve().then(loader).then(value=>{entry.pending=false;entry.at=now();return value},error=>{if(feeds.get(key)===entry)feeds.delete(key);throw error});
 feeds.set(key,entry);return entry.promise;
}
export function invalidateSideFeed(client,actor,group){sideFeeds.get(client)?.delete(JSON.stringify([actor,group]))}

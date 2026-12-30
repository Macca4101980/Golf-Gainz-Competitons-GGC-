import test from 'node:test';
import assert from 'node:assert/strict';
import {startVisiblePoll,startPendingWork,sharedSideFeed,invalidateSideFeed} from '../src/activityScheduler.js';

const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
function harness(){
 const doc=new EventTarget(),win=new EventTarget(),jobs=new Map();let id=0,now=0;
 doc.visibilityState='visible';
 const timers={setTimeout(fn,delay){jobs.set(++id,{fn,at:now+delay});return id},clearTimeout(key){jobs.delete(key)}};
 const advance=async ms=>{const end=now+ms;while(true){const next=[...jobs].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;now=next[1].at;jobs.delete(next[0]);next[1].fn();await settle()}now=end};
 const hide=()=>{doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'))};
 const show=()=>{doc.visibilityState='visible';doc.dispatchEvent(new Event('visibilitychange'))};
 return {doc,win,timers,jobs,advance,hide,show};
}
test('polls stop completely when backgrounded, refresh on return and clean up',async()=>{
 const h=harness();let calls=0;const stop=startVisiblePoll(()=>calls++,60000,h);
 await settle();await h.advance(120000);assert.equal(calls,3);
 h.hide();await h.advance(600000);assert.equal(calls,3);assert.equal(h.jobs.size,0);
 h.show();await settle();assert.equal(calls,4);stop();await h.advance(600000);assert.equal(calls,4);
});
test('foreground poll never overlaps a slow request',async()=>{
 const h=harness();let calls=0,release;const stop=startVisiblePoll(()=>{calls++;return new Promise(r=>{release=r})},1000,{...h,events:['online']});
 h.win.dispatchEvent(new Event('online'));h.win.dispatchEvent(new Event('online'));await h.advance(100000);
 assert.equal(calls,1);release();await settle();assert.equal(calls,2);stop();release();await settle();assert.equal(h.jobs.size,0);
});
test('no idle queue timer, hidden incoming work catches up when visible',async()=>{
 const h=harness();let queued=0,calls=0;const job=startPendingWork(()=>{calls++;queued--},()=>queued>0,h);
 await h.advance(600000);assert.equal(h.jobs.size,0);assert.equal(calls,0);
 h.hide();queued=2;job.request();await h.advance(600000);assert.equal(calls,0);
 h.show();await settle();assert.equal(calls,1);await h.advance(1500);assert.equal(calls,2);assert.equal(h.jobs.size,0);job.stop();
});
test('actual failed outbound saves retry when hidden; reconnect wakes a pending write',async()=>{
 const h=harness();let pending=false,online=true,calls=0;const job=startPendingWork(()=>{calls++;pending=false},()=>pending&&online,{...h,allowHidden:true,delay:5000});
 h.hide();pending=true;job.schedule();await h.advance(5000);assert.equal(calls,1);assert.equal(h.jobs.size,0);
 online=false;pending=true;job.schedule();await h.advance(60000);assert.equal(calls,1);
 online=true;h.win.dispatchEvent(new Event('online'));await settle();assert.equal(calls,2);job.stop();
});
test('side feeds share in-flight reads and short cache; invalidation and account boundaries remain separate',async()=>{
 const client={},other={},actor='a',group='g';let calls=0,clock=0;
 const read=()=>++calls,opt={now:()=>clock};
 const a=sharedSideFeed(client,actor,group,read,opt),b=sharedSideFeed(client,actor,group,read,opt);
 assert.equal(a,b);assert.equal(await a,1);assert.equal(await sharedSideFeed(client,actor,group,read,opt),1);
 assert.equal(await sharedSideFeed(client,'b',group,read,opt),2);
 assert.equal(await sharedSideFeed(other,actor,group,read,opt),3);
 invalidateSideFeed(client,actor,group);assert.equal(await sharedSideFeed(client,actor,group,read,opt),4);
 clock=2000;assert.equal(await sharedSideFeed(client,actor,group,read,opt),5);
});

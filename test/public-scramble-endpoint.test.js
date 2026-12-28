import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPublicLeaderboard} from '../src/publicLeaderboard.js';

test('shared endpoint retries a changing source without writing any round or revealing embargoed holes',async()=>{
 const path='../supabase/functions/beta12-public-leaderboard/index.ts';
 const savedFetch=globalThis.fetch,savedDeno=globalThis.Deno;
 const token='a'.repeat(64),calls=[];let handler,commitAttempts=0;
 const holes=Array.from({length:18},(_,i)=>({n:i+1,si:i+1,par:4}));
 const comp={id:'comp',format:'scramble',status:'live',holesMode:'18',scrambleRanking:'decimal',courseSnapshot:{id:'course',tee:{name:'Green',rating:72,slope:113,holes}},tee:'Green',resultsEmbargo:{enabled:true,releaseMode:'manual',visibleThroughHole:15},roundGroups:[{id:'three',playerIds:['a','b','c'],teamPlayingHandicap:3.4,teamGross:[4,...Array(14).fill(''),1,1,1]},{id:'four',playerIds:['d','e','f','g'],teamPlayingHandicap:4.7,teamGross:[...Array(6).fill(''),4,...Array(11).fill('')]}]};
 const players='abcdefg'.split('').map(id=>({id,name:id,hi:10}));
 const state={comps:[comp],players,cards:[],leagues:[],courses:[]},before=structuredClone(state);
 globalThis.Deno={serve:fn=>{handler=fn},env:{get:key=>key==='SUPABASE_URL'?'https://test.invalid':'mock-service-key'}};
 globalThis.fetch=async(url,opts)=>{
  const rpc=String(url).split('/').at(-1),args=JSON.parse(opts.body);calls.push({rpc,args});
  assert.equal(args.p_token,token);
  if(rpc==='ggc_public_league_leaderboard_source')return Response.json(null);
  if(rpc==='ggc_public_leaderboard_source')return Response.json({competitionId:'comp',sourceVersion:'v'+commitAttempts,records:[{kind:'comps',data:comp},...players.map(data=>({kind:'players',data}))]});
  assert.equal(rpc,'ggc_commit_public_leaderboard');
  assert.deepEqual(args.p_payload,buildPublicLeaderboard(comp,state));
  assert.equal(args.p_payload.visibleThrough,15);
  assert.deepEqual(args.p_payload.rows.map(r=>[r.complete,r.result]),[[1,'-1 nett to par'],[1,'E nett to par']]);
  if(commitAttempts++===0)return new Response('GGC_PUBLIC_SOURCE_CHANGED',{status:409});
  return Response.json({rows:args.p_payload.rows,visibleThrough:15});
 };
 try{
  await import(path);
  const res=await handler(new Request('https://test.invalid',{method:'POST',body:JSON.stringify({p_token:token})}));
  assert.equal(res.status,200);assert.equal((await res.json()).rows.length,2);
  assert.equal(commitAttempts,2);
  assert.deepEqual(calls.map(x=>x.rpc),['ggc_public_league_leaderboard_source','ggc_public_leaderboard_source','ggc_commit_public_leaderboard','ggc_public_leaderboard_source','ggc_commit_public_leaderboard']);
  assert.deepEqual(state,before);
  const invalid=await handler(new Request('https://test.invalid',{method:'POST',body:JSON.stringify({p_token:'invalid'})}));
  assert.equal(await invalid.json(),null);assert.equal(calls.length,5);
 }finally{globalThis.fetch=savedFetch; if(savedDeno===undefined)delete globalThis.Deno;else globalThis.Deno=savedDeno;}
});

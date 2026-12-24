import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateSideMatch,sideMatchStatus,linkedSideMatches,fetchSavedLinkedCards,options} from '../src/sideMatchModel.js';

function fixture(){
 const ids=['a','b','c','d'],players=ids.map(id=>({id,name:id,hi:0,authUserId:'u-'+id}));
 const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
 const tee={name:'Green',slope:113,rating:72,holes},courseSnapshot={id:'course',name:'Course',tee};
 const week={id:'week',societyId:'group',format:'4bbb-stableford',name:'League',entries:ids.slice(0,2),course:'course',courseSnapshot,tee:'Green',holesMode:'18',status:'live'};
 const eclectic={...week,id:'eclectic',format:'eclectic',name:'Eclectic',entries:ids.slice(2),roundSchedule:[{id:'d1',name:'Day 1',starts:new Date(Date.now()-3600000).toISOString(),ends:new Date(Date.now()+3600000).toISOString()}]};
 const cards=ids.map((id,i)=>({id:'card-'+id,compId:i<2?'week':'eclectic',playerId:id,handicapIndexUsed:0,gross:Array(18).fill(i%2?5:4),...(i>=2?{eclecticDayId:'d1'}:{})}));
 const state={players,societies:[{id:'group',ownerId:'a',members:ids}],comps:[week,eclectic],cards,courses:[]};
 const golfers=ids.map((id,i)=>({playerId:id,userId:'u-'+id,name:id,compId:i<2?'week':'eclectic',dayId:i<2?null:'d1'}));
 const match={id:'match',creator:'u-a',society_id:'group',mode:'stableford',method:'betterball',allowance:100,golfers};
 const replies=golfers.slice(1).map(g=>({match_id:match.id,user_id:g.userId,decision:'accepted',comp_id:g.compId,day_id:g.dayId}));
 return {state,match,replies,week,eclectic};
}

// Two independent read clients mimic the production read-only PostgREST chain.
// They receive a fresh clone of the same authoritative cards on each refresh.
function reader(store,reads){
 return {from(table){assert.equal(table,'ggc_records');const filters={};return {
  select(cols){assert.equal(cols,'data');return this},
  eq(k,v){filters[k]=v;return this},
  in(k,v){filters[k]=v;return this},
  then(resolve){reads.push(filters);assert.equal(filters.kind,'cards');assert.equal(filters.deleted,false);return Promise.resolve({data:store.cards.filter(c=>filters['data->>compId'].includes(c.compId)&&filters['data->>playerId'].includes(c.playerId)).map(data=>({data:structuredClone(data)}))}).then(resolve)}
 }}};
}

test('all parties must accept; one decline cancels the match and hides it on the decliner card',()=>{
 const {state,match,replies,week,eclectic}=fixture();
 assert.equal(sideMatchStatus(match,[]),'pending');
 assert.equal(sideMatchStatus(match,replies.slice(0,2)),'pending');
 assert.equal(sideMatchStatus(match,replies),'accepted');
 const decline=[...replies.slice(0,2),{...replies[2],decision:'declined'}];
 assert.equal(sideMatchStatus(match,decline),'declined');
 assert.equal(linkedSideMatches([match],decline,'u-d',eclectic,'d1').length,0);
 assert.equal(linkedSideMatches([match],decline,'u-a',week,null).length,1);
 assert.equal(linkedSideMatches([match],replies,'outsider',week,null).length,0);
 assert.equal(linkedSideMatches([match],replies,'u-c',eclectic,'d2').length,0);
 assert.equal(options(state,week,'c').some(o=>o.compId==='eclectic'&&o.dayId==='d1'),true);
});

test('each side independently reads the original saved cards and sees the same updated Better Ball result after a single edit',async()=>{
 const {state,match,replies,week,eclectic}=fixture(),store={cards:structuredClone(state.cards)},reads=[];
 const left=reader(store,reads),right=reader(store,reads);
 const get=async(client,user,c,day)=>{
  const linked=linkedSideMatches([match],replies,user,c,day);
  const cards=await fetchSavedLinkedCards(client,linked,replies);
  return calculateSideMatch(match,replies,{...state,cards});
 };
 const before=await get(left,'u-a',week,null);
 assert.deepEqual(await get(right,'u-c',eclectic,'d1'),before);
 assert.deepEqual([before.a,before.b,before.through],[36,36,18]);
 store.cards.find(c=>c.playerId==='c').gross[0]=3;
 const after=await get(left,'u-a',week,null);
 assert.deepEqual(await get(right,'u-c',eclectic,'d1'),after);
 assert.deepEqual([after.a,after.b,after.through],[36,37,18]);
 store.cards.find(c=>c.playerId==='a').gross[1]=3;
 const after2=await get(right,'u-c',eclectic,'d1');
 assert.deepEqual(await get(left,'u-a',week,null),after2);
 assert.deepEqual([after2.a,after2.b,after2.through],[37,37,18]);
 assert.equal(store.cards.length,4);
 assert.equal(reads.length,6);
 assert.deepEqual(await fetchSavedLinkedCards(left,[match],[]),[]);
 assert.deepEqual(await fetchSavedLinkedCards(right,[match],[{...replies[0],decision:'declined'}]),[]);
 assert.equal(reads.length,6,'pending and declined matches do not fetch scorecards');
});

test('Eclectic day source stays pinned to its archived round, not subsequent gross scores or overall best',()=>{
 const {state,match,replies}=fixture();
 const before=calculateSideMatch(match,replies,state);
 state.cards=state.cards.map(c=>c.compId==='eclectic'?{...c,eclecticDayId:'d2',gross:Array(18).fill(1),eclecticRounds:[{scheduleId:'d1',gross:[...c.gross],handicapIndexUsed:0}]}:c);
 assert.deepEqual(calculateSideMatch(match,replies,state),before);
});

test('stroke play and matchplay respond to original card edits and no-returns',()=>{
 const {state,match,replies}=fixture();
 const stroke={...match,mode:'stroke',method:'aggregate'};
 assert.deepEqual([calculateSideMatch(stroke,replies,state).a,calculateSideMatch(stroke,replies,state).b],[162,162]);
 state.cards[2].gross[0]=3;
 assert.equal(calculateSideMatch(stroke,replies,state).b,161);
 state.cards[2].gross[1]=0;
 assert.equal(calculateSideMatch(stroke,replies,state).b,'N/R');
 state.cards[2].gross=Array(18).fill(3);
 const mp=calculateSideMatch({...match,mode:'match'},replies,state);
 assert.equal(mp.decided,'10&8');
 assert.equal(mp.through,10);
});

test('unentered holes do not count as completed and different courses cannot be combined',()=>{
 const {state,match,replies}=fixture();
 state.cards[2].gross[0]='';
 assert.equal(calculateSideMatch(match,replies,state).through,17);
 state.comps[1].course='other';
 state.comps[1].courseSnapshot={...state.comps[1].courseSnapshot,id:'other'};
 assert.match(calculateSideMatch(match,replies,state).error,/same course/);
});

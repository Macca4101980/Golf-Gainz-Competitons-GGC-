import test from 'node:test';
import assert from 'node:assert/strict';
import {chatScorecardEntries,readChatScorecards} from '../src/chatScorecards.js';

const now=Date.parse('2026-12-12T14:00:00Z');
const groupId='league-group';
const submittedAt='2026-12-12T13:00:00Z';
const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
const comp={id:'week8',societyId:groupId,name:'Winter League (Week 8)',format:'stableford',holesMode:'18',tee:'Green',
 courseSnapshot:{name:'Northampton',tee:{name:'Green',holes,slope:113,rating:72}},
 resultsEmbargo:{enabled:true,provisionalAt:'2026-12-12T12:00:00Z',releaseAt:'2026-12-12T18:00:00Z',visibleThroughHole:15}};
const card={id:'card1',compId:comp.id,playerId:'a',submitted:true,submittedAt,playingHandicap:0,gross:[...Array(15).fill(4),3,3,3]};
const context={players:[{id:'a',name:'Anthony',hi:0},{id:'b',name:'B',hi:0}],cards:[{...card,gross:Array(18).fill(1)}]};
const entries=(c=comp,cs=[card],n=now,g=groupId)=>chatScorecardEntries({comps:[c],cards:cs,now:n},context,g);

test('uses confirmed scores with the leaderboard embargo and updates the same entry at release',()=>{
 const [provisional]=entries();
 assert.equal(provisional.title,'Anthony · 30 pts');
 assert.match(provisional.body,/Provisional \(holes 1–15\)$/);
 const [full]=entries(comp,[card],Date.parse(comp.resultsEmbargo.releaseAt));
 assert.equal(full.title,'Anthony · 39 pts');
 assert.match(full.body,/Full score$/);
 assert.equal(full.id,provisional.id);
 const [open]=entries({...comp,resultsEmbargo:{enabled:false}});
 assert.equal(open.title,full.title);
});
test('hides embargoed score posts until provisional results open and fails closed on malformed embargo',()=>{
 assert.deepEqual(entries({...comp,resultsEmbargo:{...comp.resultsEmbargo,provisionalAt:'2026-12-12T16:00:00Z'}}),[]);
 assert.deepEqual(entries({...comp,resultsEmbargo:{enabled:true,releaseAt:'bad'}}),[]);
});
test('resubmits, local drafts, archive copies and a different group do not create posts',()=>{
 assert.equal(entries(comp,[card,{...card,id:'another'}]).length,1);
 assert.deepEqual(entries(comp,[{...card,submitted:false}]),[]);
 assert.deepEqual(entries(comp,[{...card,mergedIntoCardId:'survivor'}]),[]);
 assert.deepEqual(entries(comp,[{...card,autoClosedAt:submittedAt}]),[]);
 assert.deepEqual(entries(comp,[card],now,'a-different-group'),[]);
});
test('masks the last three numbered holes, even if the back nine is played first',()=>{
 const [post]=entries(comp,[{...card,gross:[...Array(9).fill(''),...Array(6).fill(4),3,3,3]}]);
 assert.equal(post.title,'Anthony · 12 pts');
});
test('team gross card is shown once with the team net result, not as individual scores',()=>{
 const c={...comp,format:'scramble',resultsEmbargo:{enabled:false},roundGroups:[{id:'pair1',name:'Team A',playerIds:['a','b'],submitted:true,submittedAt,teamGross:Array(18).fill(4),teamPlayingHandicap:4}]};
 const [post,...others]=entries(c,[card]);
 assert.deepEqual(others,[]);
 assert.equal(post.title,'Team A · 68 net');
 assert.match(post.body,/Full score$/);
});
test('the chat reader only queries authorized records, with no chat or score writes',async()=>{
 const calls=[];
 const q={select(...a){calls.push(['select',...a]);return this},eq(...a){calls.push(['eq',...a]);return this},in(...a){calls.push(['in',...a]);return this},gte(...a){calls.push(['gte',...a]);return this},order(){return this},limit(){return this},then(resolve){const kind=calls.filter(a=>a[1]==='kind').at(-1)[2];resolve({data:kind==='comps'?[{record_id:comp.id,data:comp}]:[{record_id:card.id,data:card}]});}};
 const result=await readChatScorecards({from(table){assert.equal(table,'ggc_records');return q}},groupId,now);
 assert.deepEqual(result.cards,[card]);
 assert.ok(calls.some(a=>a[0]==='eq'&&a[1]==='data->>societyId'&&a[2]===groupId));
 assert.ok(calls.some(a=>a[0]==='in'&&a[1]==='data->>compId'&&a[2][0]===comp.id));
});

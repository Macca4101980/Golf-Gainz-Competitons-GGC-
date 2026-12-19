export function bestEightFixture(){
const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
const league={id:'isolated-week-check',teams:[{id:'a',name:'Team A',memberIds:['a']},{id:'b',name:'Team B',memberIds:['b']}],handicapSettings:{mode:'fixed',allowance:90,bestCount:8},oomSettings:{bestCount:8,cancellationPolicy:'retain-one-discard'}};
const comps=Array.from({length:10},(_,i)=>({id:'w'+(i+1),name:'Week '+(i+1),leagueId:league.id,course:'course',tee:'Green',format:'stableford',starts:new Date(Date.UTC(2026,9,16+i*7)).toISOString(),status:'live',...(i>=8?{resultsEmbargo:{enabled:true,visibleThroughHole:15,provisionalAt:i===8?'2026-12-17T00:00:00Z':'2026-12-24T00:00:00Z',releaseAt:i===8?'2026-12-18T18:00:00Z':'2026-12-25T18:00:00Z',withholdOom:true}}:{})}));
const distribute=(points,n)=>Array.from({length:n},(_,i)=>Math.floor(points/n)+(i<points%n?1:0));
const makeCard=(player,week,points,first15)=>({id:player+'-'+week,playerId:player,compId:'w'+week,gross:(first15==null?distribute(points,18):[...distribute(first15,15),...distribute(points-first15,3)]).map(p=>6-p)});
const state={leagues:[league],players:[{id:'a',name:'A',hi:0},{id:'b',name:'B',hi:0}],courses:[{id:'course',name:'QA course',tees:[{name:'Green',slope:113,rating:72,holes}]}],comps,cards:[]};
for(const [p,scores] of Object.entries({a:[30,31,32,33,34,35,36,37],b:[29,31,32,33,34,35,36,37]}))scores.forEach((s,i)=>state.cards.push(makeCard(p,i+1,s)));
const view=result=>result.table.map(t=>({team:t.id,position:t.position,total:t.total,counting:t.counting.map(w=>w.compId).sort(),dropped:t.weeks.filter(w=>Number.isFinite(w.points)&&!t.countingIds.has(w.compId)).map(w=>w.compId)}));
state.cards.push(makeCard('a',9,35,26),makeCard('b',9,40,34),makeCard('a',10,50,42),makeCard('b',10,32,28));
return {league,state,makeCard};
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {visibleEclecticHoles,eclecticScorecardNines} from '../src/eclecticScorecardLayout.js';
import {paidEclecticCompetitionsForGroup,eclecticLedger} from '../src/eclecticMoney.js';

const result={holes:Array.from({length:18},(_,i)=>({active:true,gross:i+1,net:i,noReturn:i===7}))};
test('scorecard splits at hole 9 without altering any score or hole number',()=>{
 const nines=eclecticScorecardNines(visibleEclecticHoles(result));
 assert.deepEqual(nines.map(n=>n.holes.map(h=>h.n)),[[1,2,3,4,5,6,7,8,9],[10,11,12,13,14,15,16,17,18]]);
 assert.deepEqual(nines.flatMap(n=>n.holes.map(({n,...h})=>h)),result.holes);
});
test('provisional, front-nine and back-nine cards only show permitted active holes',()=>{
 assert.deepEqual(eclecticScorecardNines(visibleEclecticHoles(result,15)).map(n=>n.holes.length),[9,6]);
 assert.equal(eclecticScorecardNines(visibleEclecticHoles(result,0)).length,0);
 for(const back of [false,true]){
  const partial={holes:result.holes.map((h,i)=>({...h,active:back?i>=9:i<9}))};
  const nines=eclecticScorecardNines(visibleEclecticHoles(partial));
  assert.equal(nines.length,1);
  assert.equal(nines[0].holes[0].n,back?10:1);
 }
});
test('competition money excludes other groups, leagues, drafts and deletions, but retains cancelled receipts',()=>{
 const comp={id:'eclectmas',societyId:'winter',format:'eclectic',dailyEntryPence:300,status:'live',roundSchedule:[{id:'day1',name:'Day 1'}],dailyReceipts:{a:{days:['day1']}}};
 const comps=[comp,{...comp,id:'other',societyId:'other'},{...comp,id:'league',leagueId:'wl'},{...comp,id:'draft',status:'draft'},{...comp,id:'deleted',status:'deleted'},{...comp,id:'cancelled',status:'cancelled'},{...comp,id:'free',dailyEntryPence:0},{...comp,id:'wl',format:'stableford'}];
 const state={comps,players:[{id:'a',name:'A'}],cards:[{compId:'eclectmas',playerId:'a',eclecticStarts:['day1']},{compId:'wl',playerId:'a',eclecticStarts:['day1']}]};
 const before=JSON.stringify(state);
 assert.deepEqual(paidEclecticCompetitionsForGroup(state,'winter'),[comp,comps[5]]);
 assert.equal(eclecticLedger(comp,state).fund,300);
 assert.equal(eclecticLedger(comp,state).rows[0].due,0);
 assert.equal(JSON.stringify(state),before);
});
test('results only show read-only prizes and settings keep distinct money routes',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const results=main.split('standaloneResults.map(c=>')[1].split('</details>)}')[0];
 assert.match(results,/<EclecticPots c=\{c\} state=\{state\}/);
 assert.doesNotMatch(results,/EclecticAccounts|EclecticCompetitionMoney|EclecticMoneyResults/);
 assert.match(main,/key="money".*title="LEAGUE MONEY".*<LeagueMoneyManager/);
 assert.match(main,/key="competition-money".*title="COMPETITION MONEY".*<EclecticCompetitionMoney/);
 const money=readFileSync(new URL('../src/EclecticMoney.jsx',import.meta.url),'utf8');
 assert.match(money,/if\(!me\|\|!\(society\?\.ownerId===me\.id\|\|society\?\.admins\?\.includes\(me\.id\)\)\)return null/);
});

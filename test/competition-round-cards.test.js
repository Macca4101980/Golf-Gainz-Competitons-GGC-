import test from 'node:test';
import assert from 'node:assert/strict';
import {competitionRoundCards,eclecticDayScorecards} from '../src/competitionRoundCards.js';
import {scoreCard} from '../src/scoring.js';
const days=[21,22,23,24].map((d,i)=>({id:`day-${i+1}`,name:`Day ${i+1} — ${d} December`,starts:`2026-12-${d}T06:00:00Z`,ends:`2026-12-${d}T18:00:00Z`}));
const c={id:'eclectmas',format:'eclectic',name:'Eclectmas',status:'scheduled',societyId:'s',dailyEntryPence:300,fee:3,eclecticRounds:4,eclecticScoring:'gross',roundSchedule:days,starts:days[0].starts,ends:days[3].ends,entries:['p'],course:'course',tee:'Green',holesMode:'18'};
const state={courses:[{id:'course',tees:[{name:'Green',rating:72,slope:113,holes:Array.from({length:18},(_,i)=>({n:i+1,si:i+1,par:4}))}]}],players:[{id:'p',name:'Player',hi:18}],cards:[]};
const now=Date.parse('2026-12-24T12:00:00Z');
const card={id:'card',compId:c.id,playerId:'p',playingHandicap:18,eclecticDayId:'day-4',eclecticStarts:['day-1','day-2','day-4'],gross:Array(18).fill(6),eclecticRounds:[{scheduleId:'day-1',round:1,gross:Array(18).fill(4),playingHandicap:10},{scheduleId:'day-2',round:2,gross:Array(18).fill(3),playingHandicap:12}]};
test('four editable display days preserve one real competition and its fee rules',()=>{
 const before=structuredClone(c),rows=competitionRoundCards(c);
 assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.id)).size,4);
 assert.deepEqual(rows.map(r=>r.parentCompetitionId),Array(4).fill(c.id));
 assert.equal(rows[0].name,'Eclectmas (Day 1 — 21 December)');assert.equal(rows[3].starts,days[3].starts);
 assert.equal(rows[0].days,1);assert.equal(rows[0].dailyEntryPence,300);assert.equal(rows[0].roundSchedule,undefined);
 assert.deepEqual(c,before);
});
test('already separate rounds use the same cards unchanged across multi-round families',()=>{
 for(const link of [{leagueId:'wl'},{leagueId:'club-championship'},{leagueId:'tour'},{teamEventId:'ryder'},{teamEventId:'presidents',interClubSeriesId:'clubs'},{matchplaySeriesId:'world-cup'}]){
  const round={id:'round',format:'stableford',...link};assert.equal(competitionRoundCards(round)[0],round);
 }
});
test('daily results select the right archived scores and handicap, without the composite',()=>{
 const cards=eclecticDayScorecards(c,'day-1',{...state,cards:[card]},now);
 assert.equal(cards.length,1);assert.equal(cards[0].playingHandicap,10);assert.equal(cards[0].submitted,true);
 assert.equal(scoreCard(cards[0],{...c,format:'gross-stroke'},state).gross,72);
 assert.equal(scoreCard(cards[0],{...c,format:'stroke'},state).net,62);
 assert.deepEqual(card.gross,Array(18).fill(6));assert.equal(card.eclecticRounds.length,2);
 assert.equal(eclecticDayScorecards(c,'day-3',{...state,cards:[card]},now).length,0);
});
test('current day is isolated, skipped/unstarted days and future rounds cannot expose another day',()=>{
 assert.deepEqual(eclecticDayScorecards(c,'day-4',{...state,cards:[card]},now)[0].gross,Array(18).fill(6));
 assert.equal(eclecticDayScorecards(c,'day-4',{...state,cards:[{...card,eclecticStarts:['day-1']}]},now).length,0);
 assert.equal(eclecticDayScorecards(c,'day-4',{...state,cards:[card]},Date.parse(days[0].starts)).length,0);
 assert.equal(eclecticDayScorecards(c,'missing',{...state,cards:[card]},now).length,0);
});
test('daily results obey the parent embargo and provisional hole limit',()=>{
 const hidden={...c,resultsEmbargo:{enabled:true,visibleThroughHole:15,provisionalAt:'2026-12-25T09:00:00Z',releaseAt:'2026-12-26T18:00:00Z'}};
 assert.equal(eclecticDayScorecards(hidden,'day-1',{...state,cards:[card]},now).length,0);
 const rows=eclecticDayScorecards(hidden,'day-1',{...state,cards:[card]},Date.parse('2026-12-25T12:00:00Z'));
 assert.deepEqual(rows[0].gross.slice(15),['','','']);
});

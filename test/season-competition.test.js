import test from "node:test";
import assert from "node:assert/strict";
import { applySeasonProgression, seasonRules, seasonStandings,seasonEventRows,seasonQualification,leagueCompetitionPreset } from "../src/seasonCompetition.js";
import {leagueHandicapSettings} from '../src/winterLeague.js';

const holes = Array.from({ length: 18 }, (_, index) => ({ n: index + 1, par: 4, si: index + 1 }));
const players = Array.from({ length: 6 }, (_, index) => ({ id: `p${index + 1}`, name: `Player ${index + 1}`, hi: 0 }));
const courseSnapshot = { name: "Test", tee: { name: "Green", rating: 72, slope: 113, holes } };
const competition = (id, round, status = "completed") => ({
  id, leagueId: "season", name: `Round ${round}`, starts: `2026-0${round}-01T08:00:00Z`, status,
  format: "gross-stroke", handicapAllowance: 0, holesMode: "18", courseSnapshot, entries: players.map((player) => player.id),
});
const cardsFor = (compId, offset = 0) => players.map((player, index) => ({
  id: `${compId}-${player.id}`, compId, playerId: player.id, playingHandicap: 0,
  gross: Array(18).fill(4 + index + offset), submitted: true,
}));

test("a club championship aggregates completed gross rounds", () => {
  const comps = [competition("r1", 1), competition("r2", 2)];
  const state = { players, comps, cards: [...cardsFor("r1"), ...cardsFor("r2")] };
  const record = { id: "season", builderTemplateId: "club-championship", seasonRules: seasonRules("club-championship") };
  const result = seasonStandings(record, state);
  assert.equal(result.rows[0].playerId, "p1");
  assert.equal(result.rows[0].played, 2);
  assert.equal(result.rows[0].total, 144);
});

test("Race to Dubai applies the configured final-event weighting", () => {
  const comps = [competition("r1", 1), competition("r2", 2)];
  const state = { players, comps, cards: [...cardsFor("r1"), ...cardsFor("r2")] };
  const record = { id: "season", builderTemplateId: "race-to-dubai", targetCompetitions: 2, seasonRules: seasonRules("race-to-dubai") };
  const result = seasonStandings(record, state);
  assert.equal(result.rows[0].results[0].weight, 1);
  assert.equal(result.rows[0].results[1].weight, 2);
  assert.equal(result.rows[0].total, result.rows[0].results[0].value + result.rows[0].results[1].value);
});

test("cut and playoff progression restricts the next round automatically", () => {
  const comps = [competition("r1", 1), competition("r2", 2), competition("r3", 3, "scheduled")];
  const rules = seasonRules("the-open", { cut: { afterRound: 2, fieldSize: 2, includeTies: true } });
  const state = { players, comps, cards: [...cardsFor("r1"), ...cardsFor("r2")] };
  const record = { id: "season", builderTemplateId: "the-open", seasonRules: rules };
  const next = applySeasonProgression(record, state);
  assert.deepEqual(next.comps.find((item) => item.id === "r3").entries, ["p1", "p2"]);
  assert.equal(next.comps.find((item) => item.id === "r3").seasonQualification.afterRound, 2);
});

test('championship excludes unsubmitted, partial and N/R Medal cards and counts a golfer once',()=>{
 const comp=competition('r1',1),cards=cardsFor('r1');
 cards[0].updatedAt='2026-02-01';
 cards[1].submitted=false;cards[2].gross[17]='';cards[3].gross[5]=0;
 const duplicate={...cards[0],id:'stale-duplicate',updatedAt:'2026-01-01',gross:Array(18).fill(9)};
 const state={players,comps:[comp],cards:[duplicate,...cards]};
 const record={id:'season',seasonRules:seasonRules('club-championship')};
 const rows=seasonStandings(record,state).rows;
 assert.deepEqual(rows.map(row=>row.playerId),['p1','p5','p6']);
 assert.equal(rows[0].total,72);
 assert.deepEqual(seasonStandings(record,{...state,cards:[...state.cards].reverse()}).rows,rows);
});

test('small fields receive OOM points and ties share the occupied awards',()=>{
 const comp=competition('r1',1),cards=cardsFor('r1').slice(0,3);
 cards[1].gross=Array(18).fill(4);
 const record={id:'season',seasonRules:seasonRules('order-of-merit')};
 const rows=seasonStandings(record,{players,comps:[comp],cards}).rows;
 assert.deepEqual(rows.map(row=>[row.playerId,row.position,row.total]),[['p1',1,9],['p2',1,9],['p3',3,6]]);
});

test('a missing round cannot put a lower aggregate ahead or qualify for the cut',()=>{
 const comps=[competition('r1',1),competition('r2',2),competition('r3',3,'scheduled')];
 const state={players,comps,cards:[...cardsFor('r1'),...cardsFor('r2').filter(card=>card.playerId!=='p1')]};
 const record={id:'season',seasonRules:seasonRules('the-open',{cut:{afterRound:2,fieldSize:2,includeTies:false}})};
 const rows=seasonStandings(record,state).rows;
 assert.equal(rows[0].playerId,'p2');
 assert.equal(rows.find(row=>row.playerId==='p1').eligible,false);
 assert.deepEqual(seasonQualification(record,state,2).playerIds,['p2','p3']);
});

test('qualification uses only the completed cut rounds and preserves a started next round',()=>{
 const comps=[competition('r1',1),competition('r2',2,'scheduled'),competition('r3',3)];
 const record={id:'season',seasonRules:seasonRules('the-open',{cut:{afterRound:2,fieldSize:1}})};
 const state={players,comps,cards:[...cardsFor('r1'),...cardsFor('r3')]};
 assert.equal(seasonQualification(record,state,2),null);
 comps[1]={...comps[1],status:'completed'};state.cards.push(...cardsFor('r2'));
 assert.deepEqual(seasonQualification(record,state,2).playerIds,['p1']);
 comps[2]={...comps[2],status:'live'};
 assert.equal(applySeasonProgression(record,state),state);
});

test('final weighting follows scheduled event position rather than completed event count',()=>{
 const comps=[competition('r1',1,'live'),competition('r2',2),competition('r3',3,'live')];
 const record={id:'season',seasonRules:seasonRules('race-to-dubai')};
 const state={players,comps,cards:cardsFor('r2')};
 assert.equal(seasonStandings(record,state).rows[0].results[0].weight,1);
});

test('league settings change the standings method and best-count without Winter League allowance',()=>{
 const comps=[competition('r1',1),competition('r2',2)];
 const record={id:'season',format:'gross-stroke',seasonRules:seasonRules('club-championship'),oomSettings:{mode:'position',bestCount:1}};
 const state={players,comps,cards:[...cardsFor('r1'),...cardsFor('r2')]};
 const table=seasonStandings(record,state);
 assert.equal(table.lowerWins,false);assert.equal(table.rows[0].total,10);
 assert.equal(table.rows[0].countingCompetitionIds.length,1);
 assert.equal(leagueHandicapSettings(record).allowance,0);
 assert.equal(leagueHandicapSettings({...record,format:'stableford'}).allowance,95);
});

test('pairs and scramble OOM rank team results rather than empty or individual scorecards',()=>{
 const comp={...competition('r1',1),format:'4bbb-stableford',pairs:[{id:'pair-a',ids:['p1','p2']},{id:'pair-b',ids:['p3','p4']}]};
 const record={id:'season',seasonRules:seasonRules('golf-tour')};
 const state={players,comps:[comp],cards:cardsFor('r1')};
 const pairs=seasonEventRows(record,comp,state);
 assert.equal(pairs.length,2);assert.equal(pairs[0].playerId,'pair-a');assert.deepEqual(pairs[0].memberIds,['p1','p2']);
 assert.equal(seasonStandings(record,state).playerRows.find(row=>row.playerId==='p1').total,5);
 assert.equal(seasonStandings({...record,oomSettings:{teamAward:'each'}},state).playerRows.find(row=>row.playerId==='p1').total,10);
 const scramble={...comp,format:'scramble',roundGroups:[{id:'team-a',playerIds:['p1','p2'],teamGross:Array(18).fill(4),teamPlayingHandicap:0,submitted:true},{id:'team-b',playerIds:['p3','p4'],teamGross:Array(18).fill(5),teamPlayingHandicap:0,submitted:true}]};
 assert.deepEqual(seasonEventRows(record,scramble,{...state,cards:[]}).map(row=>[row.playerId,row.value]),[['team-a',10],['team-b',8]]);
});

test('league competition handoff retains builder pairings, group rosters and format allowance',()=>{
 const pairs=[{id:'pair',ids:['p1','p2']}],groups=[{id:'group',playerIds:['p1','p2','p3']}];
 const preset=leagueCompetitionPreset({id:'season',format:'4bbb-stableford',batchPairs:pairs,roundGroups:groups,memberIds:['p1','p2','p3']});
 assert.deepEqual(preset.batchPairs,pairs);assert.deepEqual(preset.roundGroups,groups);assert.equal(preset.handicapAllowance,85);
 assert.equal(leagueCompetitionPreset({id:'season',format:'gross-stroke'}).handicapAllowance,0);
});

test('drafts and embargoed results cannot award season points',()=>{
 const record={id:'season',seasonRules:seasonRules('golf-tour')};
 const comp=competition('r1',1);
 const state={players,comps:[comp],cards:cardsFor('r1')};
 assert.deepEqual(seasonEventRows(record,{...comp,status:'draft'},state),[]);
 assert.deepEqual(seasonEventRows(record,{...comp,resultsEmbargo:{enabled:true,releaseAt:'2099-01-01'}},state),[]);
});

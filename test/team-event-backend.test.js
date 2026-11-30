import test from "node:test";
import assert from "node:assert/strict";
import { createTeamEvent,manageTeamEvent,teamEventScore } from "../src/teamEvent.js";
import { templateById } from "../src/competitionBuilder.js";
import {sharedBallMatchResult,rawTeamPlayingHandicap} from '../src/advancedScoring.js';

const holes = Array.from({ length: 18 }, (_, index) => ({ n: index + 1, par: 4, si: index + 1 }));
const course = { id: "course", name: "Course", tees: [{ id: "green", name: "Green", rating: 72, slope: 113, holes }] };

test("team-event backend accepts organiser-defined session line-ups", () => {
  const ids = Array.from({ length: 8 }, (_, index) => `p${index + 1}`);
  const assignments = ids.map((playerId, index) => ({ playerId, side: index < 4 ? "A" : "B" }));
  const created = createTeamEvent({
    template: templateById("ryder-solheim-cup"),
    setup: {
      societyId: "group", assignments, courseId: "course", teeName: "Green",
      sessions: [{ id: "opening", formatId: "fourball", name: "Opening Four-Balls" }],
      sessionLineups: { opening: { A: [["p1", "p3"], ["p2", "p4"]], B: [["p5", "p7"], ["p6", "p8"]] } },
    },
    state: { courses: [course], players: ids.map((id) => ({ id, hi: 0 })) },
  });
  assert.equal(created.competitions.length, 2);
  assert.deepEqual(created.competitions[0].pairs[0].ids, ["p1", "p3"]);
  assert.equal(created.record.teamEvent.sessions[0].name, "Opening Four-Balls");
});

test("team-event backend rejects duplicate golfers within one session", () => {
  const ids = Array.from({ length: 8 }, (_, index) => `p${index + 1}`);
  assert.throws(() => createTeamEvent({
    template: templateById("ryder-solheim-cup"),
    setup: {
      societyId: "group", assignments: ids.map((playerId, index) => ({ playerId, side: index < 4 ? "A" : "B" })), courseId: "course", teeName: "Green",
      sessions: [{ id: "opening", formatId: "fourball" }],
      sessionLineups: { opening: { A: [["p1", "p2"], ["p1", "p3"]], B: [["p5", "p6"], ["p7", "p8"]] } },
    },
    state: { courses: [course] },
  }), /same golfer twice/);
});

test("county template stores aggregate-holes-up as its result rule", () => {
  const ids = Array.from({ length: 24 }, (_, index) => `p${index + 1}`);
  const created = createTeamEvent({
    template: templateById("county-handicap-league"),
    setup: { societyId: "group", assignments: ids.map((playerId, index) => ({ playerId, side: index < 12 ? "A" : "B" })), courseId: "course", teeName: "Green" },
    state: { courses: [course] },
  });
  assert.equal(created.record.teamEvent.resultMode, "aggregate-holes-up");
  assert.equal(created.record.teamEvent.fixtures.length, 6);
});

test('Ryder Cup draft, publish, score, reopen and correction retain the same side totals regardless of card order',()=>{
 const ids=Array.from({length:8},(_,i)=>`p${i+1}`);
 const group={id:'group',ownerId:'p1',admins:['p1']};
 const created=createTeamEvent({template:templateById('ryder-solheim-cup'),setup:{societyId:'group',assignments:ids.map((playerId,i)=>({playerId,side:i<4?'A':'B'})),courseId:'course',teeName:'Green'},state:{courses:[course]}});
 let state={players:ids.map(id=>({id,name:id,hi:0})),societies:[group],leagues:[created.record],comps:created.competitions,cards:[]};
 assert.equal(teamEventScore(created.record,state).completed,0);
 for(const session of created.record.teamEvent.sessions){
  const record=state.leagues[0];
  state=manageTeamEvent(state,record.id,'p1',{expectedUpdatedAt:record.updatedAt,publish:session.id});
 }
 state.comps=state.comps.map(comp=>({...comp,status:'completed',roundGroups:comp.format==='foursomes-match'?comp.pairs.map((pair,i)=>({id:pair.id,playerIds:pair.ids,teamGross:Array(18).fill(i?5:4),teamPlayingHandicap:0,submitted:true})):[]}));
 for(const comp of state.comps){
  if(comp.format==='foursomes-match')continue;
  const fixture=created.record.teamEvent.fixtures.find(f=>f.competitionId===comp.id);
  state.cards.push(...comp.entries.map(playerId=>({id:comp.id+playerId,compId:comp.id,playerId,gross:Array(18).fill(fixture.sideAPlayerIds.includes(playerId)?4:5),playingHandicap:0,submitted:true})));
 }
 const record=state.leagues[0],saved=structuredClone(state);
 const first=teamEventScore(record,state);
 assert.equal(first.completed,8);assert.equal(first.pointsA,8);assert.equal(first.pointsB,0);
 saved.cards.reverse();
 assert.equal(teamEventScore(record,saved).pointsA,8);
 const singles=saved.comps.find(comp=>comp.format==='matchplay');
 saved.cards=saved.cards.map(card=>card.compId===singles.id?{...card,gross:Array(18).fill(card.playerId===singles.entries[0]?6:4)}:card);
 assert.equal(teamEventScore(record,saved).pointsA,7);
 assert.equal(teamEventScore(record,saved).pointsB,1);
});

test('Foursomes match rounds the difference once instead of rounding each side first',()=>{
 const players=[{id:'a1',hi:5},{id:'a2',hi:6},{id:'b1',hi:6},{id:'b2',hi:6}];
 const comp={id:'match',format:'foursomes-match',courseSnapshot:{name:'Course',tee:course.tees[0]},roundGroups:[]};
 const state={players,cards:[]};
 const a=rawTeamPlayingHandicap(['a1','a2'],comp,state),b=rawTeamPlayingHandicap(['b1','b2'],comp,state);
 assert.equal(a,5.5);assert.equal(b,6);
 comp.roundGroups=[{id:'a',playerIds:['a1','a2'],teamHandicapUnrounded:a,teamGross:Array(18).fill(4)},{id:'b',playerIds:['b1','b2'],teamHandicapUnrounded:b,teamGross:Array(18).fill(4)}];
 assert.deepEqual(sharedBallMatchResult(comp,state).relativeHandicaps,[0,1]);
});

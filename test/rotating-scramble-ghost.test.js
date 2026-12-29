import test from 'node:test';
import assert from 'node:assert/strict';
import {GHOST_DRIVE_ID,ghostForTeam,ghostRotationPlayer,scrambleTeamHandicap,groupScore} from '../src/groupScoring.js';
import {competitionGroupHoleIndexes,groupStartError,groupSubmissionError} from '../src/groupRound.js';
import {checkedScramble,readScrambleScan} from '../src/aiScrambleScan.js';
import {roundGroupSavePlan} from '../src/roundGroupSave.js';
import {groupScore as publicScore} from '../supabase/functions/beta12-public-leaderboard/groupScoring.js';
import {groupScore as progressScore} from '../supabase/functions/ggc-competition-progress/groupScoring.js';
const ids=['a','b','c'],players=[{id:'a',name:'A',hi:10},{id:'b',name:'B',hi:20},{id:'c',name:'C',hi:30},{id:'d',name:'D',hi:40}];
const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
function fixture(format='scramble',holesMode='18',native=false){
 const selected=native?holes.slice(0,9):holes;
 const c={id:'comp',format,holesMode,scrambleGhostEnabled:true,trackSelectedDrives:true,scrambleRanking:'decimal',minimumDrivesPerPlayer:2,courseSnapshot:{tee:{name:'Green',rating:4*selected.length,slope:113,holes:selected}},tee:'Green'};
 const state={players,cards:[],courses:[],comps:[c]}, indexes=competitionGroupHoleIndexes(c,state);
 return {c,state,indexes};
}
for(const format of ['scramble','scramble-standard','florida'])for(const mode of ['18','front9','back9'])test(format+' / '+mode+' rotates and saves ghost separately',()=>{
 const {c,state,indexes}=fixture(format,mode);
 const g={id:'g',ghostGolfer:true,playerIds:ids,startedAt:'2026-12-29T08:00Z',teamGross:holes.map((h,i)=>indexes.includes(i)?4:''),selectedDrivePlayerIds:holes.map((h,i)=>indexes.includes(i)?[...ids,GHOST_DRIVE_ID][indexes.indexOf(i)%4]:'')};
 assert.equal(ghostForTeam(c,g),true);
 assert.deepEqual(indexes.map(i=>ghostRotationPlayer(ids,indexes,i)),Array.from({length:indexes.length},(_,i)=>ids[i%3]));
 for(const id of ids)assert.equal(indexes.filter(i=>ghostRotationPlayer(ids,indexes,i)===id).length,indexes.length/3);
 assert.equal(groupSubmissionError(g,c,state),null);
 const hcp=mode==='18'?12.5:6.25;
 assert.equal(scrambleTeamHandicap(ids,c,state,true),hcp);
 const before=JSON.stringify(g);
 for(const calculate of [groupScore,publicScore,progressScore]){
  const r=calculate(g,c,state);assert.equal(r.teamHandicap,Math.round(hcp*10)/10);assert.deepEqual(r.playerIds,ids);assert.equal(r.complete,indexes.length);
 }
 assert.equal(JSON.stringify(g),before);
 const changed=structuredClone(g);changed.selectedDrivePlayerIds[indexes[0]]=GHOST_DRIVE_ID;
 const plan=roundGroupSavePlan({...c,roundGroups:[g]},{...c,roundGroups:[changed]});
 assert.deepEqual(plan.p_next_group.playerIds,ids);assert.equal(plan.p_next_group.selectedDrivePlayerIds[indexes[0]],GHOST_DRIVE_ID);
});
test('ghost option is opt-in, three golfers only and locked once started',()=>{
 const {c,state}=fixture();
 assert.equal(ghostForTeam(c,{playerIds:ids}),true);
 assert.equal(ghostForTeam(c,{playerIds:ids,ghostGolfer:false}),false);
 assert.equal(ghostForTeam({...c,scrambleGhostEnabled:false},{playerIds:ids}),false);
 assert.equal(ghostForTeam(c,{playerIds:ids,startedAt:'2026-12-29'}),false);
 assert.equal(ghostForTeam(c,{playerIds:ids,teamGross:[4]}),false);
 assert.equal(ghostForTeam(c,{playerIds:['a','b','c','d']}),false);
 assert.equal(ghostForTeam({...c,format:'pairs-scramble'},{playerIds:ids}),false);
 assert.equal(scrambleTeamHandicap(ids,c,state),10);
 assert.equal(groupScore({playerIds:ids,startedAt:'2026-12-28',teamPlayingHandicap:8,teamGross:[4]},c,state).teamHandicap,8);
});
test('ghost counts as fourth slot for minimum, not as member',()=>{
 const {c,state,indexes}=fixture();
 const g={id:'g',playerIds:ids,ghostGolfer:true,startedAt:'2026-12-29',teamGross:Array(18).fill(4),selectedDrivePlayerIds:indexes.map(i=>ids[i%3])};
 assert.match(groupSubmissionError(g,c,state),/Ghost golfer needs 2/);
 assert.match(groupStartError({c:{...c,minimumDrivesPerPlayer:5},ids,me:players[0],memberIds:ids,state}),/Maximum is 4/);
 const ghostDrive={...g,selectedDrivePlayerIds:indexes.map(i=>[...ids,GHOST_DRIVE_ID][i%4])};
 assert.equal(groupSubmissionError(ghostDrive,c,state),null);
 assert.match(groupSubmissionError({...ghostDrive,ghostGolfer:false},c,state),/Every selected drive/);
});
test('native 9-hole average, rotation and AI scanner preserve real golfer roster',()=>{
 const {c,state,indexes}=fixture('scramble','18',true);
 const g={id:'g',playerIds:ids,ghostGolfer:true,startedAt:'2026-12-29'};
 assert.equal(scrambleTeamHandicap(ids,c,state,true),6.25);
 const slots=[...players.slice(0,3),{id:GHOST_DRIVE_ID,name:'Ghost'}];
 const scan=readScrambleScan({columns:slots.map(p=>({label:p.name})),holes:indexes.map((i,j)=>({n:i+1,gross:4,driveColumns:[j%4]}))},indexes,slots);
 const updated=checkedScramble(scan,g,c,state,indexes,9);
 assert.equal(updated.selectedDrivePlayerIds[3],GHOST_DRIVE_ID);assert.deepEqual(updated.playerIds,ids);
 assert.equal(groupSubmissionError(updated,c,state),null);
});

import {competitionCreationRoster,competitionPlayingRosterError,configuredCompetitionTeams} from '../src/competitionRoster.js';
import {pairForPlayers,pairDisplayName} from '../src/pairing.js';
import {standaloneLedger} from '../src/competitionMoney.js';
for(const [mode,native,expected] of [['18',false,5],['front9',false,2.5],['back9',false,2.5],['18',true,2.5]])test('solo Pairs Scramble '+mode+' / native nine '+native,()=>{
 const {c,state,indexes}=fixture('pairs-scramble',mode,native);
 const group={id:'solo',playerIds:['a'],ghostGolfer:true,startedAt:'2026-12-29',teamGross:Array(native?9:18).fill(4),selectedDrivePlayerIds:Array.from({length:native?9:18},(_,i)=>indexes.includes(i)?(indexes.indexOf(i)%2?'a':GHOST_DRIVE_ID):'')};
 assert.equal(ghostForTeam(c,group),true);
 assert.equal(groupStartError({c,ids:['a'],me:players[0],memberIds:['a'],state}),null);
 assert.match(groupStartError({c:{...c,scrambleGhostEnabled:false},ids:['a'],me:players[0],memberIds:['a'],state}),/two golfers/);
 assert.equal(groupSubmissionError(group,c,state),null);
 assert.match(groupSubmissionError({...group,selectedDrivePlayerIds:Array(native?9:18).fill('a')},c,state),/Ghost golfer needs 2/);
 assert.equal(scrambleTeamHandicap(['a'],c,state,true),expected);
 for(const score of [groupScore,publicScore,progressScore]){const r=score(group,c,state);assert.equal(r.teamHandicap,expected);assert.deepEqual(r.playerIds,['a']);assert.equal(r.complete,indexes.length)}
 assert.ok(indexes.every(i=>ghostRotationPlayer(['a'],indexes,i)==='a'));
});
test('preset solo-pair is opt-in, identifiable and never creates another entrant',()=>{
 const {c,state}=fixture('pairs-scramble');const pairs=[{id:'one',ids:['a'],ghostGolfer:true},{id:'two',ids:['b','c']}];const group={id:'soc',members:ids,ownerId:'a'};
 Object.assign(c,{societyId:'soc',pairingMode:'preset',pairs,entries:ids});state.societies=[group];
 const roster=competitionCreationRoster(c,state,{group,pairs,pairingMode:'preset'});
 assert.deepEqual(roster.entries,ids);
 assert.equal(pairDisplayName(pairForPlayers(c,['a']),state),'A + Ghost');
 assert.deepEqual(configuredCompetitionTeams(c,state)[0].playerIds,['a']);
 assert.equal(competitionPlayingRosterError(c,state,['a']),null);
 assert.throws(()=>competitionCreationRoster({...c,scrambleGhostEnabled:false},state,{group,pairs,pairingMode:'preset'}),/two golfers/);
});
test('solo ghost winner gets only one real prize recipient; ghost contributes no fees',()=>{
 const {c,state}=fixture('pairs-scramble');
 Object.assign(c,{societyId:'soc',status:'completed',fee:10,entries:['a','b','c'],roundGroups:[{id:'solo',playerIds:['a'],ghostGolfer:true,startedAt:'2026-12-28',submitted:true,teamGross:Array(18).fill(3)},{id:'duo',playerIds:['b','c'],startedAt:'2026-12-28',submitted:true,teamGross:Array(18).fill(5)}],payoutMode:'winner',splitMode:'winner'});
 const ledger=standaloneLedger(c,state);
 assert.equal(ledger.rows.length,3);
 assert.equal(ledger.rows.find(r=>r.playerId==='a').won,3000);
 assert.equal(ledger.rows.find(r=>r.playerId==='b').won,0);
});

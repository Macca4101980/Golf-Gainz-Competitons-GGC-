import test from 'node:test';
import assert from 'node:assert/strict';
import {readScrambleScan,checkedScramble,resolvedDrive} from '../src/aiScrambleScan.js';
import {groupSubmissionError,groupStartError,competitionGroupHoleIndexes} from '../src/groupRound.js';
import {groupScore,scrambleTeamHandicap,groupLeaderboard} from '../src/groupScoring.js';
import {roundSubmissionAcknowledged} from '../src/roundSubmissionSave.js';
const players=[{id:'a',name:'Alan Able',hi:10},{id:'b',name:'Ben Baker',hi:20},{id:'c',name:'Carl Cook',hi:30},{id:'d',name:'Dan Dale',hi:40}];
function fixture(count=18,size=2,mode='18'){
 const holes=Array.from({length:count},(_,i)=>({n:i+1,par:4,si:i+1}));
 const group={id:'team',playerIds:players.slice(0,size).map(p=>p.id)};
 const c={id:'comp',format:'scramble',holesMode:mode,courseSnapshot:{tee:{name:'Green',rating:count*4,slope:113,holes}},tee:'Green',scrambleRanking:'decimal',minimumDrivesPerPlayer:4,scrambleTeamMinimumDrives:{team:2},trackSelectedDrives:true,roundGroups:[group]};
 const state={players,courses:[],cards:[],comps:[c]};const indexes=competitionGroupHoleIndexes(c,state);
 const input={columns:players.slice(0,size).map(p=>({label:p.name,drives:null})),holes:indexes.map((i,j)=>({n:i+1,gross:4,driveColumns:[j%size]})),gross:indexes.length*4,net:null};
 return {group,c,state,indexes,input,count};
}
for(const [count,size,mode] of [[18,2,'18'],[18,3,'18'],[18,4,'18'],[9,2,'18'],[18,4,'back9'],[18,2,'front9']])test('scramble scanned draft '+count+' holes / '+size+' players / '+mode,()=>{
 const {group,c,state,indexes,input}=fixture(count,size,mode);
 const scan=readScrambleScan(input,indexes,players.slice(0,size));
 const updated=checkedScramble(scan,group,c,state,indexes,count);
 assert.equal(groupSubmissionError(updated,c,state),null);
 assert.equal(groupScore(updated,c,state).complete,indexes.length);
 assert.equal(groupScore(updated,c,state).gross,indexes.length*4);
 assert.equal(group.teamGross,undefined);
 assert.equal(updated.submitted,undefined);
 for(const i of indexes)assert.equal(updated.selectedDrivePlayerIds[i],group.playerIds[indexes.indexOf(i)%size]);
});
test('two-ball uses 35/15 and mixed team competes on same leaderboard',()=>{
 const {group,c,state,indexes,input}=fixture();
 assert.equal(scrambleTeamHandicap(group.playerIds,c,state),6.5);
 const updated=checkedScramble(readScrambleScan(input,indexes,players.slice(0,2)),group,c,state,indexes,18);
 assert.equal(groupScore(updated,c,state).net,65.5);
 const other={id:'another',playerIds:['c','d'],teamGross:Array(18).fill(5)};
 assert.equal(groupLeaderboard({...c,roundGroups:[updated,other]},state).length,2);
});
test('ambiguous, duplicate holes, zero guess and invalid drive attribution stay blank',()=>{
 const {group,c,state,indexes,input}=fixture();input.holes[0].driveColumns=[0,1];input.holes[1].gross=0;input.holes.push({...input.holes[2]});
 const scan=readScrambleScan(input,indexes,players.slice(0,2));
 assert.equal(resolvedDrive(scan.rows[0],scan.columns),'');assert.equal(scan.rows[1].gross,'');assert.equal(scan.rows[2].gross,'');
 assert.throws(()=>checkedScramble(scan,group,c,state,indexes,18),/every hole/);
});
test('manual entry conflicting with scan is not overwritten, submitted cards rejected, team minimum rules applied',()=>{
 const {group,c,state,indexes,input}=fixture();const scan=readScrambleScan(input,indexes,players.slice(0,2));
 assert.throws(()=>checkedScramble(scan,{...group,teamGross:[5]},c,state,indexes,18),/different score/);
 assert.throws(()=>checkedScramble(scan,{...group,selectedDrivePlayerIds:['b']},c,state,indexes,18),/different selected drive/);
 assert.throws(()=>checkedScramble(scan,{...group,submitted:true},c,state,indexes,18),/no longer open/);
 const invalid={...c,scrambleTeamMinimumDrives:{team:10}};
 assert.match(groupStartError({c:invalid,ids:group.playerIds,me:players[0],saved:group,state,admin:true}),/Maximum is 9/);
 assert.throws(()=>checkedScramble(scan,group,invalid,state,indexes,18),/Maximum is 9/);
});
test('draft and submit require acknowledged exact group and audit',()=>{
 const {group,c}=fixture(),desired={comps:[c],audit:[{id:'audit'}]};
 const coordinator={getBaseline:()=>desired};
 const scope={compId:c.id,groupId:group.id,auditId:'audit'};
 assert.equal(roundSubmissionAcknowledged(coordinator,desired,scope),false);
 assert.equal(roundSubmissionAcknowledged(coordinator,desired,{...scope,requireSubmitted:false}),true);
});

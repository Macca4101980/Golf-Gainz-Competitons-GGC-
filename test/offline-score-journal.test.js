import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScoreRecoveryJournal,recoverScoreJournal} from '../src/scoreRecoveryJournal.js';
import {createAppRecordSession} from '../src/appRecordSync.js';
const store={hasBaseline:()=>false};
const card={id:'a',compId:'c',playerId:'p',gross:[4,'',''],updatedAt:'2026-12-30T10:00:00Z'};
const group={id:'g',playerIds:['p','q'],teamGross:[4,'',''],selectedDrivePlayerIds:['p','','']};
const comp={id:'c',roundGroups:[group],competitionReceipts:{p:{paid:1000}}};
const base={cards:[card],comps:[comp]};
const recover=(local,cloud)=>recoverScoreJournal(cloud,local,JSON.parse(JSON.stringify(buildScoreRecoveryJournal(base,local))),store);
test('offline reload merges separate holes regardless of device clocks',()=>{
 const local={...base,cards:[{...card,gross:[4,5,''],updatedAt:'2026-12-30T09:00:00Z'}]};
 const cloud={...base,cards:[{...card,gross:[4,'',6],updatedAt:'2026-12-30T11:00:00Z'}]};
 const before=structuredClone(cloud);
 assert.deepEqual(recover(local,cloud).cards[0].gross,[4,5,6]);
 assert.deepEqual(cloud,before);
});
test('same-hole disagreement retains local edit but blocks upload',()=>{
 const local={...base,cards:[{...card,gross:[4,5,'']}]},cloud={...base,cards:[{...card,gross:[4,6,'']}]};
 const result=recover(local,cloud);
 assert.deepEqual(result.cards[0].gross,[4,5,'']);
 assert.deepEqual(result.syncBlockedRecords,[{kind:'cards',id:'a',conflicts:['a/gross[1]']}]);
});
test('team scores, selected drives and remote receipts survive offline merge',()=>{
 const local={...base,comps:[{...comp,roundGroups:[{...group,teamGross:[4,5,''],selectedDrivePlayerIds:['p','q','']}]}]};
 const cloud={...base,comps:[{...comp,competitionReceipts:{p:{paid:2000}},roundGroups:[{...group,teamGross:[4,'',3],selectedDrivePlayerIds:['p','','p']},{id:'other',teamGross:[6]}]}]};
 const result=recover(local,cloud);
 assert.deepEqual(result.comps[0].roundGroups[0].teamGross,[4,5,3]);
 assert.deepEqual(result.comps[0].roundGroups[0].selectedDrivePlayerIds,['p','q','p']);
 assert.deepEqual(result.comps[0].roundGroups[1],cloud.comps[0].roundGroups[1]);
 assert.deepEqual(result.comps[0].competitionReceipts,cloud.comps[0].competitionReceipts);
});
test('same team hole conflict blocks entire competition record; remote receipts preserved',()=>{
 const local={...base,comps:[{...comp,roundGroups:[{...group,teamGross:[4,5,'']}]}]};
 const cloud={...base,comps:[{...comp,competitionReceipts:{p:{paid:2000}},roundGroups:[{...group,teamGross:[4,6,'']}]}]};
 const result=recover(local,cloud);assert.match(result.syncBlockedRecords[0].conflicts[0],/teamGross/);
 assert.deepEqual(result.comps[0].competitionReceipts,cloud.comps[0].competitionReceipts);
});
test('acknowledged or unchanged journal does not undo newer cloud edits',()=>{
 const local={...base,cards:[{...card,gross:[4,5,'']}]};
 const cloud={...local,cards:[{...card,gross:[4,5,6]}]};
 const journal=buildScoreRecoveryJournal(local,local);assert.deepEqual(journal.patches,[]);
 assert.deepEqual(recoverScoreJournal(cloud,local,journal,store).cards,cloud.cards);
});
test('tombstone and completed paid day never resurrect from journal',()=>{
 const local={...base,cards:[{...card,gross:[4,5,'']},{id:'new',compId:'c',playerId:'q',gross:[5]}]};
 const cloud={cards:[],comps:[{...comp,dailyEntryPence:300,status:'completed'}]};
 const journal=buildScoreRecoveryJournal(base,local);
 assert.deepEqual(recoverScoreJournal(cloud,local,journal,{hasBaseline:()=>true}).cards,[]);
});
test('startup passes persisted conflicts to coordinator; another card remains eligible to save',async()=>{
 const cloud={cards:[{...card,gross:[4,6,'']}],comps:[comp]};
 const local={...base,cards:[{...card,gross:[4,5,'']}]};
 let writes=0;
 const client={from(){let kind;return{select(){return this},eq(_k,v){kind=v;return this},order(){return this},async range(){return{data:(cloud[kind]||[]).map(data=>({record_id:data.id,data,version:3,deleted:false})),error:null}}}},rpc:async()=>{writes++;return {data:4,error:null}}};
 const session=createAppRecordSession(client);
 const result=await session.load(local,{userId:'me',scoreJournal:buildScoreRecoveryJournal(base,local)});
 assert.deepEqual(result.snapshot.cards[0].gross,[4,5,'']);
 const pending={...session.coordinator.getBaseline(),cards:result.snapshot.cards,syncBlockedRecords:result.snapshot.syncBlockedRecords};
 await assert.rejects(session.coordinator.enqueue(pending),/GGC_VERSION_CONFLICT/);
 assert.equal(writes,0);
});
import {extendScoreRecoveryJournal} from '../src/scoreRecoveryJournal.js';
test('second offline reopen adds new edits without losing the original pending baseline',()=>{
 const first={...base,cards:[{...card,gross:[4,5,'']}]};
 const second={...base,cards:[{...card,gross:[4,5,6]}]};
 const existing=buildScoreRecoveryJournal(base,first),delta=buildScoreRecoveryJournal(first,second);
 const combined=extendScoreRecoveryJournal(existing,delta);
 assert.deepEqual(combined.patches[0].before.gross,[4,'','']);
 assert.deepEqual(combined.patches[0].local.gross,[4,5,6]);
 const cloud={...base,cards:[{...card,gross:[3,'','']}]};
 assert.deepEqual(recoverScoreJournal(cloud,second,combined,store).cards[0].gross,[3,5,6]);
});

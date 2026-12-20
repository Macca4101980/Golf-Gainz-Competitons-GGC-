import test from 'node:test';
import assert from 'node:assert/strict';
import {buildEclecticScorecard} from '../src/eclecticScorecard.js';
import {eclecticBestGross} from '../src/eclectic.js';
const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
const competition={format:'eclectic',holesMode:'18',roundSchedule:[{id:'d1'},{id:'d2'},{id:'d3'}]};

test('four independent cards show source rounds, current totals and eclectic totals without mutation',()=>{
 for(const ph of [0,8,18,-2]){
  const card={playingHandicap:ph,eclecticDayId:'d3',gross:[3,6,...Array(16).fill('')],eclecticRounds:[{round:1,scheduleId:'d1',gross:Array(18).fill(5)},{round:2,scheduleId:'d2',gross:[4,4,...Array(16).fill(5)]}]};
  const before=structuredClone(card),preview=buildEclecticScorecard(card,competition,holes,ph);
  assert.deepEqual(preview.best.map(h=>h.gross),eclecticBestGross(card,18));
  assert.equal(preview.best[0].round,3);assert.equal(preview.best[1].round,2);assert.equal(preview.best[2].round,1);
  assert.equal(preview.current.gross,9);assert.equal(preview.current.entered,2);assert.equal(preview.overall.gross,87);assert.equal(preview.overall.net,87-ph);
  assert.deepEqual(card,before);
 }
});
test('paid-day preview includes a draft improvement without publishing it on the leaderboard',()=>{
 const card={eclecticDayId:'d2',eclecticStarts:['d1','d2'],gross:[3],eclecticRounds:[{round:1,scheduleId:'d1',gross:Array(18).fill(5)}]};
 const preview=buildEclecticScorecard(card,competition,holes,8);
 assert.equal(preview.best[0].round,2);assert.equal(preview.best[0].gross,3);assert.equal(preview.best[0].net,2);
 assert.equal(preview.overall.gross,88);assert.equal(eclecticBestGross(card,18)[0],5);
});
test('scheduled round numbers survive skipped days; ties retain the original source',()=>{
 const card={eclecticDayId:'d3',gross:[4,3],eclecticRounds:[{round:2,scheduleId:'d2',gross:[4,5]}]};
 const preview=buildEclecticScorecard(card,competition,holes,0);
 assert.equal(preview.best[0].round,2);assert.equal(preview.best[1].round,3);
});
test('blank and N/R holes stay distinct and a later valid score replaces N/R',()=>{
 let card={gross:[0,'',4],eclecticRounds:[{round:1,gross:[0,'',0]}]};
 let preview=buildEclecticScorecard(card,{},holes,18);
 assert.equal(preview.best[0].noReturn,true);assert.equal(preview.best[1],null);assert.equal(preview.best[2].gross,4);
 assert.equal(preview.current.entered,2);assert.equal(preview.current.noReturn,true);assert.equal(preview.overall.noReturn,true);
 card={...card,gross:[3,'',4]};preview=buildEclecticScorecard(card,{},holes,18);
 assert.equal(preview.overall.noReturn,false);assert.equal(preview.overall.gross,7);assert.equal(preview.overall.net,5);
 assert.equal(buildEclecticScorecard(null,{},holes,0).current.entered,0);
});
test('nine-hole selection and actual net totals also work for gross eclectic',()=>{
 const preview=buildEclecticScorecard({gross:Array(18).fill(4)},{...competition,holesMode:'back9',eclecticScoring:'gross'},holes,18);
 assert.equal(preview.current.gross,36);assert.equal(preview.current.net,27);assert.equal(preview.overall.total,9);
});
test('submitted day never counts a stale draft again',()=>{
 const preview=buildEclecticScorecard({eclecticDayId:'d2',gross:Array(18).fill(1),eclecticRounds:[{round:2,scheduleId:'d2',gross:Array(18).fill(4)}]},competition,holes,0);
 assert.equal(preview.current.entered,0);assert.equal(preview.overall.gross,72);
});

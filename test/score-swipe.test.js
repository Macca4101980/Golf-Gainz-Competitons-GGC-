import test from 'node:test';
import assert from 'node:assert/strict';
import {revealsScoreClear} from '../src/scoreSwipe.js';
import {scoreCard} from '../src/scoring.js';
import {isEnteredHoleScore,isNoReturnScore} from '../src/scoreInput.js';

test('clear requires a deliberate left swipe, not scrolling, a tap or a right swipe',()=>{
 assert.equal(revealsScoreClear(-60,10),true);
 for(const [x,y] of [[-54,0],[-60,60],[0,100],[60,0],[0,0]])assert.equal(revealsScoreClear(x,y),false);
});

test('cleared scores remove points and completed holes while N/R remains an entered hole',()=>{
 const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
 const c={id:'c',course:'course',tee:'Green',format:'stableford',holesMode:'18',handicapAllowance:100};
 const card={id:'card',compId:'c',playerId:'p',playingHandicap:0,gross:[4,0,...Array(16).fill('')]};
 const state={players:[{id:'p',hi:0}],courses:[{id:'course',tees:[{name:'Green',slope:113,rating:72,holes}]}],cards:[card]};
 assert.equal(scoreCard(card,c,state).complete,2);
 assert.equal(scoreCard(card,c,state).points,2);
 const cleared={...card,gross:['',0,...Array(16).fill('')]};
 assert.equal(scoreCard(cleared,c,state).complete,1);
 assert.equal(scoreCard(cleared,c,state).points,0);
 assert.equal(isEnteredHoleScore(''),false);
 assert.equal(isNoReturnScore(''),false);
 assert.equal(isEnteredHoleScore(0),true);
});

import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ScoreScreen} from '../../src/main.jsx';
import {FORMAT_RULES} from '../../src/scoring.js';
const p=new URLSearchParams(location.search),format=p.get('format')||'stableford',count=Number(p.get('players'))||4,setup=p.get('setup')==='true';
const players=Array.from({length:4},(_,i)=>({id:`qa-player-${i+1}`,name:['Anthony Example','Daniel Example','Alex Example','Jordan Example'][i],hi:[7.6,17.1,3.2,24.6][i],authUserId:`qa-user-${i+1}`}));
const ids=players.slice(0,count).map(x=>x.id),holes=Array.from({length:18},(_,i)=>({n:i+1,par:i===2?3:i===5?5:4,si:i+1,yards:350}));
const c={id:`qa-mobile-${format}-${count}-${p.get('stats')}-${setup}`,name:`${format==='winter-league'?'Winter League':FORMAT_RULES[format]?.name||format} · Synthetic round`,format:format==='winter-league'?'4bbb-stableford':format,societyId:'qa-group',status:'live',starts:'2020-01-01T06:00:00Z',ends:'2099-12-31T18:00:00Z',course:'qa-course',tee:'Green',holesMode:p.get('holes')||'18',handicapAllowance:90,entries:ids,pairingMode:'on-day',eclecticScoring:p.get('nett')==='true'?'nett':'gross',eclecticRounds:4,
 courseSnapshot:{id:'qa-course',name:'Synthetic Golf Club',tee:{name:'Green',rating:72,slope:113,holes}},
 pairs:[{id:'qa-pair-a',ids:ids.slice(0,2)},{id:'qa-pair-b',ids:ids.slice(2)}].filter(x=>x.ids.length===2),
 roundGroups:setup?[]:[{id:'qa-round',playerIds:ids,startedAt:'2026-12-20T06:00:00Z',startedBy:ids[0],teamGross:holes.map((h,i)=>i<3?h.par:''),selectedDrivePlayerIds:holes.map((_,i)=>ids[i%ids.length]),teamPlayingHandicap:7.4,firstTeePlayerId:ids[0]}],minimumDrivesPerPlayer:3,scrambleRanking:'decimal'};
const state={version:3,players,societies:[{id:'qa-group',name:'Synthetic test group',ownerId:'qa-owner',admins:[],members:players.map(x=>x.id)}],courses:[],leagues:[],cards:setup?[]:ids.map((id,i)=>({id:`${c.id}-card-${id}`,compId:c.id,societyId:c.societyId,playerId:id,courseId:c.course,tee:'Green',gross:holes.map((h,n)=>n<3?h.par+(i%2):''),playingHandicap:[7,15,3,22][i],handicapIndexUsed:players[i].hi,eclecticRounds:format==='eclectic'?[{round:1,gross:holes.map(h=>h.par+1)}]:[],submitted:false})),comps:[c],audit:[],identityLinks:{},oom:{},settings:{},deletedCompIds:[],deletedCardIds:[]};
function Fixture(){const [current,setCurrent]=useState(state);return <><div id="qa-ready" data-format={format} style={{background:'#17341c',color:'#c9efcb',padding:5,fontSize:11,textAlign:'center'}}>SYNTHETIC SCREEN TEST · no competition data changes</div><ScoreScreen c={current.comps[0]} state={current} setState={setCurrent} me={players[0]} auth={{user:{id:'qa-user-1'}}} setCloud={()=>{}} back={()=>location.reload()}/></>;}
createRoot(document.getElementById('root')).render(<Fixture/>);

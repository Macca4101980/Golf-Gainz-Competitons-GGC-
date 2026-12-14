import React from 'react';
import {Trophy} from 'lucide-react';
import TileLabel from './NavigationTile.jsx';
import {swindleBaseHandicap} from './swindle.js';
import {swindleWeekLabel} from './historicalSwindle.js';

export function SwindleSection({title,children,open=false}){
 return <details className="card swindleSection" open={open}><summary><TileLabel icon={Trophy} title={title}/></summary><div className="swindleSectionBody">{children}</div></details>;
}

export function SwindleHandicaps({league,state,history,archived=false}){
 if(archived)return <SwindleSection title="HANDICAP LEADERBOARD"><p className="swindleTableHelp">Historical playing handicaps and handicap adjustments were not supplied with the 2025 results. They cannot be reconstructed from nine-hole totals.</p></SwindleSection>;
 const current=history.events.find(e=>!e.active)||history.events.at(-1);
 const players=(league.memberIds||[]).map(id=>{
  const player=state.players.find(p=>p.id===id);
  const offset=(current?(current.active?current.after:current.before):history.offsets)?.[id]||0;
  const guest=(current?.competition.swindleGuestIds||[]).includes(id);
  const played=current&&!current.active?current.rows.find(r=>r.playerId===id):null;
  const ph=current?(played?.playingHandicap??swindleBaseHandicap(league,current.competition,state,id)+(guest?-history.rules.guestDeduction:offset)):null;
  return {id,player,offset,guest,ph};
 }).filter(r=>r.player).sort((a,b)=>(a.ph??Infinity)-(b.ph??Infinity)||a.player.name.localeCompare(b.player.name));
 return <SwindleSection title="HANDICAP LEADERBOARD"><p className="swindleTableHelp">{current?`${current.active?'Next-round indication on the latest event’s course':swindleWeekLabel(current.competition)} · Roll-up playing handicaps`:'Playing handicaps appear once an event and course are configured.'} · Tap a golfer for history.</p>
 {players.map(r=><details className="swindleHandicapPlayer" key={r.id}><summary><span><b>{r.player.name}</b><small>{r.guest?'Guest allowance · no carryover':`Local adjustment ${r.offset>0?'+':''}${r.offset}`}</small></span><strong>{r.ph??'—'}</strong></summary><div>{history.events.map(e=>{
  const row=e.rows.find(row=>row.playerId===r.id);if(!row)return null;
  const change=e.adjustments.find(a=>a.playerId===r.id);
  return <p key={e.competition.id}><b>{swindleWeekLabel(e.competition)}</b> · played off {row.playingHandicap} · {e.active?`adjustment ${change?.adjustment>0?'+':''}${change?.adjustment||0}${change?.reason?' · '+change.reason:''}`:'Awaiting final results'}{row.guest?' · guest, no carryover':''}</p>;
 })}</div></details>)}
 </SwindleSection>;
}

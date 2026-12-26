import {isHistoricalSwindle} from './historicalSwindle.js';
import SwindleMoneyManager from './SwindleMoneyManager.jsx';
import {isSwindle} from './swindleRules.js';
import React,{useState} from 'react';
import {seasonMoneyLedger} from './seasonMoney.js';
const money=p=>`£${(p/100).toFixed(2)}`;
export default function SeasonMoneyManager(props){return (isHistoricalSwindle(props.league)||isSwindle(props.league))?<SwindleMoneyManager key={props.league.id} {...props}/>:<StandardSeasonMoneyManager {...props}/>;}
function StandardSeasonMoneyManager({state,setState,league,me}){
 const [error,setError]=useState('');const ledger=seasonMoneyLedger(state,league),cfg=ledger.cfg;
 const update=fn=>setState(s=>({...s,leagues:s.leagues.map(l=>l.id===league.id?{...fn(l),updatedAt:new Date().toISOString()}:l)}));
 function payment(id){const amount=prompt('Amount paid to this golfer (£):');if(amount==null)return;const pence=Math.round(Number(amount)*100);if(!Number.isFinite(pence)||pence<=0)return setError('Enter a positive payment amount.');const key=crypto.randomUUID();update(l=>({...l,moneyPaymentsById:{...l.moneyPaymentsById,[key]:{id:key,playerId:id,amountPence:pence,at:new Date().toISOString(),recordedBy:me.id,description:'Season prize payment'}}}));setError('')}
 return <div className="card"><h3>SEASON MONEY</h3><p>Only complete, released event results earn prizes. Tied prizes and team prizes are shared; recorded payments stay on the ledger after result corrections.</p>
 <div className="grid">{[['entryFee','Season entry fee per golfer'],['runningCostPerPlayer','Running costs per season entrant (£)'],['twosFee','Season 2s fee per golfer'],['weeklyPrizePerPlayer','Event winner prize per golfer'],['finalFirst','Season first place share (%)']].map(([key,label])=><label key={key}>{label}<input type="number" min="0" step={key==='finalFirst'?'1':'0.01'} max={key==='finalFirst'?100:undefined} value={cfg[key]} onChange={e=>{const value=Math.max(0,+e.target.value);if((key==='runningCostPerPlayer'&&value>cfg.entryFee)||(key==='entryFee'&&value<cfg.runningCostPerPlayer))return setError('Running costs cannot exceed the entry fee.');setError('');update(l=>({...l,moneySettings:{...cfg,[key]:value}}))}}/></label>)}</div>
 {ledger.overBudget&&<p role="alert">Event prizes exceed the entry fund. Payments are capped to the available fund; reduce prizes or increase the entry fee.</p>}
 {ledger.forecast.runningCosts>0&&<p>{money(ledger.forecast.runningCosts*100)} running costs reserved, excluded from the prize fund.</p>}
 <p>Received {money(ledger.receivedPence)} · Expected bank {money(ledger.bankPence)} · Season prize fund {money(ledger.forecast.seasonEndingFund*100)}</p>
 {[...ledger.balances.values()].map(row=><details className="card" key={row.playerId}><summary>{row.name} · earned {money(row.earnedPence)} · paid {money(row.paidPence)} · owed {money(row.owedPence)}{row.overpaidPence?` · overpaid ${money(row.overpaidPence)}`:''}</summary><label className="check"><input type="checkbox" checked={!!league.moneyPaidIn?.[row.playerId]} onChange={e=>{const paid=e.target.checked;update(l=>({...l,moneyPaidIn:{...l.moneyPaidIn,[row.playerId]:paid}}))}}/> Entry and 2s fee received ({money(ledger.entryDuePence)})</label>{row.prizes.map(p=><p key={p.key}>{p.reason}: {money(p.amountPence)}</p>)}{row.history.map(p=><p key={p.id}>{new Date(p.at).toLocaleDateString('en-GB')}: paid {money(p.amountPence)}</p>)}<button className="secondary" onClick={()=>payment(row.playerId)}>RECORD PAYMENT</button></details>)}
 <details><summary>2s and carryovers</summary>{ledger.twosLedger.map(w=><p key={w.competition.id}>{w.competition.name} · pot {money(w.potPence)} · {w.hits.length} twos · carry {money(w.carryPence)}</p>)}</details>{error&&<p role="alert">{error}</p>}</div>;
}

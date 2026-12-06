import React,{useState,useMemo} from 'react';
import {leagueCountingView} from './countingView.js';
export function useCountingView(league,state){
 const [showAll,setShowAll]=useState(false);
 const view=useMemo(()=>leagueCountingView(league,state,showAll),[league,state,showAll]);
 return {...view,setShowAll};
}
export default function CountingRoundsToggle({view}){
 if(!view.hasChoice)return <p className="countingRoundsSummary">{view.title}</p>;
 return <div className="countingRoundsControl"><div className="countingRoundsToggle" role="group" aria-label="Leaderboard counting scores"><button type="button" aria-pressed={!view.all} onClick={()=>view.setShowAll(false)}>Best {view.best} of {view.available}</button><button type="button" aria-pressed={view.all} onClick={()=>view.setShowAll(true)}>All {view.available} round{view.available===1?'':'s'}</button></div>{view.all&&<small>All-rounds view · official standings use best {view.best} of {view.available}</small>}</div>;
}

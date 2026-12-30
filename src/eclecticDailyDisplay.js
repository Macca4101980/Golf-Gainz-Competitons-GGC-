import {scoreCard,formatResult,compareLeaderboardResults} from './scoring.js';
export function eclecticDailyResult(card,c,state){
 const format=c.eclecticScoring==='gross'?'gross-stroke':'stroke';
 const r=scoreCard(card,{...c,format},state);
 const pickedUp=r.holes.filter(h=>h.active&&h.noReturn).length;
 return {...r,pickedUp,noReturn:false,dayFormat:format};
}
export function eclecticDailyLabel(r){
 if(!r.complete)return 'Not started';
 if(r.pickedUp)return r.pickedUp+' picked up · '+(r.complete-r.pickedUp)+' scored';
 return formatResult(r,r.dayFormat);
}
export function compareEclecticDaily(a,b){
 return Number(!!a.pickedUp)-Number(!!b.pickedUp)||Number(!a.complete)-Number(!b.complete)||compareLeaderboardResults(a,b,a.dayFormat);
}

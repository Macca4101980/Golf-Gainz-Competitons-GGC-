import {publicVisibility} from './resultVisibility.js';
// Display projections only: every Eclectic day still saves to its original
// parent card, start ledger and composite result. Never persist these objects.
export function competitionRoundCards(c){
 if(c.format!=='eclectic'||!c.roundSchedule?.length)return [c];
 return c.roundSchedule.map((day,index)=>({...c,id:`${c.id}:day:${day.id}`,parentCompetitionId:c.id,roundId:day.id,
  name:`${c.name} (${day.name||`Day ${index+1}`})`,roundName:day.name||`Day ${index+1}`,starts:day.starts,ends:day.ends,days:1,roundSchedule:undefined}));
}
export function eclecticDayScorecards(c,dayId,state,now=Date.now()){
 const day=c.roundSchedule?.find(d=>d.id===dayId),visibility=publicVisibility(c,now);
 if(!day||visibility.visibleThrough===0||now<Date.parse(day.starts))return [];
 return (state.cards||[]).filter(card=>card.compId===c.id).flatMap(card=>{
  const saved=card.eclecticRounds?.find(round=>round.scheduleId===dayId);
  const draft=!saved&&card.eclecticDrafts?.find(round=>round.scheduleId===dayId);
  const current=!saved&&!draft&&card.eclecticDayId===dayId&&(!c.dailyEntryPence||card.eclecticStarts?.includes(dayId));
  if(!saved&&!draft&&!current)return [];
  const source=saved||draft||card;
  return [{...card,...((saved||draft)?{playingHandicap:source.playingHandicap??card.playingHandicap,handicapIndexUsed:source.handicapIndexUsed??card.handicapIndexUsed,courseHandicap:source.courseHandicap??card.courseHandicap}:{}),
   gross:(source.gross||[]).map((value,i)=>i<visibility.visibleThrough?value:''),eclecticRounds:undefined,submitted:!!saved,autoClosed:!!draft||!!saved?.autoClosed||(!saved&&now>=Date.parse(day.ends))}];
 });
}

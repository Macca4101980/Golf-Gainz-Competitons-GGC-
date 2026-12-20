import {supportsPersonalStats} from './statsEligibility.js';
import {publicVisibility} from './resultVisibility.js';
import {competitionCourse} from './competitionCourse.js';

export function exportableCompetition(c){
 return supportsPersonalStats(c)&&!['draft','cancelled','deleted'].includes(c.status);
}
export function roundSummary(row,c){
 return {competition_id:row.competition_id,round_key:row.round_key,
  competition_name:c.name||null,format:c.format};
}
function roundCard(c,card,key){
 if(!card)return null;
 if(c.format!=='eclectic')return key==='round-1'?card:null;
 const archived=(card.eclecticRounds||[]).find(r=>r.scheduleId===key||
  (!r.scheduleId&&key===`round-${r.round}`));
 if(archived)return {...card,...archived,submitted:true};
 if(card.eclecticDayId===key)return {...card,submitted:false,submittedAt:null};
 if(!c.roundSchedule?.length&&key===`round-${(card.eclecticRounds||[]).length+1}`)
  return {...card,submitted:false,submittedAt:null};
 return null;
}
const number=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?Number(value):null;
const text=value=>typeof value==='string'?value:null;
const integer=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max?value:null;
function statsData(data={},par){
 return {
  tee_shot_result:par!==3&&['fairway','left','right','penalty'].includes(data.teeShot)?data.teeShot:null,
  green_in_regulation:typeof data.gir==='boolean'?data.gir:null,
  putts:integer(data.putts,20),penalty_shots:integer(data.penalties,20),
  tee_club:text(data.teeClub),approach_club:text(data.approachClub),
  first_putt_distance_ft:integer(data.firstPuttFeet,300),
  note:typeof data.note==='string'?data.note.slice(0,500):null,
 };
}
export function projectRound({metadata,competition:c,card,courses=[],stats,now=Date.now()}){
 const played=roundCard(c,card,metadata.round_key);
 const {course,tee,holes,fromSnapshot}=competitionCourse(c,{courses},played||card);
 const visibility=publicVisibility(c,now),byHole=new Map(stats
  .filter(r=>r.player_id===metadata.player_id).map(r=>[r.hole_number,r]));
 const sourceHoles=holes.length?holes:Array.from({length:card?.gross?.length===9?9:18},()=>({}));
 const selected=sourceHoles.map((h,i)=>({h,i})).filter(({i})=>
  c.holesMode==='front9'?i<9:c.holesMode==='back9'?i>=9:true);
 const data=selected.map(({h,i})=>{
  const withheld=i>=visibility.visibleThrough,raw=played?.gross?.[i];
  const gross=number(raw),nr=raw===0||String(raw??'').trim()==='0';
  const scoreStatus=withheld?'withheld':nr?'no_return':gross!==null&&gross>0?'recorded':'not_recorded';
  const stat=statsData(withheld?{}:byHole.get(i+1)?.data,h.par);
  return {hole_number:i+1,par:number(h.par),stroke_index:number(h.si),
   length:number(h.yards),gross_strokes:scoreStatus==='recorded'?gross:null,
   score_status:scoreStatus,stats_recorded:Object.values(stat).some(v=>v!==null),
   stats_updated_at:withheld?null:byHole.get(i+1)?.updated_at||null,stats:stat};
 });
 return {...roundSummary(metadata,c),player_id:metadata.player_id,
  round_status:played?(played.submitted?'submitted':'in_progress'):'scorecard_unavailable',
  submitted_at:played?.submitted?text(played.submittedAt):null,
  provisional:visibility.provisional,visible_through_hole:visibility.visibleThrough,
  course:{id:course?.id||null,name:course?.name||null,tee_name:tee?.name||null,
   distance_unit:course?.distanceUnit==='metres'?'metres':'yards',
   course_rating:Number(tee?.rating)>0?number(tee.rating):null,slope_rating:Number(tee?.slope)>0?number(tee.slope):null,
   context_source:fromSnapshot?'competition_snapshot':course?'course_library':'unavailable'},
  handicap_index:number(played?.handicapIndexUsed),course_handicap:number(played?.courseHandicap),
  playing_handicap:number(played?.playingHandicap),holes:data};
}

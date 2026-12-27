import {eclecticPreviewGross} from './eclectic.js';
import {competitionCourse} from './competitionCourse.js';
import {scoreCard} from './scoring.js';

export function eclecticPreviewTotals(card,competition,state){
 const holes=competitionCourse(competition,state,card).holes;
 const total=holes.filter((_,i)=>competition.holesMode==='front9'?i<9:competition.holesMode==='back9'?i>=9:true).length;
 if(!card)return {daily:{complete:0,total},overall:{complete:0,total}};
 const stroke={...competition,format:'stroke'};
 return {
  daily:{...scoreCard(card,stroke,state),total},
  overall:{...scoreCard({...card,gross:eclecticPreviewGross(card,holes.length)},stroke,state),total}
 };
}

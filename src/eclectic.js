import {activeEclecticDay,scoringWindowError} from './roundSchedule.js';
import { isEnteredHoleScore } from './scoreInput.js';

export function eclecticCompletedRounds(card) {
  return Array.isArray(card?.eclecticRounds) ? card.eclecticRounds : [];
}

// Archived drafts are deliberately not submitted rounds and cannot affect prizes.
export function eclecticArchivedDrafts(card) {
  return Array.isArray(card?.eclecticDrafts) ? card.eclecticDrafts : [];
}

// Keep the source round of the lowest returned gross score (first on a tie).
export function eclecticBestHole(card,index) {
  return eclecticCompletedRounds(card).reduce((best,round)=>{
    const gross=Number(round.gross?.[index]);
    return gross>0&&(!best||gross<best.gross)?{gross,round:round.round,scheduleId:round.scheduleId}:best;
  },null);
}

export function eclecticPreviewGross(card,holeCount) {
  return Array.from({length:holeCount},(_,i)=>{
    const historical=eclecticBestHole(card,i)?.gross;
    const current=card?.gross?.[i];
    const positive=[historical,current].map(Number).filter(n=>n>0);
    return positive.length?Math.min(...positive):isEnteredHoleScore(current)||eclecticCompletedRounds(card).some(r=>isEnteredHoleScore(r.gross?.[i]))?0:'';
  });
}

export function eclecticRoundNumber(card) {
  return eclecticCompletedRounds(card).length + 1;
}

export function eclecticRoundsRemaining(card, competition) {
  if(competition?.dailyEntryPence)return competition.roundSchedule.filter(day=>Date.parse(day.ends)>Date.now()&&!eclecticCompletedRounds(card).some(r=>r.scheduleId===day.id)).length;
  if(competition?.roundSchedule?.length)return competition.roundSchedule.filter(day=>!eclecticCompletedRounds(card).some(r=>r.scheduleId===day.id)).length;
  return Math.max(0, Math.max(2, Number(competition?.eclecticRounds) || 3) - eclecticCompletedRounds(card).length);
}

export function eclecticRoundComplete(card, selectedIndexes) {
  return selectedIndexes.every(index => isEnteredHoleScore(card?.gross?.[index]));
}

export function eclecticSourceRounds(card, includeCurrent = true) {
  const rounds = [...eclecticCompletedRounds(card)];
  if (!card?.eclecticStarts && includeCurrent && (card?.gross || []).some(isEnteredHoleScore)) {
    rounds.push({ round: rounds.length + 1, gross: card.gross });
  }
  return rounds;
}

export function eclecticBestGross(card, holeCount, includeCurrent = true) {
  const rounds = eclecticSourceRounds(card, includeCurrent);
  return Array.from({ length: holeCount }, (_, index) => {
    const entered = rounds.map(round => round?.gross?.[index]).filter(isEnteredHoleScore);
    const scores = entered.map(Number).filter(score => score > 0);
    if (scores.length) return Math.min(...scores);
    return entered.length ? 0 : '';
  });
}

export function prepareEclecticDay(card,competition,now=Date.now()) {
 const day=activeEclecticDay(competition,now);
 if(!day)throw Error('No Eclectic day is open for scoring.');
 if(eclecticCompletedRounds(card).some(r=>r.scheduleId===day.id))throw Error('This day has already been submitted.');
 if(card.eclecticDayId===day.id)return card;
 const oldDay=competition.roundSchedule.find(d=>d.id===card.eclecticDayId);
 const rounds=eclecticCompletedRounds(card);
 const archive=!competition.dailyEntryPence && (card.gross||[]).some(isEnteredHoleScore)?[{round:oldDay?competition.roundSchedule.indexOf(oldDay)+1:rounds.length+1,scheduleId:oldDay?.id||'legacy-draft',gross:[...card.gross],autoClosed:true,submittedAt:oldDay?.ends||new Date(now).toISOString()}]:[];
 const preserveDraft=competition.dailyEntryPence&&oldDay&&card.eclecticStarts?.includes(oldDay.id)&&!rounds.some(r=>r.scheduleId===oldDay.id)&&(card.gross||[]).some(isEnteredHoleScore);
 const drafts=eclecticArchivedDrafts(card);
 const savedDrafts=preserveDraft?[...drafts.filter(r=>r.scheduleId!==oldDay.id),{
  round:competition.roundSchedule.indexOf(oldDay)+1,scheduleId:oldDay.id,name:oldDay.name,
  gross:[...card.gross],playingHandicap:card.playingHandicap,courseHandicap:card.courseHandicap,
  handicapIndexUsed:card.handicapIndexUsed,closedAt:oldDay.ends,autoClosed:true
 }]:drafts;
 return {...card,...(preserveDraft?{eclecticDrafts:savedDrafts}:{}),eclecticRounds:[...rounds,...archive],eclecticDayId:day.id,gross:Array(card.gross?.length||18).fill(''),submitted:false,submittedAt:null};
}
export function submitEclecticRound(card, competition, selectedIndexes, details = {}) {
 if(competition.dailyEntryPence && (!card.eclecticStarts?.includes(card.eclecticDayId)||card.eclecticDayId!==activeEclecticDay(competition)?.id))
   throw Error('Start this paid day before submitting.');
 const stamp=details.submittedAt||new Date().toISOString();
 const day=competition.roundSchedule?.length?activeEclecticDay(competition,stamp):null;
 if(competition.roundSchedule?.length){
  const error=scoringWindowError(competition,stamp);if(error)throw Error(error);
  if(!day||card.eclecticDayId!==day.id)throw Error('Enter scores for the currently open day before submitting.');
  if(eclecticCompletedRounds(card).some(r=>r.scheduleId===day.id))throw Error('This day has already been submitted.');
 }

  if (!eclecticRoundsRemaining(card, competition)) throw new Error('ECLECTIC_COMPLETE');
  if (!eclecticRoundComplete(card, selectedIndexes)) throw new Error('ECLECTIC_ROUND_INCOMPLETE');
  const rounds = eclecticCompletedRounds(card);
  const round = day?competition.roundSchedule.indexOf(day)+1:rounds.length + 1;
  const submittedAt = details.submittedAt || new Date().toISOString();
  const eclecticRounds = [...rounds, {
    round,
    ...(day?{scheduleId:day.id,name:day.name}:{}),
    gross: [...(card.gross || [])],
    submittedAt,
    submittedBy: details.submittedBy || null,
    handicapIndexUsed: card.handicapIndexUsed,
    courseHandicap: card.courseHandicap,
    playingHandicap: card.playingHandicap,
  }];
  const complete = competition.dailyEntryPence?day.id===competition.roundSchedule.at(-1).id:competition.roundSchedule?.length?competition.roundSchedule.every(d=>eclecticRounds.some(r=>r.scheduleId===d.id)):eclecticRounds.length >= Math.max(2, Number(competition?.eclecticRounds) || 3);
  return {
    ...card,
    eclecticRounds,
    gross: Array.from({ length: card.gross?.length || 18 }, () => ''),
    submitted: complete,
    submittedAt: complete ? submittedAt : null,
    updatedAt: submittedAt,
    lastEditedBy: details.submittedBy || card.lastEditedBy,
  };
}

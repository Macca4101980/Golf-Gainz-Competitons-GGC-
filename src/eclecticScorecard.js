import {eclecticCompletedRounds} from './eclectic.js';
import {holeStrokes} from './scoring.js';
import {isEnteredHoleScore, isNoReturnScore} from './scoreInput.js';

// Read-only live preview. Paid-day leaderboard eligibility still changes only on submit.
export function buildEclecticScorecard(card, competition, holes, playingHandicap) {
  const completed = eclecticCompletedRounds(card);
  const scheduledIndex = competition.roundSchedule?.findIndex(day => day.id === card?.eclecticDayId) ?? -1;
  const round = scheduledIndex >= 0 ? scheduledIndex + 1 : completed.length + 1;
  const alreadySubmitted = card?.eclecticDayId && completed.some(item => item.scheduleId === card.eclecticDayId);
  const current = alreadySubmitted ? [] : card?.gross || [];
  const sources = [...completed, ...(!alreadySubmitted && current.some(isEnteredHoleScore) ? [{round, gross: current}] : [])];
  const selected = holes.map((_, i) => i).filter(i => competition.holesMode === 'front9' ? i < 9 : competition.holesMode === 'back9' ? i >= 9 : true);
  const best = holes.map((hole, i) => {
    let winner = null;
    for (const [index, source] of sources.entries()) {
      const gross = source.gross?.[i];
      if (!isEnteredHoleScore(gross)) continue;
      const noReturn = isNoReturnScore(gross);
      if (!winner || (!noReturn && (winner.noReturn || Number(gross) < winner.gross))) {
        winner = {round: source.round ?? index + 1, gross: noReturn ? null : Number(gross),
          net: noReturn ? null : Number(gross) - holeStrokes(playingHandicap, hole.si, holes.length), noReturn};
      }
    }
    return winner;
  });
  function totals(values) {
    const entered = selected.filter(i => isEnteredHoleScore(values[i]));
    const noReturn = entered.some(i => isNoReturnScore(values[i]));
    const scored = entered.filter(i => !isNoReturnScore(values[i]));
    return {entered: entered.length, total: selected.length, noReturn,
      gross: scored.reduce((sum, i) => sum + Number(values[i]), 0),
      net: scored.reduce((sum, i) => sum + Number(values[i]) - holeStrokes(playingHandicap, holes[i].si, holes.length), 0)};
  }
  return {round, best, current: totals(current), overall: totals(best.map(score => score ? score.noReturn ? 0 : score.gross : ''))};
}

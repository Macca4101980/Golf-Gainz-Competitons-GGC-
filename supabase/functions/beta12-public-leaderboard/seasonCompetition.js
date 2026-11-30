import { FORMAT_RULES, oomPointsForField, scoreCard, pairScore } from "./scoring.js";
import { competitionCourse } from './competitionCourse.js';
import { competitionPairs, isPairCompetition } from './pairing.js';
import { groupLeaderboard, isGroupFormat,GROUP_FORMAT_RULES } from './groupScoring.js';
import { publicVisibility } from './resultVisibility.js';

const asNumber = (value, fallback = 0) => Number.isFinite(+value) ? +value : fallback;
const completed = (competition) => ["complete", "completed"].includes(competition?.status);

export const SEASON_TEMPLATE_RULES = Object.freeze({
  "club-championship": Object.freeze({
    scoring: "aggregate-gross",
    rounds: 2,
    cut: null,
  }),
  "golf-tour": Object.freeze({
    scoring: "position-points",
    rounds: 4,
    bestCount: 0,
  }),
  "order-of-merit": Object.freeze({
    scoring: "position-points",
    rounds: 8,
    bestCount: 0,
  }),
  "race-to-dubai": Object.freeze({
    scoring: "position-points",
    rounds: 8,
    bestCount: 0,
    eventWeights: {},
    finalEventWeight: 2,
  }),
  "fedex-cup": Object.freeze({
    scoring: "position-points",
    rounds: 8,
    bestCount: 0,
    playoffs: [{ afterRound: 6, fieldSize: 30 }, { afterRound: 7, fieldSize: 10 }],
  }),
  "the-open": Object.freeze({
    scoring: "aggregate-gross",
    rounds: 4,
    cut: { afterRound: 2, fieldSize: 70, includeTies: true },
  }),
});

export function seasonRules(templateId, patch = {}) {
  const base = SEASON_TEMPLATE_RULES[templateId];
  if (!base) return null;
  return {
    ...structuredClone(base),
    ...patch,
    cut: patch.cut === undefined ? structuredClone(base.cut || null) : patch.cut,
    playoffs: patch.playoffs === undefined ? structuredClone(base.playoffs || []) : patch.playoffs,
    eventWeights: { ...(base.eventWeights || {}), ...(patch.eventWeights || {}) },
  };
}

export const isSeasonLeague = record => !!record?.seasonRules;

export function leagueCompetitionPreset(league) {
 const pairs=(league.teams||[]).length?league.teams.map(team=>({...team,ids:[...(team.memberIds||[])]})):(league.batchPairs||[]);
 return {leagueId:league.id,societyId:league.societyId,course:league.course||'',tee:league.tee||'',format:league.format||'stableford',
  handicapAllowance:league.handicapSettings?.allowance??league.handicapAllowance??FORMAT_RULES[league.format||'stableford']?.defaultAllowance??95,
  batchPairs:pairs,roundGroups:league.roundGroups||[],entries:[...(league.memberIds||[])]};
}

export function effectiveSeasonRules(record) {
  const rules = record?.seasonRules || seasonRules(record?.builderTemplateId) || {scoring:'position-points'};
  const modes = {'gross-total':'aggregate-gross','nett-total':'aggregate-nett','nett-par':'nett-par','stableford-total':'stableford-total',position:'position-points'};
  return {...rules, scoring:modes[record?.oomSettings?.mode] || rules.scoring,
    bestCount:record?.oomSettings?.bestCount ?? rules.bestCount ?? 0};
}

const eventOrder = (a,b) => (Date.parse(a.starts)||0)-(Date.parse(b.starts)||0)||String(a.id).localeCompare(String(b.id));
const holeIndexes = (c,state) => competitionCourse(c,state).holes.map((_,i)=>i).filter(i=>c.holesMode==='front9'?i<9:c.holesMode==='back9'?i>=9:true);
const stamp = card => Date.parse(card.updatedAt || card.submittedAt || 0)||0;

// A duplicate must never award points twice or choose a winner by array order.
export function canonicalSeasonState(competition,state) {
  const cards=new Map();
  for(const card of state.cards||[]) {
    if(card.compId!==competition.id||card.deleted||card.mergedIntoCardId)continue;
    const previous=cards.get(card.playerId);
    const rank=c=>[c.submitted?1:0,scoreCard(c,competition,state).complete,stamp(c)];
    const compare=(a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];return String(a.id).localeCompare(String(b.id));};
    if(!previous||compare(card,previous)>0)cards.set(card.playerId,card);
  }
  return {...state,cards:[...(state.cards||[]).filter(c=>c.compId!==competition.id),...cards.values()]};
}

function eventResults(record,competition,state) {
  const projected=canonicalSeasonState(competition,state), indexes=holeIndexes(competition,state), target=indexes.length;
  if(!target)return [];
  const usable=card=>card?.submitted&&scoreCard(card,competition,projected).complete===target;
  const name=ids=>ids.map(id=>state.players?.find(p=>p.id===id)?.name||'Golfer').join(' & ');
  if(isGroupFormat(competition.format)) {
    const rule=GROUP_FORMAT_RULES[competition.format];
    return groupLeaderboard(competition,projected).filter(row=>row.complete===target&&!row.noReturn&&(
      competition.roundGroups?.find(group=>group.id===row.groupId)?.submitted ||
      completed(competition)
    )&&(rule.mode==='team-gross'||row.playerIds.every(id=>usable(projected.cards.find(card=>card.compId===competition.id&&card.playerId===id))))).map(row=>({...row,player:{id:row.groupId,name:row.name},playerId:row.groupId,memberIds:row.playerIds,stableford:row.points}));
  }
  if(isPairCompetition(competition.format)) {
    const aggregate=competition.format.startsWith('aggregate')||competition.format==='multiplier-stableford';
    return competitionPairs(competition).flatMap(pair=>{
      const ids=pair.ids||[], cards=ids.map(id=>projected.cards.find(card=>card.compId===competition.id&&card.playerId===id));
      const ready=cards.filter(usable);
      if(!ready.length||(aggregate&&ready.length!==ids.length))return [];
      const scored={...projected,cards:projected.cards.filter(card=>card.compId!==competition.id||ready.includes(card))};
      const row=pairScore(pair,competition,scored);
      if(row.complete!==target)return [];
      if(competition.format.includes('stroke')&&indexes.some(i=>!ready.some(card=>Number(card.gross?.[i])>0)||(aggregate&&ready.some(card=>Number(card.gross?.[i])<=0))))return [];
      const id=pair.id||[...ids].sort().join(':');
      return [{...row,player:{id,name:pair.name||name(ids)},playerId:id,memberIds:ids,stableford:row.points}];
    });
  }
  return projected.cards.filter(card=>card.compId===competition.id&&usable(card)).map(card=>scoreCard(card,competition,projected))
    .filter(row=>row.player&&!row.noReturn&&Number.isFinite(row.rankValue))
    .map(row=>({...row,playerId:row.player.id,memberIds:[row.player.id],stableford:row.points}));
}

function eventWeight(rules, competition, index, total) {
  const explicit = asNumber(rules.eventWeights?.[competition.id] ?? rules.eventWeights?.[index + 1], NaN);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  if (index === total - 1 && asNumber(rules.finalEventWeight) > 0) return asNumber(rules.finalEventWeight);
  return 1;
}

export function seasonEventRows(record, competition, state, eventIndex = 0, totalEvents = 1, now=Date.now()) {
  const rules = effectiveSeasonRules(record);
  if(['draft','cancelled','deleted'].includes(competition.status)||publicVisibility(competition,now).provisional)return [];
  const rows = eventResults(record,competition,state);
  const lowerWins = rules.scoring === "aggregate-gross" || rules.scoring === "aggregate-nett" || FORMAT_RULES[competition.format]?.lowerWins;
  rows.sort(lowerWins
    ? (a, b) => asNumber(rules.scoring === "aggregate-gross" ? a.gross : a.rankValue) - asNumber(rules.scoring === "aggregate-gross" ? b.gross : b.rankValue)
    : (a, b) => asNumber(b.rankValue) - asNumber(a.rankValue));
  const field=rows.reduce((n,row)=>n+row.memberIds.length,0);
  const points = record.oomSettings?.positionPreset==='fixed'
    ? (record.oomSettings.positionPoints||[10,8,6,4,2])
    : (oomPointsForField(field).length?oomPointsForField(field):[10,8,6,4,2]);
  const weight = eventWeight(rules, competition, eventIndex, totalEvents);
  const score=row=>rules.scoring==='aggregate-gross'?row.gross:row.rankValue;
  return rows.map((row, index) => {
    const start=rows.findIndex(item=>score(item)===score(row)),ties=rows.filter(item=>score(item)===score(row)).length;
    const award=Array.from({length:ties},(_,i)=>asNumber(points[start+i])).reduce((a,b)=>a+b,0)/ties;
    return ({
    playerId: row.player.id,
    player: row.player,
    memberIds:row.memberIds,
    position: start + 1,
    gross: asNumber(row.gross),
    nett: asNumber(row.net),
    stableford: asNumber(row.points),
    value: rules.scoring === "aggregate-gross"
      ? asNumber(row.gross)
      : rules.scoring === "aggregate-nett"
        ? asNumber(row.net)
        : rules.scoring === "stableford-total"
          ? asNumber(row.points)
          : rules.scoring==='nett-par' ? asNumber(row.net)-holeIndexes(competition,state).reduce((sum,i)=>sum+(competitionCourse(competition,state).holes[i]?.par||0),0)
          : award * weight,
    weight,
  });});
}

function cutoffIds(rows, fieldSize, includeTies) {
  const count = Math.max(1, Math.floor(asNumber(fieldSize, rows.length)));
  if (rows.length <= count) return rows.map((row) => row.playerId);
  const selected = rows.slice(0, count);
  if (includeTies) {
    const boundary = selected.at(-1)?.total;
    selected.push(...rows.slice(count).filter((row) => row.total === boundary));
  }
  return selected.map((row) => row.playerId);
}

export function seasonStandings(record, state, {throughRound,now=Date.now()}={}) {
  const rules = effectiveSeasonRules(record);
  const scheduled=(state.comps||[]).filter(c=>c.leagueId===record.id&&c.status!=='cancelled'&&c.status!=='deleted').sort(eventOrder);
  const allowed=throughRound==null?null:new Set(scheduled.slice(0,throughRound).map(c=>c.id));
  const events = (state.comps || [])
    .filter((competition) => competition.leagueId === record.id && (!allowed||allowed.has(competition.id))&&completed(competition)&&!publicVisibility(competition,now).provisional&&!(record.oomSettings?.excludedCompIds||[]).includes(competition.id))
    .sort(eventOrder);
  const byPlayer = new Map();
  events.forEach((competition, eventIndex) => {
    seasonEventRows(record, competition, state, scheduled.findIndex(c=>c.id===competition.id), scheduled.length,now)
      .forEach((row) => {
        const values = byPlayer.get(row.playerId) || [];
        values.push({ ...row, competitionId: competition.id, competitionName: competition.name, eventIndex });
        byPlayer.set(row.playerId, values);
      });
  });
  const lowerWins = ["aggregate-gross", "aggregate-nett",'nett-par'].includes(rules.scoring);
  const bestCount = Math.max(0, Math.floor(asNumber(rules.bestCount)));
  const rows = [...byPlayer].map(([playerId, results]) => {
    const ordered = lowerWins
      ? [...results].sort((a, b) => a.value - b.value)
      : [...results].sort((a, b) => b.value - a.value);
    const counting = bestCount ? ordered.slice(0, bestCount) : ordered;
    return {
      playerId,
      player: results[0]?.player,
      memberIds:results[0]?.memberIds||[playerId],
      eligible:!lowerWins||results.length===events.length,
      played: results.length,
      total: counting.reduce((sum, result) => sum + result.value, 0),
      results,
      countingCompetitionIds: counting.map((result) => result.competitionId),
    };
  }).filter((row) => row.player);
  rows.sort(lowerWins
    ? (a, b) => Number(b.eligible)-Number(a.eligible)||b.played-a.played||a.total - b.total || a.player.name.localeCompare(b.player.name)
    : (a, b) => b.total - a.total || a.player.name.localeCompare(b.player.name));
  rows.forEach((row, index) => { row.position = rows.findIndex(other=>other.eligible===row.eligible&&other.total===row.total&&(!lowerWins||other.played===row.played))+1; });
  const playerAwards=new Map();
  if(!lowerWins)for(const row of rows)for(const result of row.results)for(const id of result.memberIds){
   const awards=playerAwards.get(id)||[];
   awards.push({...result,value:result.value/(record.oomSettings?.teamAward==='each'?1:result.memberIds.length)});
   playerAwards.set(id,awards);
  }
  const playerRows=[...playerAwards].map(([playerId,results])=>{
   const counting=[...results].sort((a,b)=>b.value-a.value).slice(0,bestCount||results.length);
   return {playerId,player:state.players.find(p=>p.id===playerId),played:results.length,total:counting.reduce((n,r)=>n+r.value,0),results};
  }).filter(row=>row.player).sort((a,b)=>b.total-a.total||a.player.name.localeCompare(b.player.name));
  return { rules, events, rows, playerRows, lowerWins, bestCount };
}

export function seasonQualification(record, state, afterRound) {
  const scheduled=(state.comps||[]).filter(c=>c.leagueId===record.id&&!['cancelled','deleted'].includes(c.status)).sort(eventOrder);
  const round = Math.max(1, Math.floor(asNumber(afterRound, scheduled.length)));
  const preceding=scheduled.slice(0,round);
  if(preceding.length!==round||preceding.some(c=>!completed(c)||publicVisibility(c).provisional))return null;
  const standings = seasonStandings(record, state, {throughRound:round});
  const rules = standings.rules;
  const cut = rules.cut?.afterRound === round ? rules.cut : null;
  const playoff = (rules.playoffs || []).find((stage) => stage.afterRound === round);
  const stage = cut || playoff;
  if (!stage || standings.events.length < round) return null;
  return {
    afterRound: round,
    fieldSize: stage.fieldSize,
    includeTies: cut?.includeTies === true,
    playerIds: cutoffIds(standings.rows.filter(row=>row.eligible&&row.played===round), stage.fieldSize, cut?.includeTies === true),
  };
}

export function applySeasonProgression(record, state) {
  const competitions = (state.comps || [])
    .filter((competition) => competition.leagueId === record.id&&!['cancelled','deleted'].includes(competition.status))
    .sort(eventOrder);
  let changed = false;
  const updated = new Map();
  for (const stage of [record.seasonRules?.cut, ...(record.seasonRules?.playoffs || [])].filter(Boolean)) {
    const qualification = seasonQualification(record, state, stage.afterRound);
    if(!qualification)continue;
    for(const next of competitions.slice(stage.afterRound)){
    if (completed(next)) continue;
    const started=(state.cards||[]).some(card=>card.compId===next.id&&(card.gross||[]).some(value=>value!==''&&value!=null));
    if(started)continue;
    const entries = qualification.playerIds;
    if (JSON.stringify(next.entries || []) === JSON.stringify(entries)) continue;
    changed = true;
    updated.set(next.id, {
      ...next,
      entries,
      invites: (next.invites || []).filter((id) => entries.includes(id)),
      seasonQualification: qualification,
      updatedAt: new Date().toISOString(),
    });
    }
  }
  if (!changed) return state;
  return { ...state, comps: (state.comps || []).map((competition) => updated.get(competition.id) || competition) };
}

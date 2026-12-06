import {countingLimit} from './countingRules.js';
import {isHistoricalSwindle,historicalSwindleTables} from './historicalSwindle.js';
import {swindleStandings} from './swindle.js';
import {isSwindle,swindleRules} from './swindleRules.js';
import { FORMAT_RULES, oomPointsForField, scoreCard, pairScore } from "./scoring.js";
import { competitionCourse } from './competitionCourse.js';
import { competitionPairs, isPairCompetition } from './pairing.js';
import { groupLeaderboard, isGroupFormat,GROUP_FORMAT_RULES } from './groupScoring.js';
import { publicVisibility } from './resultVisibility.js';

const asNumber = (value, fallback = 0) => Number.isFinite(+value) ? +value : fallback;
const completed = (competition) => ["complete", "completed"].includes(competition?.status);

export const SEASON_TEMPLATE_RULES = Object.freeze({
  "swindle-rollup": Object.freeze({scoring:"stableford-total",rounds:21,bestCount:8}),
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
  handicapAllowance:(isSwindle(league)?swindleRules(league).allowance:undefined)??league.handicapSettings?.allowance??league.handicapAllowance??FORMAT_RULES[league.format||'stableford']?.defaultAllowance??95,
  roundCourses:league.roundCourses || null,handicapSnapshot:league.seasonRules&&league.handicapSettings?.lockStartingHandicaps!==false?league.startingHandicaps||null:null,batchPairs:pairs,roundGroups:league.roundGroups||[],entries:[...(league.memberIds||[])]};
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
      const results=ready.map(card=>scoreCard(card,competition,scored));
      const totals=key=>indexes.reduce((n,i)=>{const values=results.filter(r=>r.holes[i]?.gross>0).map(r=>r.holes[i][key]);return n+(values.length?(aggregate?values.reduce((n,v)=>n+v,0):Math.min(...values)):0)},0);
      row.gross=totals('gross');row.net=totals('net');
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
  if(isSwindle(record)){
    const event=swindleStandings(record,state,now).events.find(e=>e.competition.id===competition.id);
    return event?.active?event.rows.map(row=>({...row,player:state.players.find(p=>p.id===row.playerId),memberIds:[row.playerId],stableford:row.overall,value:row.overall,position:1+event.rows.filter(other=>other.overall>row.overall).length})):[];
  }
  const rules = effectiveSeasonRules(record);
  if(['draft','cancelled','deleted'].includes(competition.status)||publicVisibility(competition,now).provisional)return [];
  let rows = eventResults(record,competition,state);
  if(['aggregate-gross','aggregate-nett','nett-par'].includes(rules.scoring)){
   const projected=canonicalSeasonState(competition,state),indexes=holeIndexes(competition,state);
   rows=rows.filter(row=>isGroupFormat(competition.format)?!row.noReturn:isPairCompetition(competition.format)?indexes.every(i=>{const cards=row.memberIds.map(id=>projected.cards.find(c=>c.compId===competition.id&&c.playerId===id)).filter(Boolean);return competition.format.startsWith('aggregate')?cards.length===row.memberIds.length&&cards.every(c=>Number(c.gross?.[i])>0):cards.some(c=>Number(c.gross?.[i])>0)}):indexes.every(i=>Number(projected.cards.find(c=>c.compId===competition.id&&c.playerId===row.playerId)?.gross?.[i])>0));
  }
  const lowerWins = ['aggregate-gross','aggregate-nett','nett-par'].includes(rules.scoring) || (rules.scoring==='position-points'&&FORMAT_RULES[competition.format]?.lowerWins);
  const score=row=>rules.scoring==='aggregate-gross'?row.gross:['aggregate-nett','nett-par'].includes(rules.scoring)?row.net:rules.scoring==='stableford-total'?row.points:row.rankValue;
  rows.sort((a,b)=>(lowerWins?1:-1)*(asNumber(score(a))-asNumber(score(b))));
  const field=rows.reduce((n,row)=>n+row.memberIds.length,0);
  const points = record.oomSettings?.positionPreset==='fixed'
    ? (record.oomSettings.positionPoints||[10,8,6,4,2])
    : (oomPointsForField(field).length?oomPointsForField(field):[10,8,6,4,2]);
  const weight = eventWeight(rules, competition, eventIndex, totalEvents);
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
          : rules.scoring==='nett-par' ? asNumber(row.net)-holeIndexes(competition,state).reduce((sum,i)=>sum+(competitionCourse(competition,state).holes[i]?.par||0),0)*(competition.format.startsWith('aggregate')?row.memberIds.length:1)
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
  if(isHistoricalSwindle(record)){
    const result=historicalSwindleTables(record,state),rows=result.tables.overall.map(row=>({...row,eligible:true,results:row.results.map(r=>({...r,value:r.overall}))}));
    return {rules:{scoring:'stableford-total'},events:result.competitions,rows,playerRows:rows,lowerWins:false,bestCount:result.bestCount};
  }
  if(isSwindle(record)){
    const result=swindleStandings(record,state,now),events=result.events.filter(e=>e.active).map(e=>e.competition);
    const rows=result.tables.overall.map(row=>({...row,player:state.players.find(p=>p.id===row.playerId),memberIds:[row.playerId],eligible:true,celebrationEligible:row.eligible,results:row.results.map(r=>({...r,value:r.overall,competitionName:state.comps.find(c=>c.id===r.competitionId)?.name}))})).filter(r=>r.player);
    return {rules:{scoring:'stableford-total'},events,rows,playerRows:rows,lowerWins:false,bestCount:result.rules.bestCount};
  }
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
  const bestCount = record.oomSettings?.cancellationPolicy==='retain-one-discard'?countingLimit(rules.bestCount,scheduled.filter(c=>!(record.oomSettings?.excludedCompIds||[]).includes(c.id)).length,'retain-one-discard'):Math.max(0, Math.floor(asNumber(rules.bestCount)));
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
    const teams=[...(record.teams||[]),...(record.batchPairs||[]),...(record.roundGroups||[])];
    const entries = [...new Set(qualification.playerIds.flatMap(id=>{const team=teams.find(t=>t.id===id);return team?.memberIds||team?.ids||team?.playerIds||[id]}))];
    if (JSON.stringify(next.entries || []) === JSON.stringify(entries)) continue;
    changed = true;
    updated.set(next.id, {
      ...next,
      entries,
      pairs:(next.pairs||[]).filter(p=>(p.ids||[]).every(id=>entries.includes(id))),
      roundGroups:(next.roundGroups||[]).filter(g=>(g.playerIds||[]).every(id=>entries.includes(id))),
      invites: (next.invites || []).filter((id) => entries.includes(id)),
      seasonQualification: qualification,
      updatedAt: new Date().toISOString(),
    });
    }
  }
  if (!changed) return state;
  return { ...state, comps: (state.comps || []).map((competition) => updated.get(competition.id) || competition) };
}

export function validateSeasonRules(rules,record,state){
 const total=Math.max(record.targetCompetitions||0,(state.comps||[]).filter(c=>c.leagueId===record.id&&c.status!=='deleted').length);
 const stages=[rules.cut,...(rules.playoffs||[])].filter(Boolean).sort((a,b)=>a.afterRound-b.afterRound),seen=new Set();
 for(const stage of stages){if(!Number.isInteger(stage.afterRound)||stage.afterRound<1||stage.afterRound>=total||!Number.isInteger(stage.fieldSize)||stage.fieldSize<1||seen.has(stage.afterRound))throw Error('Each cut needs a unique event before the final and a positive whole field size.');seen.add(stage.afterRound)}
 if(stages.some((s,i)=>i&&s.fieldSize>stages[i-1].fieldSize))throw Error('Playoff fields must stay the same size or reduce.');
 if([rules.finalEventWeight||1,...Object.values(rules.eventWeights||{})].some(w=>!Number.isFinite(w)||w<=0||w>100))throw Error('Points weights must be greater than zero and no more than 100.');
 const old=record.seasonRules||{};
 if(JSON.stringify([old.cut,old.playoffs])!==JSON.stringify([rules.cut,rules.playoffs])){
  const scheduled=(state.comps||[]).filter(c=>c.leagueId===record.id).sort(eventOrder);
  const first=Math.min(...[old.cut,...(old.playoffs||[]),...stages].filter(Boolean).map(s=>s.afterRound));
  if(scheduled.slice(first).some(c=>(state.cards||[]).some(card=>card.compId===c.id&&(card.gross||[]).some(v=>v!==''&&v!=null))||(c.roundGroups||[]).some(g=>(g.teamGross||[]).some(v=>v!==''&&v!=null))))throw Error('Qualification rules are locked because a later round has started.');
 }
 return rules;
}

export function seasonScoringModes(league){
 const format=league.format||'stableford',rule=GROUP_FORMAT_RULES[format];
 if(rule?.mode==='team-gross')return ['automatic','position','gross-total','nett-total','nett-par'];
 if(rule||format==='multiplier-stableford')return ['automatic','position','stableford-total'];
 return ['automatic','position','stableford-total','nett-par','gross-total','nett-total'];
}

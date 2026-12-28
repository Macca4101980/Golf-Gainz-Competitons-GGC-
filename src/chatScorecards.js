import { leaderboardHoleVisibility, maskLeaderboardCard, maskLeaderboardCompetition } from './leaderboardVisibility.js';
import { buildRoundTotals } from './roundTotals.js';
import { GROUP_FORMAT_RULES, groupScore, groupDisplayLeaderboard, groupDisplayResult } from './groupScoring.js';
import { displayHoleScore, isEnteredHoleScore } from './scoreInput.js';

// These are read-only timeline entries, derived from saved cards, not chat writes.
// A retry, reconnect, or another viewer cannot create an extra entry.
const individualFormats = new Set([
 'stableford','stroke','gross-stroke','max-score','par-bogey','modified-stableford',
 'waltz','flag','eclectic','quota','skins','sixes','matchplay','nassau',
 '4bbb-stableford','4bbb-stroke','4bbb-match','fourball-match','aggregate-stroke',
 'aggregate-stableford','multiplier-stableford','blind-pairs',
]);
const activeCard = c => c?.submitted === true && !c.deleted && !c.mergedIntoCardId && !c.autoClosedAt && c.finalisationReason !== 'competition-close';
const visibleComp = c => c && !c.deleted && !c.historical && !c.historicalSwindle && !['draft','cancelled','deleted'].includes(c.status);
const recentTime = (stamp, since, now) => {
 const at = Date.parse(stamp);
 return Number.isFinite(at) && at >= since && at <= now;
};
const activeHole = (comp,i) => comp.holesMode === 'front9' ? i < 9 : comp.holesMode === 'back9' ? i >= 9 : true;
const hasScore = (gross,comp) => (gross || []).some((v,i) => activeHole(comp,i) && isEnteredHoleScore(v));
const WINDOW = 14 * 86400000;
const POSTS = 40;

// Keep the release boundary in the projection, not just in the UI. Never
// pass hidden holes to the chat accordion, including on a partial back nine.
function visibleHoleRows(comp, through, details, teamGross, hiddenHoles=[]) {
 const length = details?.length || 0;
 return Array.from({length:Math.min(through,length)},(_,i)=>i)
  .filter(i=>activeHole(comp,i)&&!hiddenHoles.includes(i+1)&&details[i])
  .map(i=>{
   const h=details[i];
   const gross=teamGross ? (isEnteredHoleScore(teamGross[i])?displayHoleScore(teamGross[i]):null)
     : !h.entered?null:h.noReturn?'N/R':h.gross;
   const points=comp.format==='modified-stableford'?h.modifiedPoints:comp.format==='waltz'?h.waltzPoints:h.points;
   return {number:i+1,gross,points:gross==null||teamGross?null:points};
  });
}
const showHolePoints = format => ['stableford','4bbb-stableford','aggregate-stableford','multiplier-stableford','blind-pairs','modified-stableford','waltz','quota'].includes(format)
 || GROUP_FORMAT_RULES[format]?.mode === 'stableford-combine' || format === 'yellow-ball';

export async function readChatScorecards(client, groupId, now = Date.now()) {
 // The same authenticated record reads and RLS rules as Scoring/Results.
 const compRead = await client.from('ggc_records').select('record_id,data')
  .eq('kind','comps').eq('deleted',false).eq('data->>societyId',groupId)
  .order('updated_at',{ascending:false}).limit(120);
 if (compRead.error) throw compRead.error;
 const comps = (compRead.data || []).filter(row => row.data?.id === row.record_id && row.data.societyId === groupId && visibleComp(row.data)).map(row => row.data);
 if (!comps.length) return {comps:[],cards:[],now};
 const since = new Date(now-WINDOW).toISOString();
 const cardRead = await client.from('ggc_records').select('record_id,data')
  .eq('kind','cards').eq('deleted',false).eq('data->>submitted','true')
  .in('data->>compId',comps.map(c=>c.id)).gte('data->>submittedAt',since)
  .order('data->>submittedAt',{ascending:false}).limit(160);
 if (cardRead.error) throw cardRead.error;
 return {comps,cards:(cardRead.data || []).filter(row=>row.data?.id===row.record_id).map(row=>row.data),now};
}

export function chatScorecardEntries(snapshot, context, groupId) {
 if (!snapshot || !groupId) return [];
 const {now, comps, cards} = snapshot, since = now-WINDOW;
 const candidates = [];
 for (const comp of comps) {
  if (comp.societyId !== groupId || !visibleComp(comp)) continue;
  const rule = GROUP_FORMAT_RULES[comp.format];
  const compCards = cards.filter(c=>c.compId===comp.id && activeCard(c));
  if (rule?.mode === 'team-gross') {
   for (const group of comp.roundGroups || []) {
    if (group.id && group.submitted === true && recentTime(group.submittedAt,since,now) && hasScore(group.teamGross,comp))
     candidates.push({key:'team:'+comp.id+':'+group.id, comp, group, at:group.submittedAt});
   }
  } else if (individualFormats.has(comp.format) || rule) {
   for (const card of compCards) {
    if (card.playerId && recentTime(card.submittedAt,since,now) && (hasScore(card.gross,comp) || (comp.format==='eclectic' && card.eclecticRounds?.length)))
     candidates.push({key:'card:'+comp.id+':'+card.playerId, comp, card, at:card.submittedAt});
   }
  }
 }
 // Prefer the latest active card for any legacy pair of duplicate records.
 candidates.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||String(a.card?.id||a.group?.id).localeCompare(String(b.card?.id||b.group?.id)));
 const entries = [], seen = new Set(), totalsByComp = new Map();
 const golfers = context.players || [];
 for (const row of candidates) {
  if (seen.has(row.key) || entries.length >= POSTS) continue;
  const {comp, card, group, at} = row;
  const vis = leaderboardHoleVisibility(comp, now);
  // Do not post even a provisional total before the leaderboard opens.
  if (!vis.visibleThrough) continue;
  const maskedComp = maskLeaderboardCompetition(comp, vis.visibleThrough, vis.hiddenHoles);
  let score, name, holes;
  try {
  if (card) {
   name = golfers.find(p=>p.id===card.playerId)?.name || 'Golfer';
   // Use the app's scoring and Winter League handicap logic, but replace this
   // competition's cached/local cards with confirmed, release-masked cards.
   if (!totalsByComp.has(comp.id)) {
    const namedCards = new Map();
    for (const candidate of candidates) {
     const item = candidate.card;
     if (candidate.comp.id===comp.id && item && !namedCards.has(item.playerId)) namedCards.set(item.playerId,item);
    }
    const confirmed = [...namedCards.values()].map(item=>maskLeaderboardCard(item,vis.visibleThrough,vis.hiddenHoles));
    const state = {...context,players:golfers,comps:[...(context.comps||[]).filter(c=>c.id!==comp.id),maskedComp],
     cards:[...(context.cards||[]).filter(c=>c.compId!==comp.id),...confirmed]};
    const totals = buildRoundTotals(maskedComp,state,[...namedCards.keys()],now);
    totalsByComp.set(comp.id,new Map(totals.individuals.map(item=>[item.id,item.scores.at(-1)])));
   }
   const total = totalsByComp.get(comp.id).get(card.playerId);
   if (total?.entered && total.text!=='—') {
    score = total.text;
    holes = visibleHoleRows(comp,vis.visibleThrough,total.result?.holes,undefined,vis.hiddenHoles);
   }
  } else {
   const masked = maskedComp.roundGroups?.find(g=>g.id===group.id);
   const result = groupScore(masked,maskedComp,{...context,players:golfers});
   name = group.name || (group.playerIds||[]).map(id=>golfers.find(p=>p.id===id)?.name).filter(Boolean).join(' & ') || 'Team';
   if (result?.complete) {
    score = result.noReturn?'N/R':result.lowerWins?`${result.net} net`:`${result.points} pts`;
    if(vis.hiddenHoles&&!result.noReturn){
     const display=groupDisplayLeaderboard(maskedComp,{...context,players:golfers}).find(r=>r.groupId===group.id);
     if(display?.liveNetToPar!==undefined)score=groupDisplayResult(display)+' nett to par';
    }
    holes = visibleHoleRows(comp,vis.visibleThrough,result.holes,masked.teamGross,vis.hiddenHoles);
   }
  }
  } catch { continue; }
  if (!score) continue;
  seen.add(row.key);
  entries.push({id:row.key,eventType:'scorecard',orderTime:at,created_at:at,title:`${name} · ${score}`,
   holes, showHolePoints:!!card&&showHolePoints(comp.format),
   body:`${comp.name} · ${vis.provisional?vis.hiddenHoles?`Provisional (holes ${vis.hiddenHoles.join(', ')} hidden)`:`Provisional (holes ${comp.holesMode==='back9'?10:1}–${Math.min(vis.visibleThrough,comp.holesMode==='front9'?9:18)})`:'Full score'}`});
 }
 return entries;
}

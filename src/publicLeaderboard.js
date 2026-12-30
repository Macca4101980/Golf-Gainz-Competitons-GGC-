import {maskLeaderboardCard,maskLeaderboardCompetition,leaderboardHoleVisibility} from './leaderboardVisibility.js';
import {isHistoricalSwindle,historicalSwindleTables,historicalSwindleRows,historicalSwindlePublicResult} from './historicalSwindle.js';
import {
  canonicalCompetitionState,stabilityRules,compareVersionedRank,
  scoreCard,
  FORMAT_RULES,
  formatResult,
  formatLeaderboardResult,
  compareLeaderboardResults,
  pairScore,
  fourballMatchResult,
} from "./scoring.js";
import { winterLeagueTable } from "./winterLeague.js";
import {leagueDisplayTable,publicVisibility} from './leagueDisplay.js';
export {publicVisibility} from './leagueDisplay.js';
import { groupDisplayLeaderboard, groupDisplayResult, isGroupFormat } from "./groupScoring.js";
import {
  matchPlayResult,
  skinsResult,
  nassauResult,
  quotaResult,
  splitSixesResult,
  sharedBallMatchResult,
} from "./advancedScoring.js";
import {competitionCourse} from "./competitionCourse.js";
import { competitionPairs } from "./pairing.js";
export const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
export function newShareToken(cryptoApi = globalThis.crypto) {
  return Array.from(cryptoApi.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function hashShareToken(token, cryptoApi = globalThis.crypto) {
  if (!TOKEN_PATTERN.test(token)) throw Error("Invalid share link");
  return Array.from(
    new Uint8Array(
      await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export function publicShareUrl(token, base = globalThis.location.href) {
  if (!TOKEN_PATTERN.test(token)) throw Error("Invalid share link");
  const u = new URL(base);
  u.search = "";
  u.hash = "leaderboard=" + token;
  return u.href;
}
export function shareTokenFromHash(hash) {
  return new URLSearchParams(String(hash).replace(/^#/, "")).get("leaderboard");
}
export function buildPublicLeaderboard(c, state, now = Date.now()) {
  state=canonicalCompetitionState(c,state);
  const visibility = leaderboardHoleVisibility(c, now);
  const through = visibility.visibleThrough;
  // All score-bearing sources must be masked, including scramble teamGross.
  const masked = {...state,cards:(state.cards||[]).map(card=>card.compId===c.id?maskLeaderboardCard(card,through,visibility.hiddenHoles):card)};
  const comp = maskLeaderboardCompetition(c,through,visibility.hiddenHoles);
  const totalHoles =
    c.holesMode === "front9" || c.holesMode === "back9" ? 9 : 18;
  const versioned=stabilityRules(c)&&!c.leagueId&&!c.historicalSwindle;
  const courseHoles=versioned?competitionCourse(c,state).holes:[];
  const indexes=courseHoles.map((_,i)=>i).filter(i=>(c.holesMode==='front9'?i<9:c.holesMode==='back9'?i>=9:true));
  const final=!visibility.provisional&&(c.status==='completed'||(['live','scheduled'].includes(c.status)&&now>=Date.parse(c.ends)));
  const row = (ids, r, result, teamId = null) => ({
    ...(versioned?{_rank:r}:{}),
    memberIds: ids.filter(Boolean),
    teamId,
    result: String(result).slice(0, 80),
    complete: Math.min(totalHoles, Math.max(0, Number(r.complete) || 0)),
    totalHoles,
  });
  const matchLabel=(diff,played,decided,side)=>{
    if(!played)return '—';
    if(!diff)return decided?'Match halved':'AS';
    const up=side===0?diff:-diff,left=indexes.length-played;
    if(decided&&left>0)return (up>0?'Won ':'Lost ')+Math.abs(up)+' & '+left;
    return Math.abs(up)+(up>0?' UP':' DOWN');
  };
  let rows = [];
  if (through) {
    const league = (state.leagues || []).find(
      (l) => l.id === c.leagueId && !l.seasonRules && (l.teams || []).length,
    );
    if(c.historicalSwindle){
      rows=visibility.provisional?[]:historicalSwindleRows(c).sort((a,b)=>(b.overall??-1)-(a.overall??-1)).map(r=>row([r.playerId],{complete:Number.isFinite(r.front)&&Number.isFinite(r.back)?18:Number.isFinite(r.front)||Number.isFinite(r.back)?9:0},historicalSwindlePublicResult(r)));
    } else if (league) {
      const week = winterLeagueTable(league, masked, new Date(now)).weekly.find(
        (w) => w.comp.id === c.id,
      );
      rows = (week?.resultsHidden ? [] : week?.rows || []).map((r) =>
        row(
          league.teams.find((t) => t.id === r.teamId)?.memberIds || [],
          r,
          r.points + " pts",
          r.teamId,
        ),
      );
    } else if (c.format === "foursomes-match") {
      const match = sharedBallMatchResult(comp, masked);
      rows = match
        ? match.teams.map((team, i) =>
            row(
              team.playerIds || [],
              { complete: match.played,rankValue:i===0?match.diff:-match.diff,match:true },
              versioned&&c.format!=="nassau"?matchLabel(match.diff,match.played,match.complete,i):stabilityRules(c)&&c.format==="nassau"?[["Front",match.front],["Back",match.back],["Overall",match.overall]].map(([label,v])=>label+" "+(v.up===0?"AS":Math.abs(v.up)+((i===0?v.up:-v.up)>0?" UP":" DOWN"))).join(" · "):match.diff === 0
                ? "AS"
                : Math.abs(match.diff) +
                    ((i === 0 ? match.diff : -match.diff) > 0
                      ? " UP"
                      : " DOWN"),
            ),
          )
        : [];
    } else if (isGroupFormat(c.format)) {
      // Same read-only stroke-index allocation as the in-app team board.
      // A provisional projection must never use the full-round handicap.
      const ended = !["cancelled", "deleted", "draft"].includes(c.status) &&
        (c.status === "completed" || (Number.isFinite(Date.parse(c.ends)) && now >= Date.parse(c.ends)));
      rows = groupDisplayLeaderboard(comp, masked, { final: ended && !visibility.provisional }).map((r) =>
        row(
          r.playerIds || [],
          r,
          r.noReturn?"N/R":r.liveNetToPar !== undefined ? groupDisplayResult(r) + " nett to par" :
            r.lowerWins ? r.net + " net" : r.points + " pts",
        ),
      );
    } else if (
      FORMAT_RULES[c.format]?.category === "pairs" &&
      c.format !== "blind-pairs"
    ) {
      if (["4bbb-match", "fourball-match"].includes(c.format)) {
        const pairs = competitionPairs(c);
        if (pairs.length !== 2)
          throw Error("Set two matchplay pairs before sharing");
        const r = fourballMatchResult(pairs[0], pairs[1], comp, masked);
        rows = pairs.map((p, i) =>
          row(
            p.ids,
            { complete: r.played,rankValue:i===0?r.up:-r.up,match:true },
            versioned?matchLabel(r.up,r.played,r.decided,i):r.up === 0
              ? "AS"
              : Math.abs(r.up) +
                  ((i === 0 ? r.up : -r.up) > 0 ? " UP" : " DOWN"),
          ),
        );
      } else {
        const rs = competitionPairs(c).map((p) => ({
          p,
          r: pairScore(p, comp, masked),
        }));
        const lower = FORMAT_RULES[c.format]?.lowerWins;
        rs.sort((a, b) =>
          (stabilityRules(c)?(Number(!a.r.complete||a.r.noReturn)-Number(!b.r.complete||b.r.noReturn)):0) || (lower ? a.r.rankValue - b.r.rankValue : b.r.rankValue - a.r.rankValue),
        );
        rows = rs.map(({ p, r }) =>
          row(p.ids, r, r.noReturn ? "N/R" : lower ? r.net + " net" : r.points + " pts"),
        );
      }
    } else if (c.format === "blind-pairs") {
      rows = (c.blindDraw?.pairs || [])
        .map((p) => {
          const ids = Array.isArray(p) ? p : p.ids || [];
          const rs = ids.map((id) => {
            const card = masked.cards.find(
              (x) => x.compId === c.id && x.playerId === id,
            );
            return card ? scoreCard(card, comp, masked) : null;
          });
          if (rs.some((r) => !r)) return null;
          return row(
            ids,
            { complete: Math.min(...rs.map((r) => r.complete)),rankValue:rs.reduce((s,r)=>s+r.points,0),holes:rs[0].holes.map((h,i)=>rs.every(r=>r.holes[i]?.entered)?{value:rs.reduce((n,r)=>n+r.holes[i].points,0)}:null) },
            rs.reduce((s, r) => s + r.points, 0) + " pts",
          );
        })
        .filter(Boolean);
      rows.sort((a, b) => parseFloat(b.result) - parseFloat(a.result));
    } else if (c.format === "matchplay" || c.format === "nassau") {
      const match = c.format === "nassau" ? nassauResult(comp, masked) : matchPlayResult(comp, masked);
      rows = match
        ? match.rows.map((r, i) =>
            row(
              [r.player.id],
              { complete: match.played,rankValue:i===0?match.diff:-match.diff,match:true },
              versioned&&c.format!=="nassau"?matchLabel(match.diff,match.played,match.complete,i):stabilityRules(c)&&c.format==="nassau"?[["Front",match.front],["Back",match.back],["Overall",match.overall]].map(([label,v])=>label+" "+(v.up===0?"AS":Math.abs(v.up)+((i===0?v.up:-v.up)>0?" UP":" DOWN"))).join(" · "):match.diff === 0
                ? "AS"
                : Math.abs(match.diff) +
                    ((i === 0 ? match.diff : -match.diff) > 0
                      ? " UP"
                      : " DOWN"),
            ),
          )
        : [];
    } else if (c.format === "skins") {
      const skins = skinsResult(comp, masked);
      rows = skins.rows.map((r) => row([r.player.id], stabilityRules(c)?{...r,complete:skins.played}:r, r.skins + " skins"));
    } else if (c.format === "quota") {
      const results = masked.cards
        .filter((card) => card.compId === c.id)
        .map((card) => quotaResult(card, comp, masked))
        .filter((r) => r.player)
        .sort((a, b) => b.rankValue - a.rankValue);
      rows = results.map((r) => row([r.player.id], r, (r.rankValue >= 0 ? "+" : "") + r.rankValue));
    } else if (c.format === "sixes") {
      const sixes = splitSixesResult(comp, masked);
      rows = sixes.rows.map((r) => row([r.player.id], {...r, complete: sixes.played}, r.points + " pts"));
    } else {
      if (!FORMAT_RULES[c.format]?.verified)
        throw Error("Public sharing is not available for this format yet");
      const rs = masked.cards
        .filter((x) => x.compId === c.id && (!c.dailyEntryPence || x.eclecticRounds?.length))
        .map((card) => scoreCard(card, comp, masked))
        .filter((r) => r.player);
      rs.sort((a,b)=>compareLeaderboardResults(a,b,c.format,c));
      rows = rs.map((r) => row([r.player.id], r, formatLeaderboardResult(r, c.format)));
    }
  }
  if(versioned){
    const compare=(a,b)=>a._rank.match&&b._rank.match?b._rank.rankValue-a._rank.rankValue:compareVersionedRank(a._rank,b._rank,c,indexes,{final,provisional:visibility.provisional});
    rows.sort(compare);
    let previous=null,position=0;
    rows=rows.map((r,i)=>{
      const {_rank,...safe}=r;
      const ranked=!_rank.noReturn&&(_rank.complete>0||_rank.observed>0||_rank.flagResult?.hole||_rank.flagResult?.completed18)&&(!final||_rank.match||c.format==='flag'||_rank.complete===indexes.length);
      if(ranked&&(!previous||compare(previous,r)!==0))position=i+1;
      previous=ranked?r:null;
      return {...safe,position:ranked?position:null,result:!_rank.complete&&!_rank.observed&&!_rank.flagResult?'—':safe.result};
    });
  }else rows=rows.map((r,i)=>({...r,position:i+1}));
  return {
    schemaVersion: 1,
    ...visibility,
    rows: rows.slice(0, 500),
  };
}
export async function readPublicLeaderboard({
  url,
  key,
  token,
  signal,
  fetcher = fetch,
}) {
  if (!TOKEN_PATTERN.test(token || "")) return null;
  const response = await fetcher(
    url + "/functions/v1/beta12-public-leaderboard",
    {
      method: "POST",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal,
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_token: token }),
    },
  );
  if (!response.ok) throw Error("Leaderboard could not be refreshed");
  return response.json();
}

export function buildPublicLeagueLeaderboard(league, state, now = Date.now()) {
  if(isHistoricalSwindle(league)){
    const data=historicalSwindleTables(league,state);
    return {schemaVersion:1,scope:'league',title:league.name,provisional:false,visibleThrough:18,rows:data.tables.overall.map(r=>({memberIds:[r.playerId],teamId:null,position:r.position,complete:18,totalHoles:18,played:r.played,cut:0,counting:r.results.filter(x=>r.countingCompetitionIds.includes(x.competitionId)).map(x=>x.overall),result:historicalSwindlePublicResult({overall:r.total,front:data.tables.front.find(x=>x.playerId===r.playerId)?.total,back:data.tables.back.find(x=>x.playerId===r.playerId)?.total})}))};
  }
  const weeks = leagueDisplayTable(league, state, now);
  const provisional = weeks.provisional;
  const rows = (weeks.table || []).map((r, i) => {
    const ownTeam = (league.teams || []).find((t) => t.id === r.id) || {};
    const teamName = String(r.name || ownTeam.name || "").trim();
    const matchingTeam = ownTeam.badgeImage
      ? ownTeam
      : (state.leagues || [])
          .flatMap((item) => item.teams || [])
          .find(
            (team) =>
              team.badgeImage &&
              String(team.name || "").trim().toLowerCase() ===
                teamName.toLowerCase(),
          );
    const team = matchingTeam ? { ...ownTeam, badgeImage: matchingTeam.badgeImage } : ownTeam;
    return {
      memberIds: r.memberIds || [],
      teamId: r.id,
      teamName: teamName.slice(0, 100),
      badgeImage: typeof team.badgeImage === "string" ? team.badgeImage : "",
      memberNames: (r.memberIds || []).map((id) => state.players.find((p) => p.id === id)?.name || "?"),
      position: i + 1,
      result: String(r.total ?? 0) + (weeks.rules?.scoring==='aggregate-gross'?' gross':weeks.lowerWins?' net':' pts'),
      complete: 18,
      totalHoles: 18,
      played: Number(r.played) || 0,
      cut: Number(r.finalCut) || 0,
      provisionalCut: !!r.provisionalCut,
      counting: (r.counting || []).map((w) => Number(w.points)).filter(Number.isFinite),
    };
  });
  return {
    schemaVersion: 1,
    scope: "league",
    title: league.name,
    provisional,
    visibleThrough: weeks.visibleThrough,
    rows,
  };
}

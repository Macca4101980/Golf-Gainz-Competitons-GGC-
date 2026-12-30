import {swindleCardHandicap} from './swindle.js';
import{isNoReturnScore,isEnteredHoleScore}from'./scoreInput.js';
import{competitionCourse}from'./competitionCourse.js';
import{eclecticBestGross}from'./eclectic.js';

export const FORMAT_RULES={
 stableford:{verified:true,category:'individual',defaultAllowance:95,lowerWins:false,description:'Individual Stableford. Handicap strokes are applied hole by hole and the highest points total wins.',entry:'Enter gross strokes for every hole. GGC calculates Stableford points.',result:'Highest Stableford points wins.'},
 stroke:{verified:true,category:'individual',defaultAllowance:95,lowerWins:true,description:'Individual nett Medal / Stroke Play.',entry:'Enter gross strokes. Playing Handicap is applied hole by hole.',result:'Lowest nett total wins.'},
 'gross-stroke':{verified:true,category:'individual',defaultAllowance:0,lowerWins:true,description:'Scratch Medal with no handicap adjustment.',entry:'Enter gross strokes for every hole.',result:'Lowest gross total wins.'},
 'par-bogey':{verified:true,category:'individual',defaultAllowance:95,lowerWins:false,description:'Play match play against the course using nett par on every hole.',entry:'Enter gross strokes. GGC marks each hole W, H or L.',result:'Win +1, Half 0, Loss -1. Highest final +/- wins.'},
 'max-score':{verified:true,category:'individual',defaultAllowance:95,lowerWins:true,description:'Stroke play with a maximum score on each hole.',entry:'Enter gross strokes. GGC applies the configured cap automatically.',result:'Lowest capped nett total wins.'},
 'modified-stableford':{verified:true,category:'individual',defaultAllowance:95,lowerWins:false,description:'Stableford-style scoring using the competition’s configurable points table.',entry:'Enter gross strokes. GGC converts each nett score relative to par into the configured points.',result:'Highest modified points total wins.'},
 flag:{verified:true,category:'individual',defaultAllowance:100,lowerWins:false,description:'Each golfer has a stroke budget equal to the selected course par plus Playing Handicap. When it runs out, everybody records the final ball location and distance remaining to the pin.',entry:'Enter every completed hole. Count the strokes on the unfinished final hole in the Flag tracker; golfers with strokes remaining after 18 continue from Hole 1.',result:'The flag furthest around the course wins. On the same hole, the shortest distance remaining ranks highest.'},
 eclectic:{verified:true,category:'individual',defaultAllowance:95,lowerWins:true,description:'Best score recorded on each hole across multiple rounds.',entry:'Choose the round being played and enter its gross scores. GGC keeps the best score for each hole.',result:'Lowest best-hole aggregate wins.'},
 waltz:{verified:true,category:'individual',defaultAllowance:95,lowerWins:false,description:'Individual Stableford with a repeating 1×, 2×, 3× multiplier.',entry:'Enter gross strokes. GGC applies 1× on hole 1, 2× on hole 2, 3× on hole 3 and repeats.',result:'Highest weighted Stableford total wins.'},
 'blind-pairs':{verified:true,category:'pairs',defaultAllowance:95,lowerWins:false,description:'Blind Pairs Stableford. Individual cards are combined after the draw.',entry:'Each golfer enters their own gross scores.',result:'Highest combined pair Stableford total wins.'},
 '4bbb':{verified:false},'4bbb-stableford':{verified:true,category:'pairs',defaultAllowance:85,lowerWins:false,description:'Four-Ball Stableford: both partners play their own ball; best Stableford score on each hole counts.',entry:'Each partner enters their own gross score.',result:'Highest Better-Ball Stableford total wins.'},'4bbb-stroke':{verified:true,category:'pairs',defaultAllowance:85,lowerWins:true,description:'Four-Ball stroke play: both partners play their own ball; lowest nett score on each hole counts.',entry:'Each partner enters their own gross score.',result:'Lowest Better-Ball nett total wins.'},'aggregate-stableford':{verified:true,category:'pairs',defaultAllowance:95,lowerWins:false,description:'Both partners play their own ball and both Stableford scores count.',entry:'Each partner enters their own gross score.',result:'Highest combined Stableford total wins.'},'multiplier-stableford':{verified:true,category:'pairs',defaultAllowance:95,lowerWins:false,description:'Both partners play their own ball. Their Stableford points are multiplied together on every hole.',entry:'Each partner enters their own gross score. Both scores must be entered before the team hole is complete.',result:'The partners’ points are multiplied hole by hole; if either scores zero, the team scores zero. Highest total wins.'},'aggregate-stroke':{verified:true,category:'pairs',defaultAllowance:95,lowerWins:true,description:'Both partners play their own ball and both nett scores count.',entry:'Each partner enters their own gross score.',result:'Lowest combined nett total wins.'},'4bbb-match':{verified:true,category:'pairs',defaultAllowance:90,lowerWins:false,description:'Four-Ball match play between two pairs.',entry:'All four golfers enter their own gross scores.',result:'Best nett result on each hole wins the hole; most holes up wins the match.'},'aggregate-pairs':{verified:false},foursomes:{verified:false},greensomes:{verified:false},gruesomes:{verified:false},pinehurst:{verified:false},scramble:{verified:true,category:"group",lowerWins:true,description:"Play a team scramble and follow the organiser’s minimum drives rule. Keep track of selected drives on the course.",entry:"Enter one gross score per team per hole.",result:"Lowest complete nett score wins."},'scramble-standard':{verified:true,category:'group',lowerWins:true,description:'Enter one gross score per team per hole. Lowest complete nett score wins.',entry:'Record one team score per hole.',result:'Lowest complete nett score wins.'},florida:{verified:true,category:"group",lowerWins:true,description:"The golfer whose shot is selected sits out the next stroke. The playing group applies this rule on the course.",entry:"Enter one gross score per team per hole.",result:"Lowest complete nett score wins."},'pairs-scramble':{verified:true,category:"group",lowerWins:true,description:"Two golfers select one ball position after each stroke and both play from there.",entry:"Enter one gross score per pair per hole.",result:"Lowest complete nett score wins."},shamble:{verified:true,category:"group",lowerWins:false,defaultAllowance:95,description:"Choose a team tee shot, then each golfer plays their own ball into the hole.",entry:"Enter each golfer’s gross score from the selected tee shot onwards, including the tee shot.",result:"The best two Stableford scores per hole count. Highest total wins."},best1:{verified:true,category:'group',defaultAllowance:95,lowerWins:false,description:'The best Stableford score on each hole counts for the team.',entry:'Each golfer plays their own ball and enters gross strokes. N/R scores zero points.',result:'Highest team Stableford total wins.'},best2:{verified:true,category:'group',defaultAllowance:95,lowerWins:false,description:'The best 2 Stableford scores on each hole count for the team.',entry:'Each golfer plays their own ball and enters gross strokes. N/R scores zero points.',result:'Highest team Stableford total wins.'},best3:{verified:true,category:'group',defaultAllowance:95,lowerWins:false,description:'The best 3 Stableford scores on each hole count for the team.',entry:'Each golfer plays their own ball and enters gross strokes. N/R scores zero points.',result:'Highest team Stableford total wins.'},'cha-cha-cha':{verified:true,category:'group',defaultAllowance:95,lowerWins:false,description:'Best one score on hole 1, best two on hole 2 and best three on hole 3; repeat throughout the round.',entry:'Each golfer plays their own ball and enters gross strokes. N/R scores zero points.',result:'Highest team Stableford total wins.'},'irish-fourball':{verified:true,category:"group",lowerWins:false,defaultAllowance:95,description:"Four golfers play their own balls. Best one counts on the first six holes, best two on the next six, best three on holes 13–17 and all four on hole 18, in playing order.",entry:"Enter gross scores or N/R for all four golfers.",result:"Highest team Stableford total wins."},bowmaker:{verified:true,category:"group",lowerWins:false,defaultAllowance:95,description:"Each golfer plays their own ball. The best two Stableford scores on each hole count.",entry:"Enter each golfer’s gross score or N/R.",result:"Highest team Stableford total wins."},alliance:{verified:true,category:"group",lowerWins:false,defaultAllowance:95,description:"Each golfer plays their own ball. GGC counts the best two Stableford scores on each hole.",entry:"Enter each golfer’s gross score or N/R.",result:"Highest team Stableford total wins."},'yellow-ball':{verified:true,category:"group",lowerWins:false,defaultAllowance:95,description:"The yellow-ball golfer rotates in scorecard order. Their Stableford points and the best other score count on each hole.",entry:"Enter each golfer’s gross score or N/R.",result:"Highest team Stableford total wins."},sixes:{verified:false},skins:{verified:false},nassau:{verified:false},matchplay:{verified:false},'fourball-match':{verified:false},'foursomes-match':{verified:false},quota:{verified:false}
};
Object.assign(FORMAT_RULES,{
 '4bbb':{verified:true,category:'pairs',defaultAllowance:85,lowerWins:false,description:'Four-Ball Better-Ball Stableford.',entry:'Each partner enters their own gross score.',result:'Highest Better-Ball Stableford total wins.'},
 'aggregate-pairs':{verified:true,category:'pairs',defaultAllowance:95,lowerWins:false,description:'Both partners play their own ball and both Stableford scores count.',entry:'Each partner enters their own gross score.',result:'Highest combined Stableford total wins.'},
 foursomes:{verified:true,category:'pairs',defaultAllowance:50,lowerWins:true,description:'Partners play one ball and alternate every stroke, including tee shots.',entry:'Enter one team gross score on each hole.',result:'Lowest team nett total wins using 50% of combined Course Handicaps.'},
 greensomes:{verified:true,category:'pairs',defaultAllowance:100,lowerWins:true,description:'Both partners drive, choose one ball, then play alternate shots.',entry:'Enter one team gross score on each hole.',result:'Lowest team nett total wins using 60% low plus 40% high Course Handicap.'},
 gruesomes:{verified:true,category:'pairs',defaultAllowance:100,lowerWins:true,description:'Both partners drive; the opposing side chooses which drive must be used, then partners play alternate shots.',entry:'Enter one team gross score on each hole.',result:'Lowest team nett total wins using the Greensomes team allowance.'},
 pinehurst:{verified:true,category:'pairs',defaultAllowance:100,lowerWins:true,description:'Both partners drive, play the other partner’s ball for the second shot, choose one ball, then alternate.',entry:'Enter one team gross score on each hole.',result:'Lowest team nett total wins using 60% low plus 40% high Course Handicap.'},
 sixes:{verified:true,category:'group',defaultAllowance:100,lowerWins:false,description:'Split Sixes for exactly three golfers. Six points are shared on each hole from nett scores.',entry:'All three golfers enter their own gross score.',result:'Each hole awards 4–2–0 points with fair splits for ties. Highest total wins.'},
 skins:{verified:true,category:'individual',defaultAllowance:100,lowerWins:false,description:'Each hole is worth one skin; tied holes carry forward.',entry:'Every golfer enters a gross score on each hole.',result:'The unique lowest nett score wins the available skins. Most skins wins.'},
 nassau:{verified:true,category:'individual',defaultAllowance:100,lowerWins:false,description:'Three head-to-head matches between two golfers: Front 9, Back 9 and Overall.',entry:'Both golfers enter gross scores hole by hole.',result:'Shows the winner of each of the three Nassau matches.'},
 matchplay:{verified:true,category:'individual',defaultAllowance:100,lowerWins:false,description:'Singles handicap Matchplay for exactly two golfers.',entry:'Both golfers enter gross scores hole by hole.',result:'Lowest nett score wins each hole; the match ends when the lead exceeds holes remaining.'},
 'fourball-match':{verified:true,category:'pairs',defaultAllowance:90,lowerWins:false,description:'Four-Ball Matchplay between two pairs.',entry:'All four golfers enter their own gross scores.',result:'Each side’s best nett score contests the hole.'},
 'foursomes-match':{verified:true,category:'pairs',defaultAllowance:50,lowerWins:false,description:'Two pairs play Foursomes head-to-head using one alternate-shot ball per side.',entry:'Each pair enters one team gross score per hole.',result:'The higher-handicapped side receives 50% of the difference in combined Course Handicaps.'},
 quota:{verified:true,category:'individual',defaultAllowance:100,lowerWins:false,description:'Gross-score quota game with a target based on Course Handicap.',entry:'Enter gross scores. Bogey earns 1, par 2, birdie 4, eagle 8 and albatross 16.',result:'Quota is 36 minus Course Handicap for 18 holes, or 18 minus half Course Handicap for nine. Highest amount over quota wins.'}
});
export function rawCourseHandicap(hi,tee,par){return (tee?.holes?.length===9?whsRound((+hi||0)*5)/10:(+hi||0))*(+tee?.slope||113)/113+((+tee?.rating||par)-par)}
export function whsRound(n){return n<0?-Math.round(Math.abs(n)):Math.round(n)}
export function playingHandicapFromRaw(raw,allowance=100){return whsRound(raw*(Math.max(0,Math.min(100,+allowance||0))/100))}
export function courseHandicap(hi,tee,par){return whsRound(rawCourseHandicap(hi,tee,par))}
export function playingHandicap(hi,tee,par,allowance=100){return playingHandicapFromRaw(rawCourseHandicap(hi,tee,par),allowance)}
export function holeStrokes(ch,si,count=18){const base=Math.trunc(ch/count),rem=Math.abs(ch%count);return ch>=0?base+(si<=rem?1:0):(base-(rem>0&&si>count-rem?1:0)||0)}
function selectedIndexes(c,hs){return c.holesMode==='front9'?[0,1,2,3,4,5,6,7,8]:c.holesMode==='back9'?[9,10,11,12,13,14,15,16,17]:hs.map((_,i)=>i)}
function modifiedPoints(net,par,table={}){const d=net-par;if(d<=-3)return +(table.albatross??8);if(d===-2)return +(table.eagle??5);if(d===-1)return +(table.birdie??2);if(d===0)return +(table.par??0);if(d===1)return +(table.bogey??-1);return +(table.double??-3)}
export function stabilityRules(c){return c?.competitionRulesVersion===2}
export function canonicalCompetitionState(c,state){
 if(!stabilityRules(c))return state;
 const byPlayer=new Map(),other=[];
 for(const card of state.cards||[]){
  if(card.compId!==c.id){other.push(card);continue}
  if(card.mergedIntoCardId||card.deletedAt||card.status==='deleted'||state.deletedCardIds?.includes(card.id))continue;
  const generated=new Set([...(card.generatedNoReturnHoles||[]),...(card.autoNoReturnHoles||[])].map(Number));
  const projected=generated.size?{...card,gross:(card.gross||[]).map((g,i)=>generated.has(i)&&isNoReturnScore(g)?'':g)}:card;
  const previous=byPlayer.get(card.playerId);
  const stamp=x=>Date.parse(x.updatedAt||x.submittedAt||x.createdAt)||0;
  if(!previous||stamp(card)>stamp(previous)||(stamp(card)===stamp(previous)&&String(card.id)<String(previous.id)))byPlayer.set(card.playerId,projected);
 }
 return {...state,cards:[...other,...byPlayer.values()]};
}
function effectiveGross(card,c,hs){if(c.format!=='eclectic')return card.gross||[];return eclecticBestGross(card,hs.length,true,stabilityRules(c))}
export function scoreCard(card,c,state){
 const p=state.players.find(x=>x.id===card.playerId);const {course,tee,holes:hs,par}=competitionCourse(c,state,card);
 const allowance=c.format==='gross-stroke'?0:(c.handicapAllowance??FORMAT_RULES[c.format]?.defaultAllowance??100);const ch=card.courseHandicap??courseHandicap(card.handicapIndexUsed??competitionHandicapIndex(c,state,card.playerId),tee,par);const ph=stabilityRules(c)&&c.format==='gross-stroke'?0:card.playingHandicap??swindleCardHandicap(c,state,card.playerId)??playingHandicap(card.handicapIndexUsed??competitionHandicapIndex(c,state,card.playerId),tee,par,allowance);const selected=selectedIndexes(c,hs);const sourceGross=effectiveGross(card,c,hs);let gross=0,points=0,bogey=0,usedShots=0,cappedGross=0,modified=0,waltz=0;
 const detail=hs.map((h,i)=>{
  const active=selected.includes(i),noReturn=active&&isNoReturnScore(sourceGross?.[i]);
  const g=active?+(sourceGross?.[i]||0):0,shots=holeStrokes(ph,h.si,hs.length),rawNet=g?g-shots:0;
  const sp=g?Math.max(0,2+(h.par+shots-g)):0;
  const b=g?(rawNet<h.par?1:rawNet===h.par?0:-1):noReturn&&c.format==='par-bogey'?-1:0;
  let capped=g;
  if((g||noReturn)&&c.format==='max-score'){
   const cap=c.maxScoreMode==='double-par'?h.par*2:c.maxScoreMode==='net-double-bogey'?h.par+2+shots:Math.max(1,+c.maxScore||8);
   capped=noReturn?cap:Math.min(g,cap);
  }
  const net=capped?capped-shots:0;
  const mp=g?modifiedPoints(rawNet,h.par,c.modifiedPoints):noReturn&&c.format==='modified-stableford'?modifiedPoints(Infinity,h.par,c.modifiedPoints):0;
  const mult=(i%3)+1,wp=g?sp*mult:0;
  if(g){gross+=g;points+=sp;waltz+=wp}
  if(g||(noReturn&&c.format==='max-score')){cappedGross+=capped;usedShots+=shots}
  bogey+=b;modified+=mp;
  return{entered:active&&isEnteredHoleScore(sourceGross?.[i]),noReturn,gross:g,cappedGross:capped,shots,net,points:sp,bogey:b,modifiedPoints:mp,multiplier:mult,waltzPoints:wp,active};
 });
 const complete=selected.filter(i=>detail[i]?.entered).length;const noReturn=(c.format==='stroke'||c.format==='gross-stroke')&&selected.some(i=>isNoReturnScore(sourceGross?.[i]));let net=(c.format==='max-score'?cappedGross:gross)-usedShots;if(c.format==='eclectic'&&c.eclecticScoring==='gross')net=gross;let rankValue=points;if(c.format==='stroke'||c.format==='max-score'||c.format==='eclectic')rankValue=net;if(c.format==='gross-stroke')rankValue=gross;if(noReturn)rankValue=Number.POSITIVE_INFINITY;if(c.format==='par-bogey')rankValue=bogey;if(c.format==='modified-stableford')rankValue=modified;if(c.format==='waltz')rankValue=waltz;if(c.format==='flag'){const fr=card.flagResult||{};rankValue=fr.completed18?100000+(+fr.strokesLeft||0):((+fr.hole||0)*100)-(+fr.shot||99)}const playedPar=selected.reduce((sum,i)=>sum+(detail[i]?.gross>0?Number(hs[i].par)||0:0),0);return{...(stabilityRules(c)?{eclecticScoring:c.eclecticScoring||'gross'}:{}),playedPar,netToPar:net-playedPar,grossToPar:gross-playedPar,player:p,points,gross,cappedGross,net,bogey,modified,waltz,courseHandicap:ch,playingHandicap:ph,complete,holes:detail,rankValue,noReturn,flagResult:card.flagResult||null}
}
export function formatResult(r,format){if(r?.noReturn)return'N/R';if(format==='stroke'||format==='max-score')return `${r.net} net`;if(format==='gross-stroke')return `${r.gross} gross`;if(format==='par-bogey')return r.bogey>0?`+${r.bogey}`:`${r.bogey}`;if(format==='modified-stableford')return `${r.modified} pts`;if(format==='waltz')return `${r.waltz} pts`;if(format==='eclectic')return `${r.net} ${(r.eclecticScoring?r.eclecticScoring==='gross':r.net===r.gross)?'gross':'net'}`;if(format==='flag'){const f=r.flagResult;if(!f)return 'Flag result needed';return f.completed18?`18 finished · ${+f.strokesLeft||0} left`:`Hole ${f.hole} · shot ${f.shot}`}return `${r.points} pts`}
// Medal leaderboards compare only the holes with a recorded score.
export function leaderboardValue(r,format){
 if(r.noReturn)return Number.POSITIVE_INFINITY;
 if(format==='stroke')return r.netToPar;
 if(format==='gross-stroke')return r.grossToPar;
 return r.rankValue;
}
export function compareLeaderboardResults(a,b,format,c=null){
 if(stabilityRules(c)){
  const category=r=>r.noReturn?2:!r.complete?3:0;
  const d=category(a)-category(b);if(d)return d;
  if(c.status==='completed'){
   const total=c.holesMode==='front9'||c.holesMode==='back9'?9:(c.courseSnapshot?.tee?.holes?.length||18);
   const d=Number(b.complete===total)-Number(a.complete===total);if(d)return d;
  }
  if(format==='eclectic'&&a.complete!==b.complete)return b.complete-a.complete;
 }

 const lower=FORMAT_RULES[format]?.lowerWins;
 const av=leaderboardValue(a,format),bv=leaderboardValue(b,format);
 return av===bv?0:lower?av-bv:bv-av;
}
// One tie policy for Results, public board and prize allocation. Never use
// missing/embargoed holes as zero scores or as a countback advantage.
export function compareResultCountback(a,b,c,indexes){
 if(c.resultTiePolicy!=='countback'||a.complete!==indexes.length||b.complete!==indexes.length||!indexes.length)return 0;
 if(!a.holes||!b.holes)return 0;
 const groupGross=Number.isFinite(a.teamHandicap)&&Number.isFinite(b.teamHandicap);
 const key=groupGross?'gross':FORMAT_RULES[c.format]?.category==='pairs'?'value':({'gross-stroke':'gross',stroke:'net','max-score':'net',eclectic:c.eclecticScoring==='net'?'net':'gross','par-bogey':'bogey','modified-stableford':'modifiedPoints',waltz:'waltzPoints',quota:'quotaPoints'}[c.format]||'points');
 for(const n of [9,6,3,1].filter(n=>n<indexes.length)){
  const tail=indexes.slice(-n);
  if([a,b].some(r=>tail.some(i=>!Number.isFinite(r.holes[i]?.[key]))))return 0;
  const sum=r=>tail.reduce((v,i)=>v+r.holes[i][key],0)-(groupGross?r.teamHandicap*n/indexes.length:0);
  const delta=sum(a)-sum(b);
  if(Math.abs(delta)>1e-8)return FORMAT_RULES[c.format]?.lowerWins?delta:-delta;
 }
 return 0;
}
export function compareVersionedRank(a,b,c,indexes,{final=false,provisional=false}={}){
 const category=r=>r.noReturn?3:!(r.complete||r.observed||r.flagResult?.hole||r.flagResult?.completed18)?4:final&&r.complete!==indexes.length&&c.format!=='flag'?2:0;
 const diff=category(a)-category(b);if(diff)return diff;
 if(category(a)>=3)return 0;
 if(c.format==='eclectic'&&a.complete!==b.complete)return b.complete-a.complete;
 const value=r=>r.liveNetToPar??(Number.isFinite(r.teamHandicap)||FORMAT_RULES[c.format]?.category==='pairs'?r.rankValue:leaderboardValue(r,c.format));
 const av=value(a),bv=value(b);
 return (av===bv?0:FORMAT_RULES[c.format]?.lowerWins?av-bv:bv-av)||(!provisional?compareResultCountback(a,b,c,indexes):0);
}
export function formatLeaderboardResult(r,format){
 if(r.noReturn)return 'N/R';
 if(format==='stroke'||format==='gross-stroke'){
  if(!r.complete)return '—';
  const signed=value=>value===0?'E':value>0?`+${value}`:`${value}`;
  return `Gross ${signed(r.grossToPar)} · Net ${signed(r.netToPar)}`;
 }
 return formatResult(r,format);
}
export function validateFormatStart(format,count){return null}
export function normaliseBlindPairIds(pair){return Array.isArray(pair)?pair:Array.isArray(pair?.ids)?pair.ids:[]}
export function competitionHandicapIndex(c,state,id){const snap=c?.handicapSnapshot?.[id];if(snap!==''&&snap!=null&&Number.isFinite(Number(snap)))return Number(snap);return Number(state?.players?.find(x=>x.id===id)?.hi)||0}
export function competitionHandicapAdjustment(c,id){const value=c?.handicapAdjustments?.[id];return value!==''&&value!=null&&Number.isFinite(Number(value))?Number(value):0}
export function oomPointsForField(n){if(n<5)return[];const first=n<=8?10:n<=12?12:n<=16?14:16;return Array.from({length:n},(_,i)=>Math.max(0,first-(i*2)))}

export function pairScore(pair,c,state){
 state=canonicalCompetitionState(c,state);const format=c.format==='4bbb'?'4bbb-stableford':c.format==='aggregate-pairs'?'aggregate-stableford':c.format;const ids=(pair?.ids||pair||[]).slice(0,2); const cards=ids.map(id=>state.cards.find(x=>x.compId===c.id&&x.playerId===id)).filter(Boolean); const rs=cards.map(card=>scoreCard(card,c,state));
 if(!rs.length)return {ids,complete:0,rankValue:c.format.includes('stroke')?99999:-99999,points:0,net:0,holes:[]};
 const n=Math.max(...rs.map(r=>r.holes.length)); let points=0,net=0,noReturn=false; const holes=[];
 for(let i=0;i<n;i++){const raw=rs.map(r=>r.holes[i]);if(format==='aggregate-stroke'&&raw.some(h=>h?.noReturn))noReturn=true;if(format==='4bbb-stroke'&&raw.some(h=>h?.noReturn)&&!raw.some(h=>h?.gross>0)&&(!stabilityRules(c)||raw.length===ids.length&&raw.every(h=>h?.entered)))noReturn=true;if((format==='aggregate-stroke'||(stabilityRules(c)&&format==='aggregate-stableford'))&&(raw.length<(stabilityRules(c)?2:ids.length)||!raw.every(h=>h?.entered))){holes.push(null);continue}if(format==='multiplier-stableford'){if(raw.length<2||!raw.every(h=>h?.entered)){holes.push(null);continue}const v=raw.reduce((product,h)=>product*h.points,1);points+=v;holes.push({value:v});continue}const hs=raw.filter(h=>h?.gross>0); if(!hs.length){const stablefordPair=['4bbb-stableford','aggregate-stableford','blind-pairs'].includes(format);const entered=rs.some(r=>r.holes[i]?.entered);holes.push(stablefordPair&&entered?{value:0}:null);continue}
   if(format==='4bbb-stableford'||format==='4bbb-match'||format==='fourball-match'){const v=Math.max(...hs.map(h=>h.points));points+=v;holes.push({value:v});}
   else if(format==='4bbb-stroke'){const v=Math.min(...hs.map(h=>h.net));net+=v;holes.push({value:v});}
   else if(format==='aggregate-stableford'||format==='blind-pairs'){const v=hs.reduce((a,h)=>a+h.points,0);points+=v;holes.push({value:v});}
   else if(format==='aggregate-stroke'){const v=hs.reduce((a,h)=>a+h.net,0);net+=v;holes.push({value:v});}
 }
 const complete=holes.filter(Boolean).length; const lower=format==='4bbb-stroke'||format==='aggregate-stroke'; return {ids,complete,points,net,holes,noReturn,rankValue:noReturn?Infinity:lower?net:points};
}
export function fourballMatchHandicaps(pairA,pairB,c,state){
 const all=[...(pairA?.ids||[]),...(pairB?.ids||[])].filter(Boolean);const {course,tee,holes:hs}=competitionCourse(c,state);const par=hs.reduce((a,h)=>a+h.par,0)||72;const allowance=c.handicapAllowance??90;const ch=Object.fromEntries(all.map(id=>[id,courseHandicap(competitionHandicapIndex(c,state,id),tee,par)+competitionHandicapAdjustment(c,id)]));if(!all.length)return{};const low=Math.min(...Object.values(ch));return Object.fromEntries(all.map(id=>[id,whsRound((ch[id]-low)*(allowance/100))]));
}
export function fourballMatchResult(pairA,pairB,c,state,{stopWhenDecided=true}={}){
 state=canonicalCompetitionState(c,state);if(c.projectedHiddenHoles?.length)stopWhenDecided=false;
 const {holes:courseHoles}=competitionCourse(c,state);
 const indexes=selectedIndexes(c,courseHoles).filter(i=>courseHoles[i]);
 const relativeHandicaps=fourballMatchHandicaps(pairA,pairB,c,state);
 const cards=new Map(state.cards.filter(card=>card.compId===c.id).map(card=>[card.playerId,card.gross]));
 const holes=[];
 let up=0;
 for(const i of indexes){
  if(c.projectedHiddenHoles?.includes(i+1))continue;
  const bestNet=pair=>{
   const scores=pair.ids.map(id=>cards.get(id)?.[i]);
   if(!scores.every(isEnteredHoleScore))return null;
   return Math.min(...scores.map((score,j)=>isNoReturnScore(score)?Infinity:Number(score)-holeStrokes(relativeHandicaps[pair.ids[j]]||0,courseHoles[i].si,courseHoles.length)));
  };
  const a=bestNet(pairA),b=bestNet(pairB);
  if(a===null||b===null)break;
  if(a<b)up++;
  if(b<a)up--;
  holes.push({a,b,up});
  if(stopWhenDecided&&!c.matchplayLeg&&Math.abs(up)>indexes.length-holes.length)break;
 }
 const played=holes.length,left=indexes.length-played;
 const decided=!c.projectedHiddenHoles?.length&&played>0&&(left===0||(!c.matchplayLeg&&Math.abs(up)>left));
 const text=up===0?(decided?'Match halved':'All Square'):decided&&left>0?`${Math.abs(up)} & ${left}`:`${Math.abs(up)} UP`;
 return {up,played,left,holes,relativeHandicaps,text,decided};
}

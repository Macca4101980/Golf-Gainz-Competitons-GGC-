import {startVisiblePoll,startPendingWork} from './activityScheduler.js';
import {apiCourseDraft,validCourseQuery} from './courseWebLookup.js';
import AiCardPhoto from './AiCardPhoto.jsx';
import AiRoundScan from './AiRoundScan.jsx';
import {courseFromScan,scanFormats,scoreValue} from './aiCardScan.js';
import {competitionEntryPence,competitionPrizeEntryPence,competitionFeeFunds,validateRunningCosts,runningCostPence} from './competitionFees.js';
import FullResultsReleaseEditor from './FullResultsReleaseEditor.jsx';
import {publicVisibility} from './resultVisibility.js';
import {canPreviewResults,configureResultsRelease,releaseFullResults,updateFullResultsRelease,updateResultsReleaseSettings,releaseChangeAcknowledged} from './fullResultsRelease.js';
import SideMatches from './SideMatches.jsx';
import EclecticAdminCorrection from './EclecticAdminCorrection.jsx';
import {entryDay,checkEntryDays,eclecticRoundCountChangesScoring} from './eclecticEntrySchedule.js';
import {reconcileCompetitionEdit} from './competitionEdit.js';
import {recordsEqual} from './editProtection.js';
import EclecticMoneySettings from './EclecticMoneySettings.jsx';
import {eclecticMoneySettings,validateEclecticMoney} from './eclecticMoneySettings.js';
import {paidEclectic,startPaidDay,pounds} from './eclecticMoney.js';
import {EclecticCompetitionMoney,EclecticPots} from './EclecticMoney.jsx';
import SyncConflictReview from './SyncConflictReview.jsx';
import EclecticRoundResults from './EclecticRoundResults.jsx';
import CompetitionResultSection from './CompetitionResultSection.jsx';
import EclecticResultScorecard from './EclecticResultScorecard.jsx';
import EclecticDayLeaderboard from './EclecticDayLeaderboard.jsx';
import {competitionRoundCards} from './competitionRoundCards.js';
import RoundScheduleFields from './RoundScheduleFields.jsx';
import EventRoundSchedule from './EventRoundSchedule.jsx';
import {activeEclecticDay,defaultDay,validateWindow,validateRoundSchedule,scoringWindowError,standaloneResultCompetitions} from './roundSchedule.js';
import {checkpointAppUpdate} from './appUpdate.js';
import {courseChangesAcknowledged,courseSavePriority} from './courseSave.js';
import {roundSubmissionAcknowledged,roundSubmissionPriority} from './roundSubmissionSave.js';
import {saveFailureMessage,saveFailureStatus} from './saveFailureReason.js';
import CourseEditor from './CourseEditor.jsx';
import CourseCatalog from './CourseCatalog.jsx';
import {courseSelectable,courseHoleCount} from './courseEntry.js';
import SwipeScore from './SwipeScore.jsx';
import HistoricalSwindleResults,{HistoricalSwindleWeek} from './HistoricalSwindleResults.jsx';
import {isHistoricalSwindle} from './historicalSwindle.js';
import {swindleCardHandicap,swindleStartError} from './swindle.js';
import {isSwindle,swindleRules} from './swindleRules.js';
import {swindleFinancialRules} from './swindleFinancialRules.js';
import SwindleResults from './SwindleResults.jsx';
import RoundCourseFields from './RoundCourseFields.jsx';
import {resolveRoundCourses, roundLabel} from './roundCourses.js';
import CompetitionRosterEditor from './CompetitionRosterEditor.jsx';
import {competitionRosterPolicy,competitionRosterPlayers,competitionCreationRoster,competitionPlayingRosterError} from './competitionRoster.js';
import {presetPairCandidates} from './presetPairing.js';
import InterClubResults from './InterClubResults.jsx';
import {createInterClubSeries,decideInterClubPlayoff,isInterClubSeries} from './interClubCompetition.js';
import SeasonMoneyManager from './SeasonMoneyManager.jsx';
import LeaderboardPayoutSummary from './LeaderboardPayoutSummary.jsx';
import CrossCourseFixtures from './CrossCourseFixtures.jsx';
import {usePullToRefresh} from './pullToRefresh.js';
import{competitionManagementSections}from'./managementNavigation.js';
import{declineCompetitionInvite,groupCodeError,scoreGroupStartError}from'./beta11.js';
import LeaderboardBadge from './LeaderboardBadge.jsx';
import {leagueDisplayTable} from './leagueDisplay.js';
import {buildRoundTotals} from './roundTotals.js';
import {IndividualTotalRows,TeamRoundTotals} from './RoundTotals.jsx';
import{PublicLeaderboard,PublicShareControls,PublicIdentityPreference}from'./PublicLeaderboard.jsx';
import{shareTokenFromHash,buildPublicLeaderboard}from'./publicLeaderboard.js';
import React,{useCallback,useEffect,useMemo,useState,useRef}from'react';
import{createRoot}from'react-dom/client';
import{createClient}from'@supabase/supabase-js';
import{Plus,Users,Flag,Wallet,Settings,Home,MessageCircle,ChevronRight,UserRound,Save,X,Share2,Copy,LogIn,Building2,Trophy,ArrowLeft,CheckCircle2,Trash2,Mail,LogOut,UserPlus,Bell,Info,SlidersHorizontal}from'lucide-react';
import'./style.css';
import'./navigationTiles.css';
import'./competitionDisplays.css';
import'./settingsPanels.css';
import TileLabel from './NavigationTile.jsx';
import{canonicalPlayerId,hasPendingCompetitionInvite,hydrateSignedInPlayer,sanitiseCompetitionParticipation}from'./playerIdentity.js';
import{validatePasswordChange}from'./passwordChange.js';
import{commitStateUpdate}from'./stateCommit.js';
import{prepareScorecardRecordBaseline}from'./scorecardRecordSync.js';
import{createAppRecordSession}from'./appRecordSync.js';
import{buildScoreRecoveryJournal,extendScoreRecoveryJournal}from'./scoreRecoveryJournal.js';
import{toRecordSnapshot,mergeRecordSnapshotIntoAppState}from'./recordModel.js';
import{teamBandLayout}from'./scorecardLayout.js';
import{decrementHoleScore,displayHoleScore,incrementHoleScore,isNoReturnScore,isEnteredHoleScore,normaliseHoleScoreInput,validHoleScoreInput}from'./scoreInput.js';
import Leagues from './CompetitionGroups.jsx';
import GroupScoreScreen from './GroupScoreScreen.jsx';
import GroupUpdates,{useGroupUpdates}from'./GroupUpdates.jsx';
import{automaticUpdateEvents,publishAutomaticUpdates}from'./automaticUpdates.js';
import PushNotificationSettings from'./PushNotificationSettings.jsx';
import EmailAddressSettings from'./EmailAddressSettings.jsx';
import IdentityMergeReviews from'./IdentityMergeReviews.jsx';
import{identityErrorMessage,isIdentityNetworkError}from'./verifiedEmailIdentity.js';
import MyMoney from'./MyMoney.jsx';
import MembershipPanel from './MembershipPanel.jsx';
import MembershipSupport from './MembershipSupport.jsx';
import {requireMembershipCreation} from './membership.js';
import HowToSlideshow from'./HowToSlideshow.jsx';
import CompetitionGuide from'./CompetitionGuide.jsx';
import CompetitionBuilder from'./CompetitionBuilder.jsx';
import{templatePreset}from'./competitionBuilder.js';
import TeamEventResults from'./TeamEventResults.jsx';
import TeamEventManager from'./TeamEventManager.jsx';
import{createTeamEvent,manageTeamEvent,teamEventRecords}from'./teamEvent.js';
import{applySeasonProgression,leagueCompetitionPreset}from'./seasonCompetition.js';
import SeasonResults from './SeasonResults.jsx';
import{MatchplayCreate,MatchplayEdit,MatchplayFixtures,MatchplayResults}from'./MatchplaySeries.jsx';
import{matchplaySeries,standardLeagues}from'./matchplaySeriesModel.js';
import{completedPlayoffPlacings,entrantPrizeShares,leaguePrizeForecast,linkedPrizePlayoffs,moneyEligibleLeagues,seasonPrizePots}from'./leagueMoneyModel.js';
import{syncMatchplayCompetitionResult}from'./matchplayCompetition.js';
import{flushPushNotifications}from'./pushNotifications.js';
import{clearDeliveredUpdateNotifications}from'./notificationBadges.js';
import{useChatUnread}from'./chatUnread.js';
import{publishRoundStarted}from'./roundStartNotifications.js';
import{isGroupFormat,groupLeaderboard,groupDisplayLeaderboard,groupDisplayResult}from'./groupScoring.js';
import {groupMemberLine} from './groupDisplayNames.js';
import{minimumDriveError,maximumMinimumDrives}from'./groupRound.js';
import{GHOST_SCRAMBLE_FORMATS,ghostForTeam}from'./groupScoring.js';
import{winterLeagueTable,leagueHandicapSettings}from'./winterLeague.js';
import{currentLeagueHandicapWeek,leagueHandicapSummary}from'./leagueHandicapSummary.js';
import{canonicalCompetitionState,FORMAT_RULES,scoreCard,formatResult,formatLeaderboardResult,compareLeaderboardResults,validateFormatStart,oomPointsForField,normaliseBlindPairIds,competitionHandicapIndex,courseHandicap,playingHandicap,pairScore,fourballMatchResult,fourballMatchHandicaps}from'./scoring.js';
import{matchPlayResult,skinsResult,nassauResult,quotaResult,splitSixesResult,sharedBallMatchResult}from'./advancedScoring.js';
import{competitionPairs,isPairCompetition,isSharedBallPairFormat,pairDisplayName,pairForPlayers}from'./pairing.js';
import{buildCourseSnapshot,competitionCourse}from'./competitionCourse.js';
import{maskLeaderboardCard,maskLeaderboardCompetition,leaderboardHoleVisibility}from'./leaderboardVisibility.js';
import{competitionHoleNumbers,configuredHiddenHoles,visibilityDescription,visibleHoleNumbers}from'./resultVisibility.js';
import HiddenHolePicker from './HiddenHolePicker.jsx';
import{buildRecordConflictMessage}from'./recordConflictNotice.js';
import{createRecordSyncDiagnostics}from'./recordSyncDiagnostics.js';
import FormatRulesPanel from'./FormatRulesPanel.jsx';
import{eclecticBestGross,prepareEclecticDay,eclecticCompletedRounds,eclecticRoundComplete,eclecticRoundNumber,eclecticRoundsRemaining,submitEclecticRound}from'./eclectic.js';
import{activePairField,canAutomaticallyFinalise,cardHasPlayerActivity,finaliseCompetitionState,finaliseScorecard,missingActiveHoleIndexes,visibleHoleTarget}from'./competitionFinalisation.js';
import{APP_VERSION_LABEL}from'./version.js';
import{pendingGroupInvitations,mapServerGroupInvitation}from'./groupInvitations.js';
import{groupJoinDisplay,groupRoleLabel,ggcAccountLabel}from'./groupMemberStatus.js';
import GroupChat from './GroupChat.jsx';
import{canModerateGroupChat,chatMuteDurationLabel}from'./groupChatModel.js';
const SUPA_URL=import.meta.env.VITE_SUPABASE_URL||'';const SUPA_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY||'';const CLOUD=!!(SUPA_URL&&SUPA_KEY);const K='ggc-build2';
const CARD_FINALISATION_CUTOFF=Date.parse('2026-11-24T17:12:16Z');
const supabase=CLOUD?createClient(SUPA_URL,SUPA_KEY,{auth:{experimental:{passkey:true},persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
const reportRecordSync=createRecordSyncDiagnostics(supabase);
const createIdentityVerificationClient=()=>createClient(SUPA_URL,SUPA_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'ggc-account-merge-verification'}});
const RECORD_STORE_ENABLED=CLOUD&&import.meta.env.VITE_GGC_RECORD_READ==='true'&&import.meta.env.VITE_GGC_RECORD_STORE==='true';
const APP_FIELD_STORE_ENABLED=RECORD_STORE_ENABLED&&import.meta.env.VITE_GGC_FIELD_STORE==='true';
let appFieldWritesReadyFor=null,appFieldPersist=null;
async function runGroupAction(name,args,setCloud){if(!supabase)throw Error('GGC cloud is not configured');setCloud?.('Saving group change…');const{data,error}=await supabase.rpc(name,args);if(error){setCloud?.('Group change failed — nothing was changed');throw error}if(data?.ok===false){setCloud?.('Group change was not saved');throw Error('GGC_GROUP_ACTION_FAILED: '+(data.reason||name))}setCloud?.('Group change saved');return data||{ok:true}}
function groupActionMessage(error){const message=String(error?.message||error||'');if(message.includes('owner_must_transfer'))return'Transfer ownership before removing this golfer.';if(message.includes('not_authorized')||message.includes('OWNER_REQUIRED')||message.includes('ADMIN_REQUIRED'))return'Only the Group Owner can make that change.';if(message.includes('not_member'))return'That golfer is no longer a member. Refresh GGC to see the latest Group.';return'The Group change could not be saved. Nothing has been changed.'}
const formats=[
['stableford','Stableford','Play your own ball. Highest Stableford points wins.','points','Individual'],
['stroke','Nett Stroke Play / Medal','Lowest nett stroke total wins.','stroke','Individual'],
['gross-stroke','Gross Stroke Play','Scratch medal. Lowest gross total wins.','stroke','Individual'],
['par-bogey','Par / Bogey','Play match play against the course. Highest final +/- wins.','points','Individual'],
['max-score','Maximum Score','Stroke play with a configurable maximum score on each hole.','stroke','Individual'],
['modified-stableford','Modified Stableford','Configurable points based on nett score relative to par.','points','Individual'],
['flag','Flag Competition','Use your stroke allowance and record where your flag finishes.','stroke','Individual'],
['eclectic','Eclectic','Best score on every hole across multiple rounds.','stroke','Individual'],
['waltz','Waltz','Individual Stableford with ×1, ×2, ×3 multipliers repeating.','points','Individual'],
['matchplay','Singles Matchplay','Two golfers play head-to-head using nett scores.','match','Individual'],
['skins','Skins','Each hole is worth a skin; tied holes carry forward.','points','Individual'],
['nassau','Nassau','Two golfers contest Front 9, Back 9 and Overall matches.','match','Individual'],
['quota','Quota','Gross points are compared with a personal handicap-based quota.','points','Individual'],
['sixes','Split Sixes','Exactly three golfers share six points on every hole.','points','Group'],
['4bbb','4BBB Stableford','Both partners play their own ball. Best Stableford score on each hole counts.','points','Pairs'],
['4bbb-stableford','4BBB Stableford','Both partners play their own ball. Best Stableford score on each hole counts.','points','Pairs'],
['4bbb-stroke','4BBB Stroke Play','Both partners play their own ball. Best nett score on each hole counts.','stroke','Pairs'],
['aggregate-stableford','Aggregate Stableford','Both partners play their own ball. Both Stableford scores count.','points','Pairs'],
['multiplier-stableford','Pairs Multiplier Stableford','Both partners play their own ball. Their Stableford points are multiplied on each hole.','points','Pairs'],
['aggregate-stroke','Aggregate Stroke Play','Both partners play their own ball. Both nett scores count.','stroke','Pairs'],
['4bbb-match','Four-Ball Matchplay','Two pairs play head-to-head; each pair uses its best nett result on each hole.','match','Pairs'],
['blind-pairs','Blind Pairs','Golfers play individual Stableford; paired results are combined after the draw.','points','Pairs'],
['aggregate-pairs','Aggregate Stableford','Both partners play their own ball and both Stableford scores count.','points','Pairs'],
['foursomes','Foursomes','Partners play one ball and alternate every stroke.','team','Pairs'],
['greensomes','Greensomes','Both drive, choose one ball, then play alternate shots.','team','Pairs'],
['gruesomes','Gruesomes','Both drive; opponents choose the drive used, then alternate shots.','team','Pairs'],
['pinehurst','Pinehurst / Chapman','Both drive, swap for the second shot, choose one ball, then alternate.','team','Pairs'],
['fourball-match','Four-Ball Matchplay','Two pairs play head-to-head using their best nett score.','match','Pairs'],
['foursomes-match','Foursomes Matchplay','Two alternate-shot pairs play head-to-head.','match','Pairs'],
['scramble','Texas Scramble','Team scramble format. All golfers play, choose the best ball and continue from there.','team','Group'],
['scramble-standard','Texas Scramble','Team scramble competition.','team','Group'],
['pairs-scramble','Pairs Scramble','Two golfers share one Scramble card.','team','Pairs'],
['florida','Florida Scramble','Scramble variation where the golfer whose shot is selected sits out the next shot.','team','Group'],
['shamble','Shamble','Choose the best tee shot, then golfers play their own ball to the hole.','team','Group'],
['best1','Best 1 from Group','Best one Stableford score on each hole counts for the group.','points','Group'],
['best2','Best 2 from Group','Best two Stableford scores on each hole count for the group.','points','Group'],
['best3','Best 3 from Group','Best three Stableford scores on each hole count for the group.','points','Group'],
['cha-cha-cha','Cha Cha Cha','Rotating best-score team format: one, then two, then three scores count.','points','Group'],
['irish-fourball','Irish Fourball','Team Stableford with a changing number of scores counting through the round.','points','Group'],
['bowmaker','Bowmaker','Group Stableford format with multiple scores counting on each hole.','points','Group'],
['alliance','Alliance','Group Stableford format with selected scores counting on each hole.','points','Group'],
['yellow-ball','Yellow Ball','Team Stableford including a rotating nominated yellow-ball score.','points','Group']
]
const harlWhite=[[347,4,6],[166,3,8],[517,5,12],[397,4,2],[135,3,18],[535,5,10],[429,4,4],[367,4,16],[332,4,14],[381,4,7],[521,5,11],[596,5,1],[152,3,17],[410,4,5],[452,4,3],[166,3,9],[327,4,13],[285,4,15]];
const harlYellow=[[336,4,6],[160,3,8],[504,5,12],[388,4,2],[127,3,18],[527,5,10],[410,4,4],[357,4,16],[311,4,14],[374,4,7],[515,5,11],[577,5,1],[143,3,17],[401,4,5],[443,4,3],[127,3,9],[317,4,13],[276,4,15]];
const harlRed=[[324,4,4],[145,3,11],[452,5,5],[357,4,3],[119,3,18],[454,5,8],[365,4,7],[294,4,15],[296,4,10],[367,4,2],[458,5,6],[513,5,1],[131,3,17],[395,5,13],[436,5,12],[102,3,9],[280,4,14],[122,3,16]];
const holes=a=>a.map((x,i)=>({n:i+1,yards:x[0],par:x[1],si:x[2]}));
const defaultSoc={id:'default-society',name:'My Golf Group',code:'GGC-2026',members:[],publicLeaderboardsEnabled:true,createdAt:new Date().toISOString()};
const seed={version:3,players:[],societies:[defaultSoc],currentSocietyId:'default-society',courses:[{id:'harlestone',name:'Northampton Golf Club (Harlestone)',tees:[{id:'h-white',name:'White',rating:71.4,slope:133,holes:holes(harlWhite)},{id:'h-yellow',name:'Yellow',rating:70.4,slope:127,holes:holes(harlYellow)},{id:'h-red',name:'Red',rating:72.7,slope:132,holes:holes(harlRed)}]},{id:'staverton',name:'Staverton Park Golf Club',tees:[]},{id:'cold-ashby',name:'Cold Ashby Golf Centre',tees:[]},{id:'brampton',name:'Brampton Heath Golf Centre',tees:[]},{id:'sharpley',name:'Sharpley Golf',tees:[]},{id:'ramside',name:'Ramside Hall Golf Club',tees:[]}],comps:[],cards:[],deletedCompIds:[],deletedCardIds:[],deletedSocietyIds:[],deletedCourseIds:[],identityLinks:{},leagues:[],oom:{},settings:{adminPin:'2026'}};
const clone=x=>JSON.parse(JSON.stringify(x));const formatHI=v=>{const n=+v||0;return n<0?`+${Math.abs(n).toFixed(1)}`:n.toFixed(1)};const uid=()=>crypto.randomUUID?.()||Date.now()+''+Math.random();const code=()=>`GGC-${Math.random().toString(36).slice(2,6).toUpperCase()}`;
const effectiveCompStatus=(c,now=new Date())=>{const raw=c?.status||'live';if(raw==='cancelled'||raw==='deleted'||raw==='draft')return raw;if(raw==='completed')return 'completed';const start=c?.starts?new Date(c.starts):null,end=c?.ends?new Date(c.ends):null;if(end&&!Number.isNaN(end.getTime())&&now>=end)return 'completed';if(start&&!Number.isNaN(start.getTime())&&now<start)return 'scheduled';return 'live'};const validGroupMemberIds=(s,state)=>{const playerIds=new Set((state?.players||[]).map(p=>p?.id).filter(Boolean));return [...new Set(s?.members||[])].filter(id=>playerIds.has(id))};const validGroupOwner=(s,state)=>!!(s?.ownerId&&validGroupMemberIds(s,state).includes(s.ownerId));const toLocalDateTime=v=>{const d=v?new Date(v):new Date();if(Number.isNaN(d.getTime()))return'';const z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`};
function migrate(x){
 if(!x)return clone(seed);
 let y=x.version>=2?{...x}:{...seed,...x,version:2,societies:[defaultSoc],currentSocietyId:'default-society',comps:(x.comps||[]).map(c=>({...c,societyId:'default-society'})),cards:(x.cards||[]).map(c=>({...c,societyId:'default-society'}))};
 // Built-in courses are merged on every load so existing users receive newly added courses too.
 const builtins=clone(seed.courses); const deletedCourseIds=y.deletedCourseIds||[],deletedCourseSet=new Set(deletedCourseIds),existing=(y.courses||[]).filter(c=>!deletedCourseSet.has(c.id));
 for(const b of builtins){if(deletedCourseSet.has(b.id))continue;const i=existing.findIndex(c=>c.id===b.id||c.name===b.name);if(i<0)existing.push(b);else if(b.id==='harlestone'&&(!existing[i].tees||existing[i].tees.length===0))existing[i]=b;}
 return {...y,version:11,courses:existing,cards:y.cards||[],deletedCompIds:y.deletedCompIds||[],deletedCardIds:y.deletedCardIds||[],deletedSocietyIds:y.deletedSocietyIds||[],deletedCourseIds,identityLinks:y.identityLinks||{},deletedLeagueIds:y.deletedLeagueIds||[],leagues:y.leagues||y.competitionGroups||[],audit:y.audit||[],contacts:y.contacts||{},hiddenContacts:y.hiddenContacts||{},societyInvites:y.societyInvites||[],societies:(y.societies||[]).map(q=>({...q,admins:q.admins||[],ownerId:q.ownerId||null,publicLeaderboardsEnabled:q.publicLeaderboardsEnabled!==false,pinHash:null})),comps:(y.comps||[]).map(c=>({...c,createdBy:c.createdBy||null,status:c.status||'live',invites:c.invites||[]}))};
}
function oomCoursePar(state,c){
 const {holes}=competitionCourse(c,state);
 const selected=c.holesMode==='front9'?holes.slice(0,9):c.holesMode==='back9'?holes.slice(9,18):holes;
 return selected.reduce((n,h)=>n+(+h.par||0),0)||(c.holesMode==='front9'||c.holesMode==='back9'?36:72);
}
function getOomEvent(state,c,mode='position',settings={}){
 const scoringState=effectiveCompStatus(c)==='completed'?finaliseCompetitionState(c,state,{at:c.statusChangedAt||c.ends||new Date().toISOString()}):state;
 const cards=Array.isArray(scoringState?.cards)?scoringState.cards:[],award=(id,value,label,extra={})=>({id,value:Number(value)||0,label,...extra});
 try{
  if(isGroupFormat(c?.format)){
   const groups=groupLeaderboard(c,state).filter(r=>r.complete>0),memberIds=g=>((c.roundGroups||[]).find(x=>x.id===g.groupId)?.playerIds||[]).filter(id=>!state.players.find(p=>p.id===id)?.guest),awards=[];
   if(mode==='stableford-total'){groups.forEach(g=>{const ids=memberIds(g),v=settings.teamAward==='each'?g.points:(g.points/(ids.length||1));ids.forEach(id=>awards.push(award(id,v,g.name)))});return{comp:c,field:[...new Set(groups.flatMap(memberIds))].length,awards,lowerWins:false}}
   if(mode==='nett-par'){const par=oomCoursePar(state,c);groups.forEach(g=>{const ids=memberIds(g),v=(g.rankValue??0)-par;ids.forEach(id=>awards.push(award(id,v,g.name)))});return{comp:c,field:[...new Set(groups.flatMap(memberIds))].length,awards,lowerWins:true}}
   const field=[...new Set(groups.flatMap(memberIds))].length,pts=oomPointsForField(field);
   groups.forEach((g,i)=>{const ids=memberIds(g),teamPts=pts[i]||0,v=settings.teamAward==='each'?teamPts:(teamPts/(ids.length||1));ids.forEach(id=>awards.push(award(id,v,g.name)))});
   return{comp:c,field,awards,lowerWins:false};
  }
  let rows=cards.filter(x=>x&&x.compId===c.id&&cardHasPlayerActivity(x,c)).map(x=>{try{return scoreCard(x,c,scoringState)}catch{return null}}).filter(x=>x?.player&&!x.player.guest&&x.complete>0&&!x.noReturn);
  const rule=FORMAT_RULES[c.format]||FORMAT_RULES.stableford;rows.sort(rule.lowerWins?(a,b)=>Number(a.rankValue)-Number(b.rankValue):(a,b)=>Number(b.rankValue)-Number(a.rankValue));
  if(mode==='stableford-total')return{comp:c,field:rows.length,awards:rows.map(r=>award(r.player.id,r.points,r.player.name)),lowerWins:false};
  if(mode==='nett-par'){const par=oomCoursePar(state,c);return{comp:c,field:rows.length,awards:rows.map(r=>award(r.player.id,r.net-par,r.player.name)),lowerWins:true}}
  if(mode==='matchplay'){
   const outcome=c.matchResult||c.matchplayResult||null,awards=[];
   if(outcome?.winnerId){const ids=[outcome.winnerId,outcome.loserId].filter(Boolean);ids.forEach(id=>awards.push(award(id,id===outcome.winnerId?settings.matchWin:settings.matchLoss,'Matchplay',{win:id===outcome.winnerId?1:0,half:0,loss:id===outcome.winnerId?0:1})))}
   else if(outcome?.halved&&Array.isArray(outcome.playerIds)){outcome.playerIds.forEach(id=>awards.push(award(id,settings.matchHalf,'Matchplay',{win:0,half:1,loss:0})))}
   return{comp:c,field:awards.length,awards,lowerWins:false};
  }
  const isPair=isPairCompetition(c.format);
  const resolvedPairs=competitionPairs(c);
  if(isPair&&c.format!=='blind-pairs'&&resolvedPairs.length){
   const {activePairs,playerIds:activePairPlayerIds}=activePairField(resolvedPairs,c,scoringState);
   const pairRows=activePairs.map(pair=>({...pairScore(pair,c,scoringState),ids:pair.ids||[],name:pairDisplayName(pair,scoringState)})).filter(r=>!r.noReturn&&r.complete>0),lower=!!FORMAT_RULES[c.format]?.lowerWins;pairRows.sort(lower?(x,y)=>x.rankValue-y.rankValue:(x,y)=>y.rankValue-x.rankValue);
   const field=activePairPlayerIds.length,pts=oomPointsForField(field),awards=[];
   pairRows.forEach((pair,i)=>{const teamPts=pts[i]||0;if(pair.ids.length)pair.ids.forEach(id=>awards.push(award(id,settings.teamAward==='each'?teamPts:teamPts/pair.ids.length,pair.name)))});
   return{comp:c,field,awards,lowerWins:false};
  }
  if(c.format==='blind-pairs'&&Array.isArray(c.blindDraw?.pairs)&&c.blindDraw.pairs.length){
   const byId=Object.fromEntries(rows.map(r=>[r.player.id,r])),pairs=c.blindDraw.pairs.map(pair=>{const ids=normaliseBlindPairIds(pair).filter(id=>byId[id]);return ids.length?{ids,score:ids.reduce((n,id)=>n+(Number(byId[id]?.points)||0),0)}:null}).filter(Boolean).sort((x,y)=>y.score-x.score),pts=oomPointsForField(rows.length),awards=[];
   pairs.forEach((pair,i)=>{const teamPts=pts[i]||0;pair.ids.forEach(id=>awards.push(award(id,settings.teamAward==='each'?teamPts:teamPts/pair.ids.length,'Blind pair')));});return{comp:c,field:rows.length,awards,lowerWins:false};
  }
  const pts=oomPointsForField(rows.length);return{comp:c,field:rows.length,awards:rows.map((r,i)=>award(r.player.id,pts[i]||0,r.player.name)),lowerWins:false};
 }catch(e){console.warn('Skipping malformed competition in OOM',c?.id,e);return{comp:c,field:0,awards:[],lowerWins:false}}
}
function getOomRows(state,societyId,settings={}){
 const players=Array.isArray(state?.players)?state.players:[],excluded=new Set(settings.excludedCompIds||[]),all=(state.comps||[]).filter(c=>c&&c.societyId===societyId&&c.status!=='deleted'),mode=settings.mode==='automatic'||!settings.mode?oomDefaultMode(all):settings.mode;
 const comps=all.filter(c=>effectiveCompStatus(c)==='completed'&&!resultsEmbargoActive(c)&&!excluded.has(c.id)).sort((x,y)=>new Date(x.starts||0)-new Date(y.starts||0)),events=comps.map(c=>getOomEvent(state,c,mode,settings)),byPlayer={};
 events.forEach(ev=>ev.awards.forEach(a=>{if(!a.id||!Number.isFinite(a.value))return;(byPlayer[a.id]??=[]).push({compId:ev.comp.id,name:ev.comp.name,date:ev.comp.starts,value:a.value,win:a.win||0,half:a.half||0,loss:a.loss||0})}));
 const bestCount=Math.max(0,Number(settings.bestCount)||0),lowerWins=mode==='nett-par';
 const rows=Object.entries(byPlayer).map(([id,results])=>{const sorted=[...results].sort((x,y)=>lowerWins?x.value-y.value:y.value-x.value),counting=sorted.slice(0,bestCount||sorted.length),value=counting.reduce((n,r)=>n+r.value,0);return{player:players.find(p=>p?.id===id),value,points:value,played:results.length,counting:counting.length,results,countingIds:new Set(counting.map(r=>r.compId)),wins:counting.reduce((n,r)=>n+r.win,0),halves:counting.reduce((n,r)=>n+r.half,0),losses:counting.reduce((n,r)=>n+r.loss,0)}}).filter(x=>x.player&&!x.player.guest).sort((x,y)=>lowerWins?x.value-y.value||String(x.player.name||'').localeCompare(String(y.player.name||'')):y.value-x.value||y.wins-x.wins||String(x.player.name||'').localeCompare(String(y.player.name||'')));
 return{rows,events,eligible:comps,bestCount,mode,lowerWins};
}
function oomDefaultMode(comps=[]){
 const formats=[...new Set(comps.map(c=>c.format).filter(Boolean))];
 if(formats.length===1&&formats[0]==='stableford')return 'stableford-total';
 if(formats.length===1&&formats[0]==='stroke')return 'nett-par';
 if(formats.length===1&&formats[0]==='matchplay')return 'matchplay';
 return 'position';
}
function OomScreen({state,setState,society,me,onPersist,management=false,publicSharingEnabled=true,setPublicSharingEnabled}){
 const[expanded,setExpanded]=useState(null);const key=society?.id||'default';const allGroupComps=(state.comps||[]).filter(c=>c.societyId===key&&c.status!=='deleted');
 const stored=state.oom?.[key]||{},settings={enabled:stored.enabled!==false,mode:stored.mode||'automatic',bestCount:stored.bestCount||0,teamAward:stored.teamAward||'split',matchWin:stored.matchWin??3,matchHalf:stored.matchHalf??1,matchLoss:stored.matchLoss??0,excludedCompIds:stored.excludedCompIds||[],positionPreset:stored.positionPreset||'field',...stored};
 const resolvedMode=settings.mode==='automatic'?oomDefaultMode(allGroupComps):settings.mode;const result=getOomRows(state,key,settings),isAdmin=!!me&&(society?.ownerId===me.id||(society?.admins||[]).includes(me.id));
 const save=patch=>{const next={...state,oom:{...(state.oom||{}),[key]:{...settings,...patch}}};setState(next);onPersist?.(next)};const fmtPts=n=>Number.isInteger(n)?n:Number(n||0).toFixed(1);
 if(management)return <div className="oomManage">
  <div className="card"><h3>GROUP ORDER OF MERIT</h3><p className="muted">These standings belong to the Group. Each League has its own OOM rules under Settings → Leagues.</p><p className="muted">Choose how this Group's season standings are calculated. Quick competitions use sensible defaults; these settings let you build a more detailed structure.</p>
   <label>Order of Merit<select value={settings.enabled?'on':'off'} disabled={!isAdmin} onChange={e=>save({enabled:e.target.value==='on'})}><option value="on">On</option><option value="off">Off</option></select></label>
   {settings.enabled&&<><label>Scoring method<select value={settings.mode} disabled={!isAdmin} onChange={e=>save({mode:e.target.value})}><option value="automatic">Automatic — based on competition type</option><option value="position">Finishing-position points</option><option value="stableford-total">Cumulative Stableford points</option><option value="nett-par">Cumulative nett score vs par</option><option value="matchplay">Matchplay record</option></select></label>{settings.mode==='automatic'&&<p className="oomResolved">Current automatic method: <b>{resolvedMode==='stableford-total'?'Cumulative Stableford':resolvedMode==='nett-par'?'Nett score vs par':resolvedMode==='matchplay'?'Matchplay record':'Finishing-position points'}</b></p>}
   <label>Counting rounds<select value={settings.bestCount||0} disabled={!isAdmin} onChange={e=>save({bestCount:Number(e.target.value)})}><option value="0">All eligible rounds</option>{Array.from({length:Math.max(1,allGroupComps.length)},(_,i)=><option key={i+1} value={i+1}>Best {i+1}</option>)}</select></label>
   {resolvedMode==='position'&&<><label>Position points<select value={settings.positionPreset} disabled={!isAdmin} onChange={e=>save({positionPreset:e.target.value})}><option value="field">Scale with field size</option><option value="fixed">Fixed finishing-position table</option></select></label><label>Pairs / teams<select value={settings.teamAward} disabled={!isAdmin} onChange={e=>save({teamAward:e.target.value})}><option value="split">Split team award equally</option><option value="each">Full award to each golfer</option></select></label><div className="oomRuleNote"><b>Field-size default</b><span>5–8: 10, 8, 6, 4, 2…</span><span>9–12: 12, 10, 8, 6…</span><span>13–16: 14, 12, 10, 8…</span><span>17+: 16, 14, 12, 10…</span></div></>}
   {resolvedMode==='stableford-total'&&<div className="oomRuleNote"><b>Cumulative Stableford</b><span>Each golfer's Stableford points are added across the counting rounds. Highest total leads.</span></div>}
   {resolvedMode==='nett-par'&&<div className="oomRuleNote"><b>Nett score vs par</b><span>Each round is converted to nett under/over par and accumulated like a multi-round tournament. Lowest total leads.</span></div>}
   {resolvedMode==='matchplay'&&<div className="oomMatchGrid"><label>Win<input type="number" step="0.5" value={settings.matchWin} disabled={!isAdmin} onChange={e=>save({matchWin:+e.target.value||0})}/></label><label>Half<input type="number" step="0.5" value={settings.matchHalf} disabled={!isAdmin} onChange={e=>save({matchHalf:+e.target.value||0})}/></label><label>Loss<input type="number" step="0.5" value={settings.matchLoss} disabled={!isAdmin} onChange={e=>save({matchLoss:+e.target.value||0})}/></label></div>}
   </>}</div>
  {settings.enabled&&<div className="card oomSetup"><h3>ELIGIBLE COMPETITIONS</h3><p className="muted">Completed competitions count automatically. Use this list to exclude individual competitions from the OOM.</p>{allGroupComps.sort((a,b)=>new Date(a.starts||0)-new Date(b.starts||0)).map(c=>{const completed=effectiveCompStatus(c)==='completed',on=completed&&!(settings.excludedCompIds||[]).includes(c.id);return <div className="oomCompToggle" key={c.id}><span><b>{c.name}</b><small>{c.starts?new Date(c.starts).toLocaleDateString():'No date'} · {completed?'Completed':'Not completed'}</small></span><button className={on?'mini':'mini secondary'} disabled={!completed||!isAdmin} onClick={()=>{const ex=new Set(settings.excludedCompIds||[]);on?ex.add(c.id):ex.delete(c.id);save({excludedCompIds:[...ex]})}}>{!completed?'UPCOMING':on?'COUNTING':'EXCLUDED'}</button></div>})}</div>}<div className="card publicSharingSetting"><h3>PUBLIC LEADERBOARDS</h3><p className="muted">Allow this Group's competition leaderboards to be shared by link without a GGC login.</p><label className="toggleRow"><input type="checkbox" checked={publicSharingEnabled} onChange={e=>setPublicSharingEnabled?.(e.target.checked)}/><span>{publicSharingEnabled?'PUBLIC SHARING ON':'PUBLIC SHARING OFF'}</span></label>{!publicSharingEnabled&&<small>Share buttons will explain that the Group admin has turned this feature off.</small>}</div></div>;
 if(!settings.enabled)return <div className="card"><h3>ORDER OF MERIT</h3><p className="muted">OOM is switched off for this Group.</p></div>;
 return <div className="oomScreen"><div className="card oomHero"><div><small>ORDER OF MERIT</small><h2>{society?.name||'Golf Group'}</h2><p className="muted">{result.bestCount?'Best '+result.bestCount+' results count':'All eligible results count'}.</p></div></div>{!result.rows.length?<div className="card"><h3>STANDINGS</h3><p className="muted">No OOM results yet.</p></div>:<div className="card oomStandings"><div className="oomHead"><span>POS</span><span>GOLFER</span><span>PLAYED</span><span>COUNTING</span><span>{result.mode==='nett-par'?'+/-':result.mode==='matchplay'?'PTS':'PTS'}</span></div>{result.rows.map((r,i)=><React.Fragment key={r.player.id}><button type="button" className="oomRow" onClick={()=>setExpanded(expanded===r.player.id?null:r.player.id)}><strong>{i+1}</strong><span><b>{r.player.name||'Golfer'}</b><small>HI {formatHI(r.player.hi)}</small></span><em>{r.played}</em><em>{r.counting}</em><b>{result.mode==='nett-par'?(r.value>0?'+':'')+fmtPts(r.value):fmtPts(r.value)}</b></button>{expanded===r.player.id&&<div className="oomBreakdown">{[...r.results].sort((a,b)=>new Date(a.date||0)-new Date(b.date||0)).map(x=><div key={x.compId}><span>{x.name}</span><b>{result.mode==='nett-par'?(x.value>0?'+':'')+fmtPts(x.value):fmtPts(x.value)+(result.mode==='stableford-total'?' pts':'')} {r.countingIds.has(x.compId)?'✓':'— dropped'}</b></div>)}</div>}</React.Fragment>)}</div>}</div>
}

function mergeLiveState(local,remote){
 const byId=(a=[],b=[],mergeFn)=>{const m=new Map((a||[]).map(x=>[x.id,x]));for(const x of (b||[])){const old=m.get(x.id);m.set(x.id,old&&mergeFn?mergeFn(old,x):x)}return [...m.values()]};
 const newer=(a,b)=>{const at=Date.parse(a?.updatedAt||a?.submittedAt||0)||0,bt=Date.parse(b?.updatedAt||b?.submittedAt||0)||0;return at>bt?a:b};
 const identityLinks={...(remote.identityLinks||{}),...(local.identityLinks||{})};
 const canonicalId=id=>{let cur=id,seen=new Set();while(identityLinks[cur]&&identityLinks[cur]!==cur&&!seen.has(cur)){seen.add(cur);cur=identityLinks[cur]}return cur};
 const playerMerge=(a,b)=>{const base=newer(a,b),claimed=[a,b].find(p=>p?.authUserId&&!p?.placeholder&&!p?.unclaimed);return claimed?{...base,authUserId:claimed.authUserId,placeholder:false,unclaimed:false,claimToken:null,membershipStatus:'member',emailVerified:claimed.emailVerified??base.emailVerified,claimedAt:claimed.claimedAt||base.claimedAt}:base};
 const players=byId(local.players,remote.players,playerMerge);

 const deletedCourseIds=[...new Set([...(local.deletedCourseIds||[]),...(remote.deletedCourseIds||[])])];
 const deletedCourseSet=new Set(deletedCourseIds);
 const courses=byId(local.courses,remote.courses,newer).filter(c=>!deletedCourseSet.has(c.id));
 const deletedSocietyIds=[...new Set([...(local.deletedSocietyIds||[]),...(remote.deletedSocietyIds||[])])];
 const deletedSocietySet=new Set(deletedSocietyIds);
 const societies=byId(local.societies,remote.societies,newer).filter(s=>!deletedSocietySet.has(s.id)).map(s=>({...s,members:[...new Set((s.members||[]).map(canonicalId))],admins:[...new Set((s.admins||[]).map(canonicalId))],ownerId:canonicalId(s.ownerId)}));
 const deletedCompIds=[...new Set([...(local.deletedCompIds||[]),...(remote.deletedCompIds||[])])];
 const deletedLeagueIds=[...new Set([...(local.deletedLeagueIds||[]),...(remote.deletedLeagueIds||[])])];
 const deletedCardIds=[...new Set([...(local.deletedCardIds||[]),...(remote.deletedCardIds||[])])];
 const deletedSet=new Set(deletedCompIds);const deletedCardSet=new Set(deletedCardIds);const deletedLeagueSet=new Set(deletedLeagueIds);
 const cards=byId(local.cards,remote.cards,newer).filter(card=>!deletedSet.has(card.compId)&&!deletedCardSet.has(card.id));
 const audit=byId(local.audit,remote.audit,(a,b)=>b);
 const mergeIdMap=(a={},b={})=>{const out={...b};for(const [owner,ids] of Object.entries(a||{}))out[owner]=[...new Set([...(out[owner]||[]),...(ids||[])])];return out};
 const hiddenContacts=mergeIdMap(local.hiddenContacts,remote.hiddenContacts);
 const contacts={...remote.contacts};for(const [owner,ids] of Object.entries(local.contacts||{})){const hidden=new Set(hiddenContacts[owner]||[]);contacts[owner]=[...new Set([...(contacts[owner]||[]),...(ids||[])])].filter(id=>!hidden.has(id))}
 const comps=byId(local.comps,remote.comps,(a,b)=>{
  const at=Date.parse(a?.updatedAt||a?.statusChangedAt||0)||0,bt=Date.parse(b?.updatedAt||b?.statusChangedAt||0)||0,base=at>=bt?a:b;
  const groups=byId(a.roundGroups||[],b.roundGroups||[],(x,y)=>{const xt=Date.parse(x?.updatedAt||x?.startedAt||0)||0,yt=Date.parse(y?.updatedAt||y?.startedAt||0)||0;return xt>=yt?x:y});
  return sanitiseCompetitionParticipation({...base,entries:[...new Set([...(a.entries||[]),...(b.entries||[])])],invites:[...new Set([...(a.invites||[]),...(b.invites||[])])],roundGroups:groups});
 }).filter(c=>!deletedSet.has(c.id));
 const leagues=byId(local.leagues,remote.leagues,newer).filter(g=>!deletedLeagueSet.has(g.id));
 const societyInvites=byId(local.societyInvites||[],remote.societyInvites||[],newer);
 return {...remote,players,societies,courses,cards,audit,comps,leagues,societyInvites,identityLinks,deletedCompIds,deletedCardIds,deletedSocietyIds,deletedCourseIds,deletedLeagueIds,contacts,hiddenContacts};
}
function App(){const params=new URLSearchParams(location.search),claimToken=params.get('claim')||'';const[state,dispatchState]=useState(()=>{try{return migrate(JSON.parse(localStorage.getItem(K))||JSON.parse(localStorage.getItem('ggc-build1')))}catch{return clone(seed)}});const[tab,setTab]=useState(params.has('ggc_membership')||params.get('tab')==='me'?'me':params.get('tab')==='updates'?'updates':params.get('tab')==='groups'?'groups':'home');const[cloud,setCloud]=useState(CLOUD?'Connecting…':'Local only');const[modal,setModal]=useState(null);const[builderGroupId,setBuilderGroupId]=useState(()=>{try{return JSON.parse(sessionStorage.getItem('ggc-builder-draft')||'{}').groupId||''}catch{return ''}});const[creatingBuilderGroup,setCreatingBuilderGroup]=useState(false);const[me,setMe]=useState(()=>localStorage.getItem('ggc-me')||'');const[auth,setAuth]=useState(()=>readAuth());const[passwordRecovery,setPasswordRecovery]=useState(false);const[authReady,setAuthReady]=useState(!CLOUD);const[profileReady,setProfileReady]=useState(()=>!CLOUD||!!readAuth());const[activeComp,setActiveComp]=useState(()=>localStorage.getItem('ggc-active-comp')||null);const[editComp,setEditComp]=useState(null);const[selectedRound,setSelectedRound]=useState(null);const[editMatchplay,setEditMatchplay]=useState(null);const[leagueCreatedId,setLeagueCreatedId]=useState(null);const[socId,setSocId]=useState(()=>localStorage.getItem('ggc-society')||'default-society');const[hiddenGroups,setHiddenGroups]=useState(()=>{try{return JSON.parse(localStorage.getItem('ggc-hidden-groups')||'[]')}catch{return[]}});const[updateReady,setUpdateReady]=useState(false);const[updateNotice,setUpdateNotice]=useState('');const updatingRef=useRef(false);const[waitingWorker,setWaitingWorker]=useState(null);const[serverGroupInvites,setServerGroupInvites]=useState([]);const[identityError,setIdentityError]=useState('');const[scorecardRecordReady,setScorecardRecordReady]=useState(false);const[appRecordReadyUser,setAppRecordReadyUser]=useState(null);const appRecordReady=!!auth?.user?.id&&appRecordReadyUser===auth.user.id;const recordSession=useMemo(()=>RECORD_STORE_ENABLED?createAppRecordSession(supabase):null,[auth?.user?.id]);const scorecardRecordStore=recordSession?.store;const scorecardRecordCoordinator=recordSession?.coordinator;const remoteStateRef=useRef(false);const cloudHydratedRef=useRef(!CLOUD);const latestStateRef=useRef(state);const lastConflictNoticeRef=useRef('');const automaticUpdateKeysRef=useRef('');const[clockTick,setClockTick]=useState(0);function setState(update){commitStateUpdate(latestStateRef,dispatchState,update)}function showRecordConflict(result){const key=JSON.stringify(result?.conflictDetails||result?.conflicts||[]);if(lastConflictNoticeRef.current===key)return;lastConflictNoticeRef.current=key;const comp=latestStateRef.current.comps.find(c=>c.id===activeComp),playerId=localStorage.getItem('ggc-me');if(supabase&&comp&&playerId)void supabase.rpc('ggc_publish_automatic_update',{p_group_id:comp.societyId,p_event_key:`scorecard-issue:${playerId}:${Date.now()}`,p_title:'Your scorecard needs attention',p_body:'GGC detected a saving conflict. Open the scorecard and review the highlighted hole before continuing.',p_audience:'member',p_target_player_id:playerId});alert(buildRecordConflictMessage(result))}useEffect(()=>startVisiblePoll(()=>setClockTick(x=>x+1),30000,{immediate:false}),[]);
useEffect(()=>{const manage=event=>{if(!event.detail)return;setEditMatchplay(event.detail);setModal('editmatchplay')};window.addEventListener('ggc-manage-matchplay',manage);return()=>window.removeEventListener('ggc-manage-matchplay',manage)},[]);
useEffect(()=>{if(!('serviceWorker'in navigator))return;let reg=null;let timer=null;const offer=worker=>{if(worker&&navigator.serviceWorker.controller){setWaitingWorker(worker);setUpdateReady(true)}};const inspect=r=>{reg=r;if(r.waiting)offer(r.waiting);r.addEventListener('updatefound',()=>{const w=r.installing;if(!w)return;w.addEventListener('statechange',()=>{if(w.state==='installed')offer(w)})})};navigator.serviceWorker.ready.then(inspect).catch(()=>{});const check=()=>reg?.update().catch(()=>{});return startVisiblePoll(check,30*60*1000,{immediate:false})},[]);
function applyUpdate(){
 if(!waitingWorker||updatingRef.current)return;
 const protect=()=>{try{checkpointAppUpdate({storage:localStorage,key:K,snapshot:latestStateRef.current,dirty:!!document.querySelector('[data-ggc-dirty="true"]')});return true}catch(error){setUpdateNotice(error.message);return false}};
 if(!protect())return;
 updatingRef.current=true;setUpdateNotice('Your card is protected on this device. Applying update…');
 let reloaded=false,timer;
 const reload=()=>{if(reloaded)return;clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',reload);if(!protect()){updatingRef.current=false;return}reloaded=true;window.location.reload()};
 navigator.serviceWorker.addEventListener('controllerchange',reload,{once:true});
 waitingWorker.postMessage({type:'SKIP_WAITING'});
 timer=setTimeout(reload,2500);
}
const scoreStateAtOpen=useRef({userId:auth?.user?.id,state});
function checkpointScoreJournal(snapshot=latestStateRef.current){
 if(!APP_FIELD_STORE_ENABLED||!auth?.user?.id)return;
 try{
  const key=K+':score-journal:'+auth.user.id;
  if(scorecardRecordCoordinator?.isInitialized()){
   const journal=buildScoreRecoveryJournal(scorecardRecordCoordinator.getScoreBaseline(),snapshot);
   localStorage.setItem(key,JSON.stringify(journal));
  }else if(scoreStateAtOpen.current.userId===auth.user.id){
   const previous=scoreStateAtOpen.current.state;
   if(previous.cards===snapshot.cards&&previous.comps===snapshot.comps)return;
   const delta=buildScoreRecoveryJournal(previous,snapshot);
   if(!delta.patches.length)return;
   const existing=JSON.parse(localStorage.getItem(key)||'null');
   localStorage.setItem(key,JSON.stringify(extendScoreRecoveryJournal(existing,delta)));
   scoreStateAtOpen.current={userId:auth.user.id,state:snapshot};
  }
 }catch(error){setCloud('Local recovery storage unavailable — keep this screen open until synced');}
}
useEffect(()=>{checkpointScoreJournal(state)},[state.cards,state.comps,appRecordReady]);
useEffect(()=>{localStorage.setItem(K,JSON.stringify(state));if(remoteStateRef.current){remoteStateRef.current=false;return}if(APP_FIELD_STORE_ENABLED)return;if(CLOUD&&auth?.access_token&&profileReady){if(!cloudHydratedRef.current){setCloud('Loading cloud…');return}const hasRealData=(state.societies||[]).some(g=>g.id!=='default-society'||(g.members||[]).length)||(state.comps||[]).length||(state.leagues||[]).length;if(!hasRealData){setCloud('Cloud write protected');return}const t=setTimeout(()=>saveCloud(state,setCloud,auth.access_token),600);return()=>clearTimeout(t)}},[state,auth?.access_token,profileReady,appRecordReady]);
useEffect(()=>{if(!RECORD_STORE_ENABLED||APP_FIELD_STORE_ENABLED||!scorecardRecordReady||!auth?.access_token||!profileReady||!scorecardRecordCoordinator?.isInitialized())return;const timer=setTimeout(async()=>{if(document.querySelector('[data-ggc-dirty="true"]'))return;try{setCloud('Saving scorecards…');const saved=await scorecardRecordCoordinator.enqueue({cards:latestStateRef.current.cards||[]});setCloud(saved?'Scorecards saved':'Cloud checked and synced')}catch(error){setCloud(saveFailureStatus(error));console.error('Scorecard record save failed',error?.message||error)}},350);return()=>clearTimeout(timer)},[state.cards,scorecardRecordReady,auth?.access_token,profileReady]);
useEffect(()=>{if(!RECORD_STORE_ENABLED||APP_FIELD_STORE_ENABLED||!scorecardRecordReady||!auth?.access_token||!profileReady)return;let active=true,busy=false;const retry=async()=>{if(!active||busy||!navigator.onLine||document.querySelector('[data-ggc-dirty="true"]'))return;const failure=scorecardRecordCoordinator.getLastFailure();if(!failure)return;busy=true;try{if(/GGC_VERSION_CONFLICT/.test(failure.message||'')){const snapshot={cards:latestStateRef.current.cards||[]};const result=await scorecardRecordCoordinator.recoverVersionConflict(snapshot,{canCommit:()=>active&&JSON.stringify(snapshot)===JSON.stringify({cards:latestStateRef.current.cards||[]})});if(!active||!result)return;if(result.conflicts?.length){setCloud('Record conflict — manual review required');showRecordConflict(result);return}if(result.snapshot?.cards){setState(previous=>({...previous,cards:result.snapshot.cards}));setCloud('Scorecards reconciled — saving changes')}return}await scorecardRecordCoordinator.enqueue({cards:latestStateRef.current.cards||[]});if(active)setCloud('Scorecards saved')}catch(error){if(active)setCloud('Scorecard save pending — changes retained');console.error('Scorecard save retry deferred',error?.message||error)}finally{busy=false}};const job=startPendingWork(retry,()=>navigator.onLine&&!!scorecardRecordCoordinator.getLastFailure(),{delay:5000,allowHidden:true});const unsubscribe=scorecardRecordCoordinator.subscribeFailures(()=>job.schedule());return()=>{active=false;job.stop();unsubscribe()}},[scorecardRecordReady,auth?.access_token,profileReady]);
useEffect(()=>{if(!RECORD_STORE_ENABLED||APP_FIELD_STORE_ENABLED||!scorecardRecordReady||!auth?.access_token)return;let active=true,busy=false;const pending=new Set();const flush=async()=>{if(!active||busy||document.querySelector('[data-ggc-dirty="true"]'))return;const focused=document.activeElement;if(focused&&focused!==document.body&&(focused.matches?.('input,textarea,select,[contenteditable="true"]')||focused.closest?.('[role="dialog"]')))return;const baseline=scorecardRecordCoordinator.getBaseline();if(!baseline||JSON.stringify(latestStateRef.current.cards||[])!==JSON.stringify(baseline.cards||[]))return;busy=true;try{for(const id of [...pending]){const next=await scorecardRecordCoordinator.acceptRemoteRecord('cards',id,{canCommit:()=>active&&!document.querySelector('[data-ggc-dirty="true"]')&&JSON.stringify(latestStateRef.current.cards||[])===JSON.stringify(scorecardRecordCoordinator.getBaseline()?.cards||[])});if(!next)break;pending.delete(id);remoteStateRef.current=true;setState(previous=>{const merged={...previous,cards:next.cards};latestStateRef.current=merged;return merged})}}catch(error){console.error('Incoming scorecard sync deferred',error?.message||error)}finally{busy=false}};const job=startPendingWork(flush,()=>pending.size>0);const channel=supabase.channel('ggc-scorecard-records').on('postgres_changes',{event:'*',schema:'public',table:'ggc_records',filter:'kind=eq.cards'},payload=>{const id=payload.new?.record_id||payload.old?.record_id;if(id)pending.add(String(id));job.request()}).subscribe();return()=>{active=false;job.stop();supabase.removeChannel(channel)}},[scorecardRecordReady,auth?.access_token]);
function retainSyncReview(error){
 if(!error?.blockedRecords?.length)return;
 const markers=error.blockedRecords;
 setState(previous=>JSON.stringify(previous.syncBlockedRecords||[])===JSON.stringify(markers)?previous:{...previous,syncBlockedRecords:markers});
}
const recordContext={userId:auth?.user?.id,mayAdministerSociety:id=>{const group=(latestStateRef.current.societies||[]).find(item=>String(item.id)===String(id));return !!group&&(group.ownerId===me||group.ownerId===auth?.user?.id||(group.admins||[]).includes(me)||(group.admins||[]).includes(auth?.user?.id))}};
useEffect(()=>{if(!APP_FIELD_STORE_ENABLED||!appRecordReady||!auth?.access_token||!profileReady||!scorecardRecordCoordinator?.isInitialized()){appFieldPersist=null;return}const token=auth.access_token;const persist=async (snapshot,scope)=>{const context={userId:auth.user.id,mayAdministerSociety:id=>{const group=(snapshot.societies||[]).find(item=>String(item.id)===String(id));return !!group&&(group.ownerId===me||group.ownerId===auth.user.id||(group.admins||[]).includes(me)||(group.admins||[]).includes(auth.user.id))}};try{
 const desired=toRecordSnapshot(snapshot,context);
 let priorityAck;
 const early=(scope?.roundSubmission||scope==="courses")?new Promise(resolve=>{priorityAck=resolve}):null;
 const request=scorecardRecordCoordinator.enqueue(desired,{priorityRecords:scope==="courses"?courseSavePriority(scorecardRecordCoordinator,desired):roundSubmissionPriority(scope?.roundSubmission),onPrioritySaved:count=>{
   if(!priorityAck)return;
   if(scope==="courses"&&courseChangesAcknowledged(scorecardRecordCoordinator,desired))priorityAck({count,courseSavedWithOtherPending:true});
   else if(scope?.roundSubmission&&roundSubmissionAcknowledged(scorecardRecordCoordinator,desired,scope.roundSubmission))priorityAck({count,roundSavedWithOtherPending:true});
 }});
 // The selected round is confirmed independently; unrelated retained edits
 // may still take time. Their queue and error handling continue in background.
 if(early)void request.catch(error=>{retainSyncReview(error);void reportRecordSync({userId:auth.user.id,error,phase:'scoped-background-save'})});
 const count=await (early?Promise.race([request,early]):request);
 if(scope==="courses"&&!courseChangesAcknowledged(scorecardRecordCoordinator,desired))throw Error("GGC_COURSE_UNCONFIRMED");
 if(scope?.roundSubmission&&!roundSubmissionAcknowledged(scorecardRecordCoordinator,toRecordSnapshot(snapshot,context),scope.roundSubmission))throw Error("GGC_ROUND_UNCONFIRMED");
 if(scope?.paidCards){
   const saved=scorecardRecordCoordinator.getBaseline().cards;
   for(const card of scope.paidCards){
     const accepted=saved.find(row=>row.id===card.id);
     if(!accepted?.eclecticStarts?.includes(card.eclecticDayId) ||
        accepted.eclecticRounds?.at(-1)?.submittedAt!==card.eclecticRounds?.at(-1)?.submittedAt)
       throw Error('GGC_DAILY_UNCONFIRMED');
   }
 }
 if(scope?.releaseCompId&&!releaseChangeAcknowledged(scorecardRecordCoordinator,snapshot,scope.releaseCompId))throw Error('Release time has not been confirmed by the cloud. Retry after syncing.');
 return count;
}catch(error){retainSyncReview(error);void reportRecordSync({userId:auth.user.id,error,phase:'explicit-save'});if(scope?.releaseCompId&&releaseChangeAcknowledged(scorecardRecordCoordinator,snapshot,scope.releaseCompId))return {count:error.savedCount||0,releaseSavedWithOtherPending:true};if(scope?.roundSubmission&&roundSubmissionAcknowledged(scorecardRecordCoordinator,toRecordSnapshot(snapshot,context),scope.roundSubmission))return {count:error.savedCount||0,roundSavedWithOtherPending:true};if(scope==='courses'&&courseChangesAcknowledged(scorecardRecordCoordinator,snapshot))return error.savedCount||0;throw error}};appFieldWritesReadyFor=token;appFieldPersist=persist;return()=>{if(appFieldPersist===persist)appFieldPersist=null}},[appRecordReady,auth?.access_token,auth?.user?.id,profileReady,me,scorecardRecordCoordinator]);
useEffect(()=>{if(!APP_FIELD_STORE_ENABLED||!appRecordReady||!auth?.access_token||!profileReady||!scorecardRecordCoordinator?.isInitialized())return;const timer=setTimeout(async()=>{if(document.querySelector('[data-ggc-dirty="true"]'))return;try{setCloud('Saving field changes…');const savingState=latestStateRef.current;const count=await scorecardRecordCoordinator.enqueue(toRecordSnapshot(savingState,recordContext));checkpointScoreJournal();setCloud(latestStateRef.current!==savingState?'Changes awaiting sync':count?'Changes saved':'Cloud checked and synced')}catch(error){checkpointScoreJournal();retainSyncReview(error);void reportRecordSync({userId:auth.user.id,error,phase:'automatic-save'});setCloud(saveFailureStatus(error));console.error('App record save failed',error?.message||error)}},350);return()=>clearTimeout(timer)},[state,appRecordReady,auth?.access_token,profileReady,me]);
const pullRefreshBusy=useRef(false);
const [pullRefreshing,setPullRefreshing]=useState(false);
const refreshRecords=useCallback(async()=>{
 if(pullRefreshBusy.current||modal||document.querySelector('[data-ggc-dirty="true"]'))return;
 if(!navigator.onLine){setCloud('Offline — refresh when connected');return}
 pullRefreshBusy.current=true;
 const canCommit=()=>recordSession.hydrated&&!document.querySelector('[data-ggc-dirty="true"]');
 setPullRefreshing(true);
 setCloud('Refreshing…');
 try{
  const snapshot=toRecordSnapshot(latestStateRef.current,recordContext);
  const result=await scorecardRecordCoordinator.reconcileRecordsFromCloud(snapshot,{
   canCommit:()=>canCommit()&&JSON.stringify(snapshot)===JSON.stringify(toRecordSnapshot(latestStateRef.current,recordContext))
  });
  if(result){
   const merged=mergeRecordSnapshotIntoAppState(latestStateRef.current,result.snapshot,recordContext);
   remoteStateRef.current=true;
   setState(merged);
   setCloud('Cloud checked and synced');
  }else setCloud('Refresh deferred — local changes retained');
  if('serviceWorker' in navigator){
   const registration=await navigator.serviceWorker.getRegistration();
   void registration?.update().catch(()=>{});
  }
 }catch{setCloud('Refresh failed — try again')}
 finally{pullRefreshBusy.current=false;setPullRefreshing(false)}
},[modal,recordSession,scorecardRecordCoordinator,auth?.user?.id,me]);
const acceptAuthoritativeGroup=useCallback(async group=>{
 if(!group?.id)return null;
 const replaceGroup=snapshot=>{const societies=snapshot.societies||[],found=societies.some(item=>String(item.id)===String(group.id));return {...snapshot,societies:found?societies.map(item=>String(item.id)===String(group.id)?{...item,...group}:item):[...societies,group]}};
 if(!APP_FIELD_STORE_ENABLED||!appRecordReady||!scorecardRecordCoordinator?.isInitialized()){
  remoteStateRef.current=true;
  setState(previous=>replaceGroup(previous));
  return group;
 }
 // Let the versioned read advance the roster. Staging the RPC response in the
 // local snapshot would make server-owned membership look like a local edit.
 for(let attempt=0;attempt<3;attempt++){
  const current=latestStateRef.current;
  const snapshot=toRecordSnapshot(current,recordContext);
  const next=await scorecardRecordCoordinator.acceptRemoteRecord('societies',String(group.id),{
   currentSnapshot:snapshot,
   canCommit:()=>latestStateRef.current===current,
  });
  if(!next)continue;
  if(next.conflicts?.length){showRecordConflict(next);throw Error('GGC_GROUP_REFRESH_CONFLICT')}
  const merged=mergeRecordSnapshotIntoAppState(current,next,recordContext);
  remoteStateRef.current=true;
  setState(merged);
  return merged.societies.find(item=>String(item.id)===String(group.id))||group;
 }
 throw Error('GGC_GROUP_REFRESH_DEFERRED');
},[appRecordReady,scorecardRecordCoordinator,auth?.user?.id,me]);
usePullToRefresh(APP_FIELD_STORE_ENABLED&&appRecordReady?refreshRecords:null);
useEffect(()=>{
 if(!APP_FIELD_STORE_ENABLED||!appRecordReady||tab==='score')return;
 let hiddenAt=document.visibilityState==='hidden'?Date.now():null;
 const wake=()=>{if(document.visibilityState==='hidden'){hiddenAt=Date.now();return}const elapsed=hiddenAt==null?0:Date.now()-hiddenAt;hiddenAt=null;if(elapsed>=30000&&!modal&&!document.querySelector('[data-ggc-dirty="true"]'))void refreshRecords()};
 document.addEventListener('visibilitychange',wake);return()=>document.removeEventListener('visibilitychange',wake);
},[appRecordReady,tab,modal,refreshRecords]);

useEffect(()=>{
 if(!APP_FIELD_STORE_ENABLED||!appRecordReady||!auth?.access_token||!profileReady)return;
 let active=true,busy=false;
 const retry=async()=>{
  if(!active||busy||!navigator.onLine||document.querySelector('[data-ggc-dirty="true"]'))return;
  const failure=scorecardRecordCoordinator.getLastFailure();if(!failure)return;
  busy=true;
  try{
   if(/GGC_VERSION_CONFLICT|GGC_ACCESS_DENIED|GGC_RECORD_ALREADY_EXISTS/.test(failure.message||'')){
    const snapshot=toRecordSnapshot(latestStateRef.current,recordContext);
    const result=await scorecardRecordCoordinator.recoverVersionConflict(snapshot,{isolateConflicts:true,canCommit:()=>active&&JSON.stringify(snapshot)===JSON.stringify(toRecordSnapshot(latestStateRef.current,recordContext))});
    if(!active||!result)return;
    if(result.snapshot){
     const merged=mergeRecordSnapshotIntoAppState(latestStateRef.current,result.snapshot,recordContext);
     latestStateRef.current=merged;setState(merged);
     // Save safe records before presenting a conflict in an unrelated record.
     try{await scorecardRecordCoordinator.enqueue(result.snapshot);setCloud('Changes saved')}
     catch(error){retainSyncReview(error);void reportRecordSync({userId:auth.user.id,error,result,phase:'recovery-save'});setCloud(saveFailureStatus(error))}
    }
    if(result.conflicts?.length){
     void reportRecordSync({userId:auth.user.id,error:failure,result,phase:'recovery-conflict'});
     if(!result.snapshot)setCloud('Record conflict — manual review required');
     if(result.conflictDetails?.length)showRecordConflict(result);
    }
    return;
   }
   await scorecardRecordCoordinator.enqueue(toRecordSnapshot(latestStateRef.current,recordContext));
   if(active)setCloud('Changes saved');
  }catch(error){retainSyncReview(error);void reportRecordSync({userId:auth.user.id,error,phase:'retry'});if(active)setCloud(saveFailureStatus(error));console.error('App record retry deferred',error?.message||error)}
  finally{checkpointScoreJournal();busy=false}
 };
 const job=startPendingWork(retry,()=>navigator.onLine&&!!scorecardRecordCoordinator.getLastFailure(),{delay:5000,allowHidden:true});const unsubscribe=scorecardRecordCoordinator.subscribeFailures(()=>job.schedule());
 return()=>{active=false;job.stop();unsubscribe()};
},[appRecordReady,auth?.access_token,profileReady,me]);
useEffect(()=>{if(!APP_FIELD_STORE_ENABLED||!appRecordReady||!auth?.access_token)return;let active=true,busy=false;const pending=new Map();const flush=async()=>{if(!active||busy||document.querySelector('[data-ggc-dirty="true"]'))return;busy=true;try{for(const [key,item] of [...pending]){const snapshot=toRecordSnapshot(latestStateRef.current,recordContext);const next=await scorecardRecordCoordinator.acceptRemoteRecord(item.kind,item.id,{currentSnapshot:snapshot,canCommit:()=>active&&!document.querySelector('[data-ggc-dirty="true"]')&&JSON.stringify(snapshot)===JSON.stringify(toRecordSnapshot(latestStateRef.current,recordContext))});if(!next)continue;if(next.conflicts?.length){setCloud('Record conflict — manual review required');showRecordConflict(next);if(pending.get(key)===item)pending.delete(key);continue}if(pending.get(key)===item)pending.delete(key);const merged=mergeRecordSnapshotIntoAppState(latestStateRef.current,next,recordContext);remoteStateRef.current=true;latestStateRef.current=merged;setState(merged)}}catch(error){console.error('Incoming record sync deferred',error?.message||error)}finally{busy=false}};const job=startPendingWork(flush,()=>pending.size>0);const channel=supabase.channel('ggc-app-records').on('postgres_changes',{event:'*',schema:'public',table:'ggc_records'},payload=>{const row=payload.new?.record_id?payload.new:payload.old;if(row?.kind&&row?.record_id)pending.set(row.kind+':'+row.record_id,{kind:row.kind,id:String(row.record_id)});job.request()}).subscribe();return()=>{active=false;job.stop();supabase.removeChannel(channel)}},[appRecordReady,auth?.access_token,me]);
useEffect(()=>{if(!CLOUD)return;let alive=true;supabase.auth.getSession().then(({data})=>{if(!alive)return;const a=data?.session||null;if(a)writeAuth(a);else clearAuth();setAuth(a);setAuthReady(true);if(!a)setProfileReady(true)});const{data:{subscription}}=supabase.auth.onAuthStateChange((_event,a)=>{if(!alive)return;if(_event==='PASSWORD_RECOVERY')setPasswordRecovery(true);if(a)writeAuth(a);else clearAuth();setAuth(a);setAuthReady(true);if(!a)setProfileReady(true)});return()=>{alive=false;subscription?.unsubscribe()}},[]);
useEffect(()=>{if(!CLOUD||!auth?.access_token||APP_FIELD_STORE_ENABLED)return;let alive=true;let fetching=false;const refresh=async(label='Live synced')=>{if(!alive||fetching)return;fetching=true;try{const latest=await loadCloud(auth.access_token);if(alive&&latest){const remote=migrate(latest);remoteStateRef.current=true;setState(local=>{const merged=mergeLiveState(local,remote);if(RECORD_STORE_ENABLED&&scorecardRecordReady)merged.cards=local.cards;latestStateRef.current=merged;return merged});setCloud(label)}}catch{}finally{fetching=false}};const channel=supabase.channel('ggc-live-main').on('postgres_changes',{event:'*',schema:'public',table:'ggc_state',filter:'id=eq.main'},()=>refresh('Live synced')).subscribe(status=>{if(status==='SUBSCRIBED')setCloud('● Live');if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')setCloud('Reconnecting…')});const wake=()=>{if(document.visibilityState==='visible')refresh('● Live')};const online=()=>refresh('● Live');document.addEventListener('visibilitychange',wake);window.addEventListener('focus',wake);window.addEventListener('online',online);return()=>{alive=false;document.removeEventListener('visibilitychange',wake);window.removeEventListener('focus',wake);window.removeEventListener('online',online);supabase.removeChannel(channel)}},[auth?.access_token,scorecardRecordReady]);
useEffect(()=>{
 if(!CLOUD||!auth?.access_token||!auth?.user?.id)return;
 // An access-token refresh retains the same user's coordinator and local edits.
 if(APP_FIELD_STORE_ENABLED&&recordSession.hydrated){appFieldWritesReadyFor=auth.access_token;return}
 let cancelled=false;
 setProfileReady(false);setAppRecordReadyUser(null);setScorecardRecordReady(false);
 appFieldWritesReadyFor=null;setCloud('Loading your groups…');
 const local=latestStateRef.current;
 if(APP_FIELD_STORE_ENABLED){
  // Keep the pre-upgrade browser state available for recovery, without uploading it.
  try{const key=K+':before-record-load:'+auth.user.id;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(local))}catch{}
 }
 setIdentityError('');
 supabase.rpc('ggc_finish_verified_identity',{p_claim_token:claimToken||null}).then(({data,error})=>{
  if(cancelled)throw Error('GGC_IDENTITY_LOAD_CANCELLED');
  if(error&&(claimToken||!isIdentityNetworkError(error))){setIdentityError(identityErrorMessage(error));throw error}
  if(data?.accountMerged){setIdentityError(identityErrorMessage('ACCOUNT_MERGED'));throw Error('GGC_ACCOUNT_MERGED_SIGN_IN_REQUIRED')}
  if(claimToken&&data?.playerId)history.replaceState({},'',location.pathname);
  return Promise.all([APP_FIELD_STORE_ENABLED?Promise.resolve(null):loadCloud(auth.access_token).catch(()=>null),loadProfile(auth.access_token,auth.user.id).catch(()=>null)]);
 }).then(async ([cloudState,profile])=>{
  if(cancelled)return;
  let next=cloudState?mergeLiveState(local,migrate(cloudState)):migrate(local);
  let recordsReady=false,appReady=false;
  if(APP_FIELD_STORE_ENABLED){
   let scoreJournal=null;try{scoreJournal=JSON.parse(localStorage.getItem(K+':score-journal:'+auth.user.id)||'null')}catch{}
   const prepared=await recordSession.load(next,{userId:auth.user.id,scoreJournal});
   if(cancelled)return;
   next=prepared.snapshot;recordsReady=true;
   // Audit history completes separately so it cannot block the signed-in UI.
   // Keep record writes disabled until its versions are safely loaded.
   void prepared.finishHydration.then(()=>{
    if(cancelled)return;
    // The coordinator keeps the complete audit baseline and versions. Do not
    // copy thousands of historical audit entries into React/localStorage;
    // new audit records can still be appended and saved independently.
    recordSession.hydrated=true;
    appFieldWritesReadyFor=auth.access_token;
    setAppRecordReadyUser(auth.user.id);
    setCloud('Field sync ready');
   }).catch(error=>{
    if(cancelled)return;
    setCloud('History sync delayed — changes retained');
    console.error('Audit hydration failed; record writes remain paused',error?.message||error);
   });
  }else if(RECORD_STORE_ENABLED){
   try{const prepared=await prepareScorecardRecordBaseline({store:scorecardRecordStore,coordinator:scorecardRecordCoordinator,cards:next.cards||[]});next.cards=prepared.cards;recordsReady=true}catch(error){console.error('Scorecard records need review; legacy snapshot retained',error?.message||error)}
  }
  if(cancelled)return;
  if(!profile){const legacy=next.players.find(p=>p.authUserId===auth.user.id);if(legacy){profile={id:auth.user.id,display_name:legacy.name,handicap_index:+legacy.hi||0,passkey_enabled:!!legacy.passkeyEnabled};try{await saveProfile(auth.access_token,profile)}catch{}}}
  if(cancelled)return;
  if(profile){
   const hydrated=hydrateSignedInPlayer(next.players,profile,next.identityLinks);
   next.players=hydrated.players;
   setMe(hydrated.player.id);localStorage.setItem('ggc-me',hydrated.player.id);
  }else{setMe('');localStorage.removeItem('ggc-me')}
  remoteStateRef.current=true;setState(next);latestStateRef.current=next;
  setScorecardRecordReady(recordsReady);setAppRecordReadyUser(appReady?auth.user.id:null);
  if(appReady)recordSession.hydrated=true;
  appFieldWritesReadyFor=appReady?auth.access_token:null;cloudHydratedRef.current=true;
  setProfileReady(true);setCloud(appReady?'Field sync ready':recordsReady?'Scorecard sync ready':RECORD_STORE_ENABLED?'Record sync needs review — data retained':cloudState?'Cloud loaded':'Cloud ready');
 }).catch(error=>{if(cancelled)return;setProfileReady(true);setCloud('Could not load groups — refresh to retry');console.error('Record startup failed; browser recovery copy retained',error?.message||error)});
 return()=>{cancelled=true};
},[auth?.user?.id,auth?.access_token,recordSession]);
const currentMe=state.players.find(p=>p.id===me&&(!auth?.user?.id||!p.authUserId||p.authUserId===auth.user.id));useEffect(()=>{
 if(!CLOUD||!auth?.access_token||!currentMe?.id){setServerGroupInvites([]);return}
 let active=true,busy=false;
 async function refreshInvites(){if(!active||busy)return;busy=true;try{const{data,error}=await supabase.rpc('ggc_group_pending_invitations_with_expiry');if(active&&!error)setServerGroupInvites((data||[]).map(mapServerGroupInvitation))}catch(error){console.error('Group invitation refresh deferred',error?.message||error)}finally{busy=false}}
 const stop=startVisiblePoll(refreshInvites,()=>tab==='groups'?30000:120000);
 return()=>{active=false;stop()}
},[auth?.access_token,currentMe?.id,tab]);const society=state.societies.find(s=>s.id===socId)||state.societies[0];
const myGroups=(state.societies||[]).filter(s=>currentMe&&((s.members||[]).includes(currentMe.id)||s.ownerId===currentMe.id||(s.admins||[]).includes(currentMe.id)));
const visibleGroups=myGroups.filter(s=>!hiddenGroups.includes(s.id));
const orderedVisibleGroups=[...visibleGroups].sort((a,b)=>(a.id===society?.id?-1:0)-(b.id===society?.id?-1:0));
const myGroupIds=new Set(myGroups.map(s=>s.id));
const visibleGroupIds=new Set(visibleGroups.map(s=>s.id));const adminIdentityIds=new Set([currentMe?.id,auth?.user?.id].filter(Boolean));const adminGroupIds=new Set(myGroups.filter(s=>adminIdentityIds.has(s.ownerId)||(s.admins||[]).some(id=>adminIdentityIds.has(id))).map(s=>s.id));const canManageAny=adminGroupIds.size>0;
useEffect(()=>{if(!currentMe?.id||!adminGroupIds.size)return;const now=new Date(),ended=(state.comps||[]).filter(c=>adminGroupIds.has(c.societyId)&&['live','scheduled'].includes(c.status||'live')&&Number.isFinite(Date.parse(c.ends))&&Date.parse(c.ends)>=CARD_FINALISATION_CUTOFF&&Date.parse(c.ends)<=now.getTime());if(!ended.length)return;let next=state;const events=[];for(const c of ended){const before=next.cards;next=finaliseCompetitionState(c,next,{at:now.toISOString(),by:currentMe.id,reason:'competition-close'});const finalised=(next.cards||[]).filter((card,i)=>card.compId===c.id&&card!==before[i]&&card.autoClosedAt===now.toISOString());events.push({id:uid(),societyId:c.societyId,compId:c.id,action:'AUTO CLOSE COMPETITION',editedById:currentMe.id,editedByName:currentMe.name,at:now.toISOString(),after:{status:'completed',finalisedCardIds:finalised.map(card=>card.id),generatedNoReturnCount:finalised.reduce((n,card)=>n+(card.generatedNoReturnHoles||[]).length,0)}})}next={...next,comps:next.comps.map(c=>ended.some(x=>x.id===c.id)?{...c,status:'completed',statusChangedAt:now.toISOString(),statusChangedBy:'GGC',autoClosedAt:now.toISOString()}:c),audit:[...(next.audit||[]),...events]};for(const id of new Set(ended.map(c=>c.leagueId).filter(Boolean))){const record=(next.leagues||[]).find(l=>l.id===id&&l.seasonRules);if(record)next=applySeasonProgression(record,next)}setState(next)},[clockTick,currentMe?.id,state.comps,state.cards]);
const chatUnread=useChatUnread(supabase,!!auth?.access_token&&!!currentMe?.id,auth?.user?.id||currentMe?.id,tab==='groups'?15000:60000);
const groupUpdates=useGroupUpdates(supabase,!!auth?.access_token&&!!currentMe?.id,[...adminGroupIds],currentMe?.id,tab==='updates'?30000:120000);const updateAdminGroups=myGroups.filter(s=>adminGroupIds.has(s.id));
useEffect(()=>{if(tab!=='updates')return;void clearDeliveredUpdateNotifications();if(groupUpdates.unread>0)void groupUpdates.clearAll().catch(error=>console.error('Could not clear notification alerts',error?.message||error))},[tab,groupUpdates.unread]);
async function setRoundStartNotificationAudience(groupId,audience){if(!adminGroupIds.has(groupId)||!['admins','group'].includes(audience))throw Error('GGC_GROUP_ADMIN_REQUIRED');const now=new Date().toISOString(),base=latestStateRef.current,next={...base,societies:(base.societies||[]).map(group=>group.id===groupId?{...group,roundStartNotificationAudience:audience,updatedAt:now}:group),audit:[...(base.audit||[]),{id:uid(),societyId:groupId,action:'UPDATE ROUND START NOTIFICATION AUDIENCE',editedById:currentMe.id,editedByName:currentMe.name,at:now,after:{audience}}]};setState(next);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token)}
useEffect(()=>{if(!supabase||!auth?.access_token||!currentMe?.id||!adminGroupIds.size)return;const events=automaticUpdateEvents(state,adminGroupIds),keys=events.map(x=>x.eventKey).sort().join('|');if(keys===automaticUpdateKeysRef.current)return;automaticUpdateKeysRef.current=keys;publishAutomaticUpdates(supabase,events).then(()=>groupUpdates.refresh()).catch(error=>console.error('Automatic Updates sync failed',error?.message||error))},[auth?.access_token,currentMe?.id,state.comps,state.cards,state.leagues]);
useEffect(()=>{if(!supabase||!auth?.access_token)return;return startVisiblePoll(()=>flushPushNotifications(supabase),60000)},[auth?.access_token]);
const comps=(state.comps||[]).filter(c=>visibleGroupIds.has(c.societyId)&&c.status!=='deleted');
const live=comps.filter(c=>effectiveCompStatus(c)==='live');
const dashboardLive=currentMe?live.filter(c=>!state.cards.some(card=>card.compId===c.id&&card.playerId===currentMe.id&&card.submitted)):live;
function toggleGroupVisibility(id){setHiddenGroups(prev=>{const next=prev.includes(id)?prev.filter(x=>x!==id):[...prev,id];localStorage.setItem('ggc-hidden-groups',JSON.stringify(next));return next})}
function toggleBuilderFavourite(templateId,scope='personal'){
 const update=list=>{const values=Array.isArray(list)?list:[];return values.includes(templateId)?values.filter(id=>id!==templateId):[...values,templateId]};
 if(scope==='group'){if(!adminGroupIds.has(builderGroupId))return;setState(previous=>({...previous,societies:(previous.societies||[]).map(group=>group.id===builderGroupId?{...group,competitionBuilderFavourites:update(group.competitionBuilderFavourites),updatedAt:new Date().toISOString()}:group)}));return}
 setState(previous=>({...previous,settings:{...(previous.settings||{}),competitionBuilderFavourites:update(previous.settings?.competitionBuilderFavourites)}}));
}
async function sendBuilderGroupInvites(sid, ids = []) {
 if(!ids.length)return;
 const results=await Promise.allSettled(ids.map(id=>runGroupAction('ggc_group_invite_player',{p_group_id:sid,p_player_id:id})));
 const failed=ids.filter((id,index)=>results[index].status==='rejected');
 if(failed.length){
  const names=failed.map(id=>latestStateRef.current.players.find(player=>player.id===id)?.name||'Unknown golfer');
  alert(`Saved. Could not send these group invites: ${names.join(', ')}. Retry from Groups.`);
 }else alert(`Sent ${ids.length} group invite${ids.length===1?'':'s'}.`);
}
async function addBuilderPlaceholders(sid, ids) {
 if(!ids.length)return;
 const current=latestStateRef.current;
 const group=current.societies.find(item=>item.id===sid);
 if(!group)throw new Error('This group is no longer available.');
 const names=new Set(current.players.filter(player=>(group.members||[]).includes(player.id)).map(player=>player.name.toLowerCase()));
 const known=new Set(current.players.map(player=>player.id));
 const now=new Date().toISOString();
 let number=1;
 const added=[];
 for(const id of ids){
  if(known.has(id))continue;
  while(names.has(`placeholder golfer ${number}`))number++;
  const name=`Placeholder Golfer ${number++}`;
  names.add(name.toLowerCase());
  added.push({id,name,hi:0,email:null,emailVerified:false,membershipStatus:'not-invited',unclaimed:true,placeholder:true,guest:false,claimToken:uid()+uid(),authUserId:null,createdBy:currentMe.id,createdAt:now,updatedAt:now});
 }
 if(CLOUD&&auth?.access_token){
  if(added.length){
   await saveCloud({...current,players:[...current.players,...added]},setCloud,auth.access_token);
   setState(previous=>({...previous,players:[...previous.players,...added.filter(player=>!previous.players.some(item=>item.id===player.id))]}));
  }
  let updatedGroup;
  for(const id of ids){
   if((group.members||[]).includes(id))continue;
   const result=await runGroupAction('ggc_group_add_temporary_golfer',{p_group_id:sid,p_player_id:id},setCloud);
   updatedGroup=result.group||updatedGroup;
  }
  if(updatedGroup){
   const refreshed=await acceptAuthoritativeGroup(updatedGroup);
   if(ids.some(id=>!refreshed?.members?.includes(id)))throw Error('GGC_GROUP_REFRESH_DEFERRED');
  }else if(ids.some(id=>!(group.members||[]).includes(id))){
   throw Error('GGC_GROUP_ROSTER_NOT_SYNCED');
  }
 }else{
  setState(previous=>({...previous,players:[...previous.players,...added],societies:previous.societies.map(item=>item.id===sid?{...item,members:[...new Set([...(item.members||[]),...ids])]}:item)}));
 }
}
async function saveTeamEventChanges(eventId, change) {
 const now = new Date();
 const before = latestStateRef.current;
 const next = manageTeamEvent(before, eventId, currentMe?.id, change, now);
 const event = next.leagues.find(record => record.id === eventId);
 next.audit = [...(next.audit || []), {
  id: uid(), societyId: event.societyId, at: now.toISOString(), editedById: currentMe.id,
  editedByName: currentMe.name, action: change.publish ? 'PUBLISH TEAM EVENT SESSION' : 'EDIT TEAM EVENT',
  after: {teamEventId: eventId, sessionId: change.publish || null},
 }];
 if(CLOUD && auth?.access_token) await saveCloud(next, setCloud, auth.access_token);
 const eventCompIds = new Set(before.comps.filter(comp => comp.teamEventId === eventId).map(comp => comp.id));
 const eventComps = next.comps.filter(comp => comp.teamEventId === eventId);
 const deletedIds = next.deletedCompIds.filter(id => eventCompIds.has(id));
 setState(previous=>({
  ...previous,
  leagues: previous.leagues.map(record => record.id === eventId ? event : record),
  comps: [...previous.comps.filter(comp => !eventCompIds.has(comp.id) && comp.teamEventId !== eventId), ...eventComps],
  deletedCompIds: [...new Set([...(previous.deletedCompIds || []), ...deletedIds])],
  audit: [...(previous.audit || []).filter(entry => entry.id !== next.audit.at(-1).id), next.audit.at(-1)],
 }));
 setModal(null);
 setEditMatchplay(null);
}
async function openMembershipCreation(feature,next){try{if(CLOUD)await requireMembershipCreation(supabase,auth?.user?.id,feature);next()}catch(error){alert(error.message);}}
async function useBuilderTemplate(template,setup){
 if(CLOUD)await requireMembershipCreation(supabase,auth?.user?.id,template.family==='competition'&&setup.format!=='eclectic'?'standalone':'linked');
 const sid=setup.societyId;
 if(!sid||sid!==builderGroupId||!adminGroupIds.has(sid))throw new Error('Choose a group you can manage.');
 const teamEvent=template.family==='team-event'
  ?createTeamEvent({template,setup,state:latestStateRef.current,createdBy:currentMe?.id})
  :null;
 try{await addBuilderPlaceholders(sid,setup.placeholderIds||[])}
 catch(error){
  const refreshIssue=/GGC_GROUP_(REFRESH|ROSTER)/.test(error?.message||'');
  throw new Error(refreshIssue
   ? 'GGC could not confirm the updated group roster. Retry to finish the same set of placeholders.'
   : `Could not add all placeholders. ${groupActionMessage(error)} Retry to finish the same set.`);
 }
 const preset={...templatePreset(template,setup),builderGroupInviteIds:setup.inviteIds};
 if(template.family==='competition'){
  setEditComp(preset);setModal('buildercomp');return;
 }
 if(template.family==='league'){
  setSocId(sid);localStorage.setItem('ggc-society',sid);
  sessionStorage.setItem(`ggc-league-setup-${sid}`,JSON.stringify({creating:true,editingLeague:false,name:setup.name||template.name,target:setup.roundCount||template.defaultRounds||10,roundCourses:setup.roundCourses,weekDates:[],builderTemplateId:template.id,memberIds:setup.entrantIds||[],builderGroupInviteIds:setup.inviteIds,course:setup.courseId,tee:setup.teeName,format:setup.format||template.defaultFormat,audience:setup.audience,assignments:setup.assignments||[],swindleRules:setup.swindleRules}));
  setModal(null);setTab('leaguecreate');return;
 }
 if(template.family==='interclub'){
  const current=latestStateRef.current,created=createInterClubSeries({template,setup,state:current,createdBy:currentMe.id});
  const next={...current,leagues:[...current.leagues,...created.records],comps:[...current.comps,...created.competitions]};
  if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token);
  setState(next);setModal(null);setTab('results');void sendBuilderGroupInvites(sid,setup.inviteIds);return;
 }
 if(teamEvent){
  const current=latestStateRef.current;
  const next={...current,leagues:[...(current.leagues||[]),teamEvent.record],comps:[...(current.comps||[]),...teamEvent.competitions],audit:[...(current.audit||[]),{id:uid(),societyId:sid,action:'CREATE TEAM EVENT FROM TEMPLATE',editedById:currentMe?.id,editedByName:currentMe?.name||'Unknown',at:new Date().toISOString(),after:{teamEventId:teamEvent.record.id,templateId:template.id,competitionIds:teamEvent.competitions.map(comp=>comp.id)}}]};
  if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token);
  setState(previous=>({...previous,leagues:[...(previous.leagues||[]),teamEvent.record],comps:[...(previous.comps||[]),...teamEvent.competitions],audit:[...(previous.audit||[]),next.audit.at(-1)]}));
  setEditMatchplay(teamEvent.record);setModal('manageteamevent');setTab('results');
  void sendBuilderGroupInvites(sid,setup.inviteIds);
  return;
 }
 setEditComp({builderTemplate:template,builderSetup:setup});setModal('newmatchplay');
}
function renderMatchplayCard({competition:c,record,hasScorecard,canScore,enter:open,footer}){
 return <CompCard c={c} state={state} me={currentMe} society={state.societies.find(s=>s.id===c.societyId)}
  enter={open} canScore={canScore}
  board={()=>setTab('results')} showShare={hasScorecard}
  share={()=>{setSelectedRound(null);setEditComp(state.comps.find(comp=>comp.id===c.id));setModal('shareleaderboard')}}
  edit={()=>{setEditMatchplay(record);setModal('editmatchplay')}} footer={footer}/>;
}

function renderCompetitionCard(row,group){
 const parent=row.parentCompetitionId?state.comps.find(c=>c.id===row.parentCompetitionId):row;
 if(!parent)return null;
 const day=row.roundId?parent.roundSchedule?.find(day=>day.id===row.roundId):null;
 const openResults=()=>{setSelectedRound(day||null);setEditComp(parent);setModal('leaderboard')};
 return <CompCard key={row.id} c={row} state={state} me={currentMe} society={group}
  enter={()=>day&&effectiveCompStatus(row)==='completed'?openResults():enter(parent)}
  completedActionLabel={day?'VIEW SCORECARDS':'SCORECARD ADMIN'}
  board={openResults} share={()=>{setSelectedRound(null);setEditComp(parent);setModal('shareleaderboard')}}
  shareLabel={day?'Share overall Eclectic leaderboard':'Share leaderboard'}
  edit={()=>{setSelectedRound(day||null);setEditComp(parent);setModal('editcomp')}}
  footer={day?<button className="secondary" onClick={()=>{setSelectedRound(null);setEditComp(parent);setModal('leaderboard')}}>OVERALL ECLECTIC LEADERBOARD</button>:null}/>;
}

async function addPlayer(p){if(CLOUD&&auth?.access_token){try{const{error}=await supabase.rpc('ggc_create_golfer_profile',{p_name:p.name,p_hi:p.hi,p_claim_token:claimToken||null});if(error)throw error;history.replaceState({},'',location.pathname);location.reload()}catch(error){alert(identityErrorMessage(error))}return}const id=auth?.user?.id||uid();const verifiedEmail=String(auth?.user?.email||'').trim().toLowerCase();const claimed=claimToken?state.players.find(q=>(q.unclaimed||q.placeholder||q.guest)&&q.claimToken===claimToken&&(!q.email||String(q.email).trim().toLowerCase()===verifiedEmail)):null;const x={...p,id,email:verifiedEmail||null,emailVerified:!!verifiedEmail,authUserId:auth?.user?.id||null,passkeyEnabled:false,placeholder:false,guest:false,unclaimed:false,claimToken:null,membershipStatus:'member',claimedAt:claimed?new Date().toISOString():null};if(CLOUD&&auth?.access_token&&auth?.user?.id){try{await saveProfile(auth.access_token,{id,display_name:p.name,handicap_index:+p.hi||0,passkey_enabled:false})}catch(e){alert('Your cloud profile could not be saved. Please try again.');return}}setState(s=>{const oldId=claimed?.id;const normEmail=e=>String(e||'').trim().toLowerCase();const linkedIds=[...new Set([...(oldId?[oldId]:[]),...(verifiedEmail?s.players.filter(q=>(q.unclaimed||q.placeholder||q.guest)&&normEmail(q.email)===verifiedEmail).map(q=>q.id):[])])];const swap=a=>(a||[]).map(v=>linkedIds.includes(v)?id:v);const players=[...s.players.filter(q=>!linkedIds.includes(q.id)&&q.authUserId!==id&&q.id!==id),x];if(!linkedIds.length)return {...s,players,societies:s.societies.map(q=>q.id===society?.id?{...q,members:[...new Set([...(q.members||[]),id])]}:q)};const societies=s.societies.map(q=>({...q,members:[...new Set(swap(q.members))],admins:[...new Set(swap(q.admins))],ownerId:q.ownerId===oldId?id:q.ownerId}));const leagues=(s.leagues||[]).map(g=>{const snap={...(g.startingHandicaps||{})};for(const old of linkedIds)if(Object.prototype.hasOwnProperty.call(snap,old)){if(!Object.prototype.hasOwnProperty.call(snap,id))snap[id]=snap[old];delete snap[old]}return {...g,memberIds:[...new Set(swap(g.memberIds))],teams:(g.teams||[]).map(t=>({...t,memberIds:[...new Set(swap(t.memberIds))]})),startingHandicaps:snap}});const comps=(s.comps||[]).map(q=>({...q,entries:[...new Set(swap(q.entries))],invites:[...new Set(swap(q.invites))],pairs:(q.pairs||[]).map(pr=>({...pr,ids:swap(pr.ids)})),roundGroups:(q.roundGroups||[]).map(rg=>({...rg,playerIds:swap(rg.playerIds),ids:swap(rg.ids)}))}));const cards=(s.cards||[]).map(card=>linkedIds.includes(card.playerId)?{...card,playerId:id}:card);const contacts=Object.fromEntries(Object.entries(s.contacts||{}).filter(([k])=>!linkedIds.includes(k)).map(([k,v])=>[k,[...new Set(swap(v))]]));const hiddenContacts=Object.fromEntries(Object.entries(s.hiddenContacts||{}).filter(([k])=>!linkedIds.includes(k)).map(([k,v])=>[k,[...new Set(swap(v))]]));const identityLinks={...(s.identityLinks||{})};for(const old of linkedIds)identityLinks[old]=id;return {...s,players,societies,leagues,comps,cards,contacts,hiddenContacts,identityLinks}});setMe(id);localStorage.setItem('ggc-me',id);if(claimed)history.replaceState({},'',location.pathname);setModal(null)}
async function declineInvite(c){if(!currentMe||!confirm('Decline the invitation to '+c.name+'?'))return;setState(previous=>declineCompetitionInvite(previous,c.id,currentMe.id))}
function enter(c){
 if(c.historicalSwindle){setActiveComp(c.id);setTab('results');return}
 if(!currentMe){setModal('player');return}
 const group=state.societies.find(s=>s.id===c.societyId),admin=group?.ownerId===currentMe.id||(group?.admins||[]).includes(currentMe.id);
 if(!admin&&(c.teamEventId||c.matchplaySeriesId)&&!(c.entries||[]).includes(currentMe.id)){alert('Only the assigned golfers can open this scorecard.');return}
 if(!admin&&['matchplay','nassau'].includes(c.format)&&!(c.entries||[]).includes(currentMe.id)&&(c.entries||[]).length>=2){alert('This head-to-head competition is limited to exactly two golfers.');return}
 if(!admin&&c.format==='sixes'&&!(c.entries||[]).includes(currentMe.id)&&(c.entries||[]).length>=3){alert('Split Sixes is limited to exactly three golfers.');return}
 if(!admin)setState(x=>{const others=(c.entries||[]).filter(id=>id!==currentMe.id);const contacts={...(x.contacts||{}),[currentMe.id]:[...new Set([...(x.contacts?.[currentMe.id]||[]),...others])]};for(const id of others)contacts[id]=[...new Set([...(contacts[id]||[]),currentMe.id])];const hiddenContacts={...(x.hiddenContacts||{}),[currentMe.id]:(x.hiddenContacts?.[currentMe.id]||[]).filter(id=>!others.includes(id))};for(const id of others)hiddenContacts[id]=(hiddenContacts[id]||[]).filter(pid=>pid!==currentMe.id);return {...x,contacts,hiddenContacts,comps:x.comps.map(q=>q.id===c.id?{...q,entries:[...new Set([...(q.entries||[]),currentMe.id])],invites:(q.invites||[]).filter(id=>id!==currentMe.id)}:q)}});
 setActiveComp(c.id);localStorage.setItem('ggc-active-comp',c.id);setTab('score')
}

if(CLOUD&&passwordRecovery&&auth)return <PasswordRecovery onDone={()=>{setPasswordRecovery(false);history.replaceState(null,'',location.pathname)}}/>;if(CLOUD&&!authReady)return <WelcomeShell><p>Checking your GGC sign-in…</p></WelcomeShell>;
if(CLOUD&&!auth)return <AuthGate claimToken={claimToken} onAuth={a=>{writeAuth(a);setAuth(a)}}/>
if(CLOUD&&auth&&identityError)return <WelcomeShell><p role="alert">{identityError}</p><button className="secondary" onClick={()=>{history.replaceState({},'',location.pathname);location.reload()}}>CONTINUE WITHOUT THIS SIGNUP LINK</button><button className="secondary" onClick={async()=>{await supabase.auth.signOut();clearAuth();setAuth(null);setIdentityError('')}}>SIGN IN WITH ANOTHER EMAIL</button></WelcomeShell>;
if(CLOUD&&auth&&!profileReady)return <WelcomeShell><p>Loading your GGC profile…</p></WelcomeShell>;
if(CLOUD&&auth&&profileReady&&!currentMe){const claim=claimToken?state.players.find(p=>(p.unclaimed||p.placeholder||p.guest)&&p.claimToken===claimToken):null;return <WelcomeShell>{claim?<><div className="authcard"><div className="authbrand"><div className="wordmark">GOLF <em>GAIN</em><small>COMPS</small></div><h2>Claim {claim.name}</h2><p>This golfer has already been added to their Groups, League and team. Confirm your Handicap Index to take over the profile.</p></div><PlayerModal embedded defaultName={claim.name} add={addPlayer}/></div></>:<PlayerModal embedded add={addPlayer}/>}</WelcomeShell>}
if(tab==='score'){const c=state.comps.find(x=>x.id===activeComp);if(c)return <ScoreScreen c={c} state={state} setState={setState} me={currentMe} auth={auth} cloudStatus={cloud} setCloud={setCloud} back={()=>setTab('home')}/>}
const resumeComp=currentMe?state.comps.find(c=>effectiveCompStatus(c)==='live'&&state.cards.some(card=>card.compId===c.id&&card.playerId===currentMe.id&&!card.submitted)):null;const pendingInvites=currentMe?state.comps.filter(c=>effectiveCompStatus(c)==='live'&&hasPendingCompetitionInvite(c,currentMe.id)):[];const pendingGroupInvites=currentMe?pendingGroupInvitations(serverGroupInvites,state.societyInvites||[],currentMe.id):[];async function respondGroupInvite(inv,accept){if(inv._v2){try{const result=await runGroupAction('ggc_group_respond_invitation',{p_invitation_id:inv.id,p_accept:accept},setCloud);if(result.expired)alert('This invitation has expired. You remain in the Group.');location.reload()}catch(error){alert(groupActionMessage(error))}return}if(accept){const group=state.societies.find(q=>q.id===inv.societyId);if(!group?.code)return alert('This Group invite can no longer be used.');try{await runGroupAction('ggc_group_join_code',{p_code:group.code},setCloud)}catch(error){return alert(groupActionMessage(error))}}const next={...state,societyInvites:(state.societyInvites||[]).map(i=>i.id===inv.id?{...i,status:accept?'accepted':'declined',respondedAt:new Date().toISOString(),updatedAt:new Date().toISOString()}:i),societies:state.societies};setState(next);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token);location.reload()}
return <div className="app">{pullRefreshing&&<div className="pullRefreshIndicator" role="status" aria-label="Refreshing"><span aria-hidden="true"/></div>}<header><div className="brand"><div className="wordmark">GOLF <em>GAIN</em><small>COMPS</small></div><span>{APP_VERSION_LABEL} · {cloud}</span></div><div className="headerActions"><button className="icon notificationIcon" aria-label={`Updates${groupUpdates.unread?` · ${groupUpdates.unread} unread`:''}`} onClick={()=>setTab('updates')}><Bell/>{groupUpdates.unread>0&&<span className="navBadge">{groupUpdates.unread>99?'99+':groupUpdates.unread}</span>}</button><button className="icon profileIcon" aria-label="Me" onClick={()=>setTab('me')}><UserRound/></button></div></header><main>
<SyncConflictReview state={state} me={currentMe} store={scorecardRecordStore} onAcceptCloud={async review=>{
 const snapshot=toRecordSnapshot(latestStateRef.current,recordContext);
 const next=await scorecardRecordCoordinator.acceptReviewedCloudRecord(snapshot,review.marker.kind,review.marker.id,review.remote,{canCommit:()=>JSON.stringify(snapshot)===JSON.stringify(toRecordSnapshot(latestStateRef.current,recordContext))});
 const merged=mergeRecordSnapshotIntoAppState(latestStateRef.current,next,recordContext);
 merged.audit=[...(merged.audit||[]),{id:uid(),societyId:review.local.societyId,action:'REVIEW CONFLICT KEEP CLOUD COPY',editedById:currentMe.id,at:new Date().toISOString(),before:review.local,after:review.remote}];
 setState(merged);setCloud('Conflict reviewed — saving remaining changes');
}}/>
{tab==='home'&&<><section className="hero"><p>GOLF GAIN COMPS</p><h1>Golf competitions.<br/><em>Made simple.</em></h1></section><div className="homeHelpGrid"><button type="button" className="homeHelpCard" onClick={()=>setModal('howto')}><TileLabel icon={Info} title="HOW TO USE GGC" subtitle="Player & admin guides"/><ChevronRight/></button><button type="button" className="homeHelpCard" onClick={()=>setModal('formatguide')}><TileLabel icon={Flag} title="COMPETITION FORMATS" subtitle="Rules, scoring & basics"/><ChevronRight/></button></div>{pendingGroupInvites.length>0&&<><SectionTitle a="GROUP INVITATIONS" b={`${pendingGroupInvites.length} waiting`}/>{pendingGroupInvites.map(inv=>{const g=state.societies.find(x=>x.id===inv.societyId);return <div className="card inviteCard" key={inv.id}><b>{inv.fromName||'A golfer'} invited you to join {g?.name||inv.groupName||'a Group'}.</b><p className="muted">You are already in this Group. Decline to leave, or accept to confirm. After seven days the invitation closes and you stay in the Group.</p><div className="inviteActions"><button className="primary" onClick={()=>respondGroupInvite(inv,true)}>ACCEPT</button><button className="secondary" onClick={()=>respondGroupInvite(inv,false)}>DECLINE</button></div></div>})}</>}<div className="ggcHomeGroups"><SectionTitle a="MY GROUPS" b={`${visibleGroups.length} shown`}/>{orderedVisibleGroups.map(s=><div className="societyRow" key={s.id}><span><b>{s.name}</b><small>{s.code}</small></span><button type="button" className="leaderboardShareBtn secondary" aria-label={`Share ${s.name}`} title="Share group" onClick={()=>{setSocId(s.id);localStorage.setItem('ggc-society',s.id);setModal('share')}}><Share2 aria-hidden="true"/></button></div>)}</div>{pendingInvites.length>0&&<><SectionTitle a="INVITATIONS" b={`${pendingInvites.length} waiting`}/>{pendingInvites.map(c=><div className="card inviteCard" key={c.id}><b>{c.name}</b><span>{state.societies.find(q=>q.id===c.societyId)?.name||'GGC group'}</span><button className="primary" onClick={()=>{setSocId(c.societyId);localStorage.setItem('ggc-society',c.societyId);enter(c)}}>ACCEPT & ENTER <ChevronRight/></button><button className="secondary" onClick={()=>declineInvite(c)}>DECLINE</button></div>)}</>}{resumeComp&&<div className="resume card"><b>ROUND IN PROGRESS</b><span>{resumeComp.name} · live group card.</span><button className="primary" onClick={()=>{setActiveComp(resumeComp.id);localStorage.setItem('ggc-active-comp',resumeComp.id);setTab('score')}}>CONTINUE ROUND <ChevronRight/></button></div>}{!currentMe?<div className="callout" onClick={()=>setModal('player')}><UserRound/><div><b>Set up your player</b><span>Add your name + Handicap Index once.</span></div><ChevronRight/></div>:<div className="me"><span>PLAYING AS</span><b>{currentMe.name} · HI {formatHI(currentMe.hi)}</b></div>}<SectionTitle a="LIVE COMPETITIONS" b="all shown groups"/>{dashboardLive.length?dashboardLive.flatMap(competitionRoundCards).filter(c=>effectiveCompStatus(c)==='live').map(c=>renderCompetitionCard(c,state.societies.find(s=>s.id===c.societyId))):<Empty text="No live competitions in your shown groups."/>}</>}
{tab==='comps'&&<><Title t="Competitions"/>{import.meta.env.VITE_GGC_CROSS_COURSE==='true'&&supabase&&currentMe&&<button onClick={()=>setModal('cross-course')}>Cross-course fixtures</button>}{currentMe&&<div className="compCreateActions builderEntryActions">{canManageAny&&<button className="primary" onClick={()=>openMembershipCreation('standalone',()=>setModal('comp'))}><Plus/> CREATE COMPETITION / MATCH</button>}<button className="primary" onClick={()=>openMembershipCreation('standalone',()=>{setCreatingBuilderGroup(false);setModal('competitionbuilder')})}><Flag/> COMPETITION BUILDER</button>{canManageAny&&<button className="primary" onClick={()=>setModal('advancedcreate')}><Settings/> CUSTOM (ADVANCED)</button>}</div>}{orderedVisibleGroups.map(s=>{const cs=comps.filter(c=>c.societyId===s.id&&!c.matchplaySeriesId).flatMap(competitionRoundCards);const series=matchplaySeries(state).filter(record=>record.societyId===s.id);const byDate=(a,b)=>(Date.parse(a.starts)||Infinity)-(Date.parse(b.starts)||Infinity)||String(a.name||'').localeCompare(String(b.name||''));const active=cs.filter(c=>effectiveCompStatus(c)!=='completed'&&effectiveCompStatus(c)!=='cancelled').sort(byDate);const done=cs.filter(c=>effectiveCompStatus(c)==='completed'||effectiveCompStatus(c)==='cancelled').sort(byDate);return <details className="groupCompTwirl" key={s.id} open={s.id===society?.id}><summary><TileLabel className="groupCompName" icon={Users} title={s.name.toUpperCase()}/><span className="groupCompCount">{active.length}</span><strong>›</strong></summary><MatchplayFixtures renderCompetitionCard={renderMatchplayCard} records={series} state={state} setState={setState} me={currentMe} isAdmin={adminGroupIds.has(s.id)} onScorecard={(competition,existing)=>{if(existing)enter(competition);else{setEditComp(competition);setModal('matchplaycomp')}}}/>{active.length?active.map(c=>renderCompetitionCard(c,s)):!series.length&&<Empty text="No live or upcoming competitions in this group."/>}{done.length>0&&<details className="completedTwirl"><summary>COMPLETED COMPETITIONS <span>{done.length}</span></summary>{done.map(c=>renderCompetitionCard(c,s))}</details>}</details>})}</>}
{tab==='leaguecreate'&&society&&adminGroupIds.has(society.id)&&<><Title t="Create League"/><p className="muted">Set up the League and its competitions here. Advanced customisation stays in Settings.</p><Leagues checkCreation={async feature=>{if(CLOUD)await requireMembershipCreation(supabase,auth?.user?.id,feature)}} state={state} setState={setState} me={currentMe} societyId={society.id} storageAuth={CLOUD&&auth?.access_token?{url:SUPA_URL,key:SUPA_KEY,token:auth.access_token}:null} onPersist={next=>setState(next)} onBuilderLeagueCreated={async (next,sid,ids)=>{
 try{if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token);await sendBuilderGroupInvites(sid,ids)}
 catch{alert('Group invites were held because the League cloud save failed. Send them from Groups once the League is saved.')}
 }} onCreateCompetition={league=>{setEditComp({__newLeague:true,...leagueCompetitionPreset(league),batchBaseName:league.batchBaseName||'',batchDates:league.batchDates||[]});setModal('leaguecomp')}} onEditCompetition={c=>{setEditComp(c);setModal('editcomp')}} onManageMatchplay={item=>{setEditMatchplay(item);setModal('editmatchplay')}}/></>}
{tab==='groups'&&<><GroupsPage state={state} setState={setState} me={currentMe} setSocId={setSocId} setTab={setTab} setModal={setModal} setEditComp={setEditComp} auth={auth} setCloud={setCloud} hiddenGroups={hiddenGroups} onAuthoritativeGroup={acceptAuthoritativeGroup} chatUnreadByGroup={chatUnread.byGroup}/></>}
{tab==='updates'&&<GroupUpdates
 groups={myGroups}
 adminGroups={updateAdminGroups}
 updates={groupUpdates}
 notificationSettings={<PushNotificationSettings client={supabase}/>}
 onRoundStartAudienceChange={setRoundStartNotificationAudience}
/>}
{tab==='results'&&<><Title t="Results"/><p className="muted">Daily and weekly results, overall standings, matchplay and handicaps.</p>{orderedVisibleGroups.map(s=>{
 const groupLeagues=standardLeagues(state).filter(l=>l.societyId===s.id&&!(state.deletedLeagueIds||[]).includes(l.id)&&((l.teams||[]).length||(state.comps||[]).some(c=>c.leagueId===l.id)));
 const series=matchplaySeries(state).filter(item=>item.societyId===s.id);
 const teamEvents=teamEventRecords(state).filter(item=>item.societyId===s.id);
 const clubSeries=state.leagues.filter(item=>isInterClubSeries(item)&&item.societyId===s.id);
 const standaloneResults=standaloneResultCompetitions(state,s.id);
 const standaloneSeries=series.filter(record=>!record.sourceLeagueId||!groupLeagues.some(league=>league.id===record.sourceLeagueId));
 if(!groupLeagues.length&&!series.length&&!teamEvents.length&&!clubSeries.length&&!standaloneResults.length)return null;
 return <section key={s.id}><SectionTitle a={s.name.toUpperCase()} b={`${groupLeagues.length} league${groupLeagues.length===1?'':'s'} · ${series.length} matchplay · ${teamEvents.length} team event${teamEvents.length===1?'':'s'}`}/>
  {standaloneResults.map(c=><details className="wlSeasonTwirl ggcCompetitionDisplay" key={c.id}><summary><TileLabel icon={Trophy} title={c.name} subtitle={effectiveCompStatus(c).toUpperCase()}/><strong aria-hidden="true">›</strong></summary><div className="standaloneResultBody"><EclecticRoundResults competition={c} state={state}/><Leaderboard c={c} state={state} me={currentMe} auth={auth} setState={setState} setCloud={setCloud} expanded={false} showPrizes={false}/>{paidEclectic(c)&&<EclecticPots c={c} state={state}/>}</div></details>)}
  {clubSeries.map(record=><InterClubResults key={record.id} record={record} state={state} setState={setState} me={currentMe} isAdmin={adminGroupIds.has(s.id)} onManage={event=>{setEditMatchplay(event);setModal('manageteamevent')}} onPlayoff={(fixtureId,winnerId)=>{try{setState(previous=>decideInterClubPlayoff(previous,record.id,fixtureId,winnerId,currentMe.id))}catch(error){alert(error.message)}}}/>)}
  {teamEvents.map((record,i)=><details className="wlSeasonTwirl matchplayTwirl" key={record.id} open={i===0}><summary><TileLabel icon={Trophy} title={record.name} subtitle="Team-event scoreboard"/><strong>›</strong></summary>{adminGroupIds.has(s.id)&&<button className="secondary" onClick={()=>{setEditMatchplay(record);setModal('manageteamevent')}}>MANAGE TEAM EVENT</button>}<TeamEventResults record={record} state={state} onOpenCompetition={competition=>{if(competition){setEditComp(competition);setModal('leaderboard')}}}/></details>)}
  {standaloneSeries.map((record,i)=><details className="wlSeasonTwirl matchplayTwirl" key={record.id} open={i===0}><summary><TileLabel icon={Flag} title={record.name} subtitle="Matchplay results"/><strong>›</strong></summary><MatchplayResults record={record} state={state} me={currentMe} setState={setState}/></details>)}
  {groupLeagues.map((l,i)=><details className="wlSeasonTwirl" key={l.id} defaultOpen={(() => {try {const saved=sessionStorage.getItem(`ggc-results-league-${l.id}`);return saved===null?i===0:saved==='true'}catch{return i===0}})()} onToggle={e=>{try{sessionStorage.setItem(`ggc-results-league-${l.id}`,String(e.currentTarget.open))}catch{}}}><summary><TileLabel icon={Trophy} title={l.name} subtitle="League results"/><strong>›</strong></summary><HistoricalLeagueResults league={l} state={state} isAdmin={adminGroupIds.has(s.id)} playoffs={series.filter(record=>record.sourceLeagueId===l.id)} me={currentMe} setState={setState}/></details>)}
 </section>})}</>}
{tab==='me'&&<><Title t="My Golf"/>{currentMe?<><MembershipPanel key={auth?.user?.id||"guest"} client={supabase} userId={auth?.user?.id}/><MyMoney state={state} playerId={currentMe.id}/>{supabase&&auth?.user?.id&&<MembershipSupport key={auth.user.id} client={supabase} userId={auth.user.id}/>}<Contacts state={state} setState={setState} me={currentMe} auth={auth} setCloud={setCloud}/><details className="myMoney ggcProfileTile"><summary><span><UserRound/><b>PROFILE &amp; ACCOUNT</b></span><strong aria-hidden="true">›</strong></summary><div className="card ggcProfileBody"><h3>{currentMe.name}</h3><div className="big">HI {formatHI(currentMe.hi)}</div><DisplayNameEditor me={currentMe} setState={setState} token={auth?.access_token}/><HandicapEditor me={currentMe} state={state} setState={setState} token={auth?.access_token}/><small>Signed in securely. Your email is used for account access only and is never shown to other golfers.</small><EmailAddressSettings client={supabase} currentEmail={auth?.user?.email||''} createVerificationClient={createIdentityVerificationClient} beforeMerge={()=>saveCloud(latestStateRef.current,setCloud,auth?.access_token)}/><IdentityMergeReviews client={supabase}/><ChangePasswordSettings/><PasskeySetup me={currentMe} setState={setState} token={auth?.access_token}/><PublicIdentityPreference client={supabase} playerId={currentMe.id}/><ShareGGC/><TestAccountReset me={currentMe} setState={setState}/><button className="secondary" onClick={async()=>{try{await supabase?.auth.signOut()}catch{}clearAuth();setAuth(null);setMe('');localStorage.removeItem('ggc-me')}}><LogOut/> SIGN OUT</button></div></details></>:<button className="primary" onClick={()=>setModal('player')}>SET UP MY PLAYER</button>}</>}
{tab==='admin'&&<SettingsHub openMembershipCreation={openMembershipCreation} state={state} setState={setState} me={currentMe} society={society} setSocId={setSocId} setTab={setTab} hiddenGroups={hiddenGroups} toggleGroupVisibility={toggleGroupVisibility} setEditComp={setEditComp} setEditMatchplay={setEditMatchplay} setModal={setModal} auth={auth} setCloud={setCloud}/>}</main><nav>{[['home','⌂','Home'],['comps','⚑','Competitions'],['groups','♟','Groups & Chat'],['results','🏆︎','Results'],['admin','⚙︎','Settings']].map(x=><button className={tab===x[0]?'on':''} onClick={()=>{setTab(x[0]);window.scrollTo({top:0,left:0,behavior:'auto'})}} key={x[0]}><i>{x[0]==='home'?<Home/>:x[0]==='comps'?<Flag/>:x[0]==='groups'?<MessageCircle/>:x[0]==='results'?<Trophy/>:<Settings/>}{x[0]==='home'&&groupUpdates.unread>0&&<span className="navBadge">{groupUpdates.unread>99?'99+':groupUpdates.unread}</span>}{x[0]==='groups'&&chatUnread.total>0&&<span className="navBadge ggcChatUnreadNav">{chatUnread.total>99?'99+':chatUnread.total}</span>}</i>{x[2]}</button>)}</nav>
{modal==='leaguecreated'&&leagueCreatedId&&<Modal close={()=>{setModal(null);setLeagueCreatedId(null);setTab('comps')}} title="League created"><div className="card"><CheckCircle2/><h3>LEAGUE CREATED</h3><p>Your League and weekly competitions are ready to use.</p><p className="muted">For further options and advanced customisation go to <b>Settings → Leagues</b>.</p></div><button className="primary" onClick={()=>{setModal(null);setLeagueCreatedId(null);setTab('comps')}}>DONE — VIEW COMPETITIONS</button><button className="secondary" onClick={()=>{const l=(state.leagues||[]).find(x=>x.id===leagueCreatedId);if(l){setSocId(l.societyId);localStorage.setItem('ggc-society',l.societyId);sessionStorage.setItem(`ggc-settings-section-${l.societyId}`,'leagues');sessionStorage.setItem(`ggc-league-setup-${l.societyId}`,JSON.stringify({selected:l.id,creating:false,editingLeague:true,name:'',target:l.targetCompetitions||10,weekDates:[]}))}setModal(null);setLeagueCreatedId(null);setTab('admin')}}>CUSTOMISE LEAGUE</button></Modal>}
{modal==='shareleaderboard'&&editComp&&<Modal className="shareModal" close={()=>{setModal(null);setEditComp(null)}} title="SHARE LEADERBOARD"><PublicShareControls key={'share-'+editComp.id} c={state.comps.find(c=>c.id===editComp.id)||editComp} state={state} client={supabase} isAdmin={adminGroupIds.has(editComp.societyId)} publicEnabled={state.societies.find(s=>s.id===editComp.societyId)?.publicLeaderboardsEnabled!==false} onClose={()=>{setModal(null);setEditComp(null)}}/></Modal>}
{modal==='cross-course'&&supabase&&currentMe&&<Modal title="Cross-course fixtures" close={()=>setModal(null)}><CrossCourseFixtures client={supabase} state={state} groups={myGroups.filter(group=>adminGroupIds.has(group.id))}/></Modal>}
{modal==='advancedcreate'&&canManageAny&&<Modal title="Custom (advanced)" close={()=>setModal(null)}><p className="muted">Open the existing detailed setup tools. Nothing in these workflows has been removed or redesigned.</p><div className="advancedCreateChoices"><button className="primary" onClick={()=>openMembershipCreation('standalone',()=>setModal('comp'))}><Plus/> CUSTOM COMPETITION / MATCH</button><button className="secondary" onClick={()=>openMembershipCreation('league',()=>setModal('newleague'))}><Plus/> CREATE LEAGUE</button><button className="secondary" onClick={()=>openMembershipCreation('knockout',()=>setModal('newmatchplay'))}><Plus/> CREATE MATCHPLAY LEAGUE OR KNOCKOUT</button></div></Modal>}
{modal==='competitionbuilder'&&currentMe&&<Modal className="competitionBuilderModal" title="" close={()=>setModal(null)}><CompetitionBuilder state={state} groups={myGroups.filter(group=>adminGroupIds.has(group.id))} memberGroups={myGroups} canInvite={!!auth?.access_token&&!!supabase} groupId={builderGroupId} onGroupChange={setBuilderGroupId} onCreateGroup={()=>openMembershipCreation('group',()=>setCreatingBuilderGroup(true))} personalFavourites={state.settings?.competitionBuilderFavourites||[]} onToggleFavourite={toggleBuilderFavourite} onUseTemplate={useBuilderTemplate} onClose={()=>setModal(null)} courseManager={<CourseLibrary state={state} userId={auth?.user?.id} onSave={async (next,scope)=>{setState(next);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token,scope)}}/>}/></Modal>}
{modal==='competitionbuilder'&&creatingBuilderGroup&&<SocietyModal createOnly state={state} setState={setState} me={currentMe} setSocId={setBuilderGroupId} auth={auth} setCloud={setCloud} onAuthoritativeGroup={acceptAuthoritativeGroup} close={()=>setCreatingBuilderGroup(false)}/>}
{modal==='manageteamevent'&&editMatchplay&&adminGroupIds.has(editMatchplay.societyId)&&
 <Modal title="Manage Team Event" close={()=>{setModal(null);setEditMatchplay(null)}}>
  <TeamEventManager key={editMatchplay.id} record={state.leagues.find(item=>item.id===editMatchplay.id)||editMatchplay}
   state={state} onSave={change=>saveTeamEventChanges(editMatchplay.id,change)}/>
 </Modal>}
{modal==='editmatchplay'&&editMatchplay&&adminGroupIds.has(editMatchplay.societyId)&&<Modal className="matchplayModal" title="Manage Matchplay" close={()=>{setModal(null);setEditMatchplay(null)}}><EventRoundSchedule record={state.leagues.find(item=>item.id===editMatchplay.id)||editMatchplay} state={state} setState={setState} me={currentMe}/><MatchplayEdit record={state.leagues.find(item=>item.id===editMatchplay.id)||editMatchplay} state={state} onSave={(updated,options={})=>{setState(previous=>{const generated=(previous.comps||[]).filter(comp=>comp.matchplaySeriesId===updated.id),resetIds=new Set(options.resetFixtures?generated.map(comp=>comp.id):[]),removedCards=(previous.cards||[]).filter(card=>resetIds.has(card.compId));return {...previous,leagues:(previous.leagues||[]).map(item=>item.id===updated.id?updated:item),comps:(previous.comps||[]).filter(comp=>!resetIds.has(comp.id)),cards:(previous.cards||[]).filter(card=>!resetIds.has(card.compId)),deletedCompIds:[...new Set([...(previous.deletedCompIds||[]),...resetIds])],deletedCardIds:[...new Set([...(previous.deletedCardIds||[]),...removedCards.map(card=>card.id)])],audit:[...(previous.audit||[]),{id:uid(),societyId:updated.societyId,action:options.resetFixtures?'REBUILD MATCHPLAY STRUCTURE':'EDIT MATCHPLAY SETTINGS',editedById:currentMe?.id,editedByName:currentMe?.name||'Unknown',at:new Date().toISOString(),after:{seriesId:updated.id,structure:updated.structure,handicapSettings:updated.handicapSettings,qualificationSize:updated.matchplay?.qualificationSize,deletedCompetitionIds:[...resetIds],deletedCardIds:removedCards.map(card=>card.id)}}]}});setModal(null);setEditMatchplay(null)} } onDelete={()=>{const current=state.leagues.find(item=>item.id===editMatchplay.id)||editMatchplay;const linked=(state.comps||[]).filter(comp=>comp.matchplaySeriesId===current.id);if(!confirm(`Delete “${current.name}” and all ${linked.length} generated match${linked.length===1?'':'es'}, scorecards and results? This cannot be undone.`))return;setState(previous=>{const generated=(previous.comps||[]).filter(comp=>comp.matchplaySeriesId===current.id),compIds=new Set(generated.map(comp=>comp.id)),removedCards=(previous.cards||[]).filter(card=>compIds.has(card.compId));return {...previous,leagues:(previous.leagues||[]).filter(item=>item.id!==current.id),comps:(previous.comps||[]).filter(comp=>!compIds.has(comp.id)),cards:(previous.cards||[]).filter(card=>!compIds.has(card.compId)),deletedLeagueIds:[...new Set([...(previous.deletedLeagueIds||[]),current.id])],deletedCompIds:[...new Set([...(previous.deletedCompIds||[]),...compIds])],deletedCardIds:[...new Set([...(previous.deletedCardIds||[]),...removedCards.map(card=>card.id)])],audit:[...(previous.audit||[]),{id:uid(),societyId:current.societyId,action:'DELETE MATCHPLAY',editedById:currentMe?.id,editedByName:currentMe?.name||'Unknown',at:new Date().toISOString(),before:{seriesId:current.id,name:current.name,competitionIds:[...compIds],cardIds:removedCards.map(card=>card.id)}}]}});setModal(null);setEditMatchplay(null)}}/></Modal>}{modal==='newmatchplay'&&canManageAny&&<Modal className="matchplayModal" title="Create Matchplay League or Knockout" close={()=>{setModal(null);setEditComp(null)}}><MatchplayCreate state={state} me={currentMe} initialSocietyId={society?.id} preset={editComp?.builderTemplate?editComp:null} onCreate={async record=>{if(CLOUD){try{await requireMembershipCreation(supabase,auth?.user?.id,'knockout')}catch(error){return alert(error.message)}}const inviteIds=editComp?.builderSetup?.inviteIds;const apply=previous=>({...previous,leagues:[...(previous.leagues||[]),record],audit:[...(previous.audit||[]),{id:uid(),societyId:record.societyId,action:'CREATE MATCHPLAY',editedById:currentMe?.id,editedByName:currentMe?.name||'Unknown',at:new Date().toISOString(),after:{seriesId:record.id,structure:record.structure,sourceLeagueId:record.sourceLeagueId}}]});const next=apply(latestStateRef.current);setState(next);setEditComp(null);setModal(null);setTab('comps');if(inviteIds?.length)void (async()=>{
 try{if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token);await sendBuilderGroupInvites(record.societyId,inviteIds)}
 catch{alert('Group invites were held because the Matchplay cloud save failed. Send them from Groups once the event is saved.')}
 })()}}/></Modal>}
{modal==='newleague'&&canManageAny&&<NewLeagueStart state={state} me={currentMe} setSocId={setSocId} close={()=>setModal(null)} onChoose={sid=>{setSocId(sid);localStorage.setItem('ggc-society',sid);sessionStorage.setItem(`ggc-league-setup-${sid}`,JSON.stringify({creating:true,editingLeague:false,name:'',target:10,weekDates:[]}));setModal(null);setTab('leaguecreate')}}/>} {modal==='leaguecomp'&&editComp&&<CompModal onAuthoritativeGroup={acceptAuthoritativeGroup} state={state} setState={setState} society={society} me={currentMe} auth={auth} setCloud={setCloud} preset={editComp} onSaved={r=>{if(r?.batchMode&&r?.leagueId){setLeagueCreatedId(r.leagueId);setModal('leaguecreated');setTab('comps')}}} close={()=>{setModal(null);setEditComp(null)}}/>} {modal==='leaderboard'&&editComp&&<Modal close={()=>{setModal(null);setEditComp(null);setSelectedRound(null)}} title={selectedRound?`${editComp.name} · ${selectedRound.name}`:`${editComp.name} leaderboard`}>{selectedRound?<EclecticDayLeaderboard competition={state.comps.find(c=>c.id===editComp.id)||editComp} dayId={selectedRound.id} state={state} onOverall={()=>setSelectedRound(null)}/>:<Leaderboard c={state.comps.find(c=>c.id===editComp.id)||editComp} state={state} setState={setState} auth={auth} me={currentMe} setCloud={setCloud}/>}</Modal>} {modal==='editcomp'&&editComp&&adminGroupIds.has(editComp.societyId)&&<CompModal onAuthoritativeGroup={acceptAuthoritativeGroup} state={state} setState={setState} society={society} me={currentMe} auth={auth} setCloud={setCloud} existing={editComp} initialRoundId={selectedRound?.id} close={()=>{setModal(null);setEditComp(null);setSelectedRound(null)}}/>} {modal==='buildercomp'&&editComp&&<CompModal onAuthoritativeGroup={acceptAuthoritativeGroup} state={state} setState={setState} society={society} me={currentMe} auth={auth} setCloud={setCloud} preset={editComp} onCloudSaved={()=>sendBuilderGroupInvites(editComp.societyId,editComp.builderGroupInviteIds)} close={()=>{setModal(null);setEditComp(null)}}/>} {modal==='player'&&<PlayerModal close={()=>setModal(null)} add={addPlayer}/>} {modal==='matchplaycomp'&&editComp&&<CompModal onAuthoritativeGroup={acceptAuthoritativeGroup} state={state} setState={setState} society={society} me={currentMe} auth={auth} setCloud={setCloud} preset={editComp} close={()=>{setModal(null);setEditComp(null)}}/>} {modal==='comp'&&canManageAny&&<CompModal onAuthoritativeGroup={acceptAuthoritativeGroup} state={state} setState={setState} society={society} me={currentMe} auth={auth} setCloud={setCloud} close={()=>setModal(null)}/>} {modal==='switchsoc'&&<SocietySwitchModal state={state} me={currentMe} society={society} setSocId={setSocId} close={()=>setModal(null)}/>} {modal==='society'&&<SocietyModal state={state} setState={setState} me={currentMe} setSocId={setSocId} auth={auth} setCloud={setCloud} onAuthoritativeGroup={acceptAuthoritativeGroup} close={()=>setModal(null)}/>} {modal==='share'&&<ShareModal society={society} close={()=>setModal(null)}/>}
{updateReady&&<div className="updateBanner" role="status"><div><b>GGC HAS BEEN UPDATED</b><span>A new version is ready. Your partially completed card will be kept. Update when you’re ready.</span></div>{updateNotice&&<span role="alert">{updateNotice}</span>}<button onClick={applyUpdate}>UPDATE NOW</button><button className="updateLater" aria-label="Dismiss update" onClick={()=>setUpdateReady(false)}>LATER</button></div>}{modal==='howto'&&<Modal className="howtoModal" close={()=>setModal(null)} title="How to use GGC"><HowToSlideshow onClose={()=>setModal(null)}/></Modal>}{modal==='formatguide'&&<Modal className="formatGuideModal" close={()=>setModal(null)} title="Competition formats"><CompetitionGuide formats={formats} rules={FORMAT_RULES}/></Modal>}</div>
}

function NewLeagueStart({state,me,setSocId,close,onChoose}){const mine=(state.societies||[]).filter(s=>(s.members||[]).includes(me?.id)||s.ownerId===me?.id||(s.admins||[]).includes(me?.id));return <Modal close={close} title="Create League"><p className="muted">Choose the Group this League belongs to. League setup and detailed editing live in Settings.</p>{mine.map(s=><button className="societyChoice" key={s.id} onClick={()=>onChoose(s.id)}><span><b>{s.name}</b><small>{validGroupMemberIds(s,state).length} members</small></span><ChevronRight/></button>)}</Modal>}
function resultsEmbargoActive(c,now=Date.now()){return publicVisibility(c,now).provisional}
function provisionalResultsVisible(c,now=Date.now()){return publicVisibility(c,now).visibleThrough>0}
function embargoVisibleThrough(c,now=Date.now()){return publicVisibility(c,now).visibleThrough}
function maskEmbargoedCards(c,state,now=Date.now()){if(!resultsEmbargoActive(c,now))return state;const v=leaderboardHoleVisibility(c,now);return {...state,cards:(state.cards||[]).map(card=>card.compId===c.id?maskLeaderboardCard(card,v.visibleThrough,v.hiddenHoles):card)}}
function HistoricalLeagueResults({league,state,isAdmin=false,playoffs=[],me,setState}){
 const [sharingComp,setSharingComp]=useState(null);
 if(isHistoricalSwindle(league))return <><HistoricalSwindleResults league={league} state={state} onShare={(record,scope)=>setSharingComp({record,scope})}/>{sharingComp&&<Modal className="shareModal" title="SHARE ARCHIVED RESULTS" close={()=>setSharingComp(null)}><PublicShareControls c={sharingComp.record} state={state} client={supabase} publicEnabled={(state.societies||[]).find(s=>s.id===league.societyId)?.publicLeaderboardsEnabled!==false} isAdmin={isAdmin} scope={sharingComp.scope} onClose={()=>setSharingComp(null)}/></Modal>}</>;
 if(isSwindle(league))return <SwindleResults league={league} state={state}/>;
 if(league.seasonRules)return <SeasonResults league={league} state={state}/>;
 const publicEnabled=(state.societies||[]).find(s=>s.id===league.societyId)?.publicLeaderboardsEnabled!==false;
 let wl=null;try{wl=leagueDisplayTable(league,state)}catch(e){console.error('League results failed',e)}
 if(!wl)return <div className="card"><h3>{league?.name||'League'} RESULTS</h3><p className="muted">League standings could not be calculated.</p></div>;
 const h=v=>{const n=Number(v)||0;return n<0?`+${Math.abs(n).toFixed(1)}`:n.toFixed(1)};
 const handicapWeek=currentLeagueHandicapWeek(wl.comps);
 const teamById=id=>{const own=(league.teams||[]).find(t=>t.id===id)||{};if(own.badgeImage)return own;const name=String(own.name||'').trim().toLowerCase();const match=(state.leagues||[]).flatMap(l=>l.teams||[]).find(t=>t.badgeImage&&String(t.name||'').trim().toLowerCase()===name);return match?{...own,badgeImage:match.badgeImage}:own};
 const badgeForTeam=teamId=>{const t=teamById(teamId);return {badgeImage:t.badgeImage,name:t.name||'Team',memberLine:(t.memberIds||t.ids||[]).map(id=>state.players.find(p=>p.id===id)?.name).filter(Boolean).join(' & ')}};
 return <div className="historicalLeagueResults ggcCompetitionDisplay">
  <details className="card wlWeeklyCard wlSection" defaultOpen><summary className="wlSectionSummary"><TileLabel icon={Trophy} title="WEEKLY RESULTS"/></summary><div className="ggcResultSectionBody"><p className="muted">Tap a week to open the full result.</p>
   {wl.weekly?.length?<div className="wlWeeks">{wl.weekly.map(w=>{const winner=w.rows?.[0];const through=Math.max(1,Math.min(17,Number(w.comp.resultsEmbargo?.visibleThroughHole)||15));const live=effectiveCompStatus(w.comp)==='live';return <details className="wlWeekResult" key={w.comp.id} defaultOpen={live}><summary><span className="wlWeekNo">W{w.weekNumber}</span><span><b>Week {w.weekNumber}</b><small>{w.resultsHidden?`Provisional results available ${new Date(w.comp.resultsEmbargo.provisionalAt).toLocaleString()}`:winner?`${w.provisional?'PROVISIONAL · '+visibilityDescription(w.comp):'Winner'} · ${winner.teamName} · ${winner.points} pts`:'No completed team cards yet'}</small></span><button type="button" className="leaderboardShareBtn secondary" aria-label={`Share ${league.name} Week ${w.weekNumber} leaderboard`} title="Share leaderboard" onClick={e=>{e.preventDefault();e.stopPropagation();setSharingComp(w.comp)}}><Share2 aria-hidden="true"/></button><strong>›</strong></summary><div className="wlWeekRows">{w.rows.length?w.rows.map(r=><div className={r.position===1?'winner':''} key={r.teamId}><span className="wlWeekPos">{r.position}</span><LeaderboardBadge {...badgeForTeam(r.teamId)} small/><span className="wlWeekTeam"><b>{r.teamName}</b>{r.cut?<small>{w.provisional?'Provisional WL cut':'WL cut'} {r.cut.toFixed(1)}</small>:null}</span><strong>{r.points===0&&w.comp.historical?'DNP':r.points+' pts'}</strong></div>):<p className="muted">No completed team cards yet.</p>}</div><LeaderboardPayoutSummary c={w.comp} state={state}/></details>})}</div>:<p className="muted">Weekly results will appear here as cards are entered.</p>}
  </div></details>
  <details className="card wlOomCard wlSection"><summary className="wlSectionSummary"><TileLabel icon={Trophy} title="LEAGUE TABLE"/></summary><div className="ggcResultSectionBody"><div className="wlCardTitle"><div className="wlTitleRow"><h3>{league.name} LEAGUE TABLE</h3><button type="button" className="leaderboardShareBtn secondary" aria-label={`Share ${league.name} overall leaderboard`} title="Share overall leaderboard" onClick={()=>setSharingComp({overall:true,league})}><Share2 aria-hidden="true"/></button></div></div><small>Best {wl.bestCount||0} counting scores · {leagueHandicapSettings(league).allowance}% handicap · League handicap adjustments</small>{wl.weekly.some(w=>w.provisional)&&<p className="muted">Provisional scores through hole 15 are eligible for the best counting scores. Lower scores are dropped automatically. Totals and positions recalculate when all 18 holes are released.</p>}
   {wl.table?.length?<div className="wlMobileTable">{wl.table.map(r=><details className={`wlMobileRow wlPos${r.position}`} key={r.id}><summary><strong className="wlPosition">{r.position}</strong><LeaderboardBadge {...badgeForTeam(r.id)}/><span className="wlTeamCopy"><b>{r.name}</b><small>{(r.memberIds||[]).map(id=>state.players.find(p=>p.id===id)?.name||'?').join(' & ')}</small><small>Played {r.played} · {r.provisionalCut?'Provisional WL cut':'WL cut'} {r.finalCut?'-'+r.finalCut.toFixed(1):'—'}</small></span><em>{r.total}<small>PTS</small></em></summary><div className="wlCounting">Counting scores: <b>{[...r.counting].sort((a,b)=>new Date(a.date||0)-new Date(b.date||0)).map(w=>`W${w.weekNumber}: ${w.points}${w.provisional?' (P)':''}`).join(' · ')||'—'}</b></div></details>)}</div>:<p className="muted">The table will populate as League scorecards are submitted.</p>}
  </div></details>
  {playoffs.map(record=><details className="card wlMatchplayCard wlSection" key={record.id}><summary className="wlSectionSummary"><TileLabel icon={Flag} title={record.name.toUpperCase()}/></summary><div className="ggcResultSectionBody"><MatchplayResults record={record} state={state} me={me} setState={setState}/></div></details>)}
  <details className="card wlHandicapCard wlSection"><summary className="wlSectionSummary"><TileLabel icon={SlidersHorizontal} title="HANDICAPS"/></summary><div className="ggcResultSectionBody"><div className="wlCardTitle"><h3>{league.name} HANDICAPS</h3></div><p className="muted">Shown as <b>EG Handicap / Green Playing Handicap</b>. The Green figure includes the 90% allowance and the Winter League cut carried into that week. Tap a player for history.</p>
   {wl.table.map(t=><div className="wlHcpTeam" key={'hcp-'+t.id}><div className="wlHcpTeamTitle"><LeaderboardBadge {...badgeForTeam(t.id)}/><b>{t.name}</b></div>{(t.memberIds||[]).map(id=>{const p=state.players.find(x=>x.id===id);if(!p)return null;const current=leagueHandicapSummary(t,handicapWeek?.id,id);return <details className="wlHcpPlayer" key={id}><summary><span>{p.name}<small>{current?`Week ${current.week.weekNumber} · `:''}Tap for history</small></span><strong><small>EG / GREEN PH</small>{current?`${h(current.handicapIndex)} / ${h(current.playingHandicap)}`:'— / —'}</strong></summary><div className="wlHcpHistory">{t.weeks.map(w=>{const values=w.playerHandicaps?.[id];if(!values)return null;return <div key={w.compId}><span>Week {w.weekNumber}{w.provisional?' · provisional':''}</span><b>{h(values.handicapIndex)} / {h(values.playingHandicap)} {values.adjustment?<em>({values.adjustment>0?'+':''}{values.adjustment.toFixed(1)} WL)</em>:''}</b></div>})}</div></details>})}</div>)}
  </div></details>
 {sharingComp?.overall&&<Modal className="shareModal" title="SHARE LEADERBOARD" close={()=>setSharingComp(null)}><PublicShareControls c={sharingComp.league} state={state} client={supabase} publicEnabled={publicEnabled} isAdmin={isAdmin} scope="league" onClose={()=>setSharingComp(null)}/></Modal>}{sharingComp&&!sharingComp.overall&&<Modal className="shareModal" title="SHARE LEADERBOARD" close={()=>setSharingComp(null)}><PublicShareControls c={sharingComp} state={state} client={supabase} publicEnabled={publicEnabled} isAdmin={isAdmin} onClose={()=>setSharingComp(null)}/></Modal>}
 </div>
}
function ShareGGC(){
 const appUrl='https://golfgainzcomps.co.uk/';
 const [installPrompt,setInstallPrompt]=useState(null);const [installed,setInstalled]=useState(()=>window.matchMedia?.('(display-mode: standalone)').matches||window.navigator.standalone===true);
 useEffect(()=>{const before=e=>{e.preventDefault();setInstallPrompt(e)};const done=()=>{setInstalled(true);setInstallPrompt(null)};window.addEventListener('beforeinstallprompt',before);window.addEventListener('appinstalled',done);return()=>{window.removeEventListener('beforeinstallprompt',before);window.removeEventListener('appinstalled',done)}},[]);
 async function share(){const data={title:'Golf Gain Comps',text:'Golf competitions. Made simple. Join me on Golf Gain Comps:',url:appUrl};try{if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(appUrl);alert('GGC link copied.')}}catch(e){if(e?.name!=='AbortError')copy()}}
 async function copy(){try{await navigator.clipboard.writeText(appUrl);alert('GGC link copied.')}catch{prompt('Copy the GGC link:',appUrl)}}
 async function install(){if(installPrompt){await installPrompt.prompt();const r=await installPrompt.userChoice;if(r?.outcome==='accepted')setInstallPrompt(null);return}const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);alert(ios?'On iPhone: tap the Share button in Safari, then choose Add to Home Screen.':'Open your browser menu and choose Install app or Add to Home screen.')}
 return <div className="shareggc userSharePanel"><p className="shareTargetName">GGC APP</p><p className="shareIntro">Share Golf Gain Comps with anyone, or add GGC to your phone so it opens like an app.</p><div className="publicShareActions"><button className="primary" onClick={share}><Share2 aria-hidden="true"/> SHARE GGC</button><button className="secondary" onClick={copy}><Copy aria-hidden="true"/> COPY GGC LINK</button>{installed?<div className="installed"><CheckCircle2/> GGC is installed on this device</div>:<button className="secondary" onClick={install}><Plus aria-hidden="true"/> ADD GGC TO HOME SCREEN</button>}</div><a className="golfGainCard" href="https://apps.apple.com/gb/app/golf-gain/id6807343148" target="_blank" rel="noopener noreferrer"><img src="/golf-gain-icon-v5.png" alt="Golf Gain app icon"/><span><b>GOLF GAIN</b><small className="golfGainDescription">Find where your game is gaining and losing shots. Golf Gain uses Strokes Gained against your handicap to highlight the areas of your game that offer the biggest opportunity to improve.</small><small className="golfGainLink">View Golf Gain on the App Store</small></span><ChevronRight/></a></div>
}

function ShareModal({society,close}){if(!society)return <Modal className="shareModal" close={close} title="INVITE GOLFERS"><p>No group selected.</p></Modal>;const msg=`Join ${society.name} on Golf Gain Comps with code ${society.code}`;async function share(){try{if(navigator.share)await navigator.share({title:'Golf Gain Comps',text:msg});else{await navigator.clipboard.writeText(msg);alert('Invite copied.')}}catch(e){if(e?.name!=='AbortError')alert('Could not open sharing. Use Copy Invite instead.')}}async function copy(){try{await navigator.clipboard.writeText(msg);alert('Invite copied.')}catch{prompt('Copy this invite:',msg)}}return <Modal className="shareModal" close={close} title="INVITE GOLFERS"><div className="publicShareControls"><p className="shareTargetName">{society.name}</p><p className="shareIntro">Share this private code with golfers you want to join your group.</p><div className="shareDetails card"><div className="shareInfoRow"><span><b>PRIVATE JOIN CODE</b><small>Only share this code with golfers you want in the Group.</small></span><strong className="shareCode">{society.code}</strong></div></div><div className="publicShareActions"><button className="primary" onClick={share}><Share2 aria-hidden="true"/> SHARE INVITE</button><button className="secondary" onClick={copy}><Copy aria-hidden="true"/> COPY INVITE</button><button className="secondary" onClick={close}>CANCEL</button></div></div></Modal>}
function SocietyBar({society,setModal}){return <div className="societybar"><Building2/><button className="societySwitch" onClick={()=>setModal('switchsoc')}><small>CURRENT GROUP · TAP TO SWITCH</small><b>{society?.name}</b><span className="societyhint">Switch between your groups.</span></button><button className="shareIconBtn" aria-label="Share group" title="Share group" onClick={()=>setModal('share')}><Share2 aria-hidden="true"/></button><button aria-label="Switch group" onClick={()=>setModal('switchsoc')}><ChevronRight/></button></div>}
function SectionTitle({a,b}){return <div className="sectiontitle"><h2>{a}</h2><span>{b}</span></div>}function Title({t}){return <div className="title"><h1>{t}</h1></div>}function Empty({text}){return <div className="empty">{text}</div>}
function CompCard({c,state,me,society,enter,edit,board,share=board,shareLabel="Share leaderboard",completedActionLabel="SCORECARD ADMIN",footer=null,canScore=true,showShare=true}){
 const f=formats.find(x=>x[0]===c.format),course=competitionCourse(c,state).course,owningSociety=state.societies.find(x=>x.id===c.societyId)||society;
 const admin=!!me&&(owningSociety?.ownerId===me.id||(owningSociety?.admins||[]).includes(me.id));const canEdit=admin;const status=effectiveCompStatus(c),live=status==='live',invited=!!me&&(c.invites||[]).includes(me.id),showLeaderboard=c.showLiveLeaderboard!==false;
 const goLive=status==='scheduled'&&c.starts?new Date(c.starts):null,goLiveText=goLive&&!Number.isNaN(goLive.getTime())?`Goes live: ${goLive.toLocaleDateString('en-GB',{timeZone:'Europe/London',weekday:'short',day:'numeric',month:'short'})} · ${goLive.toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit'})}`:'';
 return <div className="comp card ggcCompetitionDisplay"><div className={`pill ${status}`}>{status==='completed'?'COMPLETED':status==='cancelled'?'CANCELLED':status==='scheduled'?'SCHEDULED':status==='draft'?'DRAFT':'LIVE'}</div>{goLiveText&&<small className="goLiveAt">{goLiveText}</small>}<h3>{c.name}</h3><div className="compSociety"><Building2/> {owningSociety?.name||'No group'}</div><p>{f?.[1]} · {course?.name||'Course'} · {c.tee||''}</p>{f&&<FormatRulesPanel format={c.format} rule={FORMAT_RULES[c.format]} label={f[1]} allowance={c.handicapAllowance} competition={c} details/>}<div className="meta"><span><Users/> {c.entries?.length||0}</span><span><Wallet/> £{c.fee||0}{paidEclectic(c)?' per start':''}</span><span><Flag/> {c.holesMode==='front9'?'Front 9':c.holesMode==='back9'?'Back 9':'18 holes'}</span><span>{c.days||1} day{c.days>1?'s':''}</span></div>{c.starts&&c.ends&&<div className="compRoundWindow"><small>Opens {new Date(c.starts).toLocaleString('en-GB',{timeZone:'Europe/London',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small><small>Closes {new Date(c.ends).toLocaleString('en-GB',{timeZone:'Europe/London',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})} · UK time</small></div>}
{canScore&&(live||(admin&&status==='completed'))&&<button className="primary" onClick={enter}>{live?(invited?'ACCEPT INVITE & ENTER':'ENTER / CONTINUE ROUND'):completedActionLabel} <ChevronRight/></button>}{(!live||showLeaderboard)&&<div className="leaderboardActions"><button className="secondary leaderboardBtn" onClick={board}><Trophy/> {live?'LIVE LEADERBOARD':'RESULTS'}</button>{showShare&&<button className="leaderboardShareBtn shareIconBtn" onClick={share} aria-label={shareLabel} title={shareLabel}><Share2 aria-hidden="true"/></button>}</div>}{canEdit&&<button className="secondary editBtn" onClick={edit}><Settings/> MANAGE COMPETITION</button>}{footer}</div>
}
function PlayerModal({close=()=>{},add,embedded=false,defaultName=''}){const[n,setN]=useState(defaultName);const[h,setH]=useState('');return embedded?<div className="authcard"><div className="authbrand"><div className="wordmark">GOLF <em>GAIN</em><small>COMPS</small></div><p>Your sign-in is confirmed. Create your player profile.</p></div><label>Display name<input value={n} onChange={e=>setN(e.target.value)} placeholder="Your name"/></label><label>Handicap Index<input type="number" step="0.1" value={h} onChange={e=>setH(e.target.value)} placeholder="0.0"/></label><button className="primary" disabled={!n||h===''} onClick={()=>add({name:n.trim(),hi:+h})}><Save/>CREATE PLAYER</button></div>:<Modal close={close} title="Set up player"><label>Name<input value={n} onChange={e=>setN(e.target.value)} placeholder="Your name"/></label><label>Handicap Index<input type="number" step="0.1" value={h} onChange={e=>setH(e.target.value)} placeholder="0.0"/></label><button className="primary" disabled={!n||h===''} onClick={()=>add({name:n.trim(),hi:+h})}><Save/>SAVE & REMEMBER ME</button></Modal>}
function CompModal({
  state,
  setState,
  society,
  me,
  auth,
  setCloud,
  close,
  existing = null,
  initialRoundId = null,
  preset = null,
  onSaved = null,
  onCloudSaved = null,
  onAuthoritativeGroup = null,
}) {
  const batchDates = !existing ? preset?.batchDates || [] : [];
  const batchVenueDraftKey = preset?.leagueId && batchDates.length ? `ggc-batch-round-courses-${preset.leagueId}` : null;
  const [batchRoundCourses,setBatchRoundCourses] = useState(()=>{try{return (batchVenueDraftKey && JSON.parse(sessionStorage.getItem(batchVenueDraftKey)||'null')) || preset?.roundCourses || null}catch{return preset?.roundCourses||null}});
  useEffect(()=>{if(batchVenueDraftKey && batchRoundCourses)sessionStorage.setItem(batchVenueDraftKey,JSON.stringify(batchRoundCourses))},[batchVenueDraftKey,batchRoundCourses]);
  const batchMode = batchDates.length > 0;
  const [name, setName] = useState(
    existing?.name || preset?.name || preset?.batchBaseName || "",
  );
  const [compSocietyId, setCompSocietyId] = useState(
    existing?.societyId || preset?.societyId || society?.id || "",
  );
  const [leagueId, setLeagueId] = useState(
    existing?.leagueId || preset?.leagueId || "",
  );
  const [format, setFormat] = useState(existing?.format || preset?.format || "stableford");
  const [handicapAllowance, setHandicapAllowance] = useState(
    existing?.handicapAllowance ??
      preset?.handicapAllowance ??
      FORMAT_RULES[existing?.format || preset?.format || "stableford"]?.defaultAllowance ??
      95,
  );
  const [maxScoreMode, setMaxScoreMode] = useState(
    existing?.maxScoreMode || "fixed",
  );
  const [maxScore, setMaxScore] = useState(existing?.maxScore || 8);
  const [modifiedPoints, setModifiedPoints] = useState(
    existing?.modifiedPoints || {
      albatross: 8,
      eagle: 5,
      birdie: 2,
      par: 0,
      bogey: -1,
      double: -3,
    },
  );
  const [eclecticRounds, setEclecticRounds] = useState(
    existing?.eclecticRounds || 3,
  );
  const [roundSchedule,setRoundSchedule]=useState(existing?.roundSchedule||[]);
  const [releaseMode,setReleaseMode]=useState(existing?.resultsEmbargo?.enabled?(existing.resultsEmbargo.releaseMode||'scheduled'):'off');
  const [releaseDate,setReleaseDate]=useState(existing?.resultsEmbargo?.releaseAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(existing.resultsEmbargo.releaseAt)).replace(' ','T'):'');
  const [releaseDirty,setReleaseDirty]=useState(false);
  const [releaseBusy,setReleaseBusy]=useState(false);
  const [releaseError,setReleaseError]=useState('');
  const [releaseHidden,setReleaseHidden]=useState(()=>existing?.resultsEmbargo?.enabled?configuredHiddenHoles(existing):null);
  const [explicitEnd,setExplicitEnd]=useState(existing?.ends||preset?.ends||'');
  const [batchSchedule,setBatchSchedule]=useState(()=>batchDates.map((d,i)=>({id:`batch-${i}`,name:roundLabel(preset?.builderTemplateId,i),starts:d,ends:new Date(Date.parse(d)+86400000).toISOString()})));
  const [eclecticScoring, setEclecticScoring] = useState(
    existing?.eclecticScoring || "gross",
  );
  const [resultTiePolicy,setResultTiePolicy]=useState(existing?.resultTiePolicy||'share');
  const [scrambleRanking,setScrambleRanking]=useState(existing?.scrambleRanking||preset?.scrambleRanking||'countback');
  const [minimumDrivesPerPlayer, setMinimumDrivesPerPlayer] = useState(
    existing?.minimumDrivesPerPlayer ?? 0,
  );
  const [scrambleGhostEnabled,setScrambleGhostEnabled]=useState(existing?.scrambleGhostEnabled??preset?.scrambleGhostEnabled??false);
  const [scrambleTeamMinimumDrives,setScrambleTeamMinimumDrives]=useState(existing?.scrambleTeamMinimumDrives||{});
  const [singleCourse, setCourse] = useState(existing?.course || preset?.course || "");
  const course = batchMode && batchRoundCourses ? batchRoundCourses.rounds[0]?.course || "" : singleCourse;
  const [singleTee, setTee] = useState(existing?.tee || preset?.tee || "");
  const tee = batchMode && batchRoundCourses ? batchRoundCourses.rounds[0]?.tee || "" : singleTee;
  const [chargeStarts,setChargeStarts]=useState(paidEclectic(existing));
  const dailyMoney=chargeStarts && format==='eclectic' && !batchMode;
  const [dailyFee,setDailyFee]=useState(existing?.dailyEntryPence?competitionEntryPence(existing)/100:3);
  const [dailyPrizes,setDailyPrizes]=useState(()=>eclecticMoneySettings(existing));
  const moneyLocked=!!existing&&(state.cards||[]).some(card=>card.compId===existing.id);
  const [fee, setFee] = useState(existing?.fee ?? 0);
  const [runningCosts,setRunningCosts]=useState(runningCostPence(existing||preset)/100);
  const [days, setDays] = useState(existing?.days || 1);
  const [durationChoice, setDurationChoice] = useState(
    [1, 2, 3, 7].includes(+(existing?.days || 1))
      ? String(existing?.days || 1)
      : "custom",
  );
  const [customDays, setCustomDays] = useState(existing?.days || 1);
  const initialStatus = existing?.status || (preset?.starts?"scheduled":"live");
  const [startMode, setStartMode] = useState(
    initialStatus === "draft"
      ? "draft"
      : initialStatus === "scheduled"
        ? "scheduled"
        : "now",
  );
  const [startAt, setStartAt] = useState(
    toLocalDateTime(existing?.starts || preset?.starts || new Date()),
  );
  const [holesMode, setHolesMode] = useState(existing?.holesMode || preset?.holesMode || "18");
  const nineHoleCourse=courseHoleCount(state.courses.find(x=>x.id===course))===9;
  useEffect(()=>{if(nineHoleCourse){setHolesMode('front9');setPayoutMode('winner')}},[nineHoleCourse]);
  const [separate, setSeparate] = useState(
    existing ? !!existing.separateDailyPots : true,
  );
  const [payoutMode, setPayoutMode] = useState(
    existing?.payoutMode ||
      (existing?.payouts?.front9 > 0 ? "thirds" : "winner"),
  );
  const [splitMode, setSplitMode] = useState(
    existing?.splitMode ||
      (existing?.overallSplit?.third > 0
        ? "top3"
        : existing?.overallSplit?.second > 0
          ? "top2"
          : "winner"),
  );
  const [showFormatInfo, setShowFormatInfo] = useState(false);
  const [showLiveLeaderboard, setShowLiveLeaderboard] = useState(
    existing?.showLiveLeaderboard !== false,
  );
  const [invite, setInvite] = useState("");
  const [pairs, setPairs] = useState(
    existing?.pairs || preset?.pairs || preset?.batchPairs || [],
  );
  const [roundGroups,setRoundGroups] = useState(
    existing?.roundGroups || preset?.roundGroups || [],
  );
  const [pairingMode, setPairingMode] = useState(
    existing?.pairingMode || preset?.pairingMode || ((existing?.pairs?.length||preset?.pairs?.length) ? "preset" : "on-day"),
  );
  const [twoClub, setTwoClub] = useState(!!existing?.twoClub);
  const [twoFee, setTwoFee] = useState(existing?.twoFee ?? 2);
  const pendingGuestRef=useRef(null),guestBusyRef=useRef(false);
  const [guestBusy,setGuestBusy]=useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestHi, setGuestHi] = useState("");
  const initialEntrantIds=useRef(existing?.entries||preset?.entries||[]);
  const [entrantIds,setEntrantIds]=useState(existing?.entries||preset?.entries||[]);
  const [pairA, setPairA] = useState("");
  const [pairB, setPairB] = useState("");
  const [pairName, setPairName] = useState("");
  const payouts =
    payoutMode === "thirds"
      ? { overall: 33.34, front9: 33.33, back9: 33.33 }
      : { overall: 100, front9: 0, back9: 0 };
  const overallSplit =
    splitMode === "top3"
      ? { first: 60, second: 30, third: 10 }
      : splitMode === "top2"
        ? { first: 70, second: 30, third: 0 }
        : { first: 100, second: 0, third: 0 };
  const draftKey = existing || preset ? null : `ggc-comp-draft-${me?.id || "anon"}`;
  const skipDraftWrite = useRef(true);
  useEffect(() => {
    if (!draftKey) return;
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (!d) return;
      setName(d.name ?? name);
      setCompSocietyId(d.compSocietyId ?? compSocietyId);
      setFormat(d.format ?? format);
      setHandicapAllowance(d.handicapAllowance ?? handicapAllowance);
      setMaxScoreMode(d.maxScoreMode ?? maxScoreMode);
      setMaxScore(d.maxScore ?? maxScore);
      setModifiedPoints(d.modifiedPoints ?? modifiedPoints);
      setEclecticRounds(d.eclecticRounds ?? eclecticRounds);
      setRoundSchedule(d.roundSchedule||[]);setExplicitEnd(d.explicitEnd||existing?.ends||'');if(d.batchSchedule)setBatchSchedule(d.batchSchedule);
      setEclecticScoring(d.eclecticScoring ?? eclecticScoring);
      setMinimumDrivesPerPlayer(d.minimumDrivesPerPlayer ?? minimumDrivesPerPlayer);setScrambleTeamMinimumDrives(d.scrambleTeamMinimumDrives??scrambleTeamMinimumDrives);
      setScrambleRanking(d.scrambleRanking??scrambleRanking);setScrambleGhostEnabled(d.scrambleGhostEnabled??scrambleGhostEnabled);
      setCourse(d.course ?? course);
      setTee(d.tee ?? tee);
      setBatchRoundCourses(d.batchRoundCourses ?? batchRoundCourses);
      setChargeStarts(d.chargeStarts??false);setDailyFee(d.dailyFee??3);setDailyPrizes(d.dailyPrizes??eclecticMoneySettings(existing));
      setFee(d.fee ?? fee);setRunningCosts(d.runningCosts??0);
      setDurationChoice(d.durationChoice ?? durationChoice);
      setCustomDays(d.customDays ?? customDays);
      setStartMode(d.startMode ?? startMode);
      setStartAt(d.startAt ?? startAt);
      setHolesMode(d.holesMode ?? holesMode);
      setSeparate(d.separate ?? separate);
      setPayoutMode(d.payoutMode ?? payoutMode);
      setSplitMode(d.splitMode ?? splitMode);
      setTwoClub(d.twoClub ?? twoClub);
      setTwoFee(d.twoFee ?? twoFee);
      setShowLiveLeaderboard(d.showLiveLeaderboard ?? showLiveLeaderboard);
      setLeagueId(d.leagueId??leagueId);setEntrantIds(d.entrantIds??entrantIds);setPairs(d.pairs??pairs);setRoundGroups(d.roundGroups??roundGroups);setPairingMode(d.pairingMode??pairingMode);
    } catch {}
  }, []);
  useEffect(() => {
    if (!draftKey) return;
    if (skipDraftWrite.current) {
      skipDraftWrite.current = false;
      return;
    }
    const d = {
      name,
      compSocietyId,
      leagueId,entrantIds,pairs,roundGroups,pairingMode,
      format,
      handicapAllowance,
      maxScoreMode,
      maxScore,
      modifiedPoints,
      eclecticRounds,roundSchedule,explicitEnd,batchSchedule,chargeStarts,dailyFee,dailyPrizes,
      eclecticScoring,
      minimumDrivesPerPlayer,scrambleRanking,scrambleTeamMinimumDrives,scrambleGhostEnabled,
      course,
      tee,
      fee,runningCosts,
      durationChoice,
      customDays,
      startMode,
      startAt,
      holesMode,
      separate,
      payoutMode,
      splitMode,
      twoClub,
      twoFee,
      showLiveLeaderboard,
    };
    localStorage.setItem(draftKey, JSON.stringify(d));
  }, [
    draftKey,
    name,
    compSocietyId,
    leagueId,entrantIds,pairs,roundGroups,pairingMode,
    format,
    handicapAllowance,
    maxScoreMode,
    maxScore,
    modifiedPoints,
    eclecticRounds,roundSchedule,explicitEnd,batchSchedule,chargeStarts,dailyFee,dailyPrizes,
    eclecticScoring,
    minimumDrivesPerPlayer,scrambleRanking,scrambleTeamMinimumDrives,scrambleGhostEnabled,
    course,
    tee,
    fee,runningCosts,
    durationChoice,
    customDays,
    startMode,
    startAt,
    holesMode,
    separate,
    payoutMode,
    splitMode,
    twoClub,
    twoFee,
    showLiveLeaderboard,
  ]);
  function closeDraft() {
    if (draftKey) localStorage.removeItem(draftKey);
    close();
  }
  const availableSocieties = state.societies.filter(
    (s) =>
      (s.members || []).includes(me?.id) ||
      s.ownerId === me?.id ||
      (s.admins || []).includes(me?.id),
  );
  const chosenSociety =
    state.societies.find((s) => s.id === compSocietyId) || society;
  const availableLeagues = (state.leagues || []).filter(
    (l) =>
      l.recordType !== "matchplay-series" && !["team-event","interclub-series"].includes(l.recordType) &&
      l.societyId === chosenSociety?.id &&
      !(state.deletedLeagueIds || []).includes(l.id),
  );
  const selectedLeague =
    availableLeagues.find((l) => l.id === leagueId) || null;
  const liveExisting = existing
    ? state.comps.find((c) => c.id === existing.id) || existing
    : null;
  const rosterContext={...(liveExisting||preset||{}),entries:liveExisting?.entries||(preset?.societyId===chosenSociety?.id?preset?.entries||[]:[]),format,scrambleGhostEnabled,societyId:chosenSociety?.id,leagueId:leagueId||null};
  const rosterPolicy=competitionRosterPolicy(rosterContext,state,{league:selectedLeague,group:chosenSociety});
  const rosterPlayers=competitionRosterPlayers(rosterContext,state,{league:selectedLeague,group:chosenSociety});
  const availablePairGolfers=presetPairCandidates(state,rosterContext,chosenSociety,pairs,selectedLeague);
  const totalPct = Object.values(payouts).reduce((a, v) => a + (+v || 0), 0),
    splitPct = Object.values(overallSplit).reduce((a, v) => a + (+v || 0), 0);
  function balanced(obj, k, v) {
    v = Math.max(0, Math.min(100, +v || 0));
    const keys = Object.keys(obj),
      others = keys.filter((x) => x !== k),
      remaining = 100 - v,
      old = others.reduce((a, x) => a + (+obj[x] || 0), 0);
    let out = { ...obj, [k]: v };
    if (old === 0) {
      out[others[0]] = remaining;
      for (const x of others.slice(1)) out[x] = 0;
    } else {
      let used = 0;
      others.forEach((x, i) => {
        const nv =
          i === others.length - 1
            ? remaining - used
            : Math.round(((+obj[x] || 0) / old) * remaining * 10) / 10;
        out[x] = nv;
        used += nv;
      });
    }
    return out;
  }
  async function save() {
    const linked=!!(leagueId||preset?.matchplaySeriesId||preset?.teamEventId||preset?.interClubSeriesId||batchMode||format==='eclectic');
    const newlyLinked=existing&&((leagueId||'')!==(existing.leagueId||'')&&!!leagueId||format==='eclectic'&&existing.format!=='eclectic');
    if(CLOUD&&(!existing||newlyLinked)){try{await requireMembershipCreation(supabase,auth?.user?.id,linked?'linked':'standalone')}catch(error){return alert(error.message)}}
    if (!chosenSociety) return alert("Choose a group.");
    const leg = existing?.matchplayLeg || preset?.matchplayLeg;
    if (leg && (holesMode !== (nineHoleCourse?"front9":"18") || format !== (existing?.format || preset?.format)))
      return alert("Knockout legs use the fixture format and all 18 holes.");
    if (!existing && leg && state.comps.some(item => item.matchplaySeriesId === preset.matchplaySeriesId &&
      item.matchplayFixtureId === preset.matchplayFixtureId && item.matchplayLeg === leg))
      return alert("A scorecard exists for this leg. Reopen it from the fixture.");
    if (leagueId && !selectedLeague)
      return alert("Choose a valid League for this Group.");
    if (!FORMAT_RULES[format]?.verified)
      return alert(
        "This format is listed in GGC, but its dedicated scoring workflow is not yet enabled. Choose a verified format for now.",
      );
    if(batchMode && format === 'eclectic' && batchRoundCourses && !batchRoundCourses.sameCourse && batchRoundCourses.rounds.some(v=>v.course!==course||v.tee!==tee)) return alert('Eclectic requires the same course and tees for every round.');
    if (!course) return alert("Choose a course.");
    if (!tee) return alert("Choose a tee.");
    const duration =
      durationChoice === "custom"
        ? Math.max(1, +customDays || 1)
        : +durationChoice;
    const compCards = existing
      ? state.cards.filter((card) => card.compId === existing.id)
      : [];
    const hasScores = compCards.some(
      (card) =>
        (card.gross || []).some((v) => +v > 0) ||
        (card.eclecticRounds || []).some((round) =>
          (round.gross || []).some((v) => +v > 0),
        ),
    );
    let status = existing?.status || "live",
      starts = existing?.starts ? new Date(startAt) : new Date();
    if (
      !existing ||
      ["draft", "scheduled"].includes(effectiveCompStatus(existing))
    ) {
      if (startMode === "draft") {
        status = "draft";
        starts = existing?.starts ? new Date(existing.starts) : new Date();
      } else if (!dailyMoney && startMode === "scheduled") {
        const chosen = new Date(startAt);
        if (Number.isNaN(chosen.getTime()))
          return alert("Choose a valid start date and time.");
        starts = chosen;
        status = "scheduled";
      } else {
        starts = new Date();
        status = "live";
      }
    }
    let ends = explicitEnd ? new Date(explicitEnd) : new Date(starts.getTime() + duration * 24 * 60 * 60 * 1000);
    let savedSchedule=[];
    try {
      if(format==='eclectic'&&roundSchedule.length){
        savedSchedule=validateRoundSchedule(roundSchedule,{nonOverlapping:true});
        if(savedSchedule.length!==Math.max(2,+eclecticRounds||3))throw Error('Set a schedule for every Eclectic day.');
        starts=new Date(savedSchedule[0].starts);ends=new Date(savedSchedule.at(-1).ends);
        if(!existing||['draft','scheduled'].includes(existing.status))status=startMode==='draft'?'draft':'scheduled';
      }
      validateWindow({starts:starts.toISOString(),ends:ends.toISOString()});
    }catch(error){return alert(error.message)}
    let feeBreakdown;
    try{feeBreakdown=validateRunningCosts(dailyMoney?dailyFee:fee,(isSwindle(selectedLeague)||leagueId)?0:runningCosts)}catch(e){return alert(e.message)}
    if(dailyMoney){
      try{validateEclecticMoney(feeBreakdown.prize,dailyPrizes)}catch(e){return alert(e.message)}
      if(!Number.isInteger(+eclecticRounds)||+eclecticRounds<2||+eclecticRounds>20)return alert("Choose 2–20 rounds.");
      if(CLOUD&&!APP_FIELD_STORE_ENABLED)return alert("Daily fees require field sync.");
      if(leagueId||holesMode!=='18'||!savedSchedule.length||savedSchedule.length>20)
        return alert("Choose a standalone 18-hole Eclectic and set individual days and times for 2–20 rounds.");
      try{checkEntryDays(savedSchedule,paidEclectic(existing)?existing.roundSchedule:[])}catch(e){return alert(e.message)}
    }
    const inheritedOom = selectedLeague
      ? {
          enabled: true,
          mode: "automatic",
          bestCount: 0,
          teamAward: "split",
          positionPreset: "field",
          matchWin: 3,
          matchHalf: 1,
          matchLoss: 0,
          ...(selectedLeague.oomSettings || {}),
        }
      : null;
    let roster;
    try{roster=competitionCreationRoster(rosterContext,state,{league:selectedLeague,group:chosenSociety,entries:[...new Set([...entrantIds,...(liveExisting?.entries||[]).filter(id=>!initialEntrantIds.current.includes(id))])],pairs,roundGroups,pairingMode,format})}catch(error){return alert(error.message)}
    const driveTeamSize=format==='pairs-scramble'?2:roster.pairingMode==='preset'&&roster.roundGroups?.length?Math.max(...roster.roundGroups.map(g=>(g.playerIds||[]).length)):4;
    const selectedCourse = state.courses.find((x) => x.id === course),
      courseSnapshot =
        (batchMode && batchRoundCourses?.rounds[0]?.courseSnapshot) ||
        (liveExisting?.course === course && liveExisting?.tee === tee ? liveExisting.courseSnapshot : null) ||
        (preset?.course === course && preset?.tee === tee ? preset.courseSnapshot : null) ||
        buildCourseSnapshot(selectedCourse, tee) || null;
    if (!courseSnapshot)
      return alert(
        "The selected course scorecard is incomplete. Re-import the course or choose another tee.",
      );
    const driveSettings={format,holesMode,minimumDrivesPerPlayer,scrambleGhostEnabled:rosterPolicy.started?liveExisting?.scrambleGhostEnabled===true:scrambleGhostEnabled,scrambleTeamMinimumDrives:rosterPolicy.started?(liveExisting?.scrambleTeamMinimumDrives||{}):scrambleTeamMinimumDrives};
    const driveGroups=roster.roundGroups||[],driveHoleCount=courseSnapshot.tee.holes.length;
    const driveError=roster.pairingMode==='preset'&&driveGroups.length?driveGroups.map(g=>minimumDriveError(driveSettings,g.playerIds.length+(ghostForTeam(driveSettings,g)?1:0),g.id,driveHoleCount)).find(Boolean):minimumDriveError(driveSettings,driveTeamSize,undefined,driveHoleCount);if(driveError)return alert(driveError);
    if(isSwindle(selectedLeague)&&(format!=="stableford"||holesMode!=="18"))return alert("Roll-up events require 18-hole Individual Stableford.");
    let comp = {
      ...(liveExisting || {}),
      id: existing?.id || uid(),
      ...(!existing&&!leagueId&&!preset?.matchplaySeriesId&&!preset?.teamEventId&&!preset?.interClubSeriesId?{competitionRulesVersion:2,resultTiePolicy}:existing?.competitionRulesVersion===2?{resultTiePolicy:(rosterPolicy.started||moneyLocked)?existing.resultTiePolicy:resultTiePolicy}:{}),
      societyId: chosenSociety.id,
      leagueId: leagueId || null,
      leagueOomSettings: inheritedOom,
      createdBy: existing?.createdBy || me?.id || null,
      name: name.trim() || "Competition",
      format,
      handicapAllowance:
        format === "gross-stroke"
          ? 0
          : Math.max(0, Math.min(100, +handicapAllowance || 0)),
      maxScoreMode,
      maxScore: +maxScore || 8,
      modifiedPoints,
      eclecticRounds: Math.max(2, +eclecticRounds || 3),
      eclecticScoring,
      ...(format==='eclectic'?{roundSchedule:savedSchedule}:{}),
      minimumDrivesPerPlayer: Math.max(0, Math.min(18, +minimumDrivesPerPlayer || 0)),
      ...(['scramble','scramble-standard','pairs-scramble','florida'].includes(format)?{scrambleTeamMinimumDrives:driveSettings.scrambleTeamMinimumDrives}:{}),
      ...(['scramble','scramble-standard','pairs-scramble','florida'].includes(format)?{scrambleRanking:existing&&(hasScores||rosterPolicy.started)?existing.scrambleRanking:scrambleRanking}:{}),
      ...(GHOST_SCRAMBLE_FORMATS.has(format)&&(scrambleGhostEnabled||liveExisting?.scrambleGhostEnabled)?{scrambleGhostEnabled:driveSettings.scrambleGhostEnabled}:{}),
      trackSelectedDrives: ['scramble','scramble-standard','pairs-scramble','florida','shamble','greensomes','gruesomes','pinehurst'].includes(format),
      trackTeeOrder: ['foursomes','foursomes-match'].includes(format),
      course,
      tee,
      courseSnapshot,
      fee: isSwindle(selectedLeague)?swindleRules(selectedLeague).entryPence/100:feeBreakdown.total/100,
      ...(feeBreakdown.deduction||existing?.runningCostPence?{runningCostPence:feeBreakdown.deduction}:{}),
      days: duration,
      holesMode,
      separateDailyPots: separate,
      payoutMode,
      splitMode,
      payouts:isSwindle(selectedLeague)?{overall:0,front9:0,back9:0}:payouts,
      overallSplit,
      ...(dailyMoney?{dailyEntryPence:feeBreakdown.prize,eclecticMoney:dailyPrizes,fee:feeBreakdown.total/100,payoutMode:'thirds',splitMode:'winner',
        days:savedSchedule.length,separateDailyPots:false,payouts:{overall:100/3,front9:100/3,back9:100/3},
        overallSplit:{first:100,second:0,third:0}}:{}),
      starts: starts.toISOString(),
      ends: ends.toISOString(),
      entries: roster.entries,
      invites: liveExisting?.invites || [],
      pairs: roster.pairs,
      roundGroups:roster.roundGroups,
      pairingMode:roster.pairingMode,
      twoClub:dailyMoney||isSwindle(selectedLeague)?false:twoClub,
      twoFee: twoClub ? Math.max(0, +twoFee || 0) : 0,
      showLiveLeaderboard,
      matchplaySeriesId: liveExisting?.matchplaySeriesId || preset?.matchplaySeriesId || null,
      matchplayFixtureId: liveExisting?.matchplayFixtureId || preset?.matchplayFixtureId || null,
      matchplayLeg: liveExisting?.matchplayLeg || preset?.matchplayLeg || null,
      handicapSource: liveExisting?.handicapSource || preset?.handicapSource || null,
      handicapSnapshot: liveExisting?.handicapSnapshot || preset?.handicapSnapshot || (selectedLeague?.seasonRules&&selectedLeague.handicapSettings?.lockStartingHandicaps!==false?selectedLeague.startingHandicaps:null) || null,
      handicapAdjustments: liveExisting?.handicapAdjustments || preset?.handicapAdjustments || null,
      excludeLeagueAdjustments: liveExisting?.excludeLeagueAdjustments ?? preset?.excludeLeagueAdjustments ?? false,
      status,
      updatedAt: new Date().toISOString(),
    };
    if(releaseDirty&&!batchMode){try{comp.resultsEmbargo=configureResultsRelease(comp,releaseMode,releaseDate,releaseHidden??undefined)}catch(error){return alert(error.message)}}
    if(!dailyMoney){delete comp.dailyEntryPence;delete comp.eclecticMoney;}
    if(existing){
      const reconciled=reconcileCompetitionEdit(existing,comp,liveExisting);
      if(reconciled.conflicts.length)return alert('This competition changed in another session: '+reconciled.conflicts.join(', ')+'. Reopen Manage Competition to review both changes.');
      comp=reconciled.merged;
    }
    let eclecticCountChanged=false;
    try {
      if(existing&&comp.format==='eclectic'){
        eclecticCountChanged=eclecticRoundCountChangesScoring(liveExisting,comp);
        if(paidEclectic(comp))checkEntryDays(comp.roundSchedule,liveExisting?.roundSchedule||[]);
      }
    }catch(error){return alert(error.message)}
    const holeSetChanged = !!existing && existing.holesMode !== holesMode;
    const scoringChanged =
      !!existing &&
      (holeSetChanged ||
        existing.format !== format ||
        +(
          existing.handicapAllowance ??
          FORMAT_RULES[existing.format]?.defaultAllowance ??
          100
        ) !== +(format === "gross-stroke" ? 0 : handicapAllowance) ||
        (format === "max-score" &&
          (existing.maxScoreMode !== maxScoreMode ||
            +existing.maxScore !== +maxScore)) ||
        (format === "modified-stableford" &&
          JSON.stringify(existing.modifiedPoints || {}) !==
            JSON.stringify(modifiedPoints)) ||
        (format === "eclectic" &&
          (eclecticCountChanged ||
            existing.eclecticScoring !== eclecticScoring)));
    if(compCards.length && (dailyMoney || paidEclectic(existing)) && (
      !dailyMoney || !paidEclectic(existing) || comp.dailyEntryPence!==existing.dailyEntryPence || runningCostPence(comp)!==runningCostPence(existing) || !recordsEqual(dailyPrizes,eclecticMoneySettings(existing)) || scoringChanged || course!==existing.course || tee!==existing.tee ||
      liveExisting.roundSchedule.some((d,i)=>d.id!==comp.roundSchedule[i]?.id || (Date.parse(d.starts)<=Date.now() &&
        (d.starts!==comp.roundSchedule[i].starts || d.ends!==comp.roundSchedule[i].ends)))))
      return alert('Keep the fee, scoring, course, tee and opened rounds unchanged once play starts.');
    if (
      scoringChanged &&
      hasScores &&
      !confirm(
        "Changing the format, handicap allowance or scoring setup after scoring has started will reset every scorecard for this competition. Continue?",
      )
    )
      return;
    const removedCards = scoringChanged && hasScores ? compCards : [],
      keptCards =
        scoringChanged && hasScores
          ? state.cards.filter((card) => card.compId !== existing.id)
          : state.cards;
    let createdComps = [comp];
    if (batchMode) {
      let validatedBatch;try{validatedBatch=validateRoundSchedule(batchSchedule)}catch(error){return alert(error.message)}
      let venues;
      try { venues=resolveRoundCourses(batchRoundCourses,batchDates.length,{course,tee,courseSnapshot},state); }
      catch(error) { return alert(error.message); }
      createdComps = batchDates
        .map((d, i) => {
          const st = new Date(validatedBatch[i].starts);
          if (Number.isNaN(st.getTime())) return null;
          const en = new Date(validatedBatch[i].ends);
          return {
            ...comp,
            id: uid(),
            ...venues[i],
            ...(venues[i].courseSnapshot?.tee?.holes?.length===9?{holesMode:'front9'}:{}),
            name: `${name.trim() || "Competition"} · ${validatedBatch[i].name}`,
            starts: st.toISOString(),
            ends: en.toISOString(),
            status: "scheduled",
            pairs: roster.pairs,
            invites: [],
          };
        })
        .filter(Boolean);
      if(releaseDirty){try{createdComps=createdComps.map(round=>({...round,resultsEmbargo:configureResultsRelease(round,releaseMode,releaseDate,releaseHidden??undefined)}))}catch(error){return alert(error.message+' Check the hole selection and release date for every round.')}}
      if (createdComps.length !== batchDates.length)
        return alert(
          "One or more League week dates are invalid. Go back and check every week date.",
        );
    }
    const next = {
      ...state,
      deletedCardIds: [
        ...new Set([
          ...(state.deletedCardIds || []),
          ...removedCards.map((card) => card.id),
        ]),
      ],
      cards: keptCards,
      leagues: batchMode && batchRoundCourses ? state.leagues.map(l=>l.id===leagueId ? {...l,roundCourses:{sameCourse:batchRoundCourses.sameCourse,rounds:createdComps.map(c=>({course:c.course,tee:c.tee,courseSnapshot:c.courseSnapshot}))},updatedAt:new Date().toISOString()} : l) : state.leagues,
      comps: existing
        ? state.comps.map((q) => (q.id === comp.id ? comp : q))
        : [...state.comps, ...createdComps],
      audit: [
        ...(state.audit || []),
        ...createdComps.map((cc, i) => ({
          id: uid(),
          societyId: chosenSociety.id,
          compId: cc.id,
          action: batchMode
            ? `CREATE LEAGUE WEEK ${i + 1}`
            : scoringChanged && hasScores
              ? "EDIT COMPETITION + RESET SCORECARDS"
              : existing
                ? "EDIT COMPETITION"
                : "CREATE COMPETITION",
          editedById: me?.id,
          editedByName: me?.name || "Unknown",
          at: new Date().toISOString(),
        })),
      ],
    };
    setState(next);
    if(batchVenueDraftKey)sessionStorage.removeItem(batchVenueDraftKey);
    close();
    onSaved?.({ createdComps, batchMode, leagueId: leagueId || null });
    try {
      if (CLOUD && auth?.access_token)
        await saveCloud(next, setCloud, auth.access_token);
    } catch (error) {
      if (!preset?.builderGroupInviteIds?.length) throw error;
      alert("Group invites were held because the competition cloud save failed. Send them from Groups once the competition is saved.");
      return;
    }
    void onCloudSaved?.();
  }
  const knownIds = new Set([
    ...(state.contacts?.[me?.id] || []),
    ...state.comps
      .filter((c) => (c.entries || []).includes(me?.id))
      .flatMap((c) => c.entries || []),
  ]);
  knownIds.delete(me?.id);
  const known = state.players.filter((p) => knownIds.has(p.id) && !p.guest);
  async function sendInvite() {
    if (!existing || !invite) return;
    const next = {
      ...state,
      comps: state.comps.map((c) =>
        c.id === existing.id
          ? { ...c, invites: [...new Set([...(c.invites || []), invite])] }
          : c,
      ),
    };
    setState(next);
    setInvite("");
    if (CLOUD && auth?.access_token)
      await saveCloud(next, setCloud, auth.access_token);
  }
  async function addGuest() {
    if (!existing||guestBusyRef.current) return;
    if(rosterPolicy.restricted)return alert('Add golfers through the league or fixture organiser setup.');
    if (!guestName.trim()) return alert("Enter the golfer’s name.");
    const hi = Number(guestHi);
    if (!Number.isFinite(hi) || hi < -10 || hi > 54)
      return alert(
        "Enter a valid Handicap Index. Use a negative number for a plus handicap, e.g. -2.4 = +2.4.",
      );
    const previous=pendingGuestRef.current;
    const g=previous&&previous.name===guestName.trim()&&previous.hi===hi?previous:{id:'unclaimed-'+uid(),name:guestName.trim(),hi,unclaimed:true,placeholder:true,guest:false,claimToken:null,authUserId:null,createdBy:me?.id||null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
    pendingGuestRef.current=g;guestBusyRef.current=true;setGuestBusy(true);
    try{
      if(CLOUD&&auth?.access_token){
        await saveCloud({...state,players:state.players.some(p=>p.id===g.id)?state.players:[...state.players,g]},setCloud,auth.access_token);
        setState(previous=>({...previous,players:previous.players.some(p=>p.id===g.id)?previous.players:[...previous.players,g]}));
        const result=await runGroupAction('ggc_group_add_temporary_golfer',{p_group_id:existing.societyId,p_player_id:g.id},setCloud);
        if(!result.group)throw Error('GGC_GROUP_REFRESH_DEFERRED');
        if(onAuthoritativeGroup){const refreshed=await onAuthoritativeGroup(result.group);if(!refreshed?.members?.includes(g.id))throw Error('GGC_GROUP_REFRESH_DEFERRED')}
      }else setState(previous=>({...previous,players:previous.players.some(p=>p.id===g.id)?previous.players:[...previous.players,g],societies:previous.societies.map(s=>s.id===existing.societyId?{...s,members:[...new Set([...(s.members||[]),g.id])]}:s)}));
      setEntrantIds(previous=>[...new Set([...previous,g.id])]);setGuestName('');setGuestHi('');pendingGuestRef.current=null;
    }catch(error){alert('Could not finish adding this golfer. Retry to continue with the same profile. '+groupActionMessage(error))}
    finally{guestBusyRef.current=false;setGuestBusy(false)}
  }
  async function shareUnclaimed(p) {
    try{
      let token=p.claimToken;
      if(CLOUD&&auth?.access_token){const{data,error}=await supabase.rpc('ggc_prepare_golfer_signup_link',{p_player_id:p.id});if(error)throw error;token=data?.token}
      if(!token)throw Error('Connect to GGC to prepare this signup link.');
      const url=`${location.origin}/?claim=${encodeURIComponent(token)}`,text=`Join Golf Gain Comps as ${p.name}. Claim the player profile already created for you: ${url}`;
      if(navigator.share)await navigator.share({title:'Golf Gain Comps',text,url});else{await navigator.clipboard.writeText(text);alert('Claim invite copied.')}
      if(CLOUD&&auth?.access_token){const{error}=await supabase.rpc('ggc_mark_golfer_signup_link_shared',{p_player_id:p.id,p_token:token});if(error)throw error}
    }catch(error){if(error?.name!=='AbortError')alert(error?.message||'Could not prepare the signup link. Please retry.')}
  }
  const selectedFormat = formats.find((f) => f[0] === format);
  return (
    <Modal
      className="ggcCompetitionDisplay competitionEditModal"
      close={closeDraft}
      title={existing ? "Edit competition" : "Create competition"}
    >
      <label>
        Group
        <select
          value={compSocietyId}
          onChange={(e) => {
            setCompSocietyId(e.target.value);
            setLeagueId("");setPairs([]);setRoundGroups([]);setEntrantIds([]);
          }}
          disabled={!!existing || !!preset?.builderTemplateId || rosterPolicy.fixture || !!preset?.leagueId || batchMode}
        >
          <option value="">Choose a group</option>
          {availableSocieties.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <small>
          {existing
            ? "A competition stays with the group it was created under."
            : preset?.builderTemplateId
              ? "Selected in Competition Builder."
              : "Choose which group this competition belongs to."}
        </small>
      </label>
      <label>
        League
        <select value={leagueId} disabled={rosterPolicy.fixture||!!(existing?.leagueId&&rosterPolicy.fixedLeague)} onChange={(e) => {const next=e.target.value;setLeagueId(next);setPairs([]);setRoundGroups([]);setEntrantIds(next?(state.leagues.find(l=>l.id===next)?.memberIds||[]):[])}}>
          <option value="">None</option>
          {availableLeagues.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <small>
          {leagueId
            ? "Linked to this League. Its OOM/counting rules are inherited automatically."
            : "Not scoring in a League."}
        </small>
      </label>
      {batchMode ? (
        <div className="card">
          <small>LEAGUE</small>
          <h3>{name}</h3>
          <p className="muted">
            GGC will use this League name automatically and add Week 1, Week 2
            and so on when the competitions are created.
          </p>
        </div>
      ) : (
        <label>
          Competition name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your competition name"
          />
        </label>
      )}
      <label>
        Format
        <div className="inviteRow">
          <select
            value={format}
            disabled={rosterPolicy.fixture||isSwindle(selectedLeague)}
            onChange={(e) => {
              const v = e.target.value;
              if(!rosterPolicy.readOnly&&!rosterPolicy.started){if(isPairCompetition(v)!==isPairCompetition(format))setPairs([]);if(isGroupFormat(v)!==isGroupFormat(format)||isPairCompetition(v)!==isPairCompetition(format))setRoundGroups([])}
              setFormat(v);
              setHandicapAllowance(FORMAT_RULES[v]?.defaultAllowance ?? 100);
              setShowFormatInfo(false);
            }}
          >
            {["Individual", "Pairs", "Group"].map((cat) => (
              <optgroup key={cat} label={cat}>
                {formats
                  .filter(
                    (f) =>
                      f[4] === cat &&
                      (!new Set(["4bbb", "aggregate-pairs", "4bbb-match", "scramble-standard"]).has(f[0]) || existing?.format === f[0]),
                  )
                  .map((f) => (
                    <option key={f[0]} value={f[0]}>
                      {f[1]}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <button
            type="button"
            className="secondary"
            aria-label="Competition format information"
            onClick={() => setShowFormatInfo((v) => !v)}
          >
            ⓘ
          </button>
        </div>
        <small>
          {formats.find((f) => f[0] === format)?.[2]}{" "}
          {FORMAT_RULES[format]?.verified
            ? "Scoring enabled"
            : "· Scoring workflow not yet enabled"}
        </small>
      </label>
      {showFormatInfo && (
        <FormatRulesPanel format={format} rule={FORMAT_RULES[format]} label={selectedFormat?.[1]} allowance={handicapAllowance} competition={{minimumDrivesPerPlayer}}/>
      )}
      {!isSwindle(selectedLeague) && format !== "gross-stroke" &&
        !(format === "eclectic" && eclecticScoring === "gross") &&
        !["scramble","scramble-standard","pairs-scramble","florida","foursomes","greensomes","gruesomes","pinehurst","foursomes-match"].includes(format) && (
        <label>
          Handicap allowance %
          <input
            type="number"
            min="0"
            max="100"
            step="1"
            value={handicapAllowance}
            onChange={(e) => setHandicapAllowance(e.target.value)}
          />
          <small>
            Default for {formats.find((f) => f[0] === format)?.[1]} is{" "}
            {FORMAT_RULES[format]?.defaultAllowance ?? 100}%. You can override
            it for this Competition. Plus handicaps move towards zero when an
            allowance below 100% is applied.
          </small>
        </label>
      )}
      {format!=='eclectic'&&(!existing&&!leagueId&&!preset?.matchplaySeriesId&&!preset?.teamEventId&&!preset?.interClubSeriesId||existing?.competitionRulesVersion===2)&&<label>Tied prizes<select value={resultTiePolicy} disabled={rosterPolicy.started||moneyLocked} onChange={e=>setResultTiePolicy(e.target.value)}><option value="share">Share tied places</option><option value="countback">Countback, then share if still tied</option></select><small>Choose before scoring starts.</small></label>}
      {['scramble','scramble-standard','pairs-scramble','florida'].includes(format) && <label>Scramble ranking<select value={scrambleRanking} disabled={rosterPolicy.started} onChange={e=>setScrambleRanking(e.target.value)}><option value="countback">Whole-number net score, then countback</option><option value="decimal">Decimal net score (1 decimal), then countback</option></select><small>Choose before scoring begins.</small></label>}
      {GHOST_SCRAMBLE_FORMATS.has(format)&&<><label className="check"><input type="checkbox" checked={scrambleGhostEnabled} disabled={rosterPolicy.started} onChange={e=>setScrambleGhostEnabled(e.target.checked)}/>{format==='pairs-scramble'?'Allow solo golfer with ghost partner':'Allow rotating ghost golfer for three-player teams'}</label><small>{format==='pairs-scramble'?'A solo golfer plays both balls. The ghost has the same course handicap and its own drive count.':'Three real golfers rotate the fourth slot every hole. Ghost uses the average course handicap.'} No ghost prize or entry fee. Set before play begins.</small></>}
      {['scramble','scramble-standard','pairs-scramble','florida'].includes(format) && (
        <label>
          Minimum selected drives per golfer
          <input type="number" min="0" max={maximumMinimumDrives(holesMode,format==='pairs-scramble'?2:(rosterPolicy.readOnly||pairingMode==='preset')&&(rosterPolicy.readOnly?rosterPolicy.roundGroups:roundGroups)?.length?Math.max(...(rosterPolicy.readOnly?rosterPolicy.roundGroups:roundGroups).map(g=>(g.playerIds||[]).length)):4)} step="1" value={minimumDrivesPerPlayer} onChange={e=>setMinimumDrivesPerPlayer(e.target.value)}/>
          <small>Set 0 when there is no minimum. The live scorecard records whose drive was selected on every hole and shows running totals.</small>
        </label>
      )}
      {["scramble","scramble-standard","pairs-scramble","florida","foursomes","greensomes","gruesomes","pinehurst","foursomes-match"].includes(format) && (
        <div className="card"><b>AUTOMATIC TEAM HANDICAP</b><p className="muted">{FORMAT_RULES[format]?.defaultAllowance?`${FORMAT_RULES[format].defaultAllowance}% Playing Handicap.`:'GGC calculates the format-specific team allowance automatically.'}</p></div>
      )}
      {format === "eclectic" && eclecticScoring === "gross" && (
        <div className="card"><b>GROSS ECLECTIC</b><p className="muted">The final card uses the lowest gross score achieved on each hole, so no handicap allowance is deducted.</p></div>
      )}
      {format === "gross-stroke" && (
        <div className="card">
          <b>SCRATCH FORMAT</b>
          <p className="muted">Gross Stroke Play uses no handicap allowance.</p>
        </div>
      )}
      {format === "max-score" && (
        <>
          <label>
            Maximum score rule
            <select
              value={maxScoreMode}
              onChange={(e) => setMaxScoreMode(e.target.value)}
            >
              <option value="fixed">Fixed score per hole</option>
              <option value="double-par">Double par</option>
              <option value="net-double-bogey">Net double bogey</option>
            </select>
          </label>
          {maxScoreMode === "fixed" && (
            <label>
              Maximum strokes per hole
              <input
                type="number"
                min="4"
                max="20"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {format === "modified-stableford" && (
        <div className="card">
          <h3>MODIFIED POINTS</h3>
          <p className="muted">
            Set the points for each nett result. Double bogey also applies to
            anything worse.
          </p>
          {[
            ["albatross", "Albatross or better"],
            ["eagle", "Eagle"],
            ["birdie", "Birdie"],
            ["par", "Par"],
            ["bogey", "Bogey"],
            ["double", "Double bogey or worse"],
          ].map(([k, l]) => (
            <label key={k}>
              {l}
              <input
                type="number"
                value={modifiedPoints[k]}
                onChange={(e) =>
                  setModifiedPoints((x) => ({ ...x, [k]: +e.target.value }))
                }
              />
            </label>
          ))}
        </div>
      )}
      {format === "eclectic" && (
        <>
          <label>
            Number of rounds
            <input
              type="number"
              min="2"
              max="20"
              value={eclecticRounds}
              onChange={(e) => setEclecticRounds(e.target.value)}
            />
          </label>
          <label>
            Eclectic result
            <select
              value={eclecticScoring}
              onChange={(e) => setEclecticScoring(e.target.value)}
            >
              <option value="gross">Gross best-hole aggregate</option>
              <option value="nett">Nett best-hole aggregate</option>
            </select>
            <small>Gross is recommended. GGC preserves every submitted round and builds one card from each golfer&apos;s best score on every hole.</small>
          </label>
        </>
      )}
      {batchMode && batchRoundCourses && <div className="card"><h3>Round courses and tees</h3><RoundCourseFields courses={state.courses} value={batchRoundCourses} onChange={setBatchRoundCourses} templateId={selectedLeague?.builderTemplateId} fixedCount /></div>}
      {!(batchMode && batchRoundCourses) && <>
      <label>
        Course
        <select
          value={course}
          onChange={(e) => {
            setCourse(e.target.value);
            setTee("");
          }}
        >
          <option value="">Choose a course</option>
          {state.courses.filter(courseSelectable).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tees
        <select
          value={tee}
          disabled={!course}
          onChange={(e) => setTee(e.target.value)}
        >
          <option value="">Choose a tee</option>
          {state.courses
            .find((x) => x.id === course)
            ?.tees.map((t) => (
              <option key={t.id}>{t.name}</option>
            ))}
        </select>
      </label>
      </>}
      <label>
        Holes
        <select
          value={holesMode}
          disabled={isSwindle(selectedLeague)||!!(existing?.matchplayLeg || preset?.matchplayLeg)}
          onChange={(e) => {
            setHolesMode(e.target.value);
            if (e.target.value !== "18") setPayoutMode("winner");
          }}
        >
          <option value="18" disabled={nineHoleCourse}>18 holes</option>
          <option value="front9">{nineHoleCourse?'9 holes — full course':'9 holes — Front 9'}</option>
          <option value="back9" disabled={nineHoleCourse}>9 holes — Back 9</option>
        </select>
        <small>
          {nineHoleCourse?'This nine-hole course uses its published nine-hole rating, slope and SI 1–9.':"For 9-hole comps on an 18-hole course, GGC scores the selected nine using the tee’s normal 18-hole stroke indexes."}
        </small>
      </label>
      {isSwindle(selectedLeague)&&(()=>{const r={...swindleRules(selectedLeague),...swindleFinancialRules(selectedLeague,existing||preset||{})};return <div className="card"><h3>ROLL-UP HANDICAPS & MONEY</h3><p>{r.allowance}% starting allowance. Entry £{(r.entryPence/100).toFixed(2)}; first visit £{(r.firstEntryPence/100).toFixed(2)}. Prizes: Overall {r.overallPercent}%, Front 9 {r.frontPercent}%, Back 9 {r.backPercent}%.</p><p>{r.prizeOverlap==='allow'?'Multiple prizes allowed.':'One prize per golfer.'} {r.cutBasis==='category-winners'?'Handicap cuts use result categories independently of cash prizes.':'Handicap cuts follow prize winners.'} Overall cut {r.winnerCut}; Front 9 {r.frontCut??r.nineCut}; Back 9 {r.backCut??r.nineCut}.</p><p>Configure the Roll-up’s options, attendance, playing groups and fees in Manage Competition.</p></div>})()}
      <div className="grid">
        {format==='eclectic'&&!batchMode&&!leagueId&&<label className="check" style={{gridColumn:'1 / -1'}}>
          <input type="checkbox" checked={chargeStarts} disabled={moneyLocked&&paidEclectic(existing)} onChange={e=>setChargeStarts(e.target.checked)}/>
          Charge per golfer per day started
        </label>}
        {dailyMoney&&<div style={{gridColumn:'1 / -1'}}><EclecticMoneySettings fee={dailyFee} onFee={setDailyFee} settings={dailyPrizes} onChange={setDailyPrizes} locked={moneyLocked} runningCosts={runningCosts} onRunningCosts={setRunningCosts}/></div>}
        {!dailyMoney&&!isSwindle(selectedLeague)&&<label>
          Entry fee per player (£)
          <input
            type="number"
            min="0"
            step="0.01"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </label>}
        {!dailyMoney&&!isSwindle(selectedLeague)&&!leagueId&&<label>Running costs per player (£)<input type="number" min="0" max={fee||0} step="0.01" value={runningCosts} onChange={e=>setRunningCosts(e.target.value)}/><small>Prize contribution: {pounds(Math.max(0,Math.round((Number(fee||0)-Number(runningCosts||0))*100)))} per golfer. Running costs are included in the full entry fee.</small></label>}
        {!dailyMoney&&<label>
          Duration
          <select
            value={durationChoice}
            onChange={(e) => setDurationChoice(e.target.value)}
          >
            <option value="1">1 day</option>
            <option value="2">2 days</option>
            <option value="3">3 days</option>
            <option value="7">1 week</option>
            <option value="custom">Custom</option>
          </select>
        </label>}
      </div>
      {!dailyMoney&&!isSwindle(selectedLeague)&&<div className="card">
        <label className="check">
          <input
            type="checkbox"
            checked={twoClub}
            onChange={(e) => setTwoClub(e.target.checked)}
          />{" "}
          2s Club
        </label>
        {twoClub && (
          <label>
            £ per golfer for 2s
            <input
              type="number"
              min="0"
              step="0.5"
              value={twoFee}
              onChange={(e) => setTwoFee(e.target.value)}
            />
            <small>
              The 2s pot is this amount × all competition entrants. Every gross
              2 earns one equal share.
            </small>
          </label>
        )}
      </div>}
      {!dailyMoney&&durationChoice === "custom" && (
        <label>
          Custom duration (days)
          <input
            type="number"
            min="1"
            step="1"
            value={customDays}
            onChange={(e) => setCustomDays(e.target.value)}
          />
        </label>
      )}
      <div className="card liveLeaderboardSetting">
        <label className="check">
          <input
            type="checkbox"
            checked={showLiveLeaderboard}
            onChange={(e) => setShowLiveLeaderboard(e.target.checked)}
          />{" "}
          Show live leaderboard
        </label>
        <small>
          Show the live leaderboard and share icon on the competition card.
          Existing competitions stay visible unless you turn this off.
        </small>
      </div>
      <h3>ROUND SCHEDULE</h3>
      {batchMode?<RoundScheduleFields rows={batchSchedule} onChange={setBatchSchedule}/>:format==='eclectic'?<>
        {!roundSchedule.length?<button type="button" className="secondary" onClick={()=>setRoundSchedule(Array.from({length:Math.min(20,Math.max(2,+eclecticRounds||3))},(_,i)=>(dailyMoney?entryDay:defaultDay)(i,startAt)))}>SET INDIVIDUAL DAYS & TIMES</button>:<>
        <RoundScheduleFields focusRoundId={initialRoundId} uk={dailyMoney} rows={roundSchedule} onChange={setRoundSchedule}/>
        {roundSchedule.length!==Math.max(2,+eclecticRounds||3)&&<button type="button" className="secondary" onClick={()=>setRoundSchedule(Array.from({length:Math.min(20,Math.max(2,+eclecticRounds||3))},(_,i)=>roundSchedule[i]||(dailyMoney?entryDay:defaultDay)(i,startAt)))}>UPDATE NUMBER OF DAYS</button>}
        </>}
      </>:<label>Scoring closes<input type="datetime-local" value={explicitEnd?toLocalDateTime(explicitEnd):''} onChange={e=>setExplicitEnd(e.target.value)}/><small>Set an exact closing time, or leave blank to use the duration.</small></label>}
      {!dailyMoney&&existing&&!['draft','scheduled'].includes(effectiveCompStatus(existing))&&<label>Scoring opens<input type="datetime-local" value={startAt} onChange={e=>setStartAt(e.target.value)}/></label>}
      {<><label>Provisional scoring<select value={releaseMode} onChange={e=>{setReleaseMode(e.target.value);setReleaseDirty(true)}}><option value="off">Off — show full scores</option><option value="manual">Manual release</option><option value="scheduled">Scheduled release</option></select><small>Players see provisional results until the organiser releases full scores.</small></label>{releaseMode!=='off'&&<HiddenHolePicker competition={{holesMode,courseSnapshot:buildCourseSnapshot(state.courses.find(x=>x.id===course),tee)||existing?.courseSnapshot}} value={releaseHidden} onChange={holes=>{setReleaseHidden(holes);setReleaseDirty(true)}}/>}{releaseMode==='scheduled'&&(releaseDirty||!liveExisting?.leagueId)&&<label>Release full scores (UK time)<input type="datetime-local" value={releaseDate} onChange={e=>{setReleaseDate(e.target.value);setReleaseDirty(true)}}/></label>}</>}
      {existing&&releaseDirty&&<><button type="button" className="primary" disabled={releaseBusy||holesMode!==liveExisting?.holesMode} onClick={async()=>{
        setReleaseBusy(true);setReleaseError('');
        try{
          const next=updateResultsReleaseSettings(state,existing.id,[me?.id,auth?.user?.id],releaseMode,releaseDate,releaseHidden??undefined,existing.resultsEmbargo);
          if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token,{releaseCompId:existing.id});
          setState(current=>({...current,comps:current.comps.map(q=>q.id===existing.id?{...q,resultsEmbargo:next.comps.find(x=>x.id===q.id).resultsEmbargo}:q)}));close();
        }catch(error){setReleaseError(error.message||'Release settings were not saved. Please retry.')}finally{setReleaseBusy(false)}
      }}>{releaseBusy?'SAVING…':'SAVE PROVISIONAL SETTINGS ONLY'}</button>{releaseError&&<p role="alert">{releaseError}</p>}</>}
      {!releaseDirty&&releaseMode==='scheduled'&&liveExisting?.leagueId&&(liveExisting.resultsEmbargo?.enabled||state.leagues.some(l=>l.id===liveExisting.leagueId&&(l.builderTemplateId==='winter-league-farthingstone'||l.handicapSettings?.mode==='team-performance')))&&!['cancelled','deleted'].includes(liveExisting.status)&&<FullResultsReleaseEditor comp={liveExisting} onSave={async(value,expected)=>{
        const next=updateFullResultsRelease(state,liveExisting.id,me?.id,value,expected);
        setState(next);
        if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token,{releaseCompId:liveExisting.id});
        close();
      }}/>}
      {(!existing ||
        ["draft", "scheduled"].includes(effectiveCompStatus(existing))) && (
        <>
          <h3>COMPETITION LAUNCH</h3>
          <label>
            Start competition
            <select
              value={startMode}
              onChange={(e) => setStartMode(e.target.value)}
            >
              <option value="draft">Save as Draft</option>
              {dailyMoney?<option value="now">Use daily schedule</option>:<option value="now">Start Now</option>}
              {(!dailyMoney||startMode==='scheduled')&&<option value="scheduled">Schedule</option>}
            </select>
            <small>
              Drafts cannot be scored. Scheduled competitions go Live
              automatically at their start time and close when their duration
              ends.
            </small>
          </label>
          {!dailyMoney && startMode === "scheduled" && (
            <label>
              Launch date & time
              <input
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {!dailyMoney&&!isSwindle(selectedLeague)&&<>
      <label className="check">
        <input
          type="checkbox"
          checked={separate}
          onChange={(e) => setSeparate(e.target.checked)}
        />{" "}
        Keep each day's money separate
      </label>
      <h3>PRIZE POT WEIGHTING</h3>
      <label>
        Prize pot option
        <select
          value={payoutMode}
          onChange={(e) => setPayoutMode(e.target.value)}
        >
          <option value="winner">Overall winner — 100%</option>
          {holesMode === "18" && (
            <option value="thirds">Overall / Front 9 / Back 9 — ⅓ each</option>
          )}
        </select>
        <small>
          {payoutMode === "thirds"
            ? "Overall 33.34% · Front 9 33.33% · Back 9 33.33%"
            : "Overall 100%"}{" "}
          — always totals exactly 100%.
        </small>
      </label>
      <h3>OVERALL PRIZE SPLIT</h3>
      <label>
        Overall places paid
        <select
          value={splitMode}
          onChange={(e) => setSplitMode(e.target.value)}
        >
          <option value="winner">Winner takes all — 100%</option>
          <option value="top2">Top 2 — 70% / 30%</option>
          <option value="top3">Top 3 — 60% / 30% / 10%</option>
        </select>
        <small>
          {splitMode === "top3"
            ? "1st 60% · 2nd 30% · 3rd 10%"
            : splitMode === "top2"
              ? "1st 70% · 2nd 30%"
              : "1st 100%"}
          .
        </small>
      </label>
      </>}
      {rosterPolicy.readOnly&&<div className="card competitionPairings"><h3>{rosterPolicy.source==='league'?'TEAMS SET BY LEAGUE':'GOLFERS & TEAMS SET BY FIXTURE'}</h3><p className="muted">{rosterPolicy.source==='league'?'These teams come from the league setup. Manage team membership there; existing rounds keep their saved teams after play starts.':'Manage the assigned line-up in the fixture or event organiser screen.'}</p>{(rosterPolicy.pairs.length?rosterPolicy.pairs:rosterPolicy.roundGroups).map(t=><p key={t.id}><b>{t.name||pairDisplayName({ids:t.ids||t.playerIds},state)}</b><small>{(t.ids||t.playerIds||[]).map(id=>state.players.find(p=>p.id===id)?.name||'Golfer').join(' + ')}</small></p>)}{!rosterPolicy.pairs.length&&!rosterPolicy.roundGroups.length&&<p>{rosterPlayers.map(p=>p.name).join(', ')}</p>}</div>}
      {!rosterPolicy.readOnly&&<CompetitionRosterEditor players={rosterPlayers} entries={[...new Set([...entrantIds,...(isPairCompetition(format)?pairs.flatMap(p=>p.ids||[]):[])])]} assignedIds={isPairCompetition(format)?pairs.flatMap(p=>p.ids||[]):[]} onEntries={setEntrantIds} teams={roundGroups} onTeams={setRoundGroups} ghostEnabled={scrambleGhostEnabled} teamMinimums={scrambleTeamMinimumDrives} onTeamMinimum={(id,value)=>setScrambleTeamMinimumDrives(old=>{const next={...old};if(value==='')delete next[id];else next[id]=Number(value);return next})} defaultMinimum={minimumDrivesPerPlayer} holesMode={holesMode} holeCount={state.courses.find(x=>x.id===course)?.tees?.find(t=>t.name===tee)?.holes?.length||18} teamFormat={isGroupFormat(format)&&!isPairCompetition(format)} format={format} started={rosterPolicy.started} pairingMode={pairingMode} onMode={value=>{setPairingMode(value);if(value==='on-day'&&!rosterPolicy.started)setRoundGroups([])}}/>}
      {!rosterPolicy.readOnly&&isPairCompetition(format) && format !== "blind-pairs" && (
        <div className="card competitionPairings">
          <h3>PAIRINGS</h3>
          <label>
            Pairing setup
            <select
              value={pairingMode}
              disabled={rosterPolicy.started}
              onChange={(e) => setPairingMode(e.target.value)}
            >
              <option value="on-day">Pair on the day</option>
              <option value="preset">Preset pairs</option>
            </select>
          </label>
          <p className="muted">
            {pairingMode === "preset"
              ? "Set partners before play. Pair names are optional — otherwise GGC uses Player A + Player B."
              : "Golfers can choose partners when starting their scorecard. You can still add any known pairs below."}
          </p>
          <input
            value={pairName}
            onChange={(e) => setPairName(e.target.value)}
            placeholder="Pair name (optional)"
          />
          <div className="inviteRow">
            <select value={pairA} onChange={(e) => setPairA(e.target.value)}>
              <option value="">Golfer 1…</option>
              {availablePairGolfers.filter(p=>p.id!==pairB).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select value={pairB} onChange={(e) => setPairB(e.target.value)}>
              <option value="">Golfer 2…</option>{format==='pairs-scramble'&&scrambleGhostEnabled&&<option value="__ggc_ghost__">Ghost partner (solo)</option>}
              {availablePairGolfers.filter(p=>p.id!==pairA).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button
              type="button"
              className="secondary"
              disabled={rosterPolicy.started||!pairA||!pairB||pairA===pairB||(pairB==='__ggc_ghost__'&&!(format==='pairs-scramble'&&scrambleGhostEnabled))}
              onClick={() => {
                const solo=pairB==='__ggc_ghost__'&&format==='pairs-scramble'&&scrambleGhostEnabled;
                if (!pairA || !pairB || pairA===pairB || !(solo?[pairA]:[pairA,pairB]).every(id=>availablePairGolfers.some(p=>p.id===id))) return;
                setPairs((x) => [
                  ...x,
                  { id: uid(), name: pairName.trim(), ids: solo?[pairA]:[pairA, pairB], ...(solo?{ghostGolfer:true}:{}) },
                ]);
                setPairA("");
                setPairB("");
                setPairName("");
              }}
            >
              ADD PAIR
            </button>
          </div>
          {pairs.map((pr, i) => (
            <div className="memberRow" key={pr.id || i}>
              <span>
                <b>{pairDisplayName(pr, state)}</b>
              </span>
              <button
                type="button"
                className="mini danger"
                disabled={rosterPolicy.started}
                onClick={() => setPairs((x) => x.filter((_, j) => j !== i))}
              >
                REMOVE
              </button>
            </div>
          ))}
          <small>Save Changes after editing pairings. Golfers assigned to a pair are added to this competition.</small>
        </div>
      )}
      {existing && format === "blind-pairs" && (
        <div className="card">
          <h3>BLIND PAIRS</h3>
          <p className="muted">
            The draw uses entered golfers. Pairings can be revealed from the
            leaderboard after everyone has played.
          </p>
        </div>
      )}
      {existing && !rosterPolicy.restricted && (
        <div className="card">
          <h3>ADD GOLFER</h3>
          <p className="muted">
            Add someone who does not have a GGC account yet. They can play now
            and claim this same profile later.
          </p>
          <div className="grid">
            <label>
              Name
              <input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Name"
              />
            </label>
            <label>
              Handicap Index
              <input
                type="number"
                step="0.1"
                value={guestHi}
                onChange={(e) => setGuestHi(e.target.value)}
                placeholder="e.g. 14.2"
              />
            </label>
          </div>
          <button type="button" className="secondary" disabled={guestBusy} onClick={addGuest}>
            <UserPlus /> ADD GOLFER
          </button>
          {(liveExisting?.entries || [])
            .map((id) => state.players.find((p) => p.id === id))
            .filter((p) => p && (p.unclaimed || p.placeholder || p.guest))
            .map((p) => (
              <div className="memberRow" key={p.id}>
                <span>
                  <b>{p.name}</b>
                  <small>HI {formatHI(p.hi)} · INVITE NOT CLAIMED</small>
                </span>
                <button
                  type="button"
                  className="mini secondary"
                  onClick={() => shareUnclaimed(p)}
                >
                  SHARE INVITE
                </button>
                <button
                  type="button"
                  className="mini danger"
                  onClick={async () => {
                    if(rosterPolicy.started)return alert('This round has started. Keep its golfers unchanged.');
                    setEntrantIds(ids=>ids.filter(id=>id!==p.id));
                    setPairs(items=>items.filter(pair=>!(pair.ids||[]).includes(p.id)));
                    setRoundGroups(items=>items.filter(team=>!(team.playerIds||[]).includes(p.id)));
                  }}
                >
                  REMOVE
                </button>
              </div>
            ))}
        </div>
      )}
      {existing && !rosterPolicy.restricted && (
        <>
          <h3>INVITE PLAYERS</h3>
          {known.length ? (
            <div className="inviteRow">
              <select
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
              >
                <option value="">Previously played with…</option>
                {known
                  .filter(
                    (p) =>
                      !(liveExisting?.entries || []).includes(p.id) &&
                      !(liveExisting?.invites || []).includes(p.id),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.guest ? " (Guest)" : ""} · HI {formatHI(p.hi)}
                    </option>
                  ))}
              </select>
              <button
                className="secondary"
                onClick={sendInvite}
                disabled={!invite}
              >
                <UserPlus /> INVITE
              </button>
            </div>
          ) : (
            <p className="muted">
              People you play with will appear here for future invitations.
            </p>
          )}
        </>
      )}
      <button className="primary" onClick={save}>
        <Trophy />
        {existing ? "SAVE CHANGES" : "CREATE COMPETITION"}
      </button>
      {existing && (
        <LifecycleControls
          c={existing}
          state={state}
          setState={setState}
          society={society}
          me={me}
          auth={auth}
          setCloud={setCloud}
          close={close}
        />
      )}
    </Modal>
  );
}
function LifecycleControls({
  c,
  state,
  setState,
  society,
  me,
  auth,
  setCloud,
  close,
}) {
  const admin =
    !!me &&
    (society?.ownerId === me.id || (society?.admins || []).includes(me.id));
  const creator = c.createdBy === me?.id;
  const canManage = admin || creator;
  const status = effectiveCompStatus(c);
  async function act(next, label) {
    if (!canManage) return;
    const deleting = next === "deleted";
    if((deleting||next==='cancelled') && paidEclectic(c) && state.cards.some(card=>card.compId===c.id))return alert("Paid starts and submitted cards are protected.");
    const warning = deleting
      ? "Delete this competition permanently? Its scorecards, entries, leaderboard and money data will be removed. This cannot be undone."
      : next === "cancelled"
        ? "Cancel this competition? It will award no results, OOM points or prize money."
        : next === "completed"
          ? "End this competition and freeze normal scoring?"
          : next === "live"
            ? paidEclectic(c) ? "Activate the saved daily schedule?" : "Make this competition Live now? Its duration will start now."
            : "Change competition status?";
    if (!confirm(warning)) return;
    const now = new Date();
    if (deleting) {
      const removedCards = state.cards.filter((card) => card.compId === c.id);
      const audit = {
        id: uid(),
        societyId: c.societyId,
        compId: c.id,
        action: label,
        editedById: me?.id,
        editedByName: me?.name || "Unknown",
        at: now.toISOString(),
        before: {
          status,
          name: c.name,
          cardIds: removedCards.map((card) => card.id),
        },
        after: { deleted: true },
      };
      const nextState = {
        ...state,
        deletedCompIds: [...new Set([...(state.deletedCompIds || []), c.id])],
        deletedCardIds: [
          ...new Set([
            ...(state.deletedCardIds || []),
            ...removedCards.map((card) => card.id),
          ]),
        ],
        comps: state.comps.filter((q) => q.id !== c.id),
        cards: state.cards.filter((card) => card.compId !== c.id),
        audit: [...(state.audit || []), audit],
      };
      setState(nextState);
      if (localStorage.getItem("ggc-active-comp") === c.id)
        localStorage.removeItem("ggc-active-comp");
      close();
      if (CLOUD && auth?.access_token) {
        try {
          await saveCloud(nextState, setCloud, auth.access_token);
        } catch (e) {
          alert(
            "Competition was removed on this device, but the cloud save failed. Please try again.",
          );
        }
      }
      return;
    }
    const duration = Math.max(1, +c.days || 1);
    const patch =
      next === "live" && paidEclectic(c) ? {status:"scheduled",statusChangedAt:now.toISOString(),statusChangedBy:me?.id} : next === "live"
        ? {
            status: "live",
            starts: now.toISOString(),
            ends: new Date(now.getTime() + duration * 86400000).toISOString(),
            statusChangedAt: now.toISOString(),
            statusChangedBy: me?.id,
          }
        : {
            status: next,
            statusChangedAt: now.toISOString(),
            statusChangedBy: me?.id,
          };
    const closingState = next === "completed"
      ? finaliseCompetitionState(c, state, {at: now.toISOString(), by: me?.id, reason: "competition-close"})
      : state;
    const finalisedCards = next === "completed"
      ? (closingState.cards || []).filter(card => card.compId === c.id && card.autoClosedAt === now.toISOString())
      : [];
    let nextState = {
      ...closingState,
      comps: closingState.comps.map((q) => (q.id === c.id ? { ...q, ...patch } : q)),
      audit: [
        ...(state.audit || []),
        {
          id: uid(),
          societyId: c.societyId,
          compId: c.id,
          action: label,
          editedById: me?.id,
          editedByName: me?.name || "Unknown",
          at: now.toISOString(),
          before: { status },
          after: {
            status: next,
            finalisedCardIds: finalisedCards.map(card => card.id),
            generatedNoReturnCount: finalisedCards.reduce((n, card) => n + (card.generatedNoReturnHoles || []).length, 0),
          },
        },
      ],
    };
    if (next === "completed" && c.leagueId) {
      const season = (nextState.leagues || []).find((record) => record.id === c.leagueId && record.seasonRules);
      if (season) nextState = applySeasonProgression(season, nextState);
    }
    setState(nextState);
    close();
    if (CLOUD && auth?.access_token)
      await saveCloud(nextState, setCloud, auth.access_token);
  }
  if (!canManage) return null;
  return (
    <div className="lifecycle">
      <h3>COMPETITION STATUS</h3>
      <p className="muted">
        Draft and Scheduled competitions can be launched early. Live
        competitions can be ended or cancelled. Group Admins can reopen
        completed competitions.
      </p>
      {status === "live" ? (
        <>
          <button
            className="secondary"
            onClick={() => act("completed", "END COMPETITION")}
          >
            <CheckCircle2 /> END COMPETITION
          </button>
          <button
            className="secondary"
            onClick={() => act("cancelled", "CANCEL COMPETITION")}
          >
            <X /> CANCEL COMPETITION
          </button>
          <button
            className="danger"
            onClick={() => act("deleted", "DELETE COMPETITION")}
          >
            <Trash2 /> DELETE COMPETITION
          </button>
        </>
      ) : (
        <>
          {!(paidEclectic(c)&&status!=="draft") && (status === "draft" ||
            status === "scheduled" ||
            (status === "completed" && admin)) && (
            <button
              className="primary"
              onClick={() =>
                act(
                  "live",
                  status === "completed" ? "REOPEN COMPETITION" : "GO LIVE NOW",
                )
              }
            >
              <Flag />{" "}
              {paidEclectic(c)?"ACTIVATE DAILY SCHEDULE":status === "completed" ? "REOPEN COMPETITION" : "GO LIVE NOW"}
            </button>
          )}
          {status !== "cancelled" && status !== "completed" && (
            <button
              className="secondary"
              onClick={() => act("cancelled", "CANCEL COMPETITION")}
            >
              <X /> CANCEL COMPETITION
            </button>
          )}
          <button
            className="danger"
            onClick={() => act("deleted", "DELETE COMPETITION")}
          >
            <Trash2 /> DELETE COMPETITION
          </button>
        </>
      )}
    </div>
  );
}
function GroupsPage({state,setState,me,setSocId,setTab,setModal,setEditComp,auth,setCloud,hiddenGroups=[],onAuthoritativeGroup,chatUnreadByGroup={}}){
 const mine=state.societies.filter(s=>!hiddenGroups.includes(s.id)&&((s.members||[]).includes(me?.id)||s.ownerId===me?.id||(s.admins||[]).includes(me?.id)));
 const [groupInviteStatus,setGroupInviteStatus]=useState({groupId:null,loaded:false,rows:{}});
 const [chatModeration,setChatModeration]=useState({groupId:null,rows:{}});
 const[chatExpanded,setChatExpanded]=useState(true);
 const groupDraftKey='ggc-groups-selected';const golferDraftKey='ggc-add-golfer-draft';const[selected,setSelectedRaw]=useState(()=>new URLSearchParams(location.search).get('group')||sessionStorage.getItem(groupDraftKey)||null);const setSelected=v=>{setSelectedRaw(v);if(v)sessionStorage.setItem(groupDraftKey,v);else sessionStorage.removeItem(groupDraftKey)};const[manageMember,setManageMember]=useState(null);const[addingGolfer,setAddingGolfer]=useState(()=>!!sessionStorage.getItem(golferDraftKey));const[newGolfer,setNewGolfer]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(golferDraftKey)||'null')||{name:'',hi:'',email:''}}catch{return{name:'',hi:'',email:''}}});const[groupActionBusy,setGroupActionBusy]=useState(false);const groupActionBusyRef=useRef(false);const[pendingGolfer,setPendingGolfer]=useState(null);useEffect(()=>{if(addingGolfer)sessionStorage.setItem(golferDraftKey,JSON.stringify(newGolfer));else sessionStorage.removeItem(golferDraftKey)},[addingGolfer,newGolfer]);const s=state.societies.find(x=>x.id===selected);
 const canSeeInvitations=!!s&&((s.ownerId===me?.id)||(s.admins||[]).includes(me?.id));
 const invitationRefreshKey=s?.updatedAt||'';
 useEffect(()=>{
  let cancelled=false;
  setGroupInviteStatus({groupId:selected,loaded:false,rows:{}});
  if(!selected||!canSeeInvitations||!CLOUD||!auth?.access_token)return ()=>{cancelled=true};
  supabase.rpc('ggc_group_member_invitation_statuses',{p_group_id:selected})
   .then(({data,error})=>{
    if(cancelled)return;
    if(error){console.warn('Group invitation statuses unavailable',error.message);return;}
    setGroupInviteStatus({groupId:selected,loaded:true,rows:Object.fromEntries((data||[]).map(row=>[row.invited_player_id,row]))});
   })
   .catch(error=>{if(!cancelled)console.warn('Group invitation statuses unavailable',error)});
  return ()=>{cancelled=true};
 },[selected,canSeeInvitations,auth?.access_token,invitationRefreshKey]);
 const memberInvitation=playerId=>groupInviteStatus.groupId===selected&&groupInviteStatus.loaded?groupJoinDisplay(groupInviteStatus.rows[playerId]):null;
 useEffect(()=>{
  let cancelled=false;
  setChatModeration({groupId:selected,rows:{}});
  if(!selected||!canSeeInvitations||!CLOUD||!auth?.access_token)return()=>{cancelled=true};
  supabase.rpc('ggc_group_chat_member_mutes',{p_group_id:selected}).then(({data,error})=>{
   if(!cancelled&&!error)setChatModeration({groupId:selected,rows:Object.fromEntries((data||[]).map(x=>[x.player_id,x.muted_until]))});
  }).catch(()=>{});
  return()=>{cancelled=true};
 },[selected,canSeeInvitations,auth?.access_token,invitationRefreshKey]);
 async function changeMemberChatMute(p,minutes){
  try{
   const{error}=await supabase.rpc('ggc_group_chat_mute_member',{p_group_id:selected,p_player_id:p.id,p_minutes:minutes});
   if(error)throw error;
   const{data,error:fetchError}=await supabase.rpc('ggc_group_chat_member_mutes',{p_group_id:selected});
   if(fetchError)throw fetchError;
   setChatModeration({groupId:selected,rows:Object.fromEntries((data||[]).map(x=>[x.player_id,x.muted_until]))});
  }catch(error){alert('Could not update chat mute permission. '+String(error?.message||''));}
 }
 useEffect(()=>{if(selected&&!state.societies.some(x=>x.id===selected))setSelected(null)},[selected,state.societies]);
 function patchSoc(id,fn){setState(x=>({...x,societies:x.societies.map(q=>q.id===id?fn(q):q)}))}
 async function confirmedGroupAction(name,args){if(groupActionBusyRef.current)return false;groupActionBusyRef.current=true;setGroupActionBusy(true);try{const result=await runGroupAction(name,args,setCloud);if(result.group&&onAuthoritativeGroup)await onAuthoritativeGroup(result.group);return true}catch(error){alert(groupActionMessage(error));return false}finally{groupActionBusyRef.current=false;setGroupActionBusy(false)}}
 async function claimOwner(s){if(!me||(s.members||[]).includes(me.id)===false)return;if(validGroupOwner(s,state))return alert('This Group already has an Owner. Refresh GGC to see the latest Group details.');if(!confirm(`Take ownership of ${s.name}? You will become responsible for this Group and its members.`))return;await confirmedGroupAction('ggc_group_claim_owner',{p_group_id:s.id})}
 async function removeMember(s,p){if(s.ownerId===p.id)return alert('The Owner cannot be removed. Transfer ownership first.');if(!confirm(`Remove ${p.name} from ${s.name}? Their GGC account and previous competition results will be kept.`))return;setManageMember(null);await confirmedGroupAction('ggc_group_remove_member',{p_group_id:s.id,p_player_id:p.id})}
 async function leaveSoc(s){if(s.ownerId===me?.id)return alert('You are the Owner. Transfer ownership to another member before leaving this group.');if(!confirm(`Leave ${s.name}? Your previous competition results will be kept.`))return;const remaining=state.societies.find(q=>q.id!==s.id&&((q.members||[]).includes(me?.id)||q.ownerId===me?.id||(q.admins||[]).includes(me?.id)));if(remaining)localStorage.setItem('ggc-society',remaining.id);await confirmedGroupAction('ggc_group_leave',{p_group_id:s.id})}
 async function transferOwner(s,p){if(!confirm(`Transfer ownership of ${s.name} to ${p.name}?`))return;setManageMember(null);await confirmedGroupAction('ggc_group_transfer_owner',{p_group_id:s.id,p_player_id:p.id})}
 async function toggleAdmin(s,p){if(s.ownerId!==me?.id)return alert('Only the Group Owner can add or remove Admin access.');const is=(s.admins||[]).includes(p.id);setManageMember(null);await confirmedGroupAction('ggc_group_set_admin',{p_group_id:s.id,p_player_id:p.id,p_is_admin:!is})}
 async function saveNewGolfer(s){if(!s||groupActionBusyRef.current)return;const name=String(newGolfer.name||'').trim(),rawHi=String(newGolfer.hi??'').trim().replace(/\\s/g,''),hi=rawHi.startsWith('+')?-Math.abs(parseFloat(rawHi.slice(1))):parseFloat(rawHi),email=String(newGolfer.email||'').trim().toLowerCase();if(!name)return alert('Enter the golfer’s name.');if(newGolfer.hi===''||!Number.isFinite(hi)||hi<-10||hi>54)return alert('Enter a valid Handicap Index.');if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return alert('Enter a valid email address or leave it blank.');const samePending=pendingGolfer&&pendingGolfer.name===name&&pendingGolfer.hi===hi&&pendingGolfer.email===(email||null);const p=samePending?pendingGolfer:{id:'unclaimed-'+uid(),name,hi,email:email||null,emailVerified:false,membershipStatus:'not-invited',unclaimed:true,placeholder:true,guest:false,claimToken:uid()+uid(),authUserId:null,createdBy:me?.id||null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};setPendingGolfer(p);const playerState=state.players.some(item=>item.id===p.id)?state:{...state,players:[...state.players,p]};groupActionBusyRef.current=true;setGroupActionBusy(true);try{if(CLOUD&&auth?.access_token){await saveCloud(playerState,setCloud,auth.access_token);setState(playerState);const result=await runGroupAction('ggc_group_add_temporary_golfer',{p_group_id:s.id,p_player_id:p.id},setCloud);const linked=p.email?await runGroupAction('ggc_link_group_golfer_email',{p_group_id:s.id,p_player_id:p.id},setCloud):result;if((linked.group||result.group)&&onAuthoritativeGroup)await onAuthoritativeGroup(linked.group||result.group)}else setState({...playerState,societies:playerState.societies.map(group=>group.id===s.id?{...group,members:[...new Set([...(group.members||[]),p.id])]}:group)});setPendingGolfer(null);setAddingGolfer(false);setNewGolfer({name:'',hi:'',email:''});sessionStorage.removeItem(golferDraftKey)}catch(error){alert(groupActionMessage(error))}finally{groupActionBusyRef.current=false;setGroupActionBusy(false)}}
 async function editUnclaimedGolfer(p){if(!(p?.unclaimed||p?.placeholder||p?.guest)||p?.authUserId)return;const name=prompt('Golfer name:',p.name);if(name===null||!name.trim())return;const h=prompt('Handicap Index:',p.hi<0?'+'+Math.abs(p.hi):p.hi??'');if(h===null)return;const rawHi=String(h).trim().replace(/\\s/g,'');const hi=rawHi.startsWith('+')?-Math.abs(parseFloat(rawHi.slice(1))):parseFloat(rawHi);if(!Number.isFinite(hi)||hi<-10||hi>54)return alert('Enter a valid Handicap Index, e.g. 5.8, 0.0 or +2.4.');const e=prompt('Optional email address:',p.email||'');if(e===null)return;const email=String(e||'').trim().toLowerCase();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return alert('Enter a valid email address or leave it blank.');const updated={...p,name:name.trim(),hi,email:email||null,emailVerified:false,membershipStatus:p.membershipStatus||'not-invited',updatedAt:new Date().toISOString()};const next={...state,players:state.players.map(x=>x.id===p.id?updated:x)};setState(next);setManageMember(updated);if(CLOUD&&auth?.access_token){await saveCloud(next,setCloud,auth.access_token);if(email){const linked=await runGroupAction('ggc_link_group_golfer_email',{p_group_id:s.id,p_player_id:p.id},setCloud);if(linked.group&&onAuthoritativeGroup)await onAuthoritativeGroup(linked.group);if(linked.playerId&&linked.playerId!==p.id)setManageMember(null)}}}
 async function markSharedInviteSent(p,token){const{data,error}=await supabase.rpc('ggc_mark_golfer_signup_link_shared',{p_player_id:p.id,p_token:token});if(error)throw error;setState(x=>({...x,players:x.players.map(q=>q.id===p.id?data.player:q)}));setManageMember(data.player)}
 async function shareClaimInvite(p){try{const{data,error}=await supabase.rpc('ggc_prepare_golfer_signup_link',{p_player_id:p.id});if(error)throw error;const invite={token:data.token};const updated=data.player;setState(x=>({...x,players:x.players.map(q=>q.id===p.id?updated:q)}));setManageMember(updated);const url=`${location.origin}/?claim=${encodeURIComponent(data.token)}`,text=`You've been invited to Golf Gain Comps as ${p.name}. Open this personal link and ${p.email?'verify '+p.email:'sign in or create your account'} to claim the golfer and Groups already set up for you. ${url}`;if(navigator.share)await navigator.share({title:'Golf Gain Comps invite',text,url});else{await navigator.clipboard.writeText(text);alert('GGC invite copied.')}await markSharedInviteSent(p,invite.token)}catch(error){if(error?.name!=='AbortError')alert(error?.message||'Could not prepare the signup link.')}}
 async function emailClaimInvite(p){if(!(p?.unclaimed||p?.placeholder||p?.guest)||p?.authUserId)return;if(!p.email)return alert('Add an email address before sending the GGC invite.');try{const{data,error}=await supabase.functions.invoke('send-ggc-invite',{body:{playerId:p.id}});if(error||!data?.ok)throw error||new Error(data?.error||'Invite failed');const updated=data.player||{...p,membershipStatus:'invite-sent',inviteSentAt:new Date().toISOString()};setState(x=>({...x,players:x.players.map(q=>q.id===p.id?updated:q)}));setManageMember(updated);alert('GGC invite emailed to '+p.email+'.')}catch(e){alert('The email could not be sent. You can still use SHARE INVITE LINK.')}}
 async function inviteExisting(s,p){if(await confirmedGroupAction('ggc_group_invite_player',{p_group_id:s.id,p_player_id:p.id}))alert(`${p.name} has been added to ${s.name} and can be included in competitions now. They have seven days to accept or decline; after that they stay in the Group and the invitation closes.`)}
 async function respond(inv,accept){if(accept){const group=state.societies.find(q=>q.id===inv.societyId);if(!group?.code)return alert('This Group invite can no longer be used.');try{await runGroupAction('ggc_group_join_code',{p_code:group.code},setCloud)}catch(error){return alert(groupActionMessage(error))}}const next={...state,societyInvites:(state.societyInvites||[]).map(i=>i.id===inv.id?{...i,status:accept?'accepted':'declined',respondedAt:new Date().toISOString()}:i),societies:state.societies};setState(next);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token);location.reload()}
 const pending=pendingGroupInvitations([],state.societyInvites||[],me?.id);
 if(s){const members=validGroupMemberIds(s,state).map(id=>state.players.find(p=>p.id===id)).filter(Boolean);const cs=state.comps.filter(c=>c.societyId===s.id&&c.status!=='deleted');const live=cs.filter(c=>['live','scheduled','draft'].includes(effectiveCompStatus(c)));const past=cs.filter(c=>['completed','cancelled'].includes(effectiveCompStatus(c)));const hasOwner=validGroupOwner(s,state);const admin=(hasOwner&&s.ownerId===me?.id)||(s.admins||[]).includes(me?.id);const owner=hasOwner&&s.ownerId===me?.id;const hiddenForMe=new Set(state.hiddenContacts?.[me?.id]||[]);const candidates=state.players.filter(p=>p.id!==me?.id&&!!p.authUserId&&!p.unclaimed&&!p.placeholder&&!p.guest&&!hiddenForMe.has(p.id)&&!(s.members||[]).includes(p.id)&&state.societies.some(other=>other.id!==s.id&&(other.members||[]).includes(me?.id)&&(other.members||[]).includes(p.id)));return <div className="ggcChatScreen"><div className="ggcChatGroupBar">
  <button className="ggcChatBack" onClick={()=>setSelected(null)} aria-label="All Groups">← <span>GROUPS</span></button>
  <div className="ggcChatGroupIdentity"><b>{s.name}</b><small>Join code · {s.code}</small></div>
  <div className="ggcChatGroupActions">
   {admin&&<button className="ggcChatGroupIcon" aria-label="Group settings" title="Group settings" onClick={()=>{setSocId(s.id);localStorage.setItem('ggc-society',s.id);sessionStorage.setItem(`ggc-settings-section-${s.id}`,'group');setTab('admin')}}><Settings/></button>}
   <button className="ggcChatGroupIcon" aria-label={`Invite golfers to ${s.name}`} title="Invite golfers" onClick={()=>{setSocId(s.id);localStorage.setItem('ggc-society',s.id);setModal('share')}}><Share2/></button>
  </div>
 </div>{!hasOwner&&<div className="card ownerless"><b>THIS GROUP HAS NO OWNER</b><p className="muted">This can happen with an old or legacy Group. Any current member can take ownership.</p><button className="primary" onClick={()=>claimOwner(s)}>TAKE OWNERSHIP</button></div>}<section className={`ggcChatAccordion ${chatExpanded?'expanded':'collapsed'}`} aria-label="Group chat section">
 <button type="button" className="ggcChatAccordionToggle" aria-expanded={chatExpanded} aria-controls="ggc-group-chat-content" onClick={()=>setChatExpanded(v=>!v)}>
  <MessageCircle/><span>GROUP CHAT</span><ChevronRight className="ggcChatAccordionChevron"/>
 </button>
 {chatExpanded&&<div className="ggcChatAccordionContent" id="ggc-group-chat-content"><GroupChat key={s.id} group={s} me={me} client={supabase} memberCount={members.length} isAdmin={admin} scoringState={state}/></div>}
 </section>
 <details className="ggcGroupMemberAccordion">
 <summary><Users/><span>MEMBERS &amp; PERMISSIONS ({members.length})</span></summary>
 <div className="ggcAccordionBody"><p className="ggcAccordionHelp">Owner can mute admins and members. Admins can mute members only.</p>
 {members.length?members.map(p=>{const invitation=memberInvitation(p.id),role=groupRoleLabel(s,p.id);return <div className={`memberRow card ${p.id===me?.id?'memberMe':''} ${invitation?.pending?'memberInvitePending':''}`} key={p.id}><span><b>{p.name} {p.id===me?.id&&<mark>YOU</mark>}</b><small>HI {formatHI(p.hi)}{!p.authUserId&&(p.unclaimed||p.placeholder||p.guest)&&<> · {p.email?'EMAIL ADDED ✅':'EMAIL NEEDED'}</>}</small></span><div className="memberControls"><div className="memberStatusStack"><div className="memberIdentityBadges">{role&&<em>{role}</em>}<em>{ggcAccountLabel(p)}</em></div>{admin&&<small className={`groupJoinStatus ${invitation?.pending?'pending':''}`}>{invitation?.label||'INVITE STATUS UNAVAILABLE'}</small>}</div>{chatModeration.groupId===selected&&chatModeration.rows[p.id]&&<small className="ggcMutedLabel">CHAT MUTED</small>}{admin&&p.id!==me?.id&&<button className="mini secondary" onClick={()=>setManageMember(p)}>MANAGE</button>}{p.id===me?.id&&s.ownerId!==me?.id&&<button className="mini danger" onClick={()=>leaveSoc(s)}>LEAVE</button>}</div></div>}):<Empty text="No members yet."/>}{owner&&members.length===1&&<p className="muted">As the only member and Owner, you cannot leave. Add another member and transfer ownership first.</p>}{admin&&<><SectionTitle a="ADD NEW GOLFER" b="temporary / unclaimed"/>{addingGolfer?<div className="card"><label>Name<input value={newGolfer.name} onChange={e=>setNewGolfer(x=>({...x,name:e.target.value}))} placeholder="Golfer name"/></label><label>Handicap Index<input type="number" step="0.1" value={newGolfer.hi} onChange={e=>setNewGolfer(x=>({...x,hi:e.target.value}))} placeholder="e.g. 14.6"/></label><label>Email (optional)<input type="email" value={newGolfer.email} onChange={e=>setNewGolfer(x=>({...x,email:e.target.value}))} placeholder="golfer@example.com"/></label><button className="primary" onClick={()=>saveNewGolfer(s)}>ADD GOLFER</button><button className="secondary" onClick={()=>setAddingGolfer(false)}>CANCEL</button></div>:<button className="primary" onClick={()=>setAddingGolfer(true)}><Plus/> ADD NEW GOLFER</button>}<SectionTitle a="INVITE EXISTING GOLFER" b="from another shared group"/>{candidates.length?candidates.map(p=><div className="memberRow card" key={p.id}><span><b>{p.name}</b><small>HI {formatHI(p.hi)}</small></span><button className="mini primary" onClick={()=>inviteExisting(s,p)}>INVITE</button></div>):<p className="muted">No eligible golfers found from your other groups.</p>}</>}</div></details>{manageMember&&<Modal close={()=>setManageMember(null)} title={`Manage ${manageMember.name}`}><div className="manageMemberSummary"><b>{manageMember.name}</b><span>HI {formatHI(manageMember.hi)} · {[groupRoleLabel(s,manageMember.id),ggcAccountLabel(manageMember),admin?(memberInvitation(manageMember.id)?.label||'INVITE STATUS UNAVAILABLE'):null].filter(Boolean).join(' · ')}</span></div>{canModerateGroupChat(admin,s,me?.id,manageMember.id)&&<div className="ggcManageChatMute"><b>GROUP CHAT MODERATION</b><small>Control whether ${manageMember.name} can send messages and create polls or announcements in this Group.</small>{chatModeration.groupId===selected&&chatModeration.rows[manageMember.id]&&<small className="ggcMutedLabel">CURRENTLY MUTED</small>}<label htmlFor="ggc-manage-chat-mute">Chat mute duration</label><select id="ggc-manage-chat-mute" value="" onChange={e=>{const value=e.target.value;if(value!=='')void changeMemberChatMute(manageMember,Number(value))}}><option value="">SELECT ACTION</option><option value="60">MUTE FOR 1 HOUR</option><option value="480">MUTE FOR 8 HOURS</option><option value="1440">MUTE FOR 1 DAY</option><option value="10080">MUTE FOR 7 DAYS</option><option value="-1">MUTE UNTIL UNMUTED</option>{chatModeration.groupId===selected&&chatModeration.rows[manageMember.id]&&<option value="0">UNMUTE NOW</option>}</select></div>}{!manageMember.authUserId&&(manageMember.unclaimed||manageMember.placeholder||manageMember.guest)&&<><button className="secondary" onClick={()=>editUnclaimedGolfer(manageMember)}>EDIT GOLFER</button><button className="primary" disabled={!manageMember.email} onClick={()=>emailClaimInvite(manageMember)}>EMAIL GGC INVITE</button><button className="secondary" onClick={()=>shareClaimInvite(manageMember)}>SHARE INVITE LINK</button>{!manageMember.email&&<small>Email is optional for a personal signup link. Add one to restrict who can claim this golfer.</small>}</>}<button className="secondary" onClick={()=>{toggleAdmin(s,manageMember);setManageMember(null)}}>{(s.admins||[]).includes(manageMember.id)?'REMOVE ADMIN':'MAKE ADMIN'}</button>{owner&&<button className="secondary" onClick={()=>{transferOwner(s,manageMember);setManageMember(null)}}>TRANSFER OWNERSHIP</button>}<button className="danger manageDanger" onClick={()=>{removeMember(s,manageMember);setManageMember(null)}}>REMOVE FROM GROUP</button></Modal>}</div>} return <><Title t="Groups & Chat"/>{pending.length>0&&<><SectionTitle a="GROUP INVITATIONS" b={`${pending.length} waiting`}/>{pending.map(inv=>{const soc=state.societies.find(s=>s.id===inv.societyId);return <div className="inviteCard card" key={inv.id}><b>{inv.fromName||'A golfer'} invited you to join {soc?.name||'a group'}.</b><div className="inviteActions"><button className="primary" onClick={()=>respond(inv,true)}>ACCEPT</button><button className="secondary" onClick={()=>respond(inv,false)}>DECLINE</button></div></div>})}</>}<p className="muted">Groups are for managing the golfers you play with. Competitions and Leagues are created from the Competitions tab.</p>{mine.length?mine.map(s=><button className="groupList card" key={s.id} onClick={()=>setSelected(s.id)}><TileLabel icon={Users} title={s.name} subtitle={<>{validGroupMemberIds(s,state).length} members{chatUnreadByGroup[s.id]?.latest_preview?" · "+(chatUnreadByGroup[s.id]?.latest_sender||"Golfer")+": "+chatUnreadByGroup[s.id].latest_preview:""}</>}/>{Number(chatUnreadByGroup[s.id]?.unread_count||0)>0&&<span className="ggcChatGroupUnreadBadge">{Number(chatUnreadByGroup[s.id]?.unread_count)>99?"99+":chatUnreadByGroup[s.id].unread_count}</span>}<ChevronRight/></button>):<Empty text="You haven't joined a group yet."/>}<button className="primary" onClick={()=>setModal('society')}><Plus/> CREATE / JOIN GROUP</button></>
}
function SocietySwitchModal({state,me,society,setSocId,close}){
 const mine=state.societies.filter(s=>(s.members||[]).includes(me?.id)||s.ownerId===me?.id||(s.admins||[]).includes(me?.id));
 return <Modal close={close} title="Switch Group"><p className="muted">Choose which group you want to view on Home.</p>{mine.map(s=><button className={`societyChoice ${s.id===society?.id?'selected':''}`} key={s.id} onClick={()=>{setSocId(s.id);localStorage.setItem('ggc-society',s.id);close()}}><span><b>{s.name}</b><small>{validGroupMemberIds(s,state).length} members · {state.comps.filter(c=>c.societyId===s.id&&c.status!=='deleted').length} competitions</small></span>{s.id===society?.id&&<CheckCircle2/>}</button>)}</Modal>
}

function SocietyModal({state,setState,me,setSocId,auth,setCloud,onAuthoritativeGroup,close,createOnly=false}){
 const[name,setName]=useState('');const[join,setJoin]=useState('');const[joinError,setJoinError]=useState('');const[busy,setBusy]=useState(false);const busyRef=useRef(false);
 async function create(){
  if(!me)return alert('Set up your player first.');if(!name.trim()||busyRef.current)return;
  busyRef.current=true;setBusy(true);
  if(CLOUD){try{await requireMembershipCreation(supabase,auth?.user?.id,'group')}catch(error){busyRef.current=false;setBusy(false);return alert(error.message)}}
  const s={id:uid(),name:name.trim(),code:code(),members:[me.id],ownerId:me.id,admins:[me.id],pinHash:null,createdAt:new Date().toISOString()};
  const next={...state,societies:[...state.societies,s]};
  try{
   if(CLOUD&&auth?.access_token){await saveCloud(next,setCloud,auth.access_token);setState(next);const result=await runGroupAction('ggc_group_initialize',{p_group_id:s.id},setCloud);if(result.group&&onAuthoritativeGroup)await onAuthoritativeGroup(result.group)}else setState(next);
   setSocId(s.id);if(!createOnly)localStorage.setItem('ggc-society',s.id);close();
  }catch(error){alert(groupActionMessage(error))}finally{busyRef.current=false;setBusy(false)}
 }
 async function doJoin(){
  setJoinError('');if(!join.trim())return setJoinError(groupCodeError(join));if(busyRef.current)return;
  busyRef.current=true;setBusy(true);
  try{const result=await runGroupAction('ggc_group_join_code',{p_code:join.trim()},setCloud);if(result.group&&onAuthoritativeGroup)await onAuthoritativeGroup(result.group);setSocId(result.group_id);localStorage.setItem('ggc-society',result.group_id);close()}
  catch(error){const message=String(error?.message||'').includes('code_not_found')?groupCodeError(join):groupActionMessage(error);setJoinError(message);setCloud(message)}finally{busyRef.current=false;setBusy(false)}
 }
 return <Modal close={busy?()=>{}:close} title={createOnly?'Create a group':'Groups'}>{!createOnly&&<h3>Create a group</h3>}<label>Group name<input value={name} disabled={busy} onChange={e=>setName(e.target.value)} placeholder="e.g. Midweek Rollers, Club Team, Office League"/><small>Choose a name that will identify this group's competitions.</small></label><button className="primary" disabled={busy} onClick={create}><Plus/>{busy?'SAVING…':'CREATE GROUP'}</button>{!createOnly&&<><div className="divider">OR</div><h3>Join a group</h3><label>Private join code<input value={join} disabled={busy} onChange={e=>{setJoin(e.target.value.toUpperCase());setJoinError('')}} placeholder="Enter the code from your organiser"/><small>Ask your group organiser for the join code.</small></label>{joinError&&<p className="autherror" role="alert">{joinError}</p>}<button className="secondary" disabled={busy} onClick={doJoin}><LogIn/> {busy?'SAVING…':'JOIN GROUP'}</button></>}</Modal>
}
function winterLeagueCardHandicap(c,state,playerId){
 const league=(state.leagues||[]).find(l=>l.id===c.leagueId&&!l.seasonRules&&(l.teams||[]).some(t=>(t.memberIds||[]).includes(playerId)));
 if(!league)return null;
 const table=winterLeagueTable(league,state);
 for(const team of table.table||[]){const week=(team.weeks||[]).find(w=>w.compId===c.id);const h=week?.playerHandicaps?.[playerId];if(h)return h}
 return null;
}
function calcCard(card,c,state){const h=winterLeagueCardHandicap(c,state,card.playerId);return scoreCard(h?{...card,playingHandicap:h.playingHandicap}:card,c,state)}
function money2(n){return `£${(Math.round((Number(n)||0)*100)/100).toFixed(2)}`}
function overallPrize(c,place){if(c.competitionRulesVersion===2&&c.format!=='eclectic')return 0;if(paidEclectic(c))return 0;if(effectiveCompStatus(c)!=='completed')return 0;const entrants=(c.entries||[]).length;const pot=competitionFeeFunds(c).prize/100;const overallPct=+(c.payouts?.overall??100);const split=c.overallSplit||{first:100,second:0,third:0};const pct=place===0?+split.first||0:place===1?+split.second||0:place===2?+split.third||0:0;return pot*overallPct/100*pct/100}
function SidePotResults({c,state,pairRows=null}){if(c.competitionRulesVersion===2&&c.format!=='eclectic')return null;if(resultsEmbargoActive(c)||paidEclectic(c))return null;if(effectiveCompStatus(c)!=='completed'||c.holesMode!=='18'||!(+c.payouts?.front9>0||+c.payouts?.back9>0))return null;const total=competitionFeeFunds(c).prize/100;const lower=!!FORMAT_RULES[c.format]?.lowerWins;const side=(start,pct,label)=>{if(!(pct>0))return null;let rows=[];if(pairRows){rows=pairRows.map(r=>({name:r.ids.map(id=>state.players.find(p=>p.id===id)?.name||'?').join(' & '),v:(r.holes||[]).slice(start,start+9).filter(Boolean).reduce((a,h)=>a+(+h.value||0),0)}))}else{rows=(state.cards||[]).filter(x=>x.compId===c.id).map(card=>{const r=scoreCard(card,c,state);const hs=(r.holes||[]).slice(start,start+9);let v;if(c.format==='gross-stroke')v=hs.reduce((a,h)=>a+(+h.gross||0),0);else if(['stroke','max-score','eclectic'].includes(c.format))v=hs.reduce((a,h)=>a+(+h.net||0),0);else if(c.format==='par-bogey')v=hs.reduce((a,h)=>a+(+h.bogey||0),0);else if(c.format==='modified-stableford')v=hs.reduce((a,h)=>a+(+h.modifiedPoints||0),0);else if(c.format==='waltz')v=hs.reduce((a,h)=>a+(+h.waltzPoints||0),0);else v=hs.reduce((a,h)=>a+(+h.points||0),0);return{name:r.player?.name+(r.player?.guest?' (Guest)':''),v}}).filter(x=>x.name)}if(!rows.length)return null;rows.sort(lower?(a,b)=>a.v-b.v:(a,b)=>b.v-a.v);const best=rows[0].v,winners=rows.filter(x=>x.v===best),pot=total*pct/100,share=pot/winners.length;return <div className="leaderrow"><span><b>{label}</b><small>{winners.map(x=>x.name).join(' & ')}{winners.length>1?' · tied':''}</small></span><em>{money2(pot)}{winners.length>1&&<small> · {money2(share)} each</small>}</em></div>};return <div className="card"><h3>FRONT / BACK 9 PRIZES</h3>{side(0,+c.payouts?.front9||0,'Front 9')}{side(9,+c.payouts?.back9||0,'Back 9')}</div>}
function TwosResults({c,state}){if(c.competitionRulesVersion===2&&c.format!=='eclectic')return null;if(resultsEmbargoActive(c))return null;if(effectiveCompStatus(c)!=='completed'||!c.twoClub)return null;const entrantIds=new Set(c.entries||[]);const holeIdx=c.holesMode==='front9'?[0,1,2,3,4,5,6,7,8]:c.holesMode==='back9'?[9,10,11,12,13,14,15,16,17]:Array.from({length:18},(_,i)=>i);const hits=[];(state.cards||[]).filter(card=>card.compId===c.id&&entrantIds.has(card.playerId)).forEach(card=>{const p=state.players.find(x=>x.id===card.playerId);holeIdx.forEach(i=>{if(+card.gross?.[i]===2)hits.push({player:p,hole:i+1})})});const pot=competitionFeeFunds(c).twos/100;const share=hits.length?pot/hits.length:0;const by={};hits.forEach(h=>{if(!h.player)return;const k=h.player.id;by[k]??={player:h.player,holes:[]};by[k].holes.push(h.hole)});return <div className="card"><h3>2s CLUB · {money2(pot)} POT</h3>{hits.length?Object.values(by).map(x=><div className="leaderrow" key={x.player.id}><span><b>{x.player.name}{x.player.guest?' (Guest)':''}</b><small>Gross 2: hole{x.holes.length>1?'s':''} {x.holes.join(', ')}</small></span><em>{money2(share*x.holes.length)}</em></div>):<p className="muted">No gross 2s recorded — {money2(pot)} pot unclaimed.</p>}<small>{hits.length?`${hits.length} gross 2${hits.length===1?'':'s'} · ${money2(share)} per 2`:''}</small></div>}

function historicalLeagueRows(c,state){if(!c?.historicalTeamScores)return[];const league=(state.leagues||[]).find(l=>l.id===c.leagueId);if(!league)return[];return (league.teams||[]).map(t=>({id:t.id,name:t.name,players:(t.memberIds||[]).map(id=>state.players.find(p=>p.id===id)?.name||'?').join(' & '),points:Number(c.historicalTeamScores[t.id]??0)})).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)).map((r,i)=>({...r,position:i+1}))}
function Leaderboard({expanded=true,showPrizes=true,...props}){
 const {c,state,auth,me,setState,setCloud}=props;
 const [preview,setPreview]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const embargo=resultsEmbargoActive(c),actorIds=[me?.id,auth?.user?.id],allowed=!!setState&&canPreviewResults(state,c,actorIds);
 const privateView=embargo&&allowed&&preview;
 const projected=privateView?{...c,resultsEmbargo:{...c.resultsEmbargo,enabled:false}}:c;
 const projectedState=privateView?{...state,comps:(state.comps||[]).map(comp=>comp.id===c.id?projected:comp)}:state;
 async function release(){
  if(!confirm('Release all scores to every golfer? This cannot be made private again.'))return;
  setBusy(true);setError('');
  try{const next=releaseFullResults(state,c.id,actorIds,c.resultsEmbargo);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token,{releaseCompId:c.id});setState(current=>({...current,comps:current.comps.map(comp=>comp.id===c.id?{...comp,resultsEmbargo:next.comps.find(q=>q.id===c.id).resultsEmbargo}:comp)}));setPreview(false)}catch(e){setError(e.message||'Release failed. Reopen the leaderboard and retry.')}finally{setBusy(false)}
 }
 const eclectic=c.format==='eclectic';
 return <div className="ggcCompetitionDisplay">{embargo&&<div className="card"><b>{privateView?'PRIVATE ADMIN PREVIEW':'PROVISIONAL SCORES'}</b><small>{visibilityDescription(c)}</small>{allowed&&<><label><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/> View full scores privately</label><button className="primary" disabled={busy} onClick={release}>{busy?'RELEASING…':'RELEASE FULL SCORES TO EVERYONE'}</button>{error&&<p role="alert">{error}</p>}</>}</div>}
 {eclectic?<CompetitionResultSection title="OVERALL SCORECARD" icon={Trophy} subtitle={`${c.eclecticScoring==='gross'?'Gross':'Nett'} · best score on each hole`} open={expanded} className="eclecticOverallResults"><p className="muted">Tap a golfer to view their combined best-hole scorecard.</p><LeaderboardResults {...props} c={projected} state={projectedState}/></CompetitionResultSection>:<LeaderboardResults {...props} c={projected} state={projectedState}/>} {paidEclectic(c)?showPrizes&&!embargo&&<EclecticPots c={c} state={state}/>:<LeaderboardPayoutSummary c={c} state={state}/>}</div>
}
function LeaderboardResults({c,state,setState,auth,setCloud}){if(c.historicalSwindle)return resultsEmbargoActive(c)?<div className="card">Historical totals will be shown when full results are released.</div>:<HistoricalSwindleWeek c={c} state={state}/>;const activeEmbargo=resultsEmbargoActive(c);if(activeEmbargo&&!embargoVisibleThrough(c))return <div className="card">Provisional results are not yet available.</div>;state=canonicalCompetitionState(c,state);if(c.competitionRulesVersion===2&&!c.leagueId&&c.format!=='eclectic'&&(c.format!=='blind-pairs'||c.blindDraw)){let board;try{board=buildPublicLeaderboard(c,state)}catch{return <div className="card">Complete the competition setup before viewing results.</div>}const names=ids=>ids.map(id=>state.players.find(p=>p.id===id)?.name||'Golfer').join(' & ');return <div className="leader card versionedResults"><h3>{board.provisional?'PROVISIONAL LEADERBOARD':'LEADERBOARD'}</h3>{board.rows.length?board.rows.map((r,i)=><div className="leaderrow" key={r.memberIds.join(':')||i}><strong>{r.position??'—'}</strong><span><b>{names(r.memberIds)}</b><small>{r.complete}/{r.totalHoles} holes</small></span><em>{r.result}</em></div>):<p>No scores entered yet.</p>}</div>}const completedView=c.competitionRulesVersion!==2&&effectiveCompStatus(c)==='completed'?finaliseCompetitionState(c,state,{at:c.statusChangedAt||c.ends||new Date().toISOString()}):state;const displayState=maskEmbargoedCards(c,completedView);const holeVisibility=leaderboardHoleVisibility(c);c=maskLeaderboardCompetition(c,holeVisibility.visibleThrough,holeVisibility.hiddenHoles);if(c.format==='foursomes-match'){const m=sharedBallMatchResult(c,displayState);if(!m)return <div className="leader card"><h3>FOURSOMES MATCH</h3><p className="muted">Two pairs must start shared-ball scorecards before the match can be shown.</p></div>;return <div className="leader card"><h3>FOURSOMES MATCH</h3>{m.teams.map((team,i)=><div className="leaderrow" key={team.id}><strong>{m.winner===i?'1':'—'}</strong><span><b>{team.name||pairDisplayName(pairForPlayers(c,team.playerIds)||{ids:team.playerIds},state)}</b><small>Team handicap {m.relativeHandicaps[i]}</small></span><em>{m.diff===0?'AS':(i===0?m.diff:-m.diff)>0?m.label:`${Math.abs(m.diff)} DOWN`}</em></div>)}<p className="muted">{m.played} holes compared · {m.complete?(m.diff===0?'Match halved':'Match decided'):`${m.remaining} holes remaining`}</p></div>}if(c.format==='skins'){const s=skinsResult(c,displayState);return <div className="leader card"><h3>SKINS</h3>{s.rows.length?s.rows.map((r,i)=><div className="leaderrow" key={r.player.id}><strong>{i+1}</strong><span><b>{r.player.name}</b><small>{r.complete} holes</small></span><em>{r.skins} skin{r.skins===1?'':'s'}</em></div>):<p>No completed holes yet.</p>}{s.carry>0&&<p className="muted">{s.carry} skin{s.carry===1?'':'s'} carried to the next hole.</p>}</div>}if(c.format==='nassau'){const n=nassauResult(c,displayState);if(!n)return <div className="leader card"><h3>NASSAU</h3><p>Exactly two golfers are needed.</p></div>;const names=n.rows.map(r=>r.player.name);return <div className="leader card"><h3>NASSAU</h3>{[['Front 9',n.front],['Back 9',n.back],['Overall',n.overall]].map(([label,r])=><div className="leaderrow" key={label}><strong>•</strong><span><b>{label}</b><small>{r.winner==null?'Halved':names[r.winner]}</small></span><em>{r.label}</em></div>)}</div>}if(c.format==='quota'){const rows=(displayState.cards||[]).filter(card=>card.compId===c.id).map(card=>quotaResult(card,c,displayState)).filter(r=>r.player).sort((a,b)=>b.rankValue-a.rankValue);return <div className="leader card"><h3>QUOTA</h3>{rows.length?rows.map((r,i)=><div className="leaderrow" key={r.player.id}><strong>{i+1}</strong><span><b>{r.player.name}</b><small>{r.quotaPoints} points · quota {r.quota}</small></span><em>{r.rankValue>=0?'+':''}{r.rankValue}</em></div>):<p>No scores entered yet.</p>}</div>}if(c.format==='sixes'){const s=splitSixesResult(c,displayState);return <div className="leader card"><h3>SPLIT SIXES</h3>{s.rows.length?s.rows.map((r,i)=><div className="leaderrow" key={r.player.id}><strong>{i+1}</strong><span><b>{r.player.name}</b><small>{s.played} holes</small></span><em>{r.points} pts</em></div>):<p>Exactly three golfers are needed.</p>}</div>}if(isGroupFormat(c.format)){const rows=groupDisplayLeaderboard(c,displayState,{final:!activeEmbargo&&effectiveCompStatus(c)==='completed'}),target=visibleHoleTarget(c,{embargoActive:activeEmbargo,visibleThrough:holeVisibility.visibleThrough,hiddenHoles:holeVisibility.hiddenHoles});return <div className="leader card"><h3>{activeEmbargo?'PROVISIONAL TEAM LEADERBOARD':'TEAM LEADERBOARD'}</h3>{rows.length?rows.map((r,i)=><div className="leaderrow" key={r.groupId}><strong>{i+1}</strong><span><b>{r.name}</b>{groupMemberLine(r,displayState)&&<small style={{whiteSpace:"normal",overflowWrap:"anywhere"}}>{groupMemberLine(r,displayState)}</small>}<small>{r.complete}/{target} holes</small></span><em>{groupDisplayResult(r)}{r.liveNetToPar!==undefined&&<small> nett to par</small>}{!activeEmbargo&&overallPrize(c,i)>0&&<small> · {money2(overallPrize(c,i))} prize ({money2(overallPrize(c,i)/Math.max(1,r.playerIds.length))} each)</small>}</em></div>):<p>No team scores entered yet.</p>}<SidePotResults c={c} state={state} pairRows={rows.map(r=>({...r,ids:r.playerIds,holes:r.holes.map(h=>h?{value:h.points??h.net}:null)}))}/><TwosResults c={c} state={state}/></div>}const liveLeague=(state.leagues||[]).find(l=>l.id===c.leagueId&&!l.seasonRules&&(l.teams||[]).length);if(liveLeague){const week=winterLeagueTable(liveLeague,displayState).weekly.find(w=>w.comp.id===c.id);const rows=week?.rows||[];const roster=liveLeague.teams||[];if(week?.resultsHidden){const at=c.resultsEmbargo?.provisionalAt;return <div className="leader card"><h3>RESULTS SCHEDULED</h3><p className="muted">Scorecards are being accepted, but provisional results will appear {at?new Date(at).toLocaleString():'later'}.</p></div>}const through=Math.max(1,Math.min(17,Number(c.resultsEmbargo?.visibleThroughHole)||15));const names=t=>(t.memberIds||[]).map(id=>state.players.find(p=>p.id===id)?.name||'Unknown golfer').join(' & ');return <div className="leader card"><h3>{activeEmbargo?`PROVISIONAL WINTER LEAGUE`:'LIVE WINTER LEAGUE TEAM LEADERBOARD'}</h3><p className="muted">Fixed Winter League teams · playing groups do not change partners</p>{rows.length?rows.map((r,i)=><div className="leaderrow" key={r.teamId}><strong>{i+1}</strong><span><b>{r.teamName}</b><small>{names(roster.find(t=>t.id===r.teamId)||{})} · {r.complete}/{visibleHoleTarget(c,{embargoActive:activeEmbargo,visibleThrough:holeVisibility.visibleThrough,hiddenHoles:holeVisibility.hiddenHoles})} holes</small></span><em>{r.points} pts</em></div>):<p>No Winter League scores entered yet.</p>}</div>}const historical=historicalLeagueRows(c,state);if(historical.length&&activeEmbargo)return <div className="card">Historical totals will be shown when full results are released.</div>;if(historical.length)return <div className="leader card historicalBoard"><h3>FINAL LEADERBOARD</h3>{historical.map(r=><div className="leaderrow" key={r.id}><strong>{r.position}</strong><span><b>{r.name}</b><small>{r.players}</small></span><em>{r.points} pts</em></div>)}</div>;const pairFmt=isPairCompetition(c.format);if(pairFmt&&c.format!=='blind-pairs'){const prs=competitionPairs(c);if(['4bbb-match','fourball-match'].includes(c.format)){if(prs.length!==2)return <div className="leader card"><h3>LIVE LEADERBOARD</h3><p>Pairs Matchplay needs exactly two pairs. Set the pairings in Manage Competition.</p></div>;const m=fourballMatchResult(prs[0],prs[1],c,displayState);const names=pr=>pairDisplayName(pr,state);return <div className="leader card"><h3>4BBB MATCH</h3><div className="leaderrow"><strong>1</strong><span><b>{names(prs[0])}</b></span><em>{m.up>0?m.text:m.up===0?m.text:`${Math.abs(m.up)} DOWN`}</em></div><div className="leaderrow"><strong>2</strong><span><b>{names(prs[1])}</b></span><em>{m.up<0?m.text:m.up===0?m.text:`${m.up} DOWN`}</em></div><small>{m.played} holes compared</small>{!activeEmbargo&&effectiveCompStatus(c)==='completed'&&overallPrize(c,0)>0&&<p><b>Winning pair prize: {money2(overallPrize(c,0))}</b> · {money2(overallPrize(c,0)/2)} each</p>}<TwosResults c={c} state={state}/></div>}const prRows=prs.map(pr=>({...pairScore(pr,c,displayState),pair:pr}));const lower=FORMAT_RULES[c.format]?.lowerWins;prRows.sort((a,b)=>(c.competitionRulesVersion===2?Number(!a.complete||a.noReturn)-Number(!b.complete||b.noReturn):0)||(lower?a.rankValue-b.rankValue:b.rankValue-a.rankValue));return <div className="leader card"><h3>LIVE PAIRS LEADERBOARD</h3>{prRows.length?prRows.map((r,i)=><div className="leaderrow" key={r.pair.id||i}><strong>{i+1}</strong><span><b>{pairDisplayName(r.pair,state)}</b><small>{r.complete}/{visibleHoleTarget(c,{embargoActive:activeEmbargo,visibleThrough:holeVisibility.visibleThrough,hiddenHoles:holeVisibility.hiddenHoles})} holes</small></span><em>{r.noReturn?'N/R':lower?`${r.net} net`:`${r.points} pts`}{!activeEmbargo&&overallPrize(c,i)>0&&<small> · {money2(overallPrize(c,i))} prize ({money2(overallPrize(c,i)/Math.max(1,r.ids.length))} each)</small>}</em></div>):<p>Set pairings in Manage Competition.</p>}<SidePotResults c={c} state={state} pairRows={prRows}/><TwosResults c={c} state={state}/></div>}let rows=displayState.cards.filter(x=>x.compId===c.id&&(!paidEclectic(c)||x.eclecticRounds?.length)).map(x=>calcCard(x,c,displayState)).filter(x=>x.player);const rule=FORMAT_RULES[c.format]||FORMAT_RULES.stableford;rows.sort((a,b)=>compareLeaderboardResults(a,b,c.format,c));
 if(c.format==='matchplay'){const m=matchPlayResult(c,displayState);if(!m)return <div className="leader card"><h3>SINGLES MATCH PLAY</h3><p className="muted">Exactly two golfers must enter scores before the match result can be shown.</p></div>;const a=m.rows[0].player,b=m.rows[1].player;return <div className="leader card"><h3>SINGLES MATCH PLAY</h3><div className="leaderrow"><strong>{m.diff>0?'1':'—'}</strong><span><b>{a.name}</b><small>PH {m.rows[0].playingHandicap} · plays off {m.relativeHandicaps[0]}</small></span><em>{m.diff>0?m.label:m.diff===0?'AS':''}</em></div><div className="leaderrow"><strong>{m.diff<0?'1':'—'}</strong><span><b>{b.name}</b><small>PH {m.rows[1].playingHandicap} · receives {m.relativeHandicaps[1]}</small></span><em>{m.diff<0?m.label:m.diff===0?'AS':''}</em></div><p className="muted">{m.played} holes compared · {m.complete?(m.diff===0?'Match halved':`${m.winner===0?a.name:b.name} wins ${m.label}`):`${m.remaining} holes remaining`}</p></div>}
 if(c.format==='blind-pairs'){
  const targetHoles=c.holesMode==='18'||!c.holesMode?18:9;const complete=rows.length>=2&&rows.every(r=>r.complete===targetHoles);const draw=c.blindDraw||null;
  async function drawPairs(){if(!complete)return alert('All entered cards must have the competition holes completed before the Blind Pairs draw.');if(rows.length%2!==0)return alert('Blind Pairs needs an even number of golfers. Add or remove a golfer before making the draw.');if(draw)return;if(!confirm('Draw Blind Pairs now? The draw will be saved permanently for this competition.'))return;const ids=rows.map(r=>r.player.id);for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}const pairs=[];for(let i=0;i<ids.length;i+=2)pairs.push([ids[i],ids[i+1]]);const now=new Date().toISOString();const next={...state,comps:state.comps.map(q=>q.id===c.id?{...q,blindDraw:{at:now,pairs}}:q),audit:[...(state.audit||[]),{id:uid(),societyId:c.societyId,compId:c.id,action:'DRAW BLIND PAIRS',at:now}]};setState(next);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token)}
  const pairs=(draw?.pairs||[]).map((pair,i)=>{const ids=normaliseBlindPairIds(pair);const a=rows.find(r=>r.player.id===ids[0]),b=rows.find(r=>r.player.id===ids[1]);return a&&b?{key:i,names:a.player.name+' & '+b.player.name,points:a.points+b.points}:null}).filter(Boolean).sort((a,b)=>b.points-a.points);
  return <div className="leader card"><h3>BLIND PAIRS</h3>{!draw&&<><p className="muted">Players complete individual Stableford cards first. When every card is complete, make the one-time draw.</p><button className="primary" disabled={!complete} onClick={drawPairs}><Users/> DRAW BLIND PAIRS</button></>}{draw&&<p className="muted">Draw made {new Date(draw.at).toLocaleString()}. It will not change when the app is reopened.</p>}{pairs.length?pairs.map((r,i)=><div className="leaderrow" key={r.key}><strong>{i+1}</strong><span><b>{r.names}</b></span><em>{r.points} pts{!activeEmbargo&&overallPrize(c,i)>0&&<small> · {money2(overallPrize(c,i))} prize ({money2(overallPrize(c,i)/2)} each)</small>}</em></div>):draw?<p>No pair results available.</p>:<p>Waiting for the draw.</p>}<TwosResults c={c} state={state}/></div>}
 return <div className="leader card"><h3>LIVE LEADERBOARD</h3>{!rule.verified&&<p className="autherror">This format does not yet have a verified scoring engine.</p>}{rows.length?rows.map((r,i)=>c.format==='eclectic'?<EclecticResultScorecard key={r.player.id} result={r} position={i+1} scoreLabel={formatLeaderboardResult(r,c.format)} nett={c.eclecticScoring!=='gross'} visibleThrough={holeVisibility.visibleThrough} hiddenHoles={holeVisibility.hiddenHoles}/>:<div className="leaderrow" key={r.player.id}><strong>{i+1}</strong><span><b>{r.player.name}{r.player.guest?' (Guest)':''}</b><small>{r.complete}/{visibleHoleTarget(c,{embargoActive:activeEmbargo,visibleThrough:holeVisibility.visibleThrough,hiddenHoles:holeVisibility.hiddenHoles})} holes</small></span><em>{formatLeaderboardResult(r,c.format)}{!activeEmbargo&&overallPrize(c,i)>0&&<small> · {money2(overallPrize(c,i))}</small>}</em></div>):<p>No scores entered yet.</p>}<SidePotResults c={c} state={state}/><TwosResults c={c} state={state}/></div>}
function ScoreScreen({ c, state, setState, me, auth, setCloud, cloudStatus, back }) {
  if (c && isGroupFormat(c.format))
    return (
      <GroupScoreScreen
        c={c}
        state={state}
        setState={setState}
        me={me}
        back={back}
        notificationClient={supabase}
        cloudStatus={cloudStatus}
        token={auth?.access_token}
        onPersist={async (next,scope) => {
          if (CLOUD && auth?.access_token)
            await saveCloud(next, setCloud, auth.access_token,scope);
        }}
      />
    );
  if (!c)
    return (
      <div className="app">
        <main>
          <Empty text="Competition not found." />
        </main>
      </div>
    );
  const { course, tee, holes: hs } = competitionCourse(c, state);
  const holeIdx =
    c.holesMode === "front9"
      ? [0, 1, 2, 3, 4, 5, 6, 7, 8]
      : c.holesMode === "back9"
        ? [9, 10, 11, 12, 13, 14, 15, 16, 17]
        : hs.map((_, i) => i);
  const society = state.societies.find((x) => x.id === c.societyId);
  const pairFormat = isPairCompetition(c.format) && c.format !== "blind-pairs";
  const admin =
    !!me &&
    (society?.ownerId === me.id || (society?.admins || []).includes(me.id));
  const paid=paidEclectic(c);
  const [savingDay,setSavingDay]=useState(false);
  const [,tick]=useState(0);
  useEffect(()=>{
    if(!paid)return;
    return startVisiblePoll(()=>tick(n=>n+1),1000,{immediate:false});
  },[paid]);
  const dayId=paid?activeEclecticDay(c)?.id:null;
  const started=id=>state.cards.some(card=>card.compId===c.id && card.playerId===id && card.eclecticStarts?.includes(dayId));
  const counted=id=>state.cards.some(card=>card.compId===c.id && card.playerId===id && card.eclecticRounds?.some(r=>r.scheduleId===dayId));
  const ownSavedGroup = (c.roundGroups || []).find((g) =>
    (g.playerIds || []).includes(me.id),
  );
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const savedGroup = admin
    ? selectedGroupId && selectedGroupId !== "__new__"
      ? (c.roundGroups || []).find((g) => g.id === selectedGroupId)
      : null
    : ownSavedGroup;
  const resolvePlayerId = (id) =>
    canonicalPlayerId(state.players, id, state.identityLinks);
  const drawnGroup=(c.swindleDraw||[]).find(g=>g.playerIds.includes(me.id));
  const defaultIds = savedGroup?.playerIds?.length
    ? savedGroup.playerIds.map(resolvePlayerId)
    : drawnGroup?.playerIds || [me.id];
  const groupDraftKey = `ggc-score-group-${c.id}-${me.id}`;
  const savedDraft = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(groupDraftKey) || "null");
    } catch {
      return null;
    }
  })();
  const [groupIds, setGroupIds] = useState(
    paid&&!started(me.id) ? [me.id] : ownSavedGroup?.playerIds?.length
      ? ownSavedGroup.playerIds.map(resolvePlayerId)
      : savedDraft?.length
        ? savedDraft.map(resolvePlayerId)
        : defaultIds,
  );
  const [setup, setSetup] = useState(!ownSavedGroup?.startedAt || (paid&&!started(me.id)));
  useEffect(()=>{if(paid&&dayId&&!started(me.id)&&!admin){setGroupIds([me.id]);setSetup(true)}},[dayId]);
  async function confirmPaidSave(next,ids){
    if(!CLOUD)return true;
    if(!APP_FIELD_STORE_ENABLED||!navigator.onLine||!auth?.access_token){
      alert('Connect to GGC before starting or submitting a paid round.');return false;
    }
    setSavingDay(true);
    try{
      await saveCloud(next,setCloud,auth.access_token,{paidCards:next.cards.filter(card=>card.compId===c.id&&ids.includes(card.playerId))});
      return true;
    }catch(error){
      alert('Save unconfirmed. '+saveFailureMessage(error,{retained:false})+' Reload and check My Money and the scorecard for each golfer before retrying. Reopening the same day costs nothing.');
      return false;
    }finally{setSavingDay(false)}
  }
  const [roundManager, setRoundManager] = useState(admin);
  const [scanOpen,setScanOpen]=useState(false);
  const [correctionIds,setCorrectionIds]=useState(null);
  const [showBoard, setShowBoard] = useState(false);
  useEffect(() => {
    if (setup) sessionStorage.setItem(groupDraftKey, JSON.stringify(groupIds));
  }, [groupDraftKey, setup, groupIds]);
  const candidateIds=competitionRosterPolicy(c,state).eligibleIds.map(resolvePlayerId);
  const candidates=state.players.filter(p=>!p.mergedInto&&candidateIds.includes(resolvePlayerId(p.id)));
  const compCards = (state.cards || []).filter((card) => card.compId === c.id);
  const groupedPlayerIds = new Set(
    (c.roundGroups || []).flatMap((g) => g.playerIds || []),
  );
  const roundRows = [
    ...(c.roundGroups || []).map((g) => ({ ...g, synthetic: false })),
    ...compCards
      .filter((card) => !groupedPlayerIds.has(card.playerId))
      .map((card) => ({
        id: `card-${card.id}`,
        playerIds: [card.playerId],
        synthetic: true,
        cardId: card.id,
        startedBy: card.lastEditedBy,
      })),
  ];
  const par = hs.reduce((a, h) => a + h.par, 0) || 72;
  const allowance =
    c.format === "gross-stroke"
      ? 0
      : (c.handicapAllowance ??
        FORMAT_RULES[c.format]?.defaultAllowance ??
        100);
  function cardFor(id) {
    const resolved = resolvePlayerId(id);
    const card=state.cards.find(
      (x) => x.compId === c.id && resolvePlayerId(x.playerId) === resolved,
    );
    if(card&&c.format==='eclectic'&&c.roundSchedule?.length&&activeEclecticDay(c)){
      try{return prepareEclecticDay(card,c)}catch{return card}
    }
    return card;
  }
  function hcap(id) {
    const p = state.players.find((x) => x.id === id);
    const old = cardFor(id);
    const snapshotHi = competitionHandicapIndex(c, state, id);
    const matchplayAdjustment = Number(c.handicapAdjustments?.[id]) || 0;
    const wl = c.excludeLeagueAdjustments ? null : winterLeagueCardHandicap(c, state, id);
    return {
      hi: wl?.handicapIndex ?? old?.handicapIndexUsed ?? snapshotHi,
      ch:
        old?.courseHandicap ??
        courseHandicap(snapshotHi, tee, par) + matchplayAdjustment,
      ph:
        wl?.playingHandicap ??
        old?.playingHandicap ??
        swindleCardHandicap(c,state,id) ??
        playingHandicap(snapshotHi, tee, par, allowance) + matchplayAdjustment,
    };
  }
  function normalShots(ph, si) {
    const count=hs.length===9?9:18;
    const base = Math.trunc(ph / count),
      rem = Math.abs(ph % count);
    return ph >= 0
      ? base + (si <= rem ? 1 : 0)
      : base - (rem > 0 && si > count - rem ? 1 : 0);
  }
  const scorePairs = competitionPairs(c);
  const matchRel =
    ["4bbb-match", "fourball-match"].includes(c.format) &&
    scorePairs.length === 2
      ? fourballMatchHandicaps(scorePairs[0], scorePairs[1], c, state)
      : {};
  function shots(id, si) {
    return ["4bbb-match", "fourball-match"].includes(c.format)
      ? matchRel[id] === undefined
        ? 0
        : normalShots(matchRel[id], si)
      : normalShots(hcap(id).ph, si);
  }
  function dots(n) {
    return n > 0
      ? "•".repeat(Math.min(n, 4))
      : n < 0
        ? "◦".repeat(Math.min(Math.abs(n), 4))
        : "";
  }
  function setSlot(slot, id) {
    setGroupIds((prev) => {
      const a = [...prev];
      if (!id) {
        a.splice(slot, 1);
        return a;
      }
      const old = a.indexOf(id);
      if (old >= 0 && old !== slot) a[old] = "";
      a[slot] = id;
      return a.filter(Boolean).slice(0, 4);
    });
  }
  async function startGroup(scanned=null) {
    if(scanned instanceof Object && typeof scanned.preventDefault==='function')scanned=null;
    if(scanned&&!scanFormats.has(c.format))throw Error("AI scanning is not available for this format.");
    const timingError=scoringWindowError(c);if(timingError&&(!admin||c.roundSchedule?.length))return alert(timingError);
    const ids = [
      ...new Set(groupIds.filter(Boolean).map(resolvePlayerId)),
    ];
    if(scanned){
      if(!admin&&!ids.includes(resolvePlayerId(me.id)))throw Error("Include yourself in the playing group before scanning.");
      if(!ids.length||ids.length!==Object.keys(scanned).length||ids.some(id=>!Array.isArray(scanned[id])||scanned[id].length!==hs.length||holeIdx.some(i=>scoreValue(scanned[id][i])==='')))throw Error("Review every selected golfer and hole again.");
      for(const id of ids){
        const old=cardFor(id);
        if(old&&(old.submitted||(old.gross||[]).some(isEnteredHoleScore)))throw Error("An existing scorecard already contains scores. Open that card manually to protect its scores.");
        if(paid&&counted(id))throw Error("A golfer already submitted today.");
      }
    }
    if(paid){
      if(savingDay||!dayId||dayId!==activeEclecticDay(c)?.id)return;
      if(ids.some(counted))return alert('Remove golfers who already submitted today.');
      const newStarts=ids.filter(id=>!started(id));
      if(newStarts.length&&!confirm('Record '+pounds(competitionEntryPence(c))+' each for '+newStarts.map(id=>state.players.find(p=>p.id===id)?.name).join(', ')+'? The fee stays due even if the round is unfinished.'))return;
    }
    const existingGroup = (
      state.comps.find((x) => x.id === c.id)?.roundGroups || []
    ).find((g) => g.id === savedGroup?.id);
    const locked =
      existingGroup &&
      (state.cards || []).some(
        (card) =>
          card.compId === c.id &&
          (existingGroup.playerIds || []).includes(card.playerId) && (!paid||card.eclecticDayId===dayId) &&
          (card.gross || []).some(
            (v) => v !== "" && v !== null && v !== undefined,
          ),
      );
    if (
      locked &&
      JSON.stringify([...(existingGroup.playerIds || [])].sort()) !==
        JSON.stringify([...ids].sort())
    )
      return alert(
        "This playing group is locked because scoring has started. Use RESTART ROUND if you need to change the golfers.",
      );
    if (!ids.length) return alert("Choose at least one golfer.");
    const swindleError=swindleStartError(c,state,ids);if(swindleError)return alert(swindleError);
    if (["matchplay", "nassau"].includes(c.format) && ids.length !== 2)
      return alert("This head-to-head format needs exactly two golfers.");
    if (c.format === "sixes" && ids.length !== 3)
      return alert("Split Sixes needs exactly three golfers.");
    if (c.format === "skins" && ids.length < 2)
      return alert("Skins needs at least two golfers.");
    if (["4bbb-match", "fourball-match"].includes(c.format) && ids.length !== 4)
      return alert("Pairs Matchplay needs four golfers.");
    const rosterPolicy=competitionRosterPolicy(c,state);
    const rosterError=competitionPlayingRosterError(c,state,ids);if(rosterError)return alert(rosterError);
    const fixedLeagueTeams = rosterPolicy.fixedLeague;
    if (pairFormat && !fixedLeagueTeams) {
      const error = scoreGroupStartError(c.format, ids);
      if (error) return alert(error);
      if (c.pairingMode === "preset")
        for (let i = 0; i < ids.length; i += 2)
          if (!pairForPlayers(c, ids.slice(i, i + 2)))
            return alert("Choose golfers in their preset pairs.");
    }
    const now = new Date().toISOString();
    const roundGroupId = savedGroup?.id || uid();
    const isNewRound = !savedGroup?.startedAt;
    let next = { ...state };
    const cards = [...state.cards];
    for (const id of ids) {
      if (!cards.some((x) => x.compId === c.id && x.playerId === id)) {
        const p = state.players.find((x) => x.id === id),
          hc = hcap(id);
        cards.push({
          id: uid(),
          societyId: c.societyId,
          compId: c.id,
          playerId: id,
          gross: Array(hs.length).fill(""),
          courseId: c.course,
          tee: c.tee,
          handicapIndexUsed: hc.hi,
          courseHandicap: hc.ch,
          playingHandicap: hc.ph,
          submitted: false,
          updatedAt: now,
          lastEditedBy: me.id,
        });
      }
    }
    if(paid){
      if(dayId!==activeEclecticDay(c)?.id)return alert('This round has closed.');
      for(const id of ids){
        const index=cards.findIndex(card=>card.compId===c.id && card.playerId===id);
        cards[index]=startPaidDay(cards[index],c);
      }
    }
    if(scanned){
      for(const id of ids){
        const pos=cards.findIndex(x=>x.compId===c.id&&x.playerId===id);
        let old=cards[pos];
        if(c.format==='eclectic'&&c.roundSchedule?.length)old=prepareEclecticDay(old,c);
        cards[pos]={...old,gross:scanned[id],submitted:false,submittedAt:null,updatedAt:now,lastEditedBy:me.id};
      }
    }
    let pairs = c.pairs || [];
    if (admin && pairFormat && !fixedLeagueTeams && !rosterPolicy.readOnly && c.pairingMode!=="preset" && ids.length >= 2) {
      const selected = new Set(ids);
      pairs = (c.pairs || []).filter(
        (pair) => !(pair.ids || []).some((id) => selected.has(id)),
      );
      for (let i = 0; i < ids.length; i += 2)
        pairs.push({ id: uid(), ids: [ids[i], ids[i + 1]] });
    }
    const groups = [
      ...(c.roundGroups || []).filter(
        (g) => !(g.playerIds || []).some((id) => ids.includes(id)),
      ),
      {
        id: roundGroupId,
        playerIds: ids,
        startedAt: savedGroup?.startedAt || now,
        startedBy: me.id,
      },
    ];
    next = {
      ...state,
      cards,
      comps: state.comps.map((q) =>
        q.id === c.id
          ? {
              ...q,
              entries: [...new Set([...(q.entries || []), ...ids])],
              pairs,
              roundGroups: groups,
            }
          : q,
      ),
      audit: [
        ...(state.audit || []),
        {
          id: uid(),
          societyId: c.societyId,
          compId: c.id,
          action: scanned?(admin?"ADMIN SCAN GROUP SCORECARD":"PLAYER SCAN GROUP SCORECARD"):"START GROUP ROUND",
          editedById: me.id,
          editedByName: me.name,
          at: now,
          after: { playerIds: ids,...(paid?{dayId,charged:ids.filter(id=>!started(id)),entryPence:300}:{}) },
        },
      ],
    };
    if(paid&&!await confirmPaidSave(next,ids))return;
    setState(next);
    setGroupIds(ids);
    sessionStorage.removeItem(groupDraftKey);
    setSetup(false);
    setScanOpen(false);
    if (CLOUD && auth?.access_token) {
      if(!paid)await saveCloud(next, setCloud, auth.access_token);
      if (isNewRound)
        try {
          await publishRoundStarted(supabase, {
            competitionId: c.id,
            roundGroupId,
          });
        } catch (error) {
          console.error('Round-start notification failed', error?.message || error);
        }
    }
  }
  function roundScoreText(row) {
    return (row.playerIds || [])
      .map((id) => {
        const p = state.players.find((x) => x.id === id),
          card = compCards.find((x) => x.playerId === id);
        if (!card) return `${p?.name || "Unknown golfer"} · no card`;
        const displayFormat = ["4bbb-stroke", "aggregate-stroke"].includes(
          c.format,
        )
          ? "stroke"
          : c.format;
        const result = calcCard(
          card,
          {
            ...c,
            format: displayFormat,
            handicapAllowance:
              c.handicapAllowance ?? FORMAT_RULES[c.format]?.defaultAllowance,
          },
          state,
        );
        return `${p?.name || "Unknown golfer"} · ${result.complete}/${holeIdx.length} holes · ${formatResult(result, displayFormat)}`;
      })
      .join(" | ");
  }
  function openAdminRound(row) {
    if (!admin) return;
    if(paid&&row.playerIds.some(id=>compCards.some(card=>card.playerId===id&&card.eclecticRounds?.length))&&
      (!dayId||row.playerIds.every(id=>counted(id)))){
      setCorrectionIds(row.playerIds);return;
    }
    setCorrectionIds(null);
    setSelectedGroupId(row.synthetic ? "__orphan__" : row.id);
    setGroupIds([...(row.playerIds || [])]);
    setSetup(!row.startedAt || (paid && row.playerIds.some(id=>!started(id))));
    setRoundManager(false);
  }
  function newAdminRound() {
    if (!admin) return;
    setSelectedGroupId("__new__");
    const nextDraw=(c.swindleDraw||[]).find(g=>!compCards.some(card=>g.playerIds.includes(card.playerId)))||drawnGroup;
    setGroupIds(nextDraw?.playerIds||[me.id]);
    setSetup(true);
    setRoundManager(false);
  }
  async function deleteAdminRound(row) {
    if(paid)return alert("Paid starts and submitted scores are protected.");
    if (!admin) return;
    const names = (row.playerIds || [])
      .map(
        (id) =>
          state.players.find((p) => p.id === id)?.name || "Unknown golfer",
      )
      .join(", ");
    if (
      !confirm(
        `Delete the scorecard for ${names}?\n\nAll scores on this card will be permanently removed. This cannot be undone.`,
      )
    )
      return;
    const ids = new Set(row.playerIds || []),
      now = new Date().toISOString(),
      removedCards = state.cards.filter(
        (card) => card.compId === c.id && ids.has(card.playerId),
      );
    const next = {
      ...state,
      deletedCardIds: [
        ...new Set([
          ...(state.deletedCardIds || []),
          ...removedCards.map((card) => card.id),
        ]),
      ],
      cards: state.cards.filter(
        (card) => !(card.compId === c.id && ids.has(card.playerId)),
      ),
      comps: state.comps.map((q) =>
        q.id === c.id
          ? {
              ...q,
              roundGroups: (q.roundGroups || []).filter((g) => g.id !== row.id),
            }
          : q,
      ),
      audit: [
        ...(state.audit || []),
        {
          id: uid(),
          societyId: c.societyId,
          compId: c.id,
          action: "ADMIN DELETE SCORECARD",
          editedById: me.id,
          editedByName: me.name,
          at: now,
          before: {
            groupId: row.synthetic ? null : row.id,
            playerIds: [...ids],
            cardIds: removedCards.map((card) => card.id),
          },
          after: { deleted: true },
        },
      ],
    };
    setState(next);
    if (CLOUD && auth?.access_token)
      await saveCloud(next, setCloud, auth.access_token);
  }
  function leaveCard() {
    setScanOpen(false);
    if (admin) {
      setRoundManager(true);
      setSelectedGroupId("");
      setGroupIds([me.id]);
      setSetup(false);
    } else back();
  }
  function changeScore(id, i, fn) {
    if(paid && (!started(id)||counted(id)||dayId!==activeEclecticDay(c)?.id||savingDay))return;
    if (effectiveCompStatus(c) !== "live" && !admin) return;
    if(scoringWindowError(c)&&(!admin||c.roundSchedule?.length))return;
    const now = new Date().toISOString();
    setState((prev) => {
      let cards = [...prev.cards];
      let old = cards.find((x) => x.compId === c.id && x.playerId === id);
      if (!old) return prev;
      if(c.format==='eclectic'&&c.roundSchedule?.length){try{old=prepareEclecticDay(old,c)}catch{return prev}}
      const gross = [...(old.gross || Array(hs.length).fill(""))];
      gross[i] = fn(gross[i]);
      const card = {
        ...old,
        gross,
        submitted: false,
        submittedAt: null,
        updatedAt: now,
        lastEditedBy: me.id,
      };
      cards = cards.map((x) => (x.id === old.id ? card : x));
      return {
        ...prev,
        cards,
        audit: [
          ...(prev.audit || []),
          {
            id: uid(),
            societyId: c.societyId,
            compId: c.id,
            cardId: card.id,
            playerId: id,
            playerName: state.players.find((p) => p.id === id)?.name,
            editedById: me.id,
            editedByName: me.name,
            action: admin ? "ADMIN EDIT SCORECARD" : "EDIT LIVE GROUP SCORE",
            at: now,
            before: { hole: i + 1, score: old.gross?.[i] ?? "" },
            after: { hole: i + 1, score: gross[i] },
          },
        ],
      };
    });
  }
  async function submitGroup() {
    const timingError=scoringWindowError(c);if(timingError&&(!admin||c.roundSchedule?.length))return alert(timingError);
    const now = new Date().toISOString();
    let ids = groupIds.filter(Boolean).filter(id=>!paid||(started(id)&&!counted(id)));
    if(paid&&(!ids.length||savingDay||dayId!==activeEclecticDay(c)?.id))return;
    if (c.format === "eclectic") {
      if(paid){
        const complete=ids.filter(id=>eclecticRoundComplete(cardFor(id),holeIdx));
        if(complete.length && complete.length!==ids.length){
          if(!confirm("Submit only the completed cards? The other golfers can finish before closing. Their entry fees still count."))return;
          ids=complete;
        }
      }
      const cards = ids.map((id) => cardFor(id)).filter(Boolean);
      const finished = cards.filter((card) => !eclecticRoundsRemaining(card, c)||c.roundSchedule?.length&&(card.eclecticRounds||[]).some(r=>r.scheduleId===activeEclecticDay(c)?.id));
      if (finished.length) return alert(`${finished.map((card) => state.players.find((p) => p.id === card.playerId)?.name || "This golfer").join(", ")} has already completed every Eclectic round.`);
      const incomplete = cards.filter((card) => !eclecticRoundComplete(card, holeIdx));
      if (incomplete.length) return alert(`Complete every selected hole for ${incomplete.map((card) => state.players.find((p) => p.id === card.playerId)?.name || "this golfer").join(", ")} before submitting this Eclectic round. Use N/R for a hole without a returned score.`);
      const submittedRounds = Object.fromEntries(cards.map((card) => [card.playerId, paid?c.roundSchedule.findIndex(d=>d.id===dayId)+1:eclecticRoundNumber(card)]));
      const next = {
        ...state,
        cards: state.cards.map((card) => card.compId === c.id && ids.includes(card.playerId) ? submitEclecticRound(card, c, holeIdx, {submittedAt: now, submittedBy: me.id}) : card),
        audit: [...(state.audit || []), {id: uid(), societyId: c.societyId, compId: c.id, action: "SUBMIT ECLECTIC ROUND", editedById: me.id, editedByName: me.name, at: now, after: {playerIds: ids, rounds: submittedRounds}}],
      };
      if(paid&&!await confirmPaidSave(next,ids))return;
      if(paid&&CLOUD){
        const accepted=new Map(next.cards.filter(card=>card.compId===c.id && ids.includes(card.playerId)).map(card=>[card.id,card]));
        setState(prev=>({...prev,cards:prev.cards.map(card=>accepted.get(card.id)||card),audit:[...(prev.audit||[]),next.audit.at(-1)]}));
      }else setState(next);
      if (!paid && CLOUD && auth?.access_token) await saveCloud(next, setCloud, auth.access_token);
      const remaining = Math.max(0, ...next.cards.filter((card) => card.compId === c.id && ids.includes(card.playerId)).map((card) => eclecticRoundsRemaining(card, c)));
      alert(remaining ? `Eclectic round submitted. ${remaining} round${remaining === 1 ? "" : "s"} remaining.` : "Final Eclectic round submitted. The completed best-hole card is now on the leaderboard.");
      if (admin) {setRoundManager(true);setSelectedGroupId("");setSetup(false);} else back();
      return;
    }
    const submittedCards = state.cards.filter((card) => card.compId === c.id && ids.includes(card.playerId));
    if (c.matchplayLeg && ((c.entries || []).some(id => !submittedCards.some(card => card.playerId === id)) ||
      submittedCards.some(card => missingActiveHoleIndexes(card, c).length)))
      return alert("Complete all 18 holes for both sides before submitting this leg.");
    const missing = canAutomaticallyFinalise(c)
      ? submittedCards.reduce((n, card) => n + missingActiveHoleIndexes(card, c).length, 0)
      : 0;
    if (missing && !confirm(`There ${missing === 1 ? "is" : "are"} ${missing} unscored competition hole${missing === 1 ? "" : "s"}. GGC will record ${missing === 1 ? "it" : "them"} as N/R. Submit anyway?`)) return;
    let next = {
      ...state,
      cards: state.cards.map((x) =>
        x.compId === c.id && ids.includes(x.playerId)
          ? canAutomaticallyFinalise(c)
            ? {...finaliseScorecard(x, c, {at: now, by: me.id, reason: "player-submit"}), lastEditedBy: me.id}
            : {...x, submitted: true, submittedAt: x.submittedAt || now, updatedAt: now, lastEditedBy: me.id}
          : x,
      ),
      audit: [
        ...(state.audit || []),
        {
          id: uid(),
          societyId: c.societyId,
          compId: c.id,
          action: "SUBMIT GROUP ROUND",
          editedById: me.id,
          editedByName: me.name,
          at: now,
          after: { playerIds: ids, generatedNoReturnCount: missing },
        },
      ],
    };
    const seriesRecord = state.leagues.find(record => record.id === c.matchplaySeriesId);
    if (admin || seriesRecord?.builderTemplateId !== "champions-league")
      next = syncMatchplayCompetitionResult(next, c, {completedAt: now});
    if (c.matchplayLeg && next.leagues !== state.leagues)
      next.comps = next.comps.map(comp => comp.id === c.id ? {...comp, status: "completed", statusChangedAt: now, updatedAt: now} : comp);
    setState(next);
    if (CLOUD && auth?.access_token) {
      try {
        await saveCloud(next, setCloud, auth.access_token, {roundSubmission:{
          compId:c.id,cardIds:submittedCards.map(card=>card.id),auditId:next.audit.at(-1).id,
          leagueId:next.leagues!==state.leagues?c.matchplaySeriesId:null,
        }});
      } catch(error) {
        console.error("Round submission not confirmed",error?.message||error);
        alert("Round save not confirmed. "+saveFailureMessage(error));
        return;
      }
    }
    localStorage.removeItem("ggc-active-comp");
    sessionStorage.removeItem(groupDraftKey);
    alert(
      "Round submitted. It has been removed from the dashboard and remains available in Competitions.",
    );
    if (admin) {
      setRoundManager(true);
      setSelectedGroupId("");
      setSetup(false);
    } else back();
  }
  const currentComp = state.comps.find((x) => x.id === c.id) || c;
  const activePairs = currentComp.pairs || [];
  if(paid&&(savingDay||(scoringWindowError(c)&&!(roundManager&&admin))))return <div className="app"><main><p>{savingDay?'Saving round…':scoringWindowError(c)}</p>{!savingDay&&<button onClick={back}>Back</button>}</main></div>;
  if (roundManager && admin)
    return (
      <div className="app score adminRoundManager">
        <header>
          <button className="icon" onClick={back}>
            <ArrowLeft />
          </button>
          <div>
            <b>{c.name}</b>
            <small>{APP_VERSION_LABEL} · Scorecard Admin</small>
          </div>
        </header>
        <main>
          <div className="card">
            <h3>SCORECARD ADMIN</h3>
            <p className="muted">
              Open a scorecard to enter or correct scores, or remove a card
              created in error. Every admin action is recorded.
            </p>
            {correctionIds&&paid?<EclecticAdminCorrection cards={compCards} competition={c} players={state.players} playerIds={correctionIds}
             client={supabase} onBeforeSave={async()=>{if(CLOUD&&auth?.access_token)await saveCloud(state,setCloud,auth.access_token)}}
             onSaved={()=>location.reload()} onClose={()=>setCorrectionIds(null)}/>:null}
            {roundRows.length ? (
              roundRows.map((row) => (
                <div className="adminRoundRow" key={row.id}>
                  <span>
                    <b>
                      {(row.playerIds || [])
                        .map(
                          (id) =>
                            state.players.find((p) => p.id === id)?.name ||
                            "Unknown golfer",
                        )
                        .join(" · ")}
                    </b>
                    <small>{roundScoreText(row)}</small>
                    <small>
                      {(row.playerIds || []).some(
                        (id) =>
                          compCards.find((card) => card.playerId === id)
                            ?.submitted,
                      )
                        ? "SUBMITTED"
                        : "IN PROGRESS"}{" "}
                      · created by{" "}
                      {state.players.find((p) => p.id === row.startedBy)
                        ?.name || "Unknown"}
                    </small>
                  </span>
                  <div>
                    <button
                      className="mini secondary"
                      onClick={() => openAdminRound(row)}
                    >
                      OPEN
                    </button>
                    {paid&&row.playerIds.some(id=>compCards.some(card=>card.playerId===id&&card.eclecticRounds?.length))&&
                     <button className="mini secondary" onClick={()=>setCorrectionIds(row.playerIds)}>EDIT SUBMITTED</button>}
                    <button
                      className="mini danger"
                      onClick={() => deleteAdminRound(row)}
                    >
                      DELETE
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="muted">
                No scorecards have been created for this competition yet.
              </p>
            )}
            <button className="primary adminNewCard" onClick={newAdminRound}>
              <Plus /> CREATE NEW SCORECARD
            </button>
          </div>
        </main>
      </div>
    );
  if (setup)
    return (
      <div className="app score">
        <header>
          <button className="icon" onClick={leaveCard}>
            <ArrowLeft />
          </button>
          <div>
            <b>{c.name}</b>
            <small>{APP_VERSION_LABEL} · Start group</small>
          </div>
        </header>
        <main>
          <div className="card">
            <h3>WHO ARE YOU SCORING FOR?</h3>
            {paid&&<p>{activeEclecticDay(c)?.name} · {pounds(competitionEntryPence(c))} per golfer starting today. Select only today’s players. Reopening is free.</p>}
            <p className="muted">
              Choose 1–4 golfers. Anyone in this group can later open the same
              live round and score for the group.
            </p>
            {!!c.swindleDraw?.length&&<label>Drawn playing group<select value={c.swindleDraw.find(g=>g.playerIds.length===groupIds.length&&groupIds.every(id=>g.playerIds.includes(id)))?.id||''} onChange={e=>setGroupIds(c.swindleDraw.find(g=>g.id===e.target.value)?.playerIds||[])}><option value="">Choose drawn group</option>{c.swindleDraw.map((g,i)=><option key={g.id} value={g.id}>Group {i+1}: {g.playerIds.map(id=>state.players.find(p=>p.id===id)?.name||'Golfer').join(', ')}</option>)}</select></label>}
            {[0, 1, 2, 3].map((i) => (
              <label key={i}>
                Golfer {i + 1}
                <select
                  value={groupIds[i] || ""}
                  disabled={!!c.swindleDraw?.length}
                  onChange={(e) => setSlot(i, e.target.value)}
                >
                  <option value="">
                    {i === 0 ? "Choose golfer…" : "No golfer"}
                  </option>
                  {candidates
                    .filter(
                      (p) => !groupIds.includes(p.id) || groupIds[i] === p.id,
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · HI {formatHI(p.hi)}
                      </option>
                    ))}
                </select>
              </label>
            ))}
            {pairFormat && groupIds.length >= 2 && (
              <div className="pairPreview">
                <b>PAIR 1</b>
                <span>
                  {pairDisplayName(
                    pairForPlayers(c, groupIds.slice(0, 2)) || {
                      ids: groupIds.slice(0, 2),
                    },
                    state,
                  )}
                </span>
                {groupIds.length >= 4 && (
                  <>
                    <b>PAIR 2</b>
                    <span>
                      {pairDisplayName(
                        pairForPlayers(c, groupIds.slice(2, 4)) || {
                          ids: groupIds.slice(2, 4),
                        },
                        state,
                      )}
                    </span>
                  </>
                )}
              </div>
            )}
            <button className="primary" onClick={()=>startGroup()}>
              START GROUP SCORECARD
            </button>
            {scanFormats.has(c.format)&&<><button className="secondary" disabled={!groupIds.length||scanOpen||(!admin&&!groupIds.includes(resolvePlayerId(me.id)))} onClick={()=>setScanOpen(true)}>SCAN COMPLETED SCORECARD WITH AI</button>
            {scanOpen&&<AiRoundScan key={groupIds.join('|')} token={auth?.access_token} competitionId={c.id} players={groupIds.map(id=>state.players.find(p=>p.id===id)).filter(Boolean)} indexes={holeIdx} holesLength={hs.length} onClose={()=>setScanOpen(false)} onConfirm={startGroup} calculate={(id,scores)=>{
              const gross=Array(hs.length).fill('');holeIdx.forEach((index,i)=>{gross[index]=scores[i]});
              const format=c.format==='eclectic'?'stroke':['4bbb-stroke','aggregate-stroke'].includes(c.format)?'stroke':c.format;
              const result=scoreCard({playerId:id,gross,playingHandicap:hcap(id).ph,courseHandicap:hcap(id).ch,handicapIndexUsed:hcap(id).hi},{...c,format,handicapAllowance:allowance},state);
              const nr=scores.some(v=>v===0);
              const points=format==='modified-stableford'?result.modified:format==='waltz'?result.waltz:result.points;
              return {gross:nr?null:result.gross,net:nr?null:result.net,points,display:(nr?'N/R recorded · ':'Gross '+result.gross+' · Net '+result.net+' · ')+points+' pts'};
            }}/>}</>}
          </div>
        </main>
      </div>
    );
  const players = groupIds.filter(id=>!paid||(started(id)&&!counted(id)))
    .map((id) => state.players.find((p) => p.id === id))
    .filter(Boolean);
  if(paid && !players.length)return <div className="app"><main><p>{activeEclecticDay(c)?.name} · {counted(me.id)||groupIds.every(counted)?'Round submitted':'Start today’s round to play'}</p><button onClick={back}>Back</button></main></div>;
  const cols = players.length;
  const bands = teamBandLayout(cols);
  const liveMatch =
    ["4bbb-match", "fourball-match"].includes(c.format) &&
    activePairs.length === 2
      ? fourballMatchResult(activePairs[0], activePairs[1], currentComp, state)
      : null;
  const pairName = (pr) => pairDisplayName(pr, state);
  const liveMatchText = !liveMatch
    ? ""
    : liveMatch.up === 0
      ? liveMatch.text
      : `${pairName(activePairs[liveMatch.up > 0 ? 0 : 1])} ${liveMatch.decided ? "won " : ""}${liveMatch.text}`;
  const eclecticBestByPlayer=c.format==='eclectic'?Object.fromEntries(players.map(p=>{
    const card=cardFor(p.id)||{},gross=eclecticBestGross({...card,eclecticStarts:undefined},hs.length,true,true);
    return [p.id,gross];
  })):null;
  const roundTotals = buildRoundTotals(
    currentComp,
    state,
    players.map((p) => p.id),
  );
  return (
    <div className="app score groupScore">
      <header>
        <button className="icon" onClick={leaveCard}>
          <ArrowLeft />
        </button>
        <div>
          <b>{c.name}</b>
          <small>
            {course?.name} · {c.tee} · {APP_VERSION_LABEL}
          </small>
        </div>
      </header>
      <main>
        {cloudStatus&&<p role="status" className="scoreSyncStatus">{cloudStatus}</p>}
        <SideMatches c={c} state={state} me={me} client={supabase} position="top"/>
        <button className="secondary" onClick={() => setShowBoard((v) => !v)}>
          <Trophy /> {showBoard ? "HIDE" : "VIEW"} LIVE LEADERBOARD
        </button>
        {showBoard && (
          <Leaderboard
            c={currentComp}
            state={state}
            setState={setState}
            auth={auth}
            setCloud={setCloud}
          />
        )}{" "}
        {liveMatch && (
          <div className="liveMatchStrip" role="status">
            <b>{liveMatchText}</b>
            <span>
              {liveMatch.played ? `THRU ${liveMatch.played}` : "MATCH READY"}
            </span>
          </div>
        )}
        {c.format === "eclectic" && (
          <div className="card eclecticRoundBanner">
            <b>ECLECTIC SERIES</b>
            <span>{activeEclecticDay(c)?.name} {players.map((player) => {const card=cardFor(player.id),completed=eclecticCompletedRounds(card).length,nextRound=activeEclecticDay(c)?c.roundSchedule.findIndex(d=>d.id===activeEclecticDay(c).id)+1:Math.min(Number(c.eclecticRounds)||3,completed+1);return `${player.name}: Round ${nextRound} of ${c.eclecticRounds||3}`;}).join(" · ")}</span>
            <small>Enter this round normally. Use 0 to mark a pick-up. It does not invalidate your other scores or replace a previous best score.</small>
          </div>
        )}
        <div className="groupCardWrap">
          <p className="scoreSwipeHint">Swipe left on a score, then tap Clear to leave the hole blank.</p>
          <div
            className={`groupGrid ${pairFormat ? "pairedGrid" : ""}`}
            style={{ "--players": cols }}
          >
            {pairFormat && (
              <>
                <div className="teamBandCorner"></div>
                <div
                  className="teamBand teamA"
                  style={{ gridColumn: bands.teamA }}
                >
                  TEAM A ·{" "}
                  {players
                    .slice(0, 2)
                    .map((p) => p.name.split(" ")[0])
                    .join(" & ")}
                </div>
                {bands.teamB && (
                  <div
                    className="teamBand teamB"
                    style={{ gridColumn: bands.teamB }}
                  >
                    TEAM B ·{" "}
                    {players
                      .slice(2, 4)
                      .map((p) => p.name.split(" ")[0])
                      .join(" & ")}
                  </div>
                )}
              </>
            )}
            <div className="gHead holeHead">HOLE</div>
            {players.map((p, idx) => (
              <div
                key={p.id}
                className={`gHead playerHead ${pairFormat ? (idx < 2 ? "teamA" : "teamB") : ""}`}
              >
                <b>{p.name.split(" ")[0]}</b>
                <small>
                  HI {formatHI(hcap(p.id).hi)}
                  {["4bbb-match", "fourball-match"].includes(c.format)
                    ? ` · M${matchRel[p.id] ?? 0}`
                    : ` · PH ${hcap(p.id).ph}`}
                </small>
              </div>
            ))}
            {holeIdx.flatMap((i) => {
              const h = hs[i];
              if (!h) return [];
              return [
                <div className="holeMeta" key={`h-${i}`}>
                  <b>{h.n}</b>
                  <small>
                    P{h.par}
                    <br />
                    SI {h.si}
                  </small>
                </div>,
                ...players.map((p, pi) => {
                  const card = cardFor(p.id),
                    v = card?.gross?.[i] ?? "",
                    sh = shots(p.id, h.si),
                    entered = v !== "" && v !== null && v !== undefined,
                    nr = isNoReturnScore(v),
                    g = entered && !nr ? +v || 0 : 0,
                    net = entered && !nr ? g - sh : null,
                    pts = entered
                      ? nr
                        ? 0
                        : Math.max(0, 2 + (h.par + sh - g))
                      : null,
                    rel = entered && !nr ? g - h.par : null,
                    shape =
                      !entered || nr
                        ? ""
                        : rel <= -2
                          ? "eagle"
                          : rel === -1
                            ? "birdie"
                            : rel === 1
                              ? "bogey"
                              : rel >= 2
                                ? "doubleBogey"
                                : "";
                  return (
                    <SwipeScore
                      value={v}
                      label={`${p.name} hole ${h.n} score`}
                      onClear={() => changeScore(p.id, i, () => '')}
                      className={`groupCell ${entered ? "scoreEntered " : "scoreEmpty "}${nr ? "noReturn " : ""}${pairFormat ? (pi < 2 ? "teamA" : "teamB") : ""}`}
                      key={`${p.id}-${i}`}
                    >
                      <span
                        className="shotDots"
                        title={`${sh} handicap shot${sh === 1 ? "" : "s"}`}
                      >
                        {dots(sh)}
                      </span>
                      <div className={`grossMark ${shape}`}>
                        <input
                          inputMode="numeric"
                          aria-label={`${p.name} hole ${h.n} gross score`}
                          value={c.format==='eclectic'&&nr?'PU':displayHoleScore(v)}
                          placeholder={h.par}
                          onChange={(e) => {
                            if(!validHoleScoreInput(e.target.value))return;
                            const value = normaliseHoleScoreInput(
                              e.target.value,
                            );
                            changeScore(p.id, i, () => value);
                          }}
                        />
                      </div>
                      <div className="holeCalc">
                        {eclecticBestByPlayer&&<small className="eclecticBestHint">Best {eclecticBestByPlayer[p.id]?.[i]>0?eclecticBestByPlayer[p.id][i]:'—'}</small>}
                        {entered && (
                          <>
                            {nr ? <span>{c.format==='eclectic'?'Picked up':'N/R'}</span> : <span>({net})</span>}
                            {(c.format === "stableford" ||
                              c.format === "4bbb-stableford" ||
                              c.format === "aggregate-stableford" ||
                              c.format === "multiplier-stableford") && (
                              <b>{pts} pts</b>
                            )}
                          </>
                        )}
                      </div>
                      <div className="scoreButtons">
                        <button
                          onClick={() =>
                            changeScore(p.id, i, (x) =>
                              decrementHoleScore(x, h.par),
                            )
                          }
                        >
                          −
                        </button>
                        <button
                          onClick={() =>
                            changeScore(p.id, i, (x) =>
                              incrementHoleScore(x, h.par),
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                    </SwipeScore>
                  );
                }),
              ];
            })}
            {c.format==='eclectic'&&<>
              <div className="roundTotalLabel"><b>TODAY</b><small>Recorded strokes</small></div>
              {players.map(p=>{const g=cardFor(p.id)?.gross||[],valid=holeIdx.filter(i=>Number(g[i])>0),pu=holeIdx.filter(i=>isNoReturnScore(g[i])).length;return <div className="roundTotalCell" key={p.id}><strong>{valid.length?valid.reduce((sum,i)=>sum+Number(g[i]),0)+' gross':'—'}</strong><small>{valid.length} scored · {pu} PU</small></div>})}
              <div className="roundTotalLabel"><b>BEST</b><small>Eclectic</small></div>
              {players.map(p=>{const g=eclecticBestByPlayer[p.id]||[],valid=holeIdx.filter(i=>Number(g[i])>0),gross=valid.reduce((sum,i)=>sum+Number(g[i]),0),net=valid.reduce((sum,i)=>sum+Number(g[i])-shots(p.id,hs[i].si),0);return <div className="roundTotalCell" key={p.id}><strong>{valid.length?gross+' gross':'—'}</strong>{c.eclecticScoring!=='gross'&&valid.length>0&&<small>{net} net</small>}<small>{valid.length}/{holeIdx.length} scored</small></div>})}
              </>}{c.format!=='eclectic'&&<IndividualTotalRows totals={roundTotals} />}
          </div>
        </div>
        {!(state.leagues||[]).some(l=>l.id===c.leagueId&&isSwindle(l)) && c.format !== "eclectic" && <TeamRoundTotals totals={roundTotals} />}
        <div className="card groupStatus">
          <b>LIVE GROUP ROUND</b>
          <span>{players.map((p) => p.name).join(" · ")}</span>
          <small>
            Scores save to each golfer's own card. Any golfer in this group can
            continue the same round.
          </small>
        </div>
        <div className="scoreactions">
          {admin && (
            <button className="secondary" onClick={() => setRoundManager(true)}>
              SCORECARD LIST
            </button>
          )}
          <button
            className="secondary"
            onClick={() => {
              const scored = (state.cards || []).some(
                (card) =>
                  card.compId === c.id &&
                  groupIds.includes(card.playerId) && (!paid||card.eclecticDayId===dayId) &&
                  (card.gross || []).some(
                    (v) => v !== "" && v !== null && v !== undefined,
                  ),
              );
              if (scored)
                return alert(
                  "This playing group is locked because scoring has started. Use RESTART ROUND if you need to change the golfers.",
                );
              setSetup(true);
            }}
          >
            CHANGE GROUP
          </button>
          <button
            className="secondary danger"
            onClick={async () => {
              if (
                !confirm(
                  c.format === "eclectic" ? "Restart the current Eclectic round? This clears only the unsubmitted scores from this round. Earlier submitted rounds remain safe." : "Restart this round? This will erase all scores entered for this playing group and allow the golfers to be selected again. This cannot be undone.",
                )
              )
                return;
              const ids = groupIds.filter(id=>!paid||(started(id)&&!counted(id)));
              const gid = savedGroup?.id;
              const now = new Date().toISOString();
              if (c.format === "eclectic") {
                const next = {...state, cards: state.cards.map((card) => card.compId === c.id && ids.includes(card.playerId) ? {...card,gross:Array.from({length:card.gross?.length||hs.length},()=>""),updatedAt:now,lastEditedBy:me.id} : card), audit:[...(state.audit||[]),{id:uid(),societyId:c.societyId,compId:c.id,action:"RESTART CURRENT ECLECTIC ROUND",editedById:me.id,editedByName:me.name,at:now,before:{playerIds:ids},after:{currentRoundCleared:true}}]};
                setState(next);setSetup(true);
                if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token);
                return;
              }
              const removedCards = state.cards.filter(
                (card) => card.compId === c.id && ids.includes(card.playerId),
              );
              const next = {
                ...state,
                deletedCardIds: [
                  ...new Set([
                    ...(state.deletedCardIds || []),
                    ...removedCards.map((card) => card.id),
                  ]),
                ],
                cards: state.cards.filter(
                  (card) =>
                    !(card.compId === c.id && ids.includes(card.playerId)),
                ),
                comps: state.comps.map((q) =>
                  q.id === c.id
                    ? {
                        ...q,
                        roundGroups: (q.roundGroups || []).filter(
                          (g) => g.id !== gid,
                        ),
                      }
                    : q,
                ),
                audit: [
                  ...(state.audit || []),
                  {
                    id: uid(),
                    societyId: c.societyId,
                    compId: c.id,
                    action: "RESTART GROUP ROUND",
                    editedById: me.id,
                    editedByName: me.name,
                    at: now,
                    before: {
                      playerIds: ids,
                      cardIds: removedCards.map((card) => card.id),
                    },
                    after: { cleared: true },
                  },
                ],
              };
              setState(next);
              setGroupIds([me.id]);
              setSetup(true);
              sessionStorage.removeItem(groupDraftKey);
              if (CLOUD && auth?.access_token)
                await saveCloud(next, setCloud, auth.access_token);
            }}
          >
            RESTART ROUND
          </button>
          <button className="primary" onClick={submitGroup}>
            <CheckCircle2 /> {c.format === "eclectic" ? "SUBMIT ECLECTIC ROUND" : "SUBMIT ROUND"}
          </button>
        </div>
        <SideMatches c={c} state={state} me={me} client={supabase}/>
      </main>
    </div>
  );
}

function LeagueMoneyManager({ state, setState, me, society }) {
  const leagues = moneyEligibleLeagues(state, society?.id),
    [leagueId, setLeagueId] = useState(leagues[0]?.id || "");
  useEffect(() => {
    if (!leagues.some((l) => l.id === leagueId))
      setLeagueId(leagues[0]?.id || "");
  }, [society?.id, state.leagues?.length]);
  const [paymentDrafts, setPaymentDrafts] = useState({}),
    [historyGolfer, setHistoryGolfer] = useState(null);
  const league = leagues.find((l) => l.id === leagueId);
  if (!league)
    return (
      <div className="card">
        <h3>LEAGUE MONEY</h3>
        <p className="muted">No League with players in this Group.</p>
      </div>
    );
  if(league.seasonRules)return <><label>Season<select value={leagueId} onChange={e=>setLeagueId(e.target.value)}>{leagues.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><SeasonMoneyManager state={state} setState={setState} league={league} me={me}/></>;
  const cfg = {
      entryFee: 12,
      runningCostPerPlayer: 0,
      twosFee: 8,
      weeklyPrizePerPlayer: 10,
      finalFirst: 60,
      ...(league.moneySettings || {}),
    },
    paid = league.moneyPaidIn || {},
    settled = league.moneyPaidOut || {},
    payments = league.moneyPayoutPayments || {};
  const linkedPlayoffs = linkedPrizePlayoffs(state, league.id),
    selectedPlayoff =
      linkedPlayoffs.find((record) => record.id === cfg.playoffSeriesId) ||
      linkedPlayoffs[0] ||
      null,
    prizeDestination = selectedPlayoff
      ? cfg.seasonPrizeDestination || "playoff"
      : "league-table",
    separatePlayoffFund =
      prizeDestination === "separate"
        ? Math.max(0, +cfg.separatePlayoffPot || 0)
        : 0;
  const members = (league.memberIds || [])
      .map((id) => state.players.find((p) => p.id === id))
      .filter(Boolean),
    totalPerPlayer = (+cfg.entryFee || 0) + (+cfg.twosFee || 0),
    expected = members.length * totalPerPlayer + separatePlayoffFund,
    received = members.reduce(
      (n, p) => n + (paid[p.id] ? totalPerPlayer : 0),
      separatePlayoffFund,
    );
  let wl = null;
  try {
    wl = winterLeagueTable(league, state);
  } catch {}
  const weeks = wl?.weekly || [],
    payouts = [],
    twosLedger = [];
  let twosCarry = 0;
  const twosPerWeek =
    (members.length * (+cfg.twosFee || 0)) /
    Math.max(1, weeks.length || league.targetCompetitions || 1);
  const weekIsFinal = (w) =>
    effectiveCompStatus(w.comp) === "completed" &&
    !resultsEmbargoActive(w.comp);
  weeks.forEach((w) => {
    if (!weekIsFinal(w)) return;
    const winner = w.rows?.find(
      (r) => r.position === 1 && Number.isFinite(r.points),
    );
    if (winner) {
      const team = (league.teams || []).find((t) => t.id === winner.teamId);
      for (const id of team?.memberIds || []) {
        const p = state.players.find((x) => x.id === id);
        if (p)
          payouts.push({
            key: "week-" + w.comp.id + "-" + id,
            playerId: id,
            name: p.name,
            reason: "Week " + w.weekNumber + " winner",
            amount: +cfg.weeklyPrizePerPlayer || 0,
          });
      }
    }
    const c = w.comp;
    twosCarry += twosPerWeek;
    const pot = twosCarry,
      ids = new Set(c?.entries || league.memberIds || []),
      hits = [];
    (state.cards || [])
      .filter((card) => card.compId === c?.id && ids.has(card.playerId))
      .forEach((card) =>
        (card.gross || []).forEach((g, h) => {
          if (+g === 2) hits.push({ playerId: card.playerId, hole: h + 1 });
        }),
      );
    const won = hits.length > 0,
      share = hits.length ? pot / hits.length : 0,
      allocations = [];
    const allocated = new Set();
    for (const team of league.teams || []) {
      const memberIds = (team.memberIds || []).filter((id) =>
          state.players.some((p) => p.id === id),
        ),
        teamHits = hits.filter((h) => memberIds.includes(h.playerId));
      if (!teamHits.length) continue;
      memberIds.forEach((id) => allocated.add(id));
      if (team.shareTwos) {
        const each = (share * teamHits.length) / Math.max(1, memberIds.length);
        for (const id of memberIds)
          allocations.push({
            playerId: id,
            amount: each,
            reason: `Week ${w.weekNumber} 2s · ${team.name} shared`,
          });
      } else
        for (const id of memberIds) {
          const count = teamHits.filter((h) => h.playerId === id).length;
          if (count)
            allocations.push({
              playerId: id,
              amount: share * count,
              reason: `Week ${w.weekNumber} 2s`,
            });
        }
    }
    for (const id of new Set(hits.map((h) => h.playerId)))
      if (!allocated.has(id)) {
        const count = hits.filter((h) => h.playerId === id).length;
        allocations.push({
          playerId: id,
          amount: share * count,
          reason: `Week ${w.weekNumber} 2s`,
        });
      }
    twosLedger.push({
      week: w.weekNumber,
      comp: c,
      pot,
      hits,
      status: won ? "won" : "rolled",
      share,
      allocations,
    });
    if (won) {
      for (const a of allocations) {
        const p = state.players.find((x) => x.id === a.playerId);
        if (p)
          payouts.push({
            key: "twos-" + c.id + "-" + a.playerId,
            playerId: a.playerId,
            name: p.name,
            reason: a.reason,
            amount: a.amount,
          });
      }
      twosCarry = 0;
    }
  });
  const scheduledWeekCount = Math.max(
      weeks.length,
      Number(league.targetCompetitions) || 0,
    ),
    weeklyWinnerRecipients = (league.teams || []).length
      ? Math.max(
          1,
          ...(league.teams || []).map((team) =>
            Math.max(1, (team.memberIds || []).length),
          ),
        )
      : 1,
    {
      entryFund: leaguePot,
      weeklyPrizeFund: weeklyCommitted,
      seasonEndingFund: finalPot,
    } = leaguePrizeForecast({
      memberCount: members.length,
      entryFeePerPlayer: cfg.entryFee,
      runningCostPerPlayer: cfg.runningCostPerPlayer,
      twosFeePerPlayer: cfg.twosFee,
      scheduledWeeks: scheduledWeekCount,
      weeklyPrizePerPlayer: cfg.weeklyPrizePerPlayer,
      weeklyWinnerRecipients,
    }),
    {
      leaguePot: leagueFinalPot,
      playoffPot,
      championBonus,
    } = seasonPrizePots({
      remainingLeaguePot: finalPot,
      destination: prizeDestination,
      playoffPercent: cfg.playoffPotPercent ?? 50,
      separatePlayoffPot: cfg.separatePlayoffPot,
      leagueChampionBonus: cfg.leagueChampionBonus,
      playoffCancelled:
        selectedPlayoff?.status === "cancelled" ||
        selectedPlayoff?.matchplay?.status === "cancelled",
      cancellationFallback: cfg.playoffCancellationFallback,
    }),
    completed = weeks.length > 0 && weeks.every(weekIsFinal);
  if (completed && wl?.table?.length && leagueFinalPot > 0) {
    const first = wl.table[0],
      second = wl.table[1],
      pct = Math.max(0, Math.min(100, +cfg.finalFirst || 0));
    for (const [team, amount, label] of [
      [first, (leagueFinalPot * pct) / 100, "League 1st"],
      [second, (leagueFinalPot * (100 - pct)) / 100, "League 2nd"],
    ])
      if (team && amount > 0)
        for (const id of team.memberIds || []) {
          const p = state.players.find((x) => x.id === id);
          if (p)
            payouts.push({
              key: "final-" + label + "-" + id,
              playerId: id,
              name: p.name,
              reason: label,
              amount: amount / Math.max(1, team.memberIds?.length || 1),
            });
        }
  }
  if (completed && wl?.table?.length && championBonus > 0) {
    const first = wl.table[0],
      ids = (first?.memberIds || []).filter((id) =>
        state.players.some((player) => player.id === id),
      );
    for (const id of ids) {
      const player = state.players.find((item) => item.id === id);
      payouts.push({
        key: `league-champion-bonus-${id}`,
        playerId: id,
        name: player.name,
        reason: "League champion bonus",
        amount: championBonus / Math.max(1, ids.length),
      });
    }
  }
  const playoffPlacings = completedPlayoffPlacings(selectedPlayoff);
  if (playoffPot > 0 && playoffPlacings) {
    const pct = Math.max(
      0,
      Math.min(100, +(cfg.playoffFinalFirst ?? 60) || 0),
    );
    for (const [entrantId, amount, label] of [
      [playoffPlacings.winnerId, (playoffPot * pct) / 100, "Playoff winner"],
      [
        playoffPlacings.runnerUpId,
        (playoffPot * (100 - pct)) / 100,
        "Playoff runner-up",
      ],
    ]) {
      const shares = entrantPrizeShares(league, entrantId, amount).filter(
        ({ playerId }) => state.players.some((player) => player.id === playerId),
      );
      if (!shares.length || amount <= 0) continue;
      for (const { playerId, amount: playerAmount } of shares) {
        const player = state.players.find((item) => item.id === playerId);
        payouts.push({
          key: `playoff-${selectedPlayoff.id}-${label}-${playerId}`,
          playerId,
          name: player.name,
          reason: label,
          amount: playerAmount,
        });
      }
    }
  }
  const toPence = (amount) => Math.round((Number(amount) || 0) * 100);
  const paidFor = (x) =>
    Object.prototype.hasOwnProperty.call(payments, x.key)
      ? Math.max(0, Math.min(toPence(x.amount), toPence(payments[x.key])))
      : settled[x.key]
        ? toPence(x.amount)
        : 0;
  const balances = new Map(
    members.map((player) => [
      player.id,
      { name: player.name, earned: 0, paid: 0, prizes: [], history: [] },
    ]),
  );
  const sharingTeams = new Map(
    (league.teams || []).flatMap((team) =>
      (team.memberIds || []).map((id) => [id, team]),
    ),
  );
  for (const payout of payouts) {
    if (!balances.has(payout.playerId))
      balances.set(payout.playerId, {
        name: payout.name,
        earned: 0,
        paid: 0,
        prizes: [],
        history: [],
      });
    const balance = balances.get(payout.playerId);
    balance.earned += toPence(payout.amount);
    const legacyPaid = paidFor(payout);
    if (legacyPaid > 0)
      balance.history.push({
        id: payout.key,
        amountPence: legacyPaid,
        description: payout.reason,
      });
    balance.paid += legacyPaid;
    balance.prizes.push(payout);
  }
  for (const payment of Object.values(league.moneyPaymentsById || {})) {
    const balance = balances.get(payment.playerId);
    if (!balance) continue;
    balance.history.push(payment);
    balance.paid += payment.amountPence;
  }
  const totalWinnings =
    [...balances.values()].reduce(
      (total, balance) => total + balance.earned,
      0,
    ) / 100;
  const paidOut =
    [...balances.values()].reduce((total, balance) => total + balance.paid, 0) /
    100;
  const owed =
    [...balances.values()].reduce(
      (total, balance) => total + Math.max(0, balance.earned - balance.paid),
      0,
    ) / 100;
  const bankExpected = received - paidOut;
  const updateLeague = (update) =>
    setState((s) => ({
      ...s,
      leagues: (s.leagues || []).map((l) =>
        l.id === league.id ? update(l) : l,
      ),
    }));
  const setCfg = (key, value) => {
    if(key==='runningCostPerPlayer'&&(+value<0||+value>+cfg.entryFee)||key==='entryFee'&&+value<+(cfg.runningCostPerPlayer||0))return alert('Running costs cannot exceed the entry fee.');
    updateLeague((l) => ({
      ...l,
      moneySettings: { ...cfg, ...l.moneySettings, [key]: value },
    }));
  };
  const toggleIn = (id) =>
    updateLeague((l) => ({
      ...l,
      moneyPaidIn: { ...l.moneyPaidIn, [id]: !l.moneyPaidIn?.[id] },
      moneyActivity:[...(l.moneyActivity||[]),{id:uid(),type:'entry-status',playerId:id,paid:!l.moneyPaidIn?.[id],at:new Date().toISOString()}],
    }));
  const draftKey = (playerId) => league.id + ":" + playerId;
  const recordPayment = (playerId, amountPence, owedPence) => {
    if (
      !Number.isSafeInteger(amountPence) ||
      amountPence <= 0 ||
      amountPence > owedPence
    )
      return;
    const id = uid(),
      recordedAt = new Date().toISOString();
    updateLeague((l) => ({
      ...l,
      moneyPaymentsById: {
        ...l.moneyPaymentsById,
        [id]: {
          id,
          playerId,
          amountPence,
          recordedAt,
          recordedBy: me?.id || null,
        },
      },
      moneyActivity:[...(l.moneyActivity||[]),{id:uid(),type:'payout',playerId,amountPence,at:recordedAt}],
    }));
    setPaymentDrafts((drafts) => ({ ...drafts, [draftKey(playerId)]: "" }));
  };
  const toggleSharing = (team) => {
    const shareTwos = !team.shareTwos;
    updateLeague((l) => ({
      ...l,
      teams: (l.teams || []).map((t) =>
        t.id === team.id ? { ...t, shareTwos } : t,
      ),
      updatedAt: new Date().toISOString(),
    }));
  };
  return (
    <div className="leagueMoney">
      <div className="card">
        <h3>LEAGUE MONEY</h3>
        <p className="muted">
          Admin calculator only. GGC does not connect to or move money in your
          bank account.
        </p>
        <label>
          League
          <select
            value={league.id}
            onChange={(e) => setLeagueId(e.target.value)}
          >
            {leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid">
          <label>
            League entry fee per player £
            <input
              type="number"
              min="0"
              step="0.5"
              value={cfg.entryFee}
              onChange={(e) => setCfg("entryFee", +e.target.value || 0)}
            />
          </label>
          <label>Running costs per season entrant (£)<input type="number" min="0" max={cfg.entryFee} step="0.01" value={cfg.runningCostPerPlayer||0} onChange={e=>setCfg("runningCostPerPlayer",+e.target.value||0)}/><small>Excluded from league prizes; included in the full entry fee.</small></label>
          <label>
            2s contribution per player £
            <input
              type="number"
              min="0"
              step="0.5"
              value={cfg.twosFee}
              onChange={(e) => setCfg("twosFee", +e.target.value || 0)}
            />
          </label>
          <label>
            Weekly winner per player £
            <input
              type="number"
              min="0"
              step="0.5"
              value={cfg.weeklyPrizePerPlayer}
              onChange={(e) =>
                setCfg("weeklyPrizePerPlayer", +e.target.value || 0)
              }
            />
          </label>
          <label>
            {selectedPlayoff ? "League table 1st / 2nd split" : "Final 1st / 2nd split"}
            <select
              value={cfg.finalFirst}
              onChange={(e) => setCfg("finalFirst", +e.target.value)}
            >
              <option value="100">Winner takes all</option>
              <option value="70">70 / 30</option>
              <option value="60">60 / 40</option>
              <option value="50">50 / 50</option>
            </select>
          </label>
        </div>
        {selectedPlayoff && (
          <div className="playoffMoneySettings">
            <h4>SEASON PRIZE MONEY</h4>
            <div className="seasonMoneyCalculation">
              <h5>HOW THE SEASON-ENDING POT IS CALCULATED</h5>
              <div>
                <span>Total collected</span>
                <b>
                  {members.length} golfers × {money2(totalPerPlayer)} = {money2(members.length * totalPerPlayer)}
                </b>
              </div>
              <div>
                <span>2s fund reserved separately</span>
                <b>
                  {members.length} golfers × {money2(cfg.twosFee)} = {money2(members.length * (+cfg.twosFee || 0))}
                </b>
              </div>
              <div>
                <span>Weekly prizes reserved</span>
                <b>
                  {scheduledWeekCount} weeks × {weeklyWinnerRecipients} winners × {money2(cfg.weeklyPrizePerPlayer)} = {money2(weeklyCommitted)}
                </b>
              </div>
              <div className="seasonMoneyTotal">
                <span>Season-ending pot</span>
                <b>{money2(members.length * totalPerPlayer)} − {money2(members.length * (+cfg.twosFee || 0))} − {money2(weeklyCommitted)} = {money2(finalPot)}</b>
              </div>
            </div>
            <p className="playoffMoneyExplanation">
              Now choose how the {money2(finalPot)} season-ending pot is shared
              between the League table and {selectedPlayoff.name}. No second
              entry fee or 2s fund is created.
            </p>
            {linkedPlayoffs.length > 1 && (
              <label>
                Prize playoff
                <select
                  value={selectedPlayoff.id}
                  onChange={(event) =>
                    setCfg("playoffSeriesId", event.target.value)
                  }
                >
                  {linkedPlayoffs.map((record) => (
                    <option key={record.id} value={record.id}>
                      {record.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="grid">
              <label>
                Allocate the season-ending pot to
                <select
                  value={prizeDestination}
                  onChange={(event) =>
                    setCfg("seasonPrizeDestination", event.target.value)
                  }
                >
                  <option value="league-table">League table only</option>
                  <option value="playoff">Knockouts only</option>
                  <option value="split">Split League and knockouts</option>
                  <option value="separate">League table + separate knockout fund</option>
                </select>
              </label>
              {prizeDestination === "split" && (
                <label>
                  Knockout share of season-ending pot %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="5"
                    value={cfg.playoffPotPercent ?? 50}
                    onChange={(event) =>
                      setCfg(
                        "playoffPotPercent",
                        Math.max(0, Math.min(100, +event.target.value || 0)),
                      )
                    }
                  />
                </label>
              )}
              {prizeDestination === "separate" && (
                <label>
                  Separate knockout fund £
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={cfg.separatePlayoffPot ?? 0}
                    onChange={(event) =>
                      setCfg("separatePlayoffPot", +event.target.value || 0)
                    }
                  />
                </label>
              )}
              {prizeDestination !== "league-table" && (
                <label>
                  Knockout winner / runner-up split
                  <select
                    value={cfg.playoffFinalFirst ?? 60}
                    onChange={(event) =>
                      setCfg("playoffFinalFirst", +event.target.value)
                    }
                  >
                    <option value="100">Winner takes all</option>
                    <option value="70">70 / 30</option>
                    <option value="60">60 / 40</option>
                    <option value="50">50 / 50</option>
                  </select>
                </label>
              )}
              {prizeDestination !== "league-table" && (
                <label className="playoffCancellationField">
                  If the knockout is cancelled
                  <select
                    value={cfg.playoffCancellationFallback ?? "league-table"}
                    onChange={(event) =>
                      setCfg("playoffCancellationFallback", event.target.value)
                    }
                  >
                    <option value="league-table">Return its pot to the League table</option>
                    <option value="hold">Hold it for manual allocation</option>
                  </select>
                </label>
              )}
            </div>
            <div className="playoffMoneySummary">
              <span>
                <small>League-table pot</small>
                <b>{money2(leagueFinalPot)}</b>
                <em>
                  {leagueFinalPot > 0
                    ? `${cfg.finalFirst}% winner · ${100 - cfg.finalFirst}% runner-up`
                    : "No League-table payout"}
                </em>
              </span>
              <span>
                <small>Knockout pot</small>
                <b>{money2(playoffPot)}</b>
                <em>
                  {playoffPot > 0
                    ? selectedPlayoff?.matchplay?.entrantType === "team"
                      ? `Winning team ${money2((playoffPot * (cfg.playoffFinalFirst ?? 60)) / 100)} (${money2((playoffPot * (cfg.playoffFinalFirst ?? 60)) / 200)} each) · Runner-up team ${money2((playoffPot * (100 - (cfg.playoffFinalFirst ?? 60))) / 100)} (${money2((playoffPot * (100 - (cfg.playoffFinalFirst ?? 60))) / 200)} each)`
                      : `${cfg.playoffFinalFirst ?? 60}% winner · ${100 - (cfg.playoffFinalFirst ?? 60)}% runner-up`
                    : "No knockout payout"}
                </em>
              </span>
              {championBonus > 0 && (
                <span>
                  <small>League champion bonus</small>
                  <b>{money2(championBonus)}</b>
                </span>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="card">
        <h3>RECONCILIATION</h3>
        {cfg.runningCostPerPlayer>0&&<p>Running costs reserved: {money2(members.length*cfg.runningCostPerPlayer)}. {weeklyCommitted>leaguePot&&<strong>Weekly prize commitments exceed the remaining prize fund; review the weekly prize setting.</strong>}</p>}
        <div className="leaderrow">
          <span>
            <b>Expected when everyone has paid</b>
            <small>
              {members.length} golfers × {money2(totalPerPlayer)}
              {separatePlayoffFund > 0
                ? ` + ${money2(separatePlayoffFund)} separate knockout fund`
                : ""}
            </small>
          </span>
          <em>{money2(expected)}</em>
        </div>
        <div className="leaderrow">
          <span>
            <b>Received and ticked off</b>
            <small>
              {members.filter((p) => paid[p.id]).length} of {members.length}{" "}
              paid
            </small>
          </span>
          <em>{money2(received)}</em>
        </div>
        <div className="leaderrow">
          <span>
            <b>Paid out</b>
          </span>
          <em>{money2(paidOut)}</em>
        </div>
        <div className="leaderrow">
          <span>
            <b>{cfg.runningCostPerPlayer>0?'Recorded bank balance':'Total prize fund'}</b>
            <small>Received minus payouts entered; includes any running costs.</small>
          </span>
          <em>{money2(bankExpected)}</em>
        </div>
        <div className="leaderrow">
          <span>
            <b>Still owed to golfers</b>
          </span>
          <em>{money2(owed)}</em>
        </div>
      </div>
      <div className="card">
        <h3>WHO HAS PAID IN?</h3>
        {members.map((p) => (
          <div className="memberRow" key={p.id}>
            <span>
              <b>{p.name}</b>
              <small>
                {money2(totalPerPlayer)} · {money2(cfg.entryFee)} League +{" "}
                {money2(cfg.twosFee)} 2s
              </small>
            </span>
            <button
              className={paid[p.id] ? "mini" : "mini secondary"}
              onClick={() => toggleIn(p.id)}
            >
              {paid[p.id] ? "✓ PAID" : "NOT PAID"}
            </button>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>PAYOUTS</h3>
        {balances.size ? (
          <div
            className="payoutRoster"
            role="region"
            aria-label="Golfer payouts"
          >
            <div className="payoutRosterHead" aria-hidden="true">
              <span>Golfer</span>
              <span>Winnings</span>
              <span>Paid</span>
              <span>Owed</span>
              <span>New payment</span>
              <span>Record</span>
              <span>2s shared</span>
            </div>
            {[...balances]
              .sort(([, a], [, b]) => a.name.localeCompare(b.name))
              .map(([playerId, balance]) => {
                const key = draftKey(playerId),
                  draft = paymentDrafts[key] || "",
                  amount = toPence(draft),
                  owed = Math.max(0, balance.earned - balance.paid);
                const team = sharingTeams.get(playerId),
                  canShare = (team?.memberIds || []).length === 2,
                  open = historyGolfer === key;
                return (
                  <div className="payoutGolfer" key={playerId}>
                    <button
                      type="button"
                      className="payoutGolferName"
                      aria-expanded={open}
                      onClick={() => setHistoryGolfer(open ? null : key)}
                    >
                      <span>{balance.name}</span>
                      <small>{open ? "Hide history" : "View history"}</small>
                    </button>
                    <div className="payoutFigure">
                      <small>Winnings</small>
                      <b>{money2(balance.earned / 100)}</b>
                    </div>
                    <div className="payoutFigure">
                      <small>Paid</small>
                      <b>{money2(balance.paid / 100)}</b>
                    </div>
                    <div className="payoutFigure payoutOwed">
                      <small>Owed</small>
                      <b>{money2(owed / 100)}</b>
                    </div>
                    <label className="payoutAmount">
                      <small>New payment</small>
                      <span>
                        £
                        <input
                          type="number"
                          inputMode="decimal"
                          aria-label={"New payment for " + balance.name}
                          min="0.01"
                          max={owed / 100}
                          step="0.01"
                          placeholder="0.00"
                          value={draft}
                          disabled={!owed}
                          onChange={(e) =>
                            setPaymentDrafts((current) => ({
                              ...current,
                              [key]: e.target.value,
                            }))
                          }
                        />
                      </span>
                    </label>
                    <button
                      type="button"
                      className="mini primary payoutRecord"
                      disabled={amount <= 0 || amount > owed}
                      onClick={() => recordPayment(playerId, amount, owed)}
                    >
                      Record
                    </button>
                    <label className="payoutShare">
                      <small>2s shared</small>
                      {canShare ? (
                        <input
                          type="checkbox"
                          checked={!!team.shareTwos}
                          aria-label={"Share 2s for " + team.name}
                          onChange={() => toggleSharing(team)}
                        />
                      ) : (
                        <span>—</span>
                      )}
                    </label>
                    {open && (
                      <div className="payoutHistory">
                        <b>Payment history</b>
                        {balance.history.length ? (
                          <ul>
                            {[...balance.history]
                              .sort((a, b) =>
                                (b.recordedAt || "").localeCompare(
                                  a.recordedAt || "",
                                ),
                              )
                              .map((payment) => (
                                <li key={payment.id}>
                                  {money2(payment.amountPence / 100)} ·{" "}
                                  {payment.recordedAt
                                    ? new Intl.DateTimeFormat("en-GB", {
                                        dateStyle: "medium",
                                        timeStyle: "short",
                                        timeZone: "Europe/London",
                                      }).format(new Date(payment.recordedAt))
                                    : `Previously recorded · ${payment.description}`}
                                </li>
                              ))}
                          </ul>
                        ) : (
                          <p className="muted">No payments recorded.</p>
                        )}
                        {balance.prizes.length > 0 && (
                          <>
                            <b>Winnings breakdown</b>
                            <ul>
                              {balance.prizes.map((prize) => (
                                <li key={prize.key}>
                                  {prize.reason} · {money2(prize.amount)}
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            <div className="payoutTotals" aria-label="Payout totals">
              <strong className="payoutTotalsName">Total</strong>
              <div className="payoutFigure">
                <small>Winnings</small>
                <b>{money2(totalWinnings)}</b>
              </div>
              <div className="payoutFigure">
                <small>Paid</small>
                <b>{money2(paidOut)}</b>
              </div>
              <div className="payoutFigure payoutOwed">
                <small>Owed</small>
                <b>{money2(owed)}</b>
              </div>
              <span className="payoutTotalsBlank" aria-hidden="true" />
              <span className="payoutTotalsBlank" aria-hidden="true" />
              <span className="payoutTotalsBlank" aria-hidden="true" />
            </div>
          </div>
        ) : (
          <p className="muted">No golfers in this League.</p>
        )}
        <h4>2S CLUB · WEEK BY WEEK</h4>
        <p className="muted">
          Every gross 2 earns one equal share. Teams marked “2s shared” divide
          all shares earned by either partner equally; other golfers keep their
          own shares.
        </p>
        {twosLedger.map((w) => {
          const detail =
            w.status === "won"
              ? `${money2(w.share)} per 2 · payout confirmed`
              : "No gross 2s · pot carried forward";
          return (
            <div className="twosLedgerWeek" key={`twos-week-${w.week}`}>
              <div className="twosLedgerSummary">
                <span>
                  <b>
                    Week {w.week} · {effectiveCompStatus(w.comp).toUpperCase()}
                  </b>
                  <small>
                    {w.hits.length} gross 2{w.hits.length === 1 ? "" : "s"} ·{" "}
                    {detail}
                  </small>
                </span>
                <em>{money2(w.pot)}</em>
              </div>
              {w.allocations.map((a) => {
                const p = state.players.find((x) => x.id === a.playerId);
                return (
                  <div className="twosPayoutRow" key={a.playerId}>
                    <span>
                      <b>{p?.name || "Unknown golfer"}</b>
                      <small>{a.reason}</small>
                    </span>
                    <em>{money2(a.amount)} earned</em>
                  </div>
                );
              })}
            </div>
          );
        })}
        {twosCarry > 0 && (
          <p className="muted">
            <b>2s rollover:</b> {money2(twosCarry)} currently carried forward.
          </p>
        )}
        <p className="muted">
          League prize pot after weekly winner prizes: <b>{money2(finalPot)}</b>
          {selectedPlayoff && prizeDestination !== "league-table"
            ? playoffPlacings
              ? " · knockout payout is now included above"
              : " · knockout payout appears when the playoff final is complete"
            : completed
              ? " · final split is now included above"
              : " · final 1st/2nd payout appears when the League is complete"}
          .
        </p>
      </div>
    </div>
  );
}

function SettingsHub({state,setState,me,society,setSocId,setTab,hiddenGroups,toggleGroupVisibility,setEditComp,setEditMatchplay,setModal,auth,setCloud,openMembershipCreation}){
 const [coursesOpen,setCoursesOpen]=useState(false);
 const settingsSectionKey=`ggc-settings-section-${society?.id||'none'}`;const[section,setSectionState]=useState(()=>sessionStorage.getItem(settingsSectionKey)||null);const setSection=v=>{setSectionState(v);if(v)sessionStorage.setItem(settingsSectionKey,v);else sessionStorage.removeItem(settingsSectionKey)};const groups=(state.societies||[]).filter(g=>me&&((g.members||[]).includes(me.id)||g.ownerId===me.id||(g.admins||[]).includes(me.id)));
 const[expandedGroupId,setExpandedGroupId]=useState(()=>section?society?.id:null);
 const pick=g=>{if(expandedGroupId===g.id&&society?.id===g.id){setExpandedGroupId(null);return}setSocId(g.id);localStorage.setItem('ggc-society',g.id);setSectionState(null);setExpandedGroupId(g.id)};
 const admin=!!me&&(society?.ownerId===me.id||(society?.admins||[]).includes(me.id));const comps=(state.comps||[]).filter(c=>c.societyId===society?.id&&c.status!=='deleted');
 const management=competitionManagementSections(state,society?.id);
 const openLeague=id=>{sessionStorage.setItem(`ggc-league-setup-${society.id}`,JSON.stringify({selected:id,creating:false,editingLeague:true,name:'',target:10,weekDates:[]}));setSection('leagues')};
 const openMembers=()=>{sessionStorage.setItem('ggc-groups-selected',society.id);setTab('groups')};
 const persist=next=>{setState(next)};
 const publicSharingEnabled=society?.publicLeaderboardsEnabled!==false;
 const setPublicSharingEnabled=enabled=>setState(previous=>({...previous,societies:previous.societies.map(g=>g.id===society.id?{...g,publicLeaderboardsEnabled:enabled}:g)}));
 return <><Title t="Settings"/><p className="muted">The control centre for Groups, competitions, Leagues, handicaps, OOM and advanced setup.</p><div className="ggcGlobalSettings"><section className="ggcSettingsSection" key="courses"><button className={coursesOpen?'card selected':'card'} id="settings-courses-toggle" aria-expanded={coursesOpen} aria-controls="settings-courses-content" onClick={()=>setCoursesOpen(v=>!v)}><TileLabel icon={Flag} title="COURSE MANAGEMENT" subtitle="Shared by all Groups · find, scan and manage courses."/><ChevronRight aria-hidden="true"/></button>{coursesOpen&&<div className="ggcSettingsBody" id="settings-courses-content" role="region" aria-labelledby="settings-courses-toggle"><div className="settingsPanel"><Admin state={state} setState={setState} society={society} me={me} setSocId={setSocId} auth={auth} setCloud={setCloud} coursesOnly/></div></div>}</section></div><SectionTitle a="GROUPS"/><p className="muted settingsGroupHint">Open a Group to manage it. Untick “Show on Home” to hide it from Home, Competitions and OOM without leaving it.</p><div className="settingsGroupLabels" aria-hidden="true"><span>MANAGE</span><span>SHOW OR HIDE</span></div>{groups.map(g=>{const shown=!hiddenGroups.includes(g.id),open=expandedGroupId===g.id&&society?.id===g.id;return <section className="ggcSettingsGroupAccordion" key={g.id} data-expanded={open}><div className={`settingsGroup card${shown?'':' hidden'}`}><button className="settingsGroupPick" id={`settings-group-${g.id}-toggle`} aria-expanded={open} aria-controls={`settings-group-${g.id}-content`} onClick={()=>pick(g)}><TileLabel icon={Users} title={g.name} subtitle={<>{validGroupMemberIds(g,state).length} members · {(state.comps||[]).filter(c=>c.societyId===g.id&&c.status!=='deleted').length} competitions</>}/><ChevronRight aria-hidden="true"/></button><label className="settingsGroupVisibility"><input type="checkbox" checked={shown} onChange={()=>toggleGroupVisibility(g.id)} aria-label={`Show ${g.name} on Home`}/><span>SHOW ON HOME</span></label></div>{open&&<div className="ggcSettingsGroupContent" id={`settings-group-${g.id}-content`} role="region" aria-labelledby={`settings-group-${g.id}-toggle`}>{society&&!admin&&<div className="card"><b>MEMBER ACCESS</b><p className="muted">Management settings are available to Group Owners and Admins. You can still view competitions, results, OOM and handicaps from the main tabs.</p></div>}{society&&admin&&<><div className="ggcGroupManageHeading">Manage {society.name}</div><div className="settingsTiles"><section className="ggcSettingsSection" key="competitions"><button className={section==='competitions'?'card selected':'card'} id="settings-competitions-toggle" aria-expanded={section==='competitions'} aria-controls="settings-competitions-content" onClick={()=>setSection(section==='competitions'?null:'competitions')}><TileLabel icon={Flag} title="COMPETITIONS" subtitle="Advanced setup, money and scoring."/><ChevronRight aria-hidden="true"/></button>{section==='competitions'&&<div className="ggcSettingsBody" id="settings-competitions-content" role="region" aria-labelledby="settings-competitions-toggle"><div className="card settingsPanel"><h3>COMPETITION MANAGEMENT</h3><p className="muted">Manage standalone competitions here. League rounds are managed inside their League so dates, scoring windows and release times stay together.</p><h3>STANDALONE COMPETITIONS</h3>{management.standalone.length?management.standalone.map(c=><div className="settingsItem" key={c.id}><span><b>{c.name}</b><small>{effectiveCompStatus(c).toUpperCase()} · {formats.find(f=>f[0]===c.format)?.[1]||c.format}</small></span><button className="mini secondary" onClick={()=>{setEditComp(c);setModal('editcomp')}}>MANAGE</button></div>):<Empty text="No standalone competitions in this Group."/>}{management.leagues.length>0&&<><h3>LEAGUES</h3><p className="muted">Open a League to manage its weeks, schedules, teams and rules together.</p>{management.leagues.map(({league,competitions})=><div className="settingsItem" key={league.id}><span><b>{league.name}</b><small>{competitions.length} competition{competitions.length===1?'':'s'}</small></span><button className="mini secondary" onClick={()=>openLeague(league.id)}>MANAGE LEAGUE</button></div>)}</>}<button className="primary" onClick={()=>openMembershipCreation('standalone',()=>setModal('comp'))}><Plus/> CREATE COMPETITION</button></div></div>}</section>
<section className="ggcSettingsSection" key="leagues"><button className={section==='leagues'?'card selected':'card'} id="settings-leagues-toggle" aria-expanded={section==='leagues'} aria-controls="settings-leagues-content" onClick={()=>setSection(section==='leagues'?null:'leagues')}><TileLabel icon={Trophy} title="LEAGUES" subtitle="Weeks, teams, badges and League handicaps."/><ChevronRight aria-hidden="true"/></button>{section==='leagues'&&<div className="ggcSettingsBody" id="settings-leagues-content" role="region" aria-labelledby="settings-leagues-toggle"><div className="settingsPanel"><Leagues checkCreation={async feature=>{if(CLOUD)await requireMembershipCreation(supabase,auth?.user?.id,feature)}} state={state} setState={setState} me={me} societyId={society.id} storageAuth={CLOUD&&auth?.access_token?{url:SUPA_URL,key:SUPA_KEY,token:auth.access_token}:null} onPersist={persist} onCreateCompetition={league=>{setEditComp({__newLeague:true,...leagueCompetitionPreset(league),batchBaseName:league.batchBaseName||'',batchDates:league.batchDates||[]});setModal('leaguecomp')}} onEditCompetition={c=>{setEditComp(c);setModal('editcomp')}}/></div></div>}</section>
<section className="ggcSettingsSection" key="money"><button className={section==='money'?'card selected':'card'} id="settings-money-toggle" aria-expanded={section==='money'} aria-controls="settings-money-content" onClick={()=>setSection(section==='money'?null:'money')}><TileLabel icon={Wallet} title="LEAGUE MONEY" subtitle="Paid in, payouts and bank reconciliation."/><ChevronRight aria-hidden="true"/></button>{section==='money'&&<div className="ggcSettingsBody" id="settings-money-content" role="region" aria-labelledby="settings-money-toggle"><LeagueMoneyManager state={state} setState={setState} me={me} society={society}/></div>}</section>
<section className="ggcSettingsSection" key="competition-money"><button className={section==='competition-money'?'card selected':'card'} id="settings-competition-money-toggle" aria-expanded={section==='competition-money'} aria-controls="settings-competition-money-content" onClick={()=>setSection(section==='competition-money'?null:'competition-money')}><TileLabel icon={Wallet} title="COMPETITION MONEY" subtitle="Standalone competition entry fees and payouts."/><ChevronRight aria-hidden="true"/></button>{section==='competition-money'&&<div className="ggcSettingsBody" id="settings-competition-money-content" role="region" aria-labelledby="settings-competition-money-toggle"><EclecticCompetitionMoney key={society.id} state={state} setState={setState} me={me} society={society}/></div>}</section>
<section className="ggcSettingsSection" key="oom"><button className={section==='oom'?'card selected':'card'} id="settings-oom-toggle" aria-expanded={section==='oom'} aria-controls="settings-oom-content" onClick={()=>setSection(section==='oom'?null:'oom')}><TileLabel icon={Trophy} title="OOM MANAGEMENT" subtitle="Counting rounds, eligible competitions and scoring."/><ChevronRight aria-hidden="true"/></button>{section==='oom'&&<div className="ggcSettingsBody" id="settings-oom-content" role="region" aria-labelledby="settings-oom-toggle"><OomScreen state={state} setState={setState} society={society} me={me} onPersist={persist} management publicSharingEnabled={publicSharingEnabled} setPublicSharingEnabled={setPublicSharingEnabled}/></div>}</section>

<section className="ggcSettingsSection" key="group"><button className={section==='group'?'card selected':'card'} id="settings-group-toggle" aria-expanded={section==='group'} aria-controls="settings-group-content" onClick={()=>setSection(section==='group'?null:'group')}><TileLabel icon={Users} title="GROUP & ACCESS" subtitle="Admins and advanced Group tools."/><ChevronRight aria-hidden="true"/></button>{section==='group'&&<div className="ggcSettingsBody" id="settings-group-content" role="region" aria-labelledby="settings-group-toggle"><Admin state={state} setState={setState} society={society} me={me} setSocId={setSocId} auth={auth} setCloud={setCloud} onManageMembers={openMembers} onManageCompetitions={()=>setSection('competitions')}/></div>}</section></div></>}</div>}</section>})}</>
}

function CourseLibrary({state,onSave,userId,token}){
 const [route,setRoute]=useState(null),[ownedIds,setOwnedIds]=useState([]);
 useEffect(()=>{let active=true;if(!CLOUD||!userId)return;void(async()=>{const ids=[];for(let offset=0;;offset+=500){const {data,error}=await supabase.from('ggc_records').select('record_id').eq('kind','courses').eq('owner_id',userId).eq('deleted',false).order('record_id').range(offset,offset+499);if(error)return;ids.push(...data.map(r=>r.record_id));if(data.length<500)break}if(active)setOwnedIds(ids)})();return()=>{active=false}},[userId,state.courses?.length]);
 const canManage=c=>!CLOUD||ownedIds.includes(c.id)||editingCourse?.id===c.id;
 function chooseRoute(next){setEditingCourse(null);setRoute(next);setScanPhoto(null);setErr('');}

 const[editingCourse,setEditingCourse]=useState(null);const[editorKey,setEditorKey]=useState(0);const[scanPhoto,setScanPhoto]=useState(null);
 const saved=(()=>{try{return JSON.parse(sessionStorage.getItem('ggc-course-search')||'{}')}catch{return{}}})();const[q,setQ]=useState(saved.q||'');const[results,setResults]=useState(saved.results||[]);const[busy,setBusy]=useState(false);const[open,setOpen]=useState(saved.open||null);const[err,setErr]=useState('');const[apiTried,setApiTried]=useState(false);const[webBusy,setWebBusy]=useState(false);
 useEffect(()=>{try{sessionStorage.setItem('ggc-course-search',JSON.stringify({q,results,open}))}catch{}},[q,results,open]);
 const arr=x=>Array.isArray(x)?x:(x?.data||x?.clubs||x?.courses||[]);
 async function get(url){const r=await fetch(url,{headers:{Accept:'application/json'}});const j=await r.json().catch(()=>null);if(!r.ok||j?.ok===false)throw Error(j?.error||('Course service failed ('+r.status+')'));return j?.data??j}
 async function search(){const term=q.trim();if(!validCourseQuery(term))return;setBusy(true);setErr('');setOpen(null);setResults([]);setApiTried(false);try{const raw=arr(await get('/api/uk-golf?action=search&q='+encodeURIComponent(term)));const seen=new Set();const a=raw.filter(c=>{const k=String(c?.id||[c?.name,c?.postcode,c?.county].join('|')).toLowerCase();if(seen.has(k))return false;seen.add(k);return true});setResults(a);if(!a.length)setErr('No matching UK clubs found. Try a shorter course name.')}catch(e){setErr(e?.message||'Could not search the UK Golf API. You can still add the course manually.')}finally{setBusy(false);setApiTried(true)}}
 async function detail(club){setBusy(true);setErr('');try{const courses=arr(await get('/api/uk-golf?action=courses&clubId='+encodeURIComponent(club.id)));setOpen({...club,courses});if(!courses.length)setErr('This club is listed, but no course scorecards are available.')}catch(e){setErr(e?.message||'Could not load that club.')}finally{setBusy(false)}}
 async function openCourse(course){setBusy(true);setErr('');try{const sc=await get('/api/uk-golf?action=scorecard&courseId='+encodeURIComponent(course.id));setOpen(x=>({...x,selected:{...course,...sc}}))}catch(e){setErr(e?.message||'Could not load that scorecard.')}finally{setBusy(false)}}
 function openDraft(draft){const existing=(state.courses||[]).find(c=>(draft.sourceCourseId&&c.sourceCourseId===draft.sourceCourseId)||c.name.trim().toLowerCase()===draft.name.trim().toLowerCase());if(existing){if(draft.source==='UK Golf API'&&canManage(existing)&&draft.sourceCourseId&&existing.sourceCourseId===draft.sourceCourseId&&Number(existing.holeCount||existing.tees?.[0]?.holes?.length)===draft.holeCount&&!existing.tees?.some(t=>t.name.trim().toLowerCase()===draft.tees[0].name.trim().toLowerCase())){setEditingCourse({...existing,tees:[...existing.tees,...draft.tees],ocrReviewRequired:true});setEditorKey(k=>k+1);return}setErr('This course already exists in GGC. View its saved card or edit it under My Course Cards if you own it.');return}setEditingCourse(draft);setEditorKey(k=>k+1)}
 function importTee(club,course,tee){try{openDraft(apiCourseDraft(club,course,tee,uid))}catch(e){setErr(e.message)}}
 async function webSearch(){if(!apiTried||!validCourseQuery(q)||webBusy||busy)return;setWebBusy(true);setErr('');try{const r=await fetch('/api/find-course',{method:'POST',headers:{Authorization:'Bearer '+(token||''),'Content-Type':'application/json'},body:JSON.stringify({query:q.trim()})});const j=await r.json();if(!r.ok)throw Error(j.error||'AI course search failed.');openDraft(j.course)}catch(e){setErr(e.message||'Internet lookup failed.')}finally{setWebBusy(false)}}
 async function del(c){const used=(state.comps||[]).some(x=>x.course===c.id&&x.status!=='deleted');if(used)return alert('This course is used by an existing competition, so GGC will not delete it and break historical scoring.');if(!confirm('Delete “'+c.name+'” from GGC?\\n\\nThis removes all saved tees for this course.'))return;await onSave({...state,courses:(state.courses||[]).filter(x=>x.id!==c.id),deletedCourseIds:[...new Set([...(state.deletedCourseIds||[]),c.id])]})}
 const selected=open?.selected,tees=selected?(Array.isArray(selected.tee_sets)?selected.tee_sets:[]):[];
 const holeList=t=>Array.isArray(t?.holes)?t.holes:Array.isArray(t?.scorecard)?t.scorecard:Array.isArray(t?.hole_data)?t.hole_data:[];
 const teeStatus=t=>{const hs=holeList(t),pars=hs.filter(h=>Number(h?.par)>=3&&Number(h?.par)<=6).length,sis=hs.map(h=>Number(h?.stroke_index??h?.strokeIndex??h?.si)).filter(n=>n>=1&&n<=18),complete=hs.length===18&&pars===18&&sis.length===18&&new Set(sis).size===18,rating=Number(t?.course_rating??t?.rating),slope=Number(t?.slope_rating??t?.slope),ratings=rating>0&&slope>=55&&slope<=155,missing=[];if(hs.length!==18)missing.push(hs.length+' of 18 holes');if(pars!==hs.length)missing.push('Par');if(sis.length!==18||new Set(sis).size!==18)missing.push('Stroke Index');if(!(rating>0))missing.push('Course Rating');if(!(slope>=55&&slope<=155))missing.push('Slope');return{complete,ratings,missing:[...new Set(missing)]}};
 return <div className="courseLibrary"><h3>ADD A COURSE</h3><div className="courseEntryRoutes">{[['find','FIND A COURSE','Search GGC, then the course API, then AI internet search.'],['card','I HAVE A SCORECARD','Use a photo, scan the values or enter them manually.']].map(([key,title,description])=><button className="primary" key={key} disabled={busy||webBusy} onClick={()=>chooseRoute(key)} aria-pressed={route===key}><b>{title}</b><span>{description}</span></button>)}</div>
 {route==='find'&&<div className="courseSearch card"><CourseCatalog courses={state.courses} query={q} onQueryChange={v=>{setQ(v);setApiTried(false);setResults([]);setOpen(null);setErr('')}} disabled={busy||webBusy}/><button className="secondary" disabled={busy||webBusy||!validCourseQuery(q)} onClick={search}>{busy?'SEARCHING…':'NOT IN GGC? SEARCH COURSE API'}</button>
 {err&&<p className="autherror">{err}</p>}{results.length>0&&!open&&<div className="courseResults">{results.map((c,i)=><button className="courseResult" key={c.id||i} disabled={busy||webBusy} onClick={()=>detail(c)}><span><b>{c.name}</b><small>{[c.county,c.postcode,c.country_name].filter(Boolean).join(' · ')||'UK golf club'}</small></span><ChevronRight/></button>)}</div>}{open&&!selected&&<div className="courseImport"><button className="textbtn" onClick={()=>setOpen(null)}>← BACK TO RESULTS</button><h3>{open.name}</h3>{(open.courses||[]).map((c,i)=><button className="courseResult" key={c.id||i} disabled={busy||webBusy} onClick={()=>openCourse(c)}><span><b>{c.name||'Course'}</b><small>Open tees and scorecards</small></span><ChevronRight/></button>)}</div>}{selected&&<div className="courseImport"><button className="textbtn" onClick={()=>setOpen(x=>({...x,selected:null}))}>← BACK TO COURSES</button><h3>{selected.name||open.name}</h3>{tees.filter(t=>t?.name||t?.gender||Number(t?.course_rating)>0||Number(t?.slope_rating)>0).map((t,i)=>{const st=teeStatus(t);return <div className="teeImportRow" key={t.id||i}><span><b>{t.name||'Tee'}{t.gender?' · '+t.gender:''}</b><small>{t.course_rating?'CR '+t.course_rating:'CR —'} · {t.slope_rating?'Slope '+t.slope_rating:'Slope —'} · {t.par?'Par '+t.par:''} · {st.complete&&st.ratings?'complete 18-hole card':'missing: '+(st.missing.join(', ')||'scorecard data')}</small></span><button className="mini" disabled={busy||webBusy} onClick={()=>importTee(open,selected,t)}>REVIEW TEE</button></div>})}</div>}<small className="courseCredit">Course data: UK Golf API</small>{apiTried&&<button className="primary" disabled={webBusy||busy||!token} onClick={webSearch}>{webBusy?'SEARCHING INTERNET…':'NO SUITABLE CARD? FIND WITH AI'}</button>}</div>}
 {route==='card'&&!editingCourse&&<div className="card courseSearch"><h3>I HAVE A SCORECARD</h3><p>Enter from a printed card or use a photo to scan pars and stroke indexes on your device. AI is available if the standard scan cannot read it.</p><button className="primary" onClick={()=>{setEditingCourse({});setEditorKey(k=>k+1)}}>OPEN SCORECARD EDITOR</button><details><summary>Standard scan not working? Scan whole card with AI</summary><AiCardPhoto mode="course" token={token} onClose={()=>setRoute('card')} onResult={(data,photo)=>{setEditingCourse(courseFromScan(data,uid));setScanPhoto(photo);setEditorKey(k=>k+1)}}/></details></div>}
 {editingCourse&&<CourseEditor key={editorKey} token={token} scanReview={!!scanPhoto||!!editingCourse.ocrReviewRequired} scanPhoto={scanPhoto} course={editingCourse.id?editingCourse:null} onClose={()=>{setEditingCourse(null);setScanPhoto(null);setRoute(null)}} onSave={async course=>{await onSave({...state,courses:state.courses.some(c=>c.id===course.id)?state.courses.map(c=>c.id===course.id?course:c):[...state.courses,course]},'courses');setEditingCourse(course)}}/>}
 <h3>MY COURSE CARDS & DRAFTS</h3><p>Manage cards you added. Completed shared cards can be found using Find a course.</p>{(state.courses||[]).filter(canManage).map(c=><div className="course card courseManage" key={c.id}><span><b>{c.name}{c.entryStatus==='draft'?' · INCOMPLETE DRAFT':''}</b><button className="secondary" onClick={()=>{setEditorKey(k=>k+1);setEditingCourse(c);setRoute('card')}}>EDIT COURSE / TEES</button><small>{c.tees?.length||0} saved tee{c.tees?.length!==1?'s':''}{c.source?' · '+c.source:''}</small></span><button className="icon dangerIcon" aria-label={'Delete '+c.name} onClick={()=>del(c)}><Trash2/></button></div>)}</div>
}
function Admin({state,setState,society,me,setSocId,auth,setCloud,coursesOnly=false,onManageMembers,onManageCompetitions}){const isOwner=!!me&&society?.ownerId===me.id;const isAdmin=!!me&&(isOwner||(society?.admins||[]).includes(me.id));const owned=state.societies.filter(s=>s.ownerId===me?.id);const[deleteId,setDeleteId]=useState(isOwner?society?.id||'':'');async function persist(next,scope){setState(next);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token,scope)}async function renameGroup(){if(!isAdmin)return;const name=prompt('New Group name',society?.name||'');if(!name?.trim()||name.trim()===society?.name)return;const now=new Date().toISOString();const next={...state,societies:state.societies.map(q=>q.id===society.id?{...q,name:name.trim(),updatedAt:now}:q),audit:[...(state.audit||[]),{id:uid(),societyId:society.id,action:'RENAME GROUP',editedById:me?.id,editedByName:me?.name||'Unknown',at:now,before:{name:society.name},after:{name:name.trim()}}]};try{await persist(next);alert('Group name saved.')}catch{alert('The Group name was not saved. Your previous name is unchanged in the cloud.')}}async function loadTestPack(file='/test-data.json',label='Individual Formats'){if(!me)return alert('Sign in before loading the test pack.');if(!confirm(`Load the GGC ${label} regression test pack? Existing real data will be kept.`))return;try{const r=await fetch(file,{cache:'no-store'});if(!r.ok)throw Error('Test data file not found');const t=await r.json();const sid=t.society.id;const societyTest={...t.society,ownerId:me.id,admins:[me.id],members:[...new Set([me.id,...(t.society.members||[])])]};const comps=(t.competitions||[]).map(c=>({...c,createdBy:c.createdBy==='__CURRENT_USER__'?me.id:c.createdBy}));const replaceIds=(base,items)=>[...base.filter(x=>!items.some(i=>i.id===x.id)),...items];const next={...state,players:replaceIds(state.players,t.players||[]),societies:replaceIds(state.societies,[societyTest]),comps:replaceIds(state.comps,comps),cards:replaceIds(state.cards,t.cards||[])};await persist(next);alert(`${label} regression test pack loaded.`)}catch(e){alert(`Could not load test pack: ${e?.message||e}`)}}async function loadWinterLeagueRoster(){if(!me)return alert('Sign in before loading the Winter League roster.');if(!society||!isAdmin)return alert('Open the Group that will contain the Winter League and make sure you are an Admin.');if(!confirm(`Import the 2026/27 Winter League roster into “${society.name}”?\n\nThis adds the 30 golfers as unclaimed golfers and creates/updates a League with the 15 team pairings. Running it again will update the same roster rather than duplicate it.`))return;try{const r=await fetch('/winter-league-2026-27-roster.json',{cache:'no-store'});if(!r.ok)throw Error('Winter League roster file not found');const t=await r.json();const now=new Date().toISOString();const incoming=t.players||[];const existingById=new Map(state.players.map(p=>[p.id,p]));const players=[...state.players.filter(p=>!incoming.some(x=>x.id===p.id)),...incoming.map(p=>{const old=existingById.get(p.id);return {...old,...p,unclaimed:old?.authUserId?false:true,placeholder:old?.authUserId?false:true,guest:false,claimToken:old?.claimToken||uid()+uid(),authUserId:old?.authUserId||null,createdBy:old?.createdBy||me.id,createdAt:old?.createdAt||now,updatedAt:now}})];const ids=incoming.map(p=>p.id);const societies=state.societies.map(s=>s.id===society.id?{...s,members:[...new Set([...(s.members||[]),...ids])]}:s);const existingLeague=(state.leagues||[]).find(g=>g.societyId===society.id&&(g.bootstrapKey==='winter-league-2026-27'||String(g.name||'').toLowerCase()==='winter league 26/27'));const league={...(existingLeague||{}),id:existingLeague?.id||'winter-league-2026-27',societyId:society.id,name:existingLeague?.name||'Winter League 26/27',targetCompetitions:existingLeague?.targetCompetitions||10,memberIds:[...new Set([...(existingLeague?.memberIds||[]),...ids])],teams:(t.teams||[]).map(team=>{const old=(existingLeague?.teams||[]).find(x=>x.id===team.id);return {...old,...team,badgeImage:old?.badgeImage||team.badgeImage||null}}),bootstrapKey:'winter-league-2026-27',createdBy:existingLeague?.createdBy||me.id,createdAt:existingLeague?.createdAt||now,updatedAt:now};const leagues=existingLeague?(state.leagues||[]).map(g=>g.id===existingLeague.id?league:g):[...(state.leagues||[]),league];const next={...state,players,societies,leagues,audit:[...(state.audit||[]),{id:uid(),societyId:society.id,action:'IMPORT WINTER LEAGUE 26/27 ROSTER',editedById:me.id,editedByName:me.name||'Unknown',at:now,after:{players:ids.length,teams:(t.teams||[]).length,leagueId:league.id}}]};await persist(next);alert(`Winter League roster loaded: ${ids.length} golfers and ${(t.teams||[]).length} teams.\n\nHenry and Paul still need Handicap Indexes adding.`)}catch(e){alert(`Could not load Winter League roster: ${e?.message||e}`)}}
async function loadWinterLeague2526(){if(!me)return alert('Sign in before loading the historical Winter League.');if(!confirm('Load the completed Winter League 25/26 as its own Group?\\n\\nThis creates the historical Group, 26 golfers, 13 teams and all 10 weekly results. Running it again updates the same historical data rather than duplicating it.'))return;try{const r=await fetch('/winter-league-2025-26.json',{cache:'no-store'});if(!r.ok)throw Error('25/26 Winter League data file not found');const t=await r.json(),now=new Date().toISOString(),sid=t.group.id,legacyMacca='wl2526-macca',mapId=id=>id===legacyMacca?me.id:id;const incoming=(t.players||[]).filter(p=>p.id!==legacyMacca).map(p=>({...p,placeholder:true,guest:false,claimToken:uid()+uid(),authUserId:null,createdBy:me.id,createdAt:now,updatedAt:now}));const replaceIds=(base,items)=>[...(base||[]).filter(x=>!items.some(i=>i.id===x.id)),...items];const playerIds=[me.id,...incoming.map(p=>p.id)],teams=(t.teams||[]).map(team=>({...team,memberIds:(team.memberIds||[]).map(mapId)}));const oldSoc=(state.societies||[]).find(x=>x.id===sid),soc={...(oldSoc||{}),id:sid,name:t.group.name,ownerId:me.id,admins:[...new Set([me.id,...(oldSoc?.admins||[])])],members:[...new Set([...(oldSoc?.members||[]),...playerIds])],createdAt:oldSoc?.createdAt||now,updatedAt:now};const oldLeague=(state.leagues||[]).find(x=>x.id===t.league.id),historicalStartingHandicaps=Object.fromEntries((t.players||[]).map(p=>[mapId(p.id),Number(p.hi)||0])),league={...(oldLeague||{}),...t.league,societyId:sid,memberIds:[...new Set([...(oldLeague?.memberIds||[]),...playerIds])],teams,startingHandicaps:{...historicalStartingHandicaps,...(oldLeague?.startingHandicaps||{})},handicapsLockedAt:oldLeague?.handicapsLockedAt||t.competitions?.[0]?.starts||now,createdBy:me.id,createdAt:oldLeague?.createdAt||now,updatedAt:now};const comps=(t.competitions||[]).map(c=>({...c,societyId:sid,leagueId:league.id,createdBy:me.id,entries:playerIds,pairs:teams.map(team=>({id:team.id,name:team.name,ids:team.memberIds})),updatedAt:now}));const next={...state,players:replaceIds(state.players,incoming),societies:replaceIds(state.societies,[soc]),leagues:replaceIds(state.leagues||[],[league]),comps:replaceIds(state.comps||[],comps),audit:[...(state.audit||[]),{id:uid(),societyId:sid,action:'IMPORT WINTER LEAGUE 25/26 HISTORY',editedById:me.id,editedByName:me.name||'Unknown',at:now,after:{players:playerIds.length,teams:teams.length,weeks:comps.length}}]};await persist(next);setSocId(sid);localStorage.setItem('ggc-society',sid);alert('Winter League 25/26 loaded as its own Group with 10 completed weeks.');}catch(e){alert('Could not load Winter League 25/26: '+(e?.message||e))}}
async function delSoc(){const target=state.societies.find(s=>s.id===deleteId);if(!target||target.ownerId!==me?.id)return alert('Select a Group that you own.');const others=validGroupMemberIds(target,state).filter(id=>id!==me?.id);if(others.length)return alert('You can’t delete this Group yet.\n\nTo delete the Group, remove all other members first.\n\nAlternatively, if you just want to leave, transfer ownership to another member, then leave the Group.');if(!confirm(`Delete “${target.name}”?\n\nAll competitions, scorecards, results and group data will be permanently erased. This cannot be undone.`))return;const compIds=new Set(state.comps.filter(c=>c.societyId===target.id).map(c=>c.id)),removedCards=state.cards.filter(c=>c.societyId===target.id||compIds.has(c.compId));const next={...state,deletedSocietyIds:[...new Set([...(state.deletedSocietyIds||[]),target.id])],deletedCompIds:[...new Set([...(state.deletedCompIds||[]),...compIds])],deletedCardIds:[...new Set([...(state.deletedCardIds||[]),...removedCards.map(card=>card.id)])],societies:state.societies.filter(q=>q.id!==target.id),comps:state.comps.filter(c=>c.societyId!==target.id),cards:state.cards.filter(c=>c.societyId!==target.id&&!compIds.has(c.compId)),societyInvites:(state.societyInvites||[]).filter(i=>i.societyId!==target.id),audit:(state.audit||[]).filter(a=>a.societyId!==target.id)};await persist(next);const remaining=next.societies.find(s=>(s.members||[]).includes(me?.id)||s.ownerId===me?.id||(s.admins||[]).includes(me?.id));if(remaining){setSocId(remaining.id);localStorage.setItem('ggc-society',remaining.id)}else localStorage.removeItem('ggc-society');setDeleteId('');alert(`${target.name} deleted.`)}if(coursesOnly)return <><h2>COURSE MANAGEMENT</h2><p className="muted">Find a course or add one from your scorecard.</p><CourseLibrary state={state} userId={auth?.user?.id} token={auth?.access_token} onSave={persist}/></>;return <>{isAdmin?<><h2>GROUP ADMIN</h2><div className="adminstatus card"><span>ADMIN ACCESS</span><strong className="yes">YES</strong><p>{society.name} · {isOwner?'Owner':'Admin'}</p><button className="secondary" onClick={renameGroup}>RENAME GROUP</button></div><h2>MEMBERS & ACCESS</h2><p className="muted">Manage invitations, golfers and roles in the Group's member screen.</p><button className="secondary" onClick={onManageMembers}><Users/> OPEN MEMBERS & ACCESS</button><h2>COMPETITIONS</h2><p className="muted">Open competition management for standalone competitions and Leagues.</p><button className="secondary" onClick={onManageCompetitions}><Flag/> MANAGE COMPETITIONS</button></>:<><h2>GROUP ADMIN</h2><p className="muted">Course management is available regardless of the active Group. Group administration is shown only where you are an Admin.</p></>}<h2>REGRESSION TESTING</h2><p className="muted">Load test Groups without deleting your existing Groups.</p><button className="secondary" onClick={()=>loadTestPack('/test-data.json','Individual Formats')}>LOAD INDIVIDUAL FORMATS TEST PACK</button><button className="secondary" onClick={()=>loadTestPack('/pairs-test-data.json','Pairs Formats')}>LOAD PAIRS FORMATS TEST PACK</button><button className="secondary" onClick={()=>loadTestPack('/group-test-data.json','Group Formats')}>LOAD GROUP FORMATS TEST PACK</button><button className="secondary" onClick={loadWinterLeagueRoster}>IMPORT 26/27 WINTER LEAGUE ROSTER</button><button className="secondary" onClick={loadWinterLeague2526}>IMPORT 25/26 WINTER LEAGUE HISTORY</button>{owned.length>0&&<><h2>DANGER ZONE</h2><label>Group to delete<select value={deleteId} onChange={e=>setDeleteId(e.target.value)}><option value="">Select a Group…</option>{owned.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><small>Only Groups you own can be deleted.</small></label><button className="danger" disabled={!deleteId} onClick={delSoc}><Trash2/> {deleteId?`DELETE “${state.societies.find(s=>s.id===deleteId)?.name||'GROUP'}” GROUP`:'SELECT A GROUP TO DELETE'}</button><p className="muted">Permanently erases the selected Group, its competitions, cards and results.</p></>}</>}
function Modal({close,title,children,className=''}){return <div className="shade"><div className={`modal ${className}`}><div className="modalhead"><h2>{title}</h2><button className="icon" onClick={close}><X/></button></div>{children}</div></div>}
function WelcomeShell({children}){return <div className="authpage"><div className="authwrap">{children}</div></div>}
function NewGgcAccount({onBack,onAuth}){const[email,setEmail]=useState('');const[password,setPassword]=useState('');const[repeat,setRepeat]=useState('');const[busy,setBusy]=useState(false);const[error,setError]=useState('');const[notice,setNotice]=useState('');async function register(){setError('');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return setError('Enter a valid email address.');if(password.length<12)return setError('Use a password of at least 12 characters.');if(password!==repeat)return setError('Passwords do not match.');setBusy(true);try{const{data,error:e}=await supabase.auth.signUp({email:email.trim().toLowerCase(),password,options:{emailRedirectTo:window.location.origin+window.location.pathname+window.location.search}});if(e)throw e;if(data?.session){writeAuth(data.session);onAuth(data.session)}else setNotice('Account created. Check your email for a verification link, then sign in. Your golfer profile will be completed after verification.')}catch(e){setError(e?.message||'Unable to create account.')}finally{setBusy(false)}}return <WelcomeShell><div className="authcard"><div className="authbrand"><div className="wordmark">GOLF <em>GAIN</em><small>COMPS</small></div><h1>New to GGC?</h1><p>Create your account. You will set up your player name and handicap after signing in.</p></div><label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Re-enter password<input type="password" autoComplete="new-password" value={repeat} onChange={e=>setRepeat(e.target.value)}/></label><button className="primary" disabled={busy} onClick={register}>{busy?'CREATING ACCOUNT…':'CREATE ACCOUNT'}</button>{error&&<p className="autherror" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}<button className="secondary" onClick={onBack}>BACK TO SIGN IN</button></div></WelcomeShell>}
function AuthGate({onAuth,claimToken=''}){const[registering,setRegistering]=useState(()=>!!claimToken);const[email,setEmail]=useState('');const[code,setCode]=useState('');const[password,setPassword]=useState('');const[showPassword,setShowPassword]=useState(false);const[step,setStep]=useState('email');const[method,setMethod]=useState('password');const[busy,setBusy]=useState(false);const[err,setErr]=useState('');const[msg,setMsg]=useState('');
if(registering)return <NewGgcAccount onBack={()=>setRegistering(false)} onAuth={onAuth}/>;
const normalEmail=()=>email.trim().toLowerCase();
async function passkeySignIn(){setBusy(true);setErr('');setMsg('');try{if(!supabase)throw Error('GGC cloud sign-in is not configured');const{data,error}=await supabase.auth.signInWithPasskey();if(error)throw error;const a=data?.session;if(!a)throw Error('Passkey sign-in did not return a session');writeAuth(a);onAuth(a)}catch(e){setErr(e?.message||'Passkey sign-in was not completed')}finally{setBusy(false)}}
async function send(){setBusy(true);setErr('');setMsg('');try{if(!supabase)throw Error('GGC cloud sign-in is not configured');const{error}=await supabase.auth.signInWithOtp({email:normalEmail(),options:{shouldCreateUser:true}});if(error)throw error;setStep('code')}catch(e){setErr(e?.message||'Could not send code')}finally{setBusy(false)}}
async function verify(){setBusy(true);setErr('');setMsg('');try{if(!supabase)throw Error('GGC cloud sign-in is not configured');const{data,error}=await supabase.auth.verifyOtp({email:normalEmail(),token:code.trim(),type:'email'});if(error)throw error;const a=data?.session;if(!a)throw Error('Sign-in succeeded but no session was created');writeAuth(a);onAuth(a)}catch(e){setErr(e?.message||'That code was not accepted')}finally{setBusy(false)}}
async function passwordSignIn(){setBusy(true);setErr('');setMsg('');try{if(!supabase)throw Error('GGC cloud sign-in is not configured');const{data,error}=await supabase.auth.signInWithPassword({email:normalEmail(),password});if(error)throw error;const a=data?.session;if(!a)throw Error('Password sign-in did not return a session');writeAuth(a);onAuth(a)}catch(e){setErr('Could not sign in. Check your email and password, or use a 6-digit code.')}finally{setBusy(false)}}
async function forgotPassword(){setBusy(true);setErr('');setMsg('');try{if(!supabase)throw Error('GGC cloud sign-in is not configured');const{error}=await supabase.auth.resetPasswordForEmail(normalEmail(),{redirectTo:window.location.origin+window.location.pathname});if(error)throw error;setMsg('If this email belongs to a GGC account, a password reset link will be sent. Check your inbox and Junk/Spam.')}catch(e){setErr(e?.message||'Could not request password reset')}finally{setBusy(false)}}
return <WelcomeShell><div className="authcard ggcCompactLogin"><div className="authbrand"><div className="wordmark">GOLF <em>GAIN</em><small>COMPS</small></div><h1>Welcome to GGC</h1><p>{step==='code'?'Enter the 6-digit code sent to your email.':'Sign in to access your groups, competitions and results.'}</p></div>{step==='email'?<><div className="ggcLoginTabs" role="tablist" aria-label="Sign-in method"><button type="button" role="tab" aria-selected={method==='code'} className={method==='code'?'selected':''} onClick={()=>{setMethod('code');setErr('');setMsg('')}}>✉ Email code</button><button type="button" role="tab" aria-selected={method==='password'} className={method==='password'?'selected':''} onClick={()=>{setMethod('password');setErr('');setMsg('')}}>♙ Password</button></div><label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>{method==='password'?<><label>Password<div className="authPasswordField"><input type={showPassword?'text':'password'} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!busy&&email.includes('@')&&password)passwordSignIn()}} placeholder="Enter your password"/><button type="button" className="authShowPassword" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?'HIDE':'SHOW'}</button></div></label><div className="authRecovery"><button className="textbtn" disabled={busy||!email.includes('@')} onClick={forgotPassword}>Forgot password?</button></div><button className="primary" disabled={busy||!email.includes('@')||!password} onClick={passwordSignIn}>{busy?'CHECKING…':'SIGN IN'}</button></>:<><button className="primary" disabled={busy||!email.includes('@')} onClick={send}><Mail/> {busy?'SENDING…':'SEND ME A 6-DIGIT CODE'}</button><p className="privacyline">We'll email you a code to sign in. If it is not in your inbox, check Junk/Spam.</p></>}</>:<><div className="emailused">{email}</div><label>6-digit sign-in code<input className="otp" inputMode="numeric" autoComplete="one-time-code" maxLength="6" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="000000"/></label><button className="primary" disabled={busy||code.length!==6} onClick={verify}>{busy?'CHECKING…':'SIGN IN'}</button><button className="textbtn" onClick={()=>{setStep('email');setCode('');setErr('');setMsg('')}}>Back to sign-in options</button></>}{err&&<p className="autherror" role="alert">{err}</p>}{msg&&<p className="privacyline" role="status">{msg}</p>}<div className="authdivider"><span>OR</span></div><button className="secondary passkeyLogin" disabled={busy} onClick={passkeySignIn}>🔐 {busy?'CHECKING…':'SIGN IN WITH FACE ID / PASSKEY'}</button><button className="secondary ggcCreateAccount" onClick={()=>setRegistering(true)}>NEW TO GGC? CREATE ACCOUNT</button></div></WelcomeShell>}
function PasswordRecovery({onDone}){const[password,setPassword]=useState('');const[confirm,setConfirm]=useState('');const[show,setShow]=useState(false);const[busy,setBusy]=useState(false);const[err,setErr]=useState('');const[msg,setMsg]=useState('');async function save(){if(password.length<12){setErr('Use at least 12 characters.');return}if(password!==confirm){setErr('Passwords do not match.');return}setBusy(true);setErr('');try{const{error}=await supabase.auth.updateUser({password});if(error)throw error;setMsg('Password updated. You can now sign in with your email and password.');setPassword('');setConfirm('');onDone()}catch(e){setErr(e?.message||'Could not update password. Request another reset link.')}finally{setBusy(false)}}return <WelcomeShell><div className="authcard"><div className="authbrand"><div className="wordmark">GOLF <em>GAIN</em><small>COMPS</small></div><h1>Choose a new password</h1><p>This changes the password for your existing GGC account. Your golfer details and memberships stay the same.</p></div><label>New password<input type={show?'text':'password'} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 12 characters"/></label><label>Confirm new password<input type={show?'text':'password'} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className="textbtn" onClick={()=>setShow(v=>!v)}>{show?'Hide':'Show'} passwords</button><button className="primary" disabled={busy||password.length<12||!confirm} onClick={save}>{busy?'UPDATING…':'SAVE NEW PASSWORD'}</button>{err&&<p className="autherror" role="alert">{err}</p>}{msg&&<p role="status">{msg}</p>}</div></WelcomeShell>}


function ChangePasswordSettings(){const[editing,setEditing]=useState(false);const[password,setPassword]=useState('');const[confirmPassword,setConfirmPassword]=useState('');const[show,setShow]=useState(false);const[busy,setBusy]=useState(false);const[msg,setMsg]=useState('');const[err,setErr]=useState('');async function save(){const validation=validatePasswordChange(password,confirmPassword);if(validation){setErr(validation);return}setBusy(true);setErr('');setMsg('');try{const{error}=await supabase.auth.updateUser({password});if(error)throw error;setPassword('');setConfirmPassword('');setEditing(false);setMsg('Password changed successfully. You can use it the next time you sign in.')}catch(e){setErr(e?.message||'Could not change your password. Please try again.')}finally{setBusy(false)}}return <div className="hiEditor">{!editing?<button className="secondary editHiBtn" onClick={()=>{setEditing(true);setErr('');setMsg('')}}>CHANGE PASSWORD</button>:<div className="hiEditPanel"><label>New password<input type={show?'text':'password'} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 12 characters"/></label><label>Confirm new password<input type={show?'text':'password'} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label><button className="textbtn" type="button" onClick={()=>setShow(v=>!v)}>{show?'Hide':'Show'} passwords</button><div className="hiEditActions"><button className="secondary" disabled={busy} onClick={()=>{setEditing(false);setPassword('');setConfirmPassword('');setErr('')}}>CANCEL</button><button className="primary" disabled={busy||!password||!confirmPassword} onClick={save}>{busy?'CHANGING…':'SAVE NEW PASSWORD'}</button></div></div>}{err&&<small className="hiMsg autherror" role="alert">{err}</small>}{msg&&<small className="hiMsg" role="status">{msg}</small>}</div>}

function PasskeySetup({me,setState,token}){const[busy,setBusy]=useState(false);const[msg,setMsg]=useState('');const enabled=!!me?.passkeyEnabled;async function add(){setBusy(true);setMsg('');try{if(!supabase)throw Error('GGC cloud sign-in is not configured');const{data,error}=await supabase.auth.registerPasskey();if(error)throw error;if(token&&me?.authUserId)await markPasskey(token,me.authUserId);setState(x=>({...x,players:x.players.map(p=>p.id===me.id?{...p,passkeyEnabled:true}:p)}));setMsg(`Passkey ready${data?.friendly_name?` · ${data.friendly_name}`:''}.`)}catch(e){setMsg(e?.message||'Passkey setup was not completed')}finally{setBusy(false)}}return <div className="passkeybox"><b>{enabled?'Passkey enabled':'Passkey / Face ID'}</b><small>{enabled?'Your account has a passkey. You can add another passkey for a new device below.':'Set up a passkey after email sign-in. On supported iPhones this can use Face ID; your device may offer another passkey method. Email remains your fallback.'}</small><button className={enabled?'secondary':'primary'} disabled={busy} onClick={add}>🔐 {busy?'SETTING UP…':enabled?'SET UP A NEW PASSKEY':'SET UP PASSKEY / FACE ID'}</button>{msg&&<small>{msg}</small>}</div>}


function DisplayNameEditor({me,setState,token}){
 const[editing,setEditing]=useState(false);const[value,setValue]=useState(me?.name||'');const[busy,setBusy]=useState(false);const[msg,setMsg]=useState('');
 useEffect(()=>{setValue(me?.name||'')},[me?.id,me?.name]);
 async function save(){
  const name=String(value||'').trim().replace(/\s+/g,' ');
  if(name.length<2||name.length>40)return setMsg('Enter a display name between 2 and 40 characters.');
  setBusy(true);setMsg('');
  try{
   if(CLOUD&&token&&me?.authUserId)await saveProfile(token,{id:me.authUserId,display_name:name,handicap_index:+me.hi||0,passkey_enabled:!!me.passkeyEnabled});
   const now=new Date().toISOString();
   setState(s=>({...s,players:s.players.map(p=>p.id===me.id?{...p,name,updatedAt:now}:p),audit:[...(s.audit||[]),{id:uid(),action:'UPDATE DISPLAY NAME',playerId:me.id,playerName:name,editedById:me.id,editedByName:name,at:now,before:{name:me.name},after:{name}}]}));
   setEditing(false);setMsg('Display name updated everywhere you appear in GGC.');
  }catch(e){setMsg('Could not save your display name. Please try again.')}
  finally{setBusy(false)}
 }
 return <div className="hiEditor">{!editing?<button className="secondary editHiBtn" onClick={()=>{setValue(me.name);setEditing(true);setMsg('')}}>EDIT DISPLAY NAME</button>:<div className="hiEditPanel"><label>Display name<input value={value} maxLength="40" autoComplete="nickname" onChange={e=>setValue(e.target.value)} placeholder="Your display name"/></label><small>This name is used across your GGC profile, Groups, Leagues and historical results.</small><div className="hiEditActions"><button className="secondary" onClick={()=>setEditing(false)}>CANCEL</button><button className="primary" disabled={busy} onClick={save}>{busy?'SAVING…':'SAVE NAME'}</button></div></div>}{msg&&<small className="hiMsg">{msg}</small>}</div>
}


function HandicapEditor({me,state,setState,token}){
 const[editing,setEditing]=useState(false);const[value,setValue]=useState(formatHI(me?.hi??0));const[busy,setBusy]=useState(false);const[msg,setMsg]=useState('');
 useEffect(()=>{setValue(formatHI(me?.hi??0))},[me?.id,me?.hi]);
 async function save(){
  let raw=String(value).trim().replace(/\s/g,'');let n;
  if(raw.startsWith('+'))n=-Math.abs(parseFloat(raw.slice(1)));else n=parseFloat(raw);
  if(!Number.isFinite(n)||n<-10||n>54)return setMsg('Enter a valid Handicap Index, e.g. 5.8, 0.0 or +2.4.');
  setBusy(true);setMsg('');
  try{
   if(CLOUD&&token&&me?.authUserId)await saveProfile(token,{id:me.authUserId,display_name:me.name,handicap_index:n,passkey_enabled:!!me.passkeyEnabled});
   const now=new Date().toISOString();
   setState(s=>{const leagues=(s.leagues||[]).map(l=>{const hs=leagueHandicapSettings(l),cs=(s.comps||[]).filter(c=>c.leagueId===l.id&&c.status!=='cancelled');const started=cs.some(c=>{const d=c.starts?new Date(c.starts):null;return effectiveCompStatus(c)==='live'||effectiveCompStatus(c)==='completed'||(d&&!Number.isNaN(d.getTime())&&d<=new Date())});if(hs.lockStartingHandicaps!==false&&started&&!l.startingHandicaps){return {...l,startingHandicaps:Object.fromEntries((l.memberIds||[]).map(id=>[id,Number(s.players.find(p=>p.id===id)?.hi)||0])),handicapsLockedAt:now}}return l});return {...s,leagues,players:s.players.map(p=>p.id===me.id?{...p,hi:n}:p),audit:[...(s.audit||[]),{id:uid(),action:'UPDATE HANDICAP INDEX',playerId:me.id,playerName:me.name,editedById:me.id,editedByName:me.name,at:now,before:{hi:me.hi},after:{hi:n}}]}});
   setEditing(false);setMsg('Handicap Index updated. Existing cards keep the handicap they started with.');
  }catch(e){setMsg('Could not save your Handicap Index. Please try again.')}
  finally{setBusy(false)}
 }
 return <div className="hiEditor">{!editing?<button className="secondary editHiBtn" onClick={()=>{setValue(formatHI(me.hi));setEditing(true);setMsg('')}}>EDIT HANDICAP INDEX</button>:<div className="hiEditPanel"><label>Handicap Index<input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)} placeholder="e.g. 5.8 or +2.4"/></label><small>Used for future rounds. A round keeps the HI/CH captured when its first card is created.</small><div className="hiEditActions"><button className="secondary" onClick={()=>setEditing(false)}>CANCEL</button><button className="primary" disabled={busy} onClick={save}>{busy?'SAVING…':'SAVE HI'}</button></div></div>}{msg&&<small className="hiMsg">{msg}</small>}</div>
}


function TestAccountReset({me,setState}){
 async function reset(){
  if(!confirm('Reset this device for first-login testing? This signs you out and clears GGC data stored on this device. Your Supabase email account is NOT deleted, so this tests returning-account sign-in rather than a brand-new email signup.'))return;
  try{await supabase?.auth.signOut()}catch{}
  clearAuth();
  ['ggc-me','ggc-active-comp','ggc-society','ggc-auth'].forEach(k=>localStorage.removeItem(k));
  // Keep shared cloud competition data intact. Remove only the local app cache so startup must restore from cloud.
  localStorage.removeItem(K);
  localStorage.removeItem('ggc-build1');
  location.reload();
 }
 return <div className="testreset"><h3>LOGIN TESTING</h3><small>Use this to make this phone forget its GGC login. It does not delete your Supabase email identity or competition history.</small><button className="danger" onClick={reset}><Trash2/> RESET LOGIN ON THIS DEVICE</button></div>
}

function Contacts({state,setState,me,auth,setCloud}){if(!me)return null;const hidden=new Set(state.hiddenContacts?.[me.id]||[]);const ids=new Set(state.contacts?.[me.id]||[]);for(const c of state.comps||[]){const entrants=c.entries||[];if(entrants.includes(me.id))for(const id of entrants)if(id!==me.id)ids.add(id)}const people=state.players.filter(p=>ids.has(p.id)&&!hidden.has(p.id)&&!p.guest);async function remove(p){if(!confirm(`Remove ${p.name} from your GGC contacts? You can add them again by playing together in future.`))return;const next={...state,contacts:{...(state.contacts||{}),[me.id]:(state.contacts?.[me.id]||[]).filter(id=>id!==p.id)},hiddenContacts:{...(state.hiddenContacts||{}),[me.id]:[...new Set([...(state.hiddenContacts?.[me.id]||[]),p.id])]}};setState(next);if(CLOUD&&auth?.access_token)await saveCloud(next,setCloud,auth.access_token)}return <details className="myMoney ggcContactsTile"><summary><span><Users/><b>PLAYED WITH</b></span><strong aria-hidden="true">›</strong></summary><div className="ggcContactsBody">{people.length?people.map(p=><div className="contactrow" key={p.id}><span><b>{p.name}</b><small>HI {formatHI(p.hi)}</small></span><button className="textdanger" onClick={()=>remove(p)}>REMOVE</button></div>):<small>Golfers you play competitions with will appear here for quick future invites.</small>}</div></details>}

async function loadProfile(token,id){const r=await fetch(`${SUPA_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=id,display_name,handicap_index,passkey_enabled`,{headers:{apikey:SUPA_KEY,Authorization:`Bearer ${token}`}});if(!r.ok)throw Error(await r.text());const a=await r.json();return a[0]||null}
async function saveProfile(token,p){const r=await fetch(`${SUPA_URL}/rest/v1/profiles`,{method:'POST',headers:{apikey:SUPA_KEY,Authorization:`Bearer ${token}`,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify(p)});if(!r.ok)throw Error(await r.text())}
async function markPasskey(token,id){const r=await fetch(`${SUPA_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}`,{method:'PATCH',headers:{apikey:SUPA_KEY,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({passkey_enabled:true,updated_at:new Date().toISOString()})});if(!r.ok)throw Error(await r.text())}
function readAuth(){try{return JSON.parse(localStorage.getItem('ggc-auth'))}catch{return null}}function writeAuth(a){localStorage.setItem('ggc-auth',JSON.stringify(a))}function clearAuth(){localStorage.removeItem('ggc-auth')}async function restoreAuth(){const a=readAuth();if(!a)return null;if(a.expires_at&&Date.now()/1000<a.expires_at-60)return a;if(!a.refresh_token){clearAuth();return null}try{const r=await fetch(`${SUPA_URL}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:SUPA_KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:a.refresh_token})});const n=await r.json();if(!r.ok||!n.access_token)throw Error();writeAuth(n);return n}catch{clearAuth();return null}}
async function loadCloud(token){const r=await fetch(`${SUPA_URL}/rest/v1/ggc_state?id=eq.main&select=payload`,{headers:{apikey:SUPA_KEY,Authorization:`Bearer ${token}`}});if(!r.ok)throw Error(await r.text());const a=await r.json();return a[0]?.payload}async function saveCloud(s,set,token,scope){if(APP_FIELD_STORE_ENABLED){if(appFieldWritesReadyFor!==token||!appFieldPersist){set('Record sync not ready — changes retained');throw Error('GGC_RECORD_SYNC_NOT_READY')}set('Saving field changes…');try{const count=await appFieldPersist(s,scope);set(count?.courseSavedWithOtherPending?'Course saved — other changes retained':count?.roundSavedWithOtherPending?'Round saved — other changes retained':count?.releaseSavedWithOtherPending?'Release saved — other changes retained':count?'Changes saved':'Cloud checked and synced');return count}catch(error){set(saveFailureStatus(error));throw error}}set('Saving…');try{const r=await fetch(`${SUPA_URL}/rest/v1/ggc_state`,{method:'POST',headers:{apikey:SUPA_KEY,Authorization:`Bearer ${token}`,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify({id:'main',payload:s,updated_at:new Date().toISOString()})});if(!r.ok)throw Error(await r.text());set('Cloud saved')}catch(error){set(saveFailureStatus(error));throw error}}
function Root(){const[publicToken,setPublicToken]=useState(()=>shareTokenFromHash(location.hash));useEffect(()=>{const update=()=>setPublicToken(shareTokenFromHash(location.hash));window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[]);return publicToken!==null?<PublicLeaderboard url={SUPA_URL} apiKey={SUPA_KEY} token={publicToken}/>:<App/>}
createRoot(document.getElementById('root')).render(<Root/>);

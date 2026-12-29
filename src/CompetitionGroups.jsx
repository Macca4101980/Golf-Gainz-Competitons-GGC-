import {MANUAL_RELEASE_PENDING} from './fullResultsRelease.js';
import EventRoundSchedule from './EventRoundSchedule.jsx';
import {isHistoricalSwindle} from './historicalSwindle.js';
import SwindleManager from './SwindleManager.jsx';
import {isSwindle,ROLLUP_DEFAULTS} from './swindleRules.js';
import RoundCourseFields from './RoundCourseFields.jsx';
import {snapshotRoundConfig,resizeRoundCourses,roundLabel} from './roundCourses.js';
import SeasonRulesEditor from './SeasonRulesEditor.jsx';
import React,{useEffect,useMemo,useRef,useState}from'react';
import{winterLeagueTable,leagueHandicapSettings,leagueCompetitionLifecycle}from'./winterLeague.js';
import{APP_VERSION_LABEL}from'./version.js';
import{competitionSetupDetails,competitionSetupSummary}from'./competitionSummary.js';
import{seasonScoringModes,seasonRules,leagueCompetitionPreset}from'./seasonCompetition.js';

const uid=()=>crypto.randomUUID?.()||Date.now()+''+Math.random();
const fmt=v=>{const n=Number(v)||0;return n<0?`+${Math.abs(n).toFixed(1)}`:n.toFixed(1)};
const toLocalDateTime=value=>{if(!value)return'';const d=new Date(value);if(Number.isNaN(d.getTime()))return'';const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`};
const toIso=value=>{if(!value)return null;const d=new Date(value);return Number.isNaN(d.getTime())?null:d.toISOString()};

function LeagueScheduleGlyph({kind}){
 const common={viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true};
 if(kind==='launch')return <span className="leagueTimelineIcon launch">
<svg {...common}>
<path d="M14.5 5.5c2.5-2.5 5.5-2.5 5.5-2.5s0 3-2.5 5.5l-4 4-4-4 5-3Z"/>
<path d="m9.5 8.5-4 .5-2.5 2.5 5 1.5M13.5 12.5l-.5 4-2.5 2.5-1.5-5"/>
<circle cx="15.5" cy="7.5" r="1"/>
<path d="M5 16c-1.5.5-2.5 1.5-3 3 1.5-.5 2.5-.5 3 0 0-1.5.5-2.5 2-3"/>
</svg>
</span>;
 if(kind==='close')return <span className="leagueTimelineIcon close">
<svg {...common}>
<circle cx="12" cy="12" r="9"/>
<path d="M12 7v5l3 2"/>
</svg>
</span>;
 if(kind==='provisional')return <span className="leagueTimelineIcon provisional">
<svg {...common}>
<rect x="5" y="3" width="14" height="18" rx="2"/>
<path d="M9 8h6M9 12h6M9 16h4"/>
</svg>
</span>;
 return <span className="leagueTimelineIcon release">
<svg {...common}>
<path d="M8 21h8M12 17v4M7 4h10v3a5 5 0 0 1-10 0V4Z"/>
<path d="M7 6H4v1a4 4 0 0 0 4 4M17 6h3v1a4 4 0 0 1-4 4"/>
</svg>
</span>;
}

function LeagueCompetitionSchedule({comp,weekNumber,editable,onSave,onEdit,onCancel}){
 const durationFrom=(starts,ends)=>{const a=new Date(starts),b=new Date(ends);if(Number.isNaN(a.getTime())||Number.isNaN(b.getTime())||b<=a)return 7;const day=value=>Date.UTC(value.getFullYear(),value.getMonth(),value.getDate());return Math.max(1,Math.round((day(b)-day(a))/86400000))};
 const endFromDuration=(starts,days)=>{const a=new Date(starts);if(Number.isNaN(a.getTime()))return'';a.setDate(a.getDate()+Math.max(1,Number(days)||1));return toLocalDateTime(a)};
 const makeDraft=value=>({name:value.name||'',starts:toLocalDateTime(value.starts),durationDays:durationFrom(value.starts,value.ends),ends:toLocalDateTime(value.ends),provisionalAt:toLocalDateTime(value.resultsEmbargo?.provisionalAt),releaseAt:toLocalDateTime(value.resultsEmbargo?.releaseAt)});
 const displayDateTime=value=>{if(!value)return'Not scheduled';const d=new Date(value);if(Number.isNaN(d.getTime()))return'Not scheduled';const date=d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});const time=d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});return `${date} · ${time}`};
 const[draft,setDraft]=useState(()=>makeDraft(comp));
 const[editing,setEditing]=useState(false);
 const lifecycle=leagueCompetitionLifecycle(comp);
 const lifecyclePill=lifecycle==='closed'?'completed':lifecycle;
 const lifecycleLabel=lifecycle==='closed'?'COMPLETE':lifecycle.toUpperCase();
 useEffect(()=>{setDraft(makeDraft(comp))},[comp.id,comp.name,comp.starts,comp.ends,comp.resultsEmbargo?.provisionalAt,comp.resultsEmbargo?.releaseAt]);
 useEffect(()=>{if(!editing)return;const close=e=>{if(e.key==='Escape'){setDraft(makeDraft(comp));setEditing(false)}};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[editing,comp]);
 const change=(key,value)=>setDraft(current=>({...current,[key]:value}));
 const changeStart=value=>change('starts',value);
 const changeDuration=value=>{const days=Math.max(1,Math.min(31,Number(value)||1));setDraft(current=>({...current,durationDays:days,ends:endFromDuration(current.starts,days)}))};
 const closeEditor=()=>{setDraft(makeDraft(comp));setEditing(false)};
 const save=()=>{
  const unchanged=(value,original)=>value===toLocalDateTime(original)?original||null:toIso(value);
  const starts=unchanged(draft.starts,comp.starts),ends=unchanged(draft.ends,comp.ends),provisionalAt=unchanged(draft.provisionalAt,comp.resultsEmbargo?.provisionalAt),releaseAt=unchanged(draft.releaseAt,comp.resultsEmbargo?.releaseAt);
  if(!draft.name.trim())return alert('Enter a competition name.');
  if(!starts||!ends)return alert('Choose the opening and closing times.');
  if(Date.parse(ends)<=Date.parse(starts))return alert('Closing time must be after opening time.');
  if(provisionalAt&&!releaseAt)return alert('Choose the full-results release time when scheduling provisional results.');
  if(provisionalAt&&new Date(provisionalAt)<new Date(starts))return alert('Provisional results cannot appear before the competition opens.');
  if(releaseAt&&new Date(releaseAt)<new Date(starts))return alert('Full scores cannot be released before the competition opens.');
  if(provisionalAt&&releaseAt&&new Date(provisionalAt)>=new Date(releaseAt))return alert('Provisional results must appear before the full scores are released.');
  const resultsEmbargo=releaseAt
   ?{...(comp.resultsEmbargo||{}),enabled:true,provisionalAt:provisionalAt||null,releaseAt,visibleThroughHole:comp.resultsEmbargo?.visibleThroughHole??15}
   :{...(comp.resultsEmbargo||{}),enabled:false,provisionalAt:null,releaseAt:null};
  onSave(comp,{name:draft.name.trim(),starts,ends,resultsEmbargo});
  setEditing(false);
 };
 return <>
  <div className="card leagueScheduleCard">
   <div className="leagueScheduleHeading">
    <b>Week {weekNumber}</b>
    <small className={`pill ${lifecyclePill}`}>{lifecycleLabel}</small>
   </div>
   <div className="leagueScheduleSummary">
    <div className="leagueScheduleSummaryName">
<small>COMPETITION</small>
<strong>{comp.name}</strong>
</div>
    <div className="leagueScheduleSummaryGrid">
     <div>
<small>SCORING OPENS</small>
<b>{displayDateTime(comp.starts)}</b>
</div>
     <div>
<small>ENTRY WINDOW</small>
<b>{Math.round((Date.parse(comp.ends)-Date.parse(comp.starts))/3600000*10)/10} hours</b>
</div>
     <div>
<small>ENTRY CLOSES</small>
<b>{displayDateTime(comp.ends)}</b>
</div>
     <div>
<small>FULL SCORES LIVE</small>
<b>{comp.resultsEmbargo?.releaseAt===MANUAL_RELEASE_PENDING?'Manual release':displayDateTime(comp.resultsEmbargo?.releaseAt)}</b>
</div>
    </div>
    <div className="leagueScheduleSummaryProvisional">
     <small>PROVISIONAL CARDS</small>
     <b>{displayDateTime(comp.resultsEmbargo?.provisionalAt)}</b>
    </div>
   </div>
   <div className="leagueScheduleSummaryAction">
    <button className={editable?'primary':'secondary'} onClick={()=>setEditing(true)}>{editable?'EDIT SCHEDULE':'VIEW SCHEDULE'}</button>
   </div>
  </div>
  {editing&&<div className="leagueScheduleSheetBackdrop" onMouseDown={e=>{if(e.target===e.currentTarget)closeEditor()}}>
   <section className="leagueScheduleSheet" role="dialog" aria-modal="true" aria-labelledby={`league-schedule-title-${comp.id}`}>
    <div className="leagueScheduleSheetHeading">
     <div>
<small>WEEK {weekNumber}</small>
<h3 id={`league-schedule-title-${comp.id}`}>{editable?'EDIT SCHEDULE':'SCHEDULE DETAILS'}</h3>
</div>
     <button type="button" className="leagueScheduleSheetClose" aria-label="Close schedule editor" onClick={closeEditor}>×</button>
    </div>
    <div className="leagueScheduleSheetBody">
     <div className="leagueTimelineEditor">
      <label className="leagueTimelineName">
<span>Competition name</span>
<input value={draft.name} disabled={!editable} onChange={e=>change('name',e.target.value)}/>
<b aria-hidden="true">›</b>
</label>
      <div className="leagueTimeline">
       <div className="leagueTimelineRow leagueTimelineLaunch">
        <LeagueScheduleGlyph kind="launch"/>
        <span className="leagueTimelineCopy">
<strong>Launch / scoring opens</strong>
<small>Competition goes live</small>
<span className="leagueTimelineDuration">
<span aria-hidden="true">▣</span>
<input aria-label="Entry window in days" type="number" min="1" max="31" step="1" value={draft.durationDays} disabled={!editable} onChange={e=>changeDuration(e.target.value)}/> days entry window</span>
</span>
        <span className="leagueTimelineValue">{displayDateTime(draft.starts)}</span>
<b className="leagueTimelineChevron" aria-hidden="true">›</b>
        <input className="leagueTimelinePicker" aria-label="Launch and scoring opens" type="datetime-local" value={draft.starts} disabled={!editable} onChange={e=>changeStart(e.target.value)}/>
       </div>
       <div className="leagueTimelineRow leagueTimelineClose">
        <LeagueScheduleGlyph kind="close"/>
        <span className="leagueTimelineCopy">
<strong>Entry closes</strong>
<small>Last day to enter</small>
</span>
        <span className="leagueTimelineValue">{displayDateTime(draft.ends)}</span><input className="leagueTimelinePicker" aria-label="Scoring closes" type="datetime-local" value={draft.ends} disabled={!editable} onChange={e=>change('ends',e.target.value)}/>
       </div>
       <label className="leagueTimelineRow leagueTimelineProvisional">
        <LeagueScheduleGlyph kind="provisional"/>
        <span className="leagueTimelineCopy">
<strong>Provisional cards</strong>
<small>Interim scores available</small>
</span>
        <span className="leagueTimelineValue mutedValue">{displayDateTime(draft.provisionalAt)}</span>
<b className="leagueTimelineChevron" aria-hidden="true">›</b>
        <input className="leagueTimelinePicker" aria-label="Provisional cards release" type="datetime-local" value={draft.provisionalAt} disabled={!editable} onChange={e=>change('provisionalAt',e.target.value)}/>
       </label>
       <label className="leagueTimelineRow leagueTimelineRelease">
        <LeagueScheduleGlyph kind="release"/>
        <span className="leagueTimelineCopy">
<strong>Full scores live</strong>
<small>Final scores published</small>
</span>
        {comp.resultsEmbargo?.releaseAt===MANUAL_RELEASE_PENDING?<span className="leagueTimelineValue">Manual release · Advanced to change</span>:editable?<input className="leagueReleasePicker" aria-label="Full scores release" type="datetime-local" value={draft.releaseAt} onChange={e=>change('releaseAt',e.target.value)}/>:<span className="leagueTimelineValue">{displayDateTime(draft.releaseAt)}</span>}
       </label>
      </div>
     </div>
    </div>
    <div className="leagueScheduleActions">
     {editable&&<button className="primary" onClick={save}>SAVE CHANGES</button>}
     {onEdit&&<button className="secondary" onClick={()=>{setEditing(false);onEdit(comp)}}>ADVANCED</button>}
     {editable&&<button className={comp.status==='cancelled'?'secondary':'danger'} onClick={()=>{setEditing(false);onCancel(comp)}}>{comp.status==='cancelled'?'REINSTATE':'CANCEL'}</button>}
     {!editable&&<button className="secondary" onClick={closeEditor}>CLOSE</button>}
    </div>
   </section>
  </div>}
 </>;
}

function SetupSummaryDialog({record,state,onClose}){const summary=competitionSetupSummary(record,state),details=competitionSetupDetails(record,state),file=`${String(record.name||'competition').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase()}-setup.txt`;async function copy(){await navigator.clipboard.writeText(summary);alert('Setup summary copied.')}async function share(){if(navigator.share)try{return await navigator.share({title:`${record.name} setup`,text:summary})}catch(e){if(e?.name==='AbortError')return}await copy()}function download(){const url=URL.createObjectURL(new Blob([summary],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}return <div className="modalBackdrop setupSummaryBackdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal setupSummaryModal" role="dialog" aria-modal="true"><button className="close" onClick={onClose}>×</button><h2>{details.title}</h2><p className="muted setupSummarySubtitle">{details.subtitle} · everything currently configured</p><div className="setupSummarySections">{details.sections.map(part=><section className="setupSummarySection" key={part.title}><h3>{part.title}</h3>{part.note&&<p className="setupSummaryNote">{part.note}</p>}{part.rows?.length>0&&<dl className="setupSummaryRows">{part.rows.filter(Boolean).map(item=><div key={`${part.title}-${item.label}`}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>}{part.cards?.length>0&&<div className="setupSummaryCards">{part.cards.map((card,index)=><article className="setupSummaryCard" key={`${part.title}-${card.title}-${index}`}><h4>{card.title}</h4>{card.text&&<p>{card.text}</p>}{card.rows?.length>0&&<dl>{card.rows.filter(Boolean).map(item=><div key={`${card.title}-${item.label}`}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>}</article>)}</div>}</section>)}</div><div className="setupSummaryActions"><button className="secondary" onClick={copy}>COPY</button><button className="secondary" onClick={share}>SHARE</button><button className="primary" onClick={download}>EXPORT .TXT</button></div></section></div>}

export default function Leagues({state,setState,me,societyId,onPersist,onCreateCompetition,onEditCompetition,onManageMatchplay,storageAuth,onBuilderLeagueCreated,checkCreation}){
 const leagues=(state.leagues||[]).filter(g=>g.societyId===societyId&&g.recordType!=='matchplay-series'&&g.recordType!=='team-event');
 const standaloneMatchplay=(state.leagues||[]).filter(g=>g.societyId===societyId&&g.recordType==='matchplay-series'&&!g.sourceLeagueId);
 const storageKey=`ggc-league-setup-${societyId}`;const saved=(()=>{try{return JSON.parse(sessionStorage.getItem(storageKey)||'{}')}catch{return {}}})();
 const[selected,setSelected]=useState(saved.selected||null);const[infoRecord,setInfoRecord]=useState(null);const[placeholderName,setPlaceholderName]=useState('');const[placeholderHi,setPlaceholderHi]=useState('');const[placeholderEmail,setPlaceholderEmail]=useState('');const[teamA,setTeamA]=useState('');const[teamB,setTeamB]=useState('');const[teamName,setTeamName]=useState('');const[openTeamId,setOpenTeamId]=useState(null);const[showNewTeamForm,setShowNewTeamForm]=useState(false);const[showHandicapInfo,setShowHandicapInfo]=useState(false);const[teamBadgeImage,setTeamBadgeImage]=useState(null);const[badgeStatus,setBadgeStatus]=useState({});const[badgeTarget,setBadgeTarget]=useState(null);const badgePickerRef=useRef(null);const[creating,setCreating]=useState(!!saved.creating);const[editingLeague,setEditingLeague]=useState(!!saved.editingLeague);const[name,setName]=useState(saved.name||'');const[target,setTarget]=useState(saved.target||10);const[roundCourses,setRoundCourses]=useState(saved.roundCourses||{sameCourse:true,rounds:resizeRoundCourses([],Number(saved.target)||10,{course:saved.course||'',tee:saved.tee||''})});const[weekDates,setWeekDates]=useState(saved.weekDates||[]);
 useEffect(()=>{if(selected||creating||name||weekDates.length)sessionStorage.setItem(storageKey,JSON.stringify({...saved,selected,creating,editingLeague,name,target,weekDates,roundCourses}));else sessionStorage.removeItem(storageKey)},[storageKey,selected,creating,editingLeague,name,target,weekDates,roundCourses]);
 const league=leagues.find(g=>g.id===selected)||null;
 const linkedMatchplay=league?(state.leagues||[]).filter(record=>record.recordType==='matchplay-series'&&record.sourceLeagueId===league.id):[];
 useEffect(()=>{if(selected&&!league&&(state.deletedLeagueIds||[]).includes(selected)){setSelected(null);setWeekDates([]);sessionStorage.removeItem(storageKey)}},[selected,league,state.deletedLeagueIds,storageKey]);
 const society=state.societies.find(s=>s.id===societyId);const societyPlayers=(society?.members||[]).map(id=>state.players.find(p=>p.id===id)).filter(p=>p&&!p.guest);
 const isAdmin=!!me&&(society?.ownerId===me.id||(society?.admins||[]).includes(me.id));const canEdit=g=>!isHistoricalSwindle(g)&&!!me&&(isAdmin||g?.createdBy===me.id);
 const commit=next=>{setState(next);onPersist?.(next)};
 async function createLeague(){try{await checkCreation?.('league')}catch(error){return alert(error.message)}if(!name.trim())return alert('Enter a league name.');let venues;try{venues=snapshotRoundConfig(roundCourses,Number(target),null,state)}catch(e){return alert(e.message)}const n=Math.max(1,Math.min(52,Number(target)||1)),templateRules=seasonRules(saved.builderTemplateId,['club-championship','the-open'].includes(saved.builderTemplateId)&&saved.format==='stroke'?{scoring:'aggregate-nett'}:{}),oomMode=templateRules?.scoring==='aggregate-gross'?'gross-total':templateRules?.scoring==='aggregate-nett'?'nett-total':templateRules?.scoring==='stableford-total'?'stableford-total':'position',planned=(saved.assignments||[]).filter(Array.isArray);const g={id:uid(),societyId,name:name.trim(),targetCompetitions:n,roundCourses:venues,memberIds:[...new Set(saved.memberIds?.length?saved.memberIds:(me?.id?[me.id]:[]))],builderTemplateId:saved.builderTemplateId||null,swindleRules:saved.builderTemplateId==='swindle-rollup'?{...ROLLUP_DEFAULTS,...saved.swindleRules}:undefined,course:venues.rounds[0].course,tee:venues.rounds[0].tee,format:saved.format||'stableford',teams:saved.builderTemplateId==='winter-league-farthingstone'?planned.map((memberIds,index)=>({id:`league-team-${index+1}`,name:`Team ${index+1}`,memberIds})):[],batchPairs:saved.audience==='pairs'?planned.map((ids,index)=>({id:`league-team-${index+1}`,name:`Team ${index+1}`,ids})):[],roundGroups:saved.audience==='groups'?planned.map((playerIds,index)=>({id:`league-team-${index+1}`,name:`Team ${index+1}`,playerIds})):[],seasonRules:templateRules?{...templateRules,rounds:n}:undefined,oomSettings:{enabled:true,mode:'automatic',bestCount:0,teamAward:'split',positionPreset:'field',matchWin:3,matchHalf:1,matchLoss:0},handicapSettings:saved.builderTemplateId==='swindle-rollup'?{allowance:saved.swindleRules?.allowance??100,mode:'fixed',lockStartingHandicaps:saved.swindleRules?.lockStartingHandicaps??false}:saved.builderTemplateId==='winter-league-farthingstone'?{mode:'team-performance',allowance:90,direction:'down',netParTarget:0,cutPerPoint:1,teamSplit:true,lockStartingHandicaps:true}:undefined,startingHandicaps:(templateRules||saved.builderTemplateId==='winter-league-farthingstone')?Object.fromEntries((saved.memberIds||[]).map(id=>[id,Number(state.players.find(p=>p.id===id)?.hi)||0])):undefined,createdBy:me?.id||null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};if(templateRules){if(g.seasonRules.cut&&g.seasonRules.cut.afterRound>=n)g.seasonRules.cut=n>1?{...g.seasonRules.cut,afterRound:n-1}:null;if(g.seasonRules.playoffs?.length)g.seasonRules.playoffs=n>2?[{afterRound:n-2,fieldSize:30},{afterRound:n-1,fieldSize:10}]:[];g.oomSettings.mode=oomMode;g.oomSettings.bestCount=templateRules.bestCount||0}if(saved.builderTemplateId==='swindle-rollup'){g.oomSettings.bestCount=g.swindleRules.bestCount;if(g.seasonRules)g.seasonRules.bestCount=g.swindleRules.bestCount;}if(saved.builderTemplateId==='winter-league-farthingstone')g.oomSettings.bestCount=Math.min(8,n);const next={...state,leagues:[...(state.leagues||[]),g]};commit(next);if(saved.builderGroupInviteIds?.length&&onBuilderLeagueCreated){sessionStorage.setItem(storageKey,JSON.stringify({...saved,builderGroupInviteIds:[]}));void onBuilderLeagueCreated(next,societyId,saved.builderGroupInviteIds)}setSelected(g.id);setEditingLeague(true);setCreating(false);setName('');setTarget(10);setWeekDates([])}
 function patchLeague(fn){if(!league||!canEdit(league))return;commit({...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...fn(g),updatedAt:new Date().toISOString()}:g)})}
 function toggleMember(id){if(!league||!canEdit(league))return;const adding=!(league.memberIds||[]).includes(id);const memberIds=adding?[...new Set([...(league.memberIds||[]),id])]:(league.memberIds||[]).filter(x=>x!==id);const next={...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,memberIds,updatedAt:new Date().toISOString()}:g),comps:(state.comps||[]).map(q=>q.leagueId===league.id?{...q,entries:adding?[...new Set([...(q.entries||[]),id])]:(q.entries||[]).filter(x=>x!==id),invites:adding?[...new Set([...(q.invites||[]),id])]:(q.invites||[]).filter(x=>x!==id),updatedAt:new Date().toISOString()}:q)};commit(next)}
 function addPlaceholder(){const n=placeholderName.trim();if(!n)return alert('Enter the golfer’s name.');const email=String(placeholderEmail||'').trim().toLowerCase();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return alert('Enter a valid email address or leave it blank.');const rawHi=String(placeholderHi).trim().replace(/\\s/g,'');const hi=rawHi.startsWith('+')?-Math.abs(parseFloat(rawHi.slice(1))):parseFloat(rawHi);if(rawHi===''||!Number.isFinite(hi)||hi<-10||hi>54)return alert('Enter a valid Handicap Index, e.g. 5.8, 0.0 or +2.4.');const p={id:'unclaimed-'+uid(),name:n,hi,email:email||null,emailVerified:false,membershipStatus:'not-invited',unclaimed:true,placeholder:true,guest:false,claimToken:uid()+uid(),authUserId:null,createdBy:me?.id||null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};const next={...state,players:[...state.players,p],societies:state.societies.map(s=>s.id===societyId?{...s,members:[...new Set([...(s.members||[]),p.id])]}:s),leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,memberIds:[...new Set([...(g.memberIds||[]),p.id])]}:g),comps:(state.comps||[]).map(q=>q.leagueId===league.id?{...q,entries:[...new Set([...(q.entries||[]),p.id])],updatedAt:new Date().toISOString()}:q)};commit(next);setPlaceholderName('');setPlaceholderHi('');setPlaceholderEmail('')}
 function editPlaceholder(p){const n=prompt('Edit golfer name:',p.name);if(n===null)return;const name=n.trim();if(!name)return alert('Enter a golfer name.');const h=prompt('Edit Handicap Index:',p.hi<0?'+'+Math.abs(p.hi):p.hi??'');if(h===null)return;const rawHi=String(h).trim().replace(/\\s/g,'');const hi=rawHi.startsWith('+')?-Math.abs(parseFloat(rawHi.slice(1))):parseFloat(rawHi);if(!Number.isFinite(hi)||hi<-10||hi>54)return alert('Enter a valid Handicap Index, e.g. 5.8, 0.0 or +2.4.');const e=prompt('Optional email address:',p.email||'');if(e===null)return;const email=String(e||'').trim().toLowerCase();if(email&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))return alert('Enter a valid email address or leave it blank.');const next={...state,players:state.players.map(x=>x.id===p.id?{...x,name,hi,email:email||null,emailVerified:false,membershipStatus:x.authUserId?'member':(x.membershipStatus||'not-invited'),updatedAt:new Date().toISOString()}:x)};commit(next)}
 function deletePlaceholder(p){if(!confirm(`Delete placeholder golfer “${p.name}”? This removes them from this Group, all Leagues, League teams, competition entries/invites/pairs and any scorecards attached to the placeholder. This cannot be undone.`))return;const id=p.id,removedCards=state.cards.filter(card=>card.playerId===id);const next={...state,deletedCardIds:[...new Set([...(state.deletedCardIds||[]),...removedCards.map(card=>card.id)])],players:state.players.filter(x=>x.id!==id),societies:state.societies.map(s=>({...s,members:(s.members||[]).filter(x=>x!==id),admins:(s.admins||[]).filter(x=>x!==id)})),leagues:(state.leagues||[]).map(g=>({...g,memberIds:(g.memberIds||[]).filter(x=>x!==id),teams:(g.teams||[]).map(t=>({...t,memberIds:(t.memberIds||[]).filter(x=>x!==id)})).filter(t=>(t.memberIds||[]).length===2)})),comps:state.comps.map(q=>({...q,entries:(q.entries||[]).filter(x=>x!==id),invites:(q.invites||[]).filter(x=>x!==id),pairs:(q.pairs||[]).map(pr=>({...pr,ids:(pr.ids||[]).filter(x=>x!==id)})).filter(pr=>(pr.ids||[]).length===2),roundGroups:(q.roundGroups||[]).map(rg=>({...rg,playerIds:(rg.playerIds||[]).filter(x=>x!==id),ids:(rg.ids||[]).filter(x=>x!==id)}))})),cards:state.cards.filter(card=>card.playerId!==id),contacts:Object.fromEntries(Object.entries(state.contacts||{}).filter(([k])=>k!==id).map(([k,v])=>[k,(v||[]).filter(x=>x!==id)])),hiddenContacts:Object.fromEntries(Object.entries(state.hiddenContacts||{}).filter(([k])=>k!==id).map(([k,v])=>[k,(v||[]).filter(x=>x!==id)]))};commit(next)}
 async function shareClaim(p){const url=`${location.origin}/?claim=${encodeURIComponent(p.claimToken)}`;const text=`Join Golf Gain Comps as ${p.name}. Claim the player profile already created for you: ${url}`;try{if(navigator.share)await navigator.share({title:'Golf Gain Comps',text,url});else{await navigator.clipboard.writeText(text);alert('Claim invite copied.')}}catch(e){if(e?.name!=='AbortError')prompt('Copy this invite:',text)}}
 async function squareBadge(file){if(!file)return Promise.reject(new Error('No image was returned by the photo picker.'));if(file.size>20*1024*1024)throw new Error('That photo is too large. Choose an image under 20 MB.');let bitmap=null,url='';try{if('createImageBitmap'in window){try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{bitmap=await createImageBitmap(file)}}let width,height,source;if(bitmap){width=bitmap.width;height=bitmap.height;source=bitmap}else{source=await new Promise((resolve,reject)=>{const img=new Image();url=URL.createObjectURL(file);img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('iPhone returned the photo, but Safari could not decode it. Try Choose File or save it as JPEG/PNG.'));img.src=url});width=source.naturalWidth;height=source.naturalHeight}if(!width||!height)throw new Error('The selected photo has no readable image size.');const size=192,side=Math.min(width,height),sx=(width-side)/2,sy=(height-side)/2,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Safari could not prepare the badge image.');ctx.drawImage(source,sx,sy,side,side,0,0,size,size);return canvas.toDataURL('image/jpeg',.72)}finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url)}}
 async function storeBadge(teamId,dataUrl){if(!storageAuth?.url||!storageAuth?.key||!storageAuth?.token)throw new Error('Badge storage is not connected.');const blob=await(await fetch(dataUrl)).blob();const path=encodeURIComponent(league.id)+'/'+encodeURIComponent(teamId)+'.jpg';const endpoint=storageAuth.url+'/storage/v1/object/team-badges/'+path;let last='';for(let attempt=1;attempt<=3;attempt++){try{const r=await fetch(endpoint,{method:'POST',headers:{apikey:storageAuth.key,Authorization:'Bearer '+storageAuth.token,'Content-Type':'image/jpeg','cache-control':'3600','x-upsert':'true'},body:blob});if(r.ok)return storageAuth.url+'/storage/v1/object/public/team-badges/'+path+'?v='+Date.now();last=await r.text();if(r.status>=400&&r.status<500&&r.status!==408&&r.status!==429)break}catch(err){last=err?.message||String(err)}if(attempt<3)await new Promise(resolve=>setTimeout(resolve,attempt*500))}throw new Error('Badge upload failed after 3 attempts: '+last)}
 async function chooseNewTeamBadge(e){const file=e.target.files?.[0];if(!file)return;try{setTeamBadgeImage(await squareBadge(file))}catch(err){alert(err.message||'Could not prepare that badge.')}finally{e.target.value=''}}
 function openBadgePicker(team){setBadgeTarget(team.id);const input=badgePickerRef.current;if(!input)return;input.value='';input.click()}
 async function pickedTeamBadge(e){const id=badgeTarget,file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!id||!file){if(id)setBadgeStatus(x=>({...x,[id]:'No photo selected'}));return}const team=(league.teams||[]).find(t=>t.id===id);if(!team)return setBadgeStatus(x=>({...x,[id]:'Failed — team not found'}));await changeTeamBadge(team,{currentTarget:{files:[file],value:''}});setBadgeTarget(null)}
 async function changeTeamBadge(team,e){const input=e.currentTarget,file=input.files?.[0];if(!file){setBadgeStatus(x=>({...x,[team.id]:'No photo selected'}));return}try{setBadgeStatus(x=>({...x,[team.id]:'Preparing…'}));await new Promise(resolve=>requestAnimationFrame(()=>resolve()));const prepared=await squareBadge(file);setBadgeStatus(x=>({...x,[team.id]:'Uploading…'}));const badgeImage=await storeBadge(team.id,prepared);setBadgeStatus(x=>({...x,[team.id]:'Saving…'}));const now=new Date().toISOString();const next={...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,teams:(g.teams||[]).map(t=>t.id===team.id?{...t,badgeImage}:t),updatedAt:now}:g),comps:(state.comps||[]).map(q=>q.leagueId===league.id?{...q,pairs:(q.pairs||[]).map(p=>p.id===team.id?{...p,badgeImage}:p),updatedAt:now}:q)};commit(next);setBadgeStatus(x=>({...x,[team.id]:'Saved ✓'}));setTimeout(()=>setBadgeStatus(x=>({...x,[team.id]:''})),1800)}catch(err){const msg=err?.message||'Could not save that badge.';setBadgeStatus(x=>({...x,[team.id]:'Failed — '+msg}));alert(msg)}finally{input.value=''}}
 async function addTeam(){if(!teamA||!teamB||teamA===teamB)return alert('Choose two different golfers.');const used=new Set((league.teams||[]).flatMap(t=>t.memberIds||[]));if(used.has(teamA)||used.has(teamB))return alert('One of those golfers is already in a team.');const fallback=[state.players.find(p=>p.id===teamA)?.name,state.players.find(p=>p.id===teamB)?.name].filter(Boolean).join(' & ');const teamId=uid();let badgeImage=null;if(teamBadgeImage){try{badgeImage=await storeBadge(teamId,teamBadgeImage)}catch(err){return alert(err.message||'Could not save that badge.')}}const team={id:teamId,name:teamName.trim()||fallback,badgeImage,memberIds:[teamA,teamB]};const now=new Date().toISOString();const next={...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,teams:[...(g.teams||[]),team],updatedAt:now}:g),comps:(state.comps||[]).map(q=>q.leagueId===league.id?{...q,pairs:[...(q.pairs||[]),{id:team.id,name:team.name,badgeImage:team.badgeImage,ids:[...team.memberIds]}],updatedAt:now}:q)};commit(next);setTeamA('');setTeamB('');setTeamName('');setTeamBadgeImage(null);setShowNewTeamForm(false);setOpenTeamId(teamId)}
 function renameTeam(team){if(!canEdit(league))return;const n=prompt('Edit team name:',team.name||'');if(n===null)return;const name=n.trim();if(!name||name===team.name)return;const now=new Date().toISOString();const next={...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,teams:(g.teams||[]).map(t=>t.id===team.id?{...t,name}:t),updatedAt:now}:g),comps:(state.comps||[]).map(q=>q.leagueId===league.id?{...q,pairs:(q.pairs||[]).map(p=>p.id===team.id?{...p,name}:p),updatedAt:now}:q),audit:[...(state.audit||[]),{id:uid(),societyId:league.societyId,action:'RENAME LEAGUE TEAM',editedById:me?.id,editedByName:me?.name||'Unknown',at:now,before:{leagueId:league.id,teamId:team.id,name:team.name},after:{name}}]};commit(next)}
 function editTeamPlayers(team){if(!canEdit(league))return;const available=(state.players||[]).filter(p=>(league.memberIds||[]).includes(p.id)||(team.memberIds||[]).includes(p.id));const used=new Set((league.teams||[]).filter(t=>t.id!==team.id).flatMap(t=>t.memberIds||[]));const choose=(slot,current)=>{const choices=available.filter(p=>!used.has(p.id));const options=choices.map((p,i)=>`${i+1}. ${p.name} (${p.id})`).join('\\n');const answer=prompt(`Select golfer ${slot} by number:\\n${options}`,String(Math.max(0,choices.findIndex(p=>p.id===current))+1));if(answer===null)return null;const picked=choices[Number(answer)-1];if(!picked){alert('Choose a valid golfer number.');return null}return picked.id};const a=choose(1,team.memberIds?.[0]);if(!a)return;const b=choose(2,team.memberIds?.[1]);if(!b)return;if(a===b)return alert('Choose two different golfers.');const memberIds=[a,b],now=new Date().toISOString();commit({...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,teams:(g.teams||[]).map(t=>t.id===team.id?{...t,memberIds}:t),updatedAt:now}:g),comps:(state.comps||[]).map(q=>q.leagueId===league.id?{...q,pairs:(q.pairs||[]).map(p=>p.id===team.id?{...p,ids:[...memberIds]}:p),updatedAt:now}:q),audit:[...(state.audit||[]),{id:uid(),societyId:league.societyId,action:'EDIT LEAGUE TEAM PLAYERS',editedById:me?.id,at:now,before:{teamId:team.id,memberIds:team.memberIds},after:{memberIds}}]})}
 function setLeagueOomRule(key,value){if(!canEdit(league))return;const current={enabled:true,mode:'automatic',bestCount:0,teamAward:'split',positionPreset:'field',matchWin:3,matchHalf:1,matchLoss:0,...(league.oomSettings||{})};const oomSettings={...current,[key]:value};const now=new Date().toISOString();commit({...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,oomSettings,updatedAt:now}:g),comps:(state.comps||[]).map(c=>c.leagueId===league.id?{...c,leagueOomSettings:{...oomSettings},updatedAt:now}:c),audit:[...(state.audit||[]),{id:uid(),societyId:league.societyId,action:'LEAGUE OOM SETTINGS',editedById:me?.id,editedByName:me?.name||'Unknown',at:now,after:{[key]:value}}]})}
 function removeTeamBadge(team){const now=new Date().toISOString();const next={...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,teams:(g.teams||[]).map(t=>t.id===team.id?{...t,badgeImage:null}:t),updatedAt:now}:g),comps:(state.comps||[]).map(q=>q.leagueId===league.id?{...q,pairs:(q.pairs||[]).map(p=>p.id===team.id?{...p,badgeImage:null}:p),updatedAt:now}:q)};commit(next)}
 function toggleTeamTwosSharing(team){const now=new Date().toISOString(),shareTwos=!team.shareTwos;commit({...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,teams:(g.teams||[]).map(t=>t.id===team.id?{...t,shareTwos}:t),updatedAt:now}:g),audit:[...(state.audit||[]),{id:uid(),societyId:league.societyId,action:'TEAM 2S SHARING',editedById:me?.id,editedByName:me?.name||'Unknown',at:now,after:{leagueId:league.id,teamId:team.id,shareTwos}}]})}
 function removeTeam(id){patchLeague(g=>({...g,teams:(g.teams||[]).filter(t=>t.id!==id)}))}
 function saveCompSchedule(comp,patch){const next={...state,comps:(state.comps||[]).map(q=>q.id===comp.id?{...q,...patch,updatedAt:new Date().toISOString()}:q)};commit(next)}
 function localDateTime(d){const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`}
 function datesForLeague(){const n=league?.targetCompetitions||1;return Array.from({length:n},(_,i)=>weekDates[i]||localDateTime(new Date(Date.now()+i*(league?.builderTemplateId==='golf-tour'?1:7)*86400000)))}
 function setWeekDate(i,v){setWeekDates(()=>{const n=datesForLeague();n[i]=v;if(v){const anchor=new Date(v);if(!Number.isNaN(anchor.getTime()))for(let j=i+1;j<n.length;j++)n[j]=localDateTime(new Date(anchor.getTime()+(j-i)*7*86400000))}return n})}
 async function createWeeks(){try{await checkCreation?.('linked')}catch(error){return alert(error.message)}const dates=datesForLeague();if(dates.some(d=>!d))return alert('Choose a date and time for every week.');let venues;try{venues=snapshotRoundConfig(league.roundCourses,dates.length,{course:league.course,tee:league.tee,courseSnapshot:league.courseSnapshot},state)}catch(e){return alert(e.message)}const hs=leagueHandicapSettings(league);onCreateCompetition?.({...league,...leagueCompetitionPreset(league),handicapAllowance:hs.allowance,roundCourses:venues,batchBaseName:league.name,batchDates:dates})}
 const comps=league?(state.comps||[]).filter(c=>c.leagueId===league.id).sort((a,b)=>new Date(a.starts||0)-new Date(b.starts||0)):[];const handicapSettings=league?leagueHandicapSettings(league):null;useEffect(()=>{if(!league||league.seasonRules)return;const allowance=leagueHandicapSettings(league).allowance;const linked=(state.comps||[]).filter(c=>c.leagueId===league.id);if(!linked.some(c=>c.handicapAllowance!==allowance))return;const next={...state,comps:(state.comps||[]).map(c=>c.leagueId===league.id?{...c,handicapAllowance:allowance}:c)};setState(next);onPersist?.(next)},[league?.id,league?.handicapSettings?.allowance]);const wl=useMemo(()=>league?winterLeagueTable(league,state):null,[league,state]);
 function deleteLeague(){if(!league||!canEdit(league))return;const linked=(state.comps||[]).filter(c=>c.leagueId===league.id);const msg=linked.length?`Delete “${league.name}” and its ${linked.length} linked competition${linked.length===1?'':'s'}? This cannot be undone.`:`Delete “${league.name}”? This cannot be undone.`;if(!confirm(msg))return;const compIds=new Set(linked.map(c=>c.id)),removedCards=(state.cards||[]).filter(c=>compIds.has(c.compId));const next={...state,leagues:(state.leagues||[]).filter(g=>g.id!==league.id),deletedLeagueIds:[...new Set([...(state.deletedLeagueIds||[]),league.id])],deletedCompIds:[...new Set([...(state.deletedCompIds||[]),...compIds])],deletedCardIds:[...new Set([...(state.deletedCardIds||[]),...removedCards.map(card=>card.id)])],comps:(state.comps||[]).filter(c=>!compIds.has(c.id)),cards:(state.cards||[]).filter(c=>!compIds.has(c.compId)),audit:[...(state.audit||[]),{id:uid(),societyId:league.societyId,action:'DELETE LEAGUE',editedById:me?.id,editedByName:me?.name||'Unknown',at:new Date().toISOString(),before:{leagueId:league.id,leagueName:league.name,competitionIds:[...compIds],cardIds:removedCards.map(card=>card.id)}}]};commit(next);setSelected(null);setWeekDates([]);sessionStorage.removeItem(storageKey)}
 function cancelComp(c){if(!canEdit(league))return;const cancelled=c.status==='cancelled';const status=cancelled?(c.leaguePreviousStatus||'draft'):'cancelled';commit({...state,comps:state.comps.map(x=>x.id===c.id?{...x,status,leagueCancelled:!cancelled,leaguePreviousStatus:cancelled?null:(x.status||'draft'),statusChangedAt:new Date().toISOString(),statusChangedBy:me?.id}:x)})}
 function setHandicapRule(key,value){if(!canEdit(league))return;const hasScores=(state.cards||[]).some(card=>comps.some(c=>c.id===card.compId));if(hasScores&&!confirm('This will recalculate League handicaps and results for existing weeks. Continue?'))return;const current=leagueHandicapSettings(league),handicapSettings={...current,[key]:value};const now=new Date().toISOString();commit({...state,leagues:(state.leagues||[]).map(g=>g.id===league.id?{...g,handicapSettings,updatedAt:now}:g),comps:(state.comps||[]).map(c=>c.leagueId===league.id?{...c,handicapAllowance:key==='allowance'?+value:handicapSettings.allowance,updatedAt:now}:c),audit:[...(state.audit||[]),{id:uid(),societyId:league.societyId,action:'LEAGUE HANDICAP SETTINGS',editedById:me?.id,editedByName:me?.name||'Unknown',at:now,after:{[key]:value}}]})}
 if(league)return <div className="leagueSetupOverlay">{infoRecord&&<SetupSummaryDialog record={infoRecord} state={state} onClose={()=>setInfoRecord(null)}/>}
<section className="leagueSetupPanel">
{league.recordType==='interclub-series'&&<EventRoundSchedule record={league} state={state} setState={setState} me={me}/>}
<button className="secondary" onClick={()=>{setSelected(null);setEditingLeague(false)}}>← LEAGUES</button>
<div className="card">
<div className="leagueInfoHeading"><h2>{league.name}</h2><button className="setupInfoButton" aria-label={`View ${league.name} setup summary`} onClick={()=>setInfoRecord(league)}>i</button></div>
<small>League · GGC {APP_VERSION_LABEL}</small>
<p className="muted">{comps.length} League competition{comps.length===1?'':'s'} created. The setup quantity only controls how many competitions are created initially; you can add more at any time.</p>{canEdit(league)&&comps.length===0&&<p>Initial number of competitions and venues</p>}{canEdit(league)&&comps.length===0&&<RoundCourseFields courses={state.courses||[]} templateId={league.builderTemplateId} value={league.roundCourses||{sameCourse:true,rounds:resizeRoundCourses([],league.targetCompetitions||1,{course:league.course||'',tee:league.tee||''})}} onChange={roundCourses=>patchLeague(g=>{const n=roundCourses.rounds.length;return {...g,roundCourses,targetCompetitions:n,oomSettings:{...g.oomSettings,bestCount:Math.min(g.oomSettings?.bestCount||0,n)},seasonRules:g.seasonRules?{...g.seasonRules,rounds:n,cut:g.seasonRules.cut&&n>1?{...g.seasonRules.cut,afterRound:Math.min(g.seasonRules.cut.afterRound,n-1)}:null,playoffs:(g.seasonRules.playoffs||[]).filter(s=>s.afterRound<n)}:undefined}})} />}</div>
<h3>PLAYERS</h3>
<p className="muted">League players can be carried into new League competitions. Check each golfer's current GGC Handicap Index before the League starts.</p>{societyPlayers.map(p=>
<div className="memberRow" key={p.id}>
<span>
<b>{p.name}</b>
<small>Current GGC HI {fmt(p.hi)}</small>
</span>{canEdit(league)&&<button className={league.memberIds?.includes(p.id)?'mini':'mini secondary'} onClick={()=>toggleMember(p.id)}>{league.memberIds?.includes(p.id)?'IN LEAGUE':'ADD'}</button>}</div>)}{!isSwindle(league)&&<div className="card leagueTeamsCard">
<div className="leagueTeamsHeader">
<h3>LEAGUE TEAMS</h3>{canEdit(league)&&<button type="button" className="primary leagueAddTeam" onClick={()=>setShowNewTeamForm(v=>!v)}>{showNewTeamForm?'CLOSE':'+ ADD TEAM'}</button>}</div>
<p className="muted">Pair two League golfers and give the team a name and badge. Placeholder golfers can be paired before they claim their profile.</p>
<input ref={badgePickerRef} style={{position:'fixed',left:'-9999px',width:1,height:1,opacity:0}} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*" onChange={pickedTeamBadge}/>{canEdit(league)&&showNewTeamForm&&<div className="leagueNewTeamForm">
<div className="grid">
<label>Golfer 1<select value={teamA} onChange={e=>setTeamA(e.target.value)}>
<option value="">Choose…</option>{(league.memberIds||[]).map(id=>state.players.find(p=>p.id===id)).filter(Boolean).map(p=>
<option key={p.id} value={p.id}>{p.name}</option>)}</select>
</label>
<label>Golfer 2<select value={teamB} onChange={e=>setTeamB(e.target.value)}>
<option value="">Choose…</option>{(league.memberIds||[]).map(id=>state.players.find(p=>p.id===id)).filter(Boolean).map(p=>
<option key={p.id} value={p.id}>{p.name}</option>)}</select>
</label>
</div>
<div className="grid">
<label>Team name<input value={teamName} onChange={e=>setTeamName(e.target.value)} placeholder="e.g. Grip It & Sip It"/>
</label>
<label>Team badge<div className="newTeamBadgePicker">{teamBadgeImage?<img className="teamBadgeImg teamBadgePreview" src={teamBadgeImage} alt="Badge preview"/>:<span className="teamBadgeEmpty">+</span>}<span>{teamBadgeImage?'192 × 192 badge ready':'Square crop and resize is automatic'}</span>
</div>
<input className="badgeFileInput" type="file" accept="image/*" onChange={chooseNewTeamBadge}/>
</label>
</div>
<button className="primary" onClick={addTeam}>CREATE TEAM</button>
</div>}<div className="leagueTeamAccordionList">{(league.teams||[]).map(t=>{const open=openTeamId===t.id;return <div className={open?'leagueTeamAccordion open':'leagueTeamAccordion'} key={t.id}>
<button type="button" className="leagueTeamSummary" aria-expanded={open} onClick={()=>setOpenTeamId(open?null:t.id)}>
<span className="teamBadgeIdentity">{t.badgeImage?<img className="teamBadgeImg" src={t.badgeImage} alt=""/>:<span className="teamBadgeEmpty">+</span>}<span>
<b>{t.name}</b>
<small>{(t.memberIds||[]).map(id=>state.players.find(p=>p.id===id)?.name||'?').join(' & ')}</small>
</span>
</span>
<b className="leagueTeamChevron" aria-hidden="true">⌄</b>
</button>{open&&canEdit(league)&&<div className="leagueTeamActions">
<button type="button" className="secondary" onClick={()=>renameTeam(t)}>
<span aria-hidden="true">✎</span>RENAME TEAM</button>
<button type="button" className="secondary" onClick={()=>editTeamPlayers(t)}>
<span aria-hidden="true">♙</span>EDIT PLAYERS</button>
<button type="button" className={t.shareTwos?'primary':'secondary'} onClick={()=>toggleTeamTwosSharing(t)}>
<span aria-hidden="true">£</span>{t.shareTwos?'2S SHARED':'SHARE 2S'}</button>
<button type="button" className="secondary badgeUploadButton" onClick={()=>openBadgePicker(t)} disabled={!!badgeStatus[t.id]&&/Preparing|Uploading|Saving/.test(badgeStatus[t.id])}>
<span aria-hidden="true">▧</span>{badgeStatus[t.id]||(t.badgeImage?'REPLACE BADGE':'ADD BADGE')}</button>{t.badgeImage&&<button type="button" className="secondary leagueRemoveBadge" onClick={()=>removeTeamBadge(t)}>
<span aria-hidden="true">⌫</span>REMOVE BADGE</button>}<button type="button" className="danger leagueRemoveTeam" onClick={()=>confirm(`Remove ${t.name} from this League? This does not delete either golfer.`)&&removeTeam(t.id)}>
<span aria-hidden="true">⌫</span>REMOVE TEAM</button>
</div>}</div>})}</div>
</div>}
<h3>COMPETITIONS</h3>
<p className="muted">Set the date and time for each League week below, then complete the normal GGC competition setup once. GGC will create every week using those settings.</p>{canEdit(league)&&comps.length===0&&<div className="card">
<small>GGC will create these automatically as <b>{league.name} ({roundLabel(league.builderTemplateId,0)})</b>, <b>{league.name} ({roundLabel(league.builderTemplateId,1)})</b> and so on.</small>
<div className="leagueWeekDates">
<h3>ROUND DATES</h3>{datesForLeague().map((d,i)=>
<label className="leagueWeekField" key={i}>
<span>{roundLabel(league.builderTemplateId,i)} date & time</span>
<div className="leagueWeekInputWrap">
<input type="datetime-local" value={d} onChange={e=>setWeekDate(i,e.target.value)}/>
</div>
</label>)}</div>
<button className="primary" onClick={createWeeks}>CONTINUE TO COMPETITION SETUP</button>
</div>}{canEdit(league)&&comps.length>0&&<button className="secondary" onClick={()=>onCreateCompetition?.({...league,...leagueCompetitionPreset(league)})}>+ ADD ANOTHER LEAGUE COMPETITION</button>}{comps.map((c,i)=>
<LeagueCompetitionSchedule key={c.id} comp={c} weekNumber={i+1} editable={canEdit(league)} onSave={saveCompSchedule} onEdit={onEditCompetition} onCancel={cancelComp}/>)}{!isSwindle(league)&&<div className="card wlHandicapSettings">
<h3>LEAGUE OOM</h3>
<p className="muted">These Order of Merit rules belong to this League. Existing and future competitions linked to it inherit the same method and counting rule.</p>
<label>Scoring method<select value={(league.oomSettings?.mode)||'automatic'} disabled={!canEdit(league)} onChange={e=>setLeagueOomRule('mode',e.target.value)}>
<option value="automatic">Automatic — based on competition type</option>
<option value="position">Finishing-position points</option>
{(!league.seasonRules||seasonScoringModes(league).includes('stableford-total'))&&<option value="stableford-total">Cumulative Stableford points</option>}
{(!league.seasonRules||seasonScoringModes(league).includes('nett-par'))&&<option value="nett-par">Cumulative nett score vs par</option>}
{league.seasonRules&&seasonScoringModes(league).includes('gross-total')&&<><option value="gross-total">Cumulative gross strokes</option><option value="nett-total">Cumulative nett strokes</option></>}
{!league.seasonRules&&<option value="matchplay">Matchplay record</option>}
</select>
</label>
<label>Counting rounds<select value={league.oomSettings?.bestCount||0} disabled={!canEdit(league)} onChange={e=>setLeagueOomRule('bestCount',Math.max(0,+e.target.value||0))}>
<option value="0">All eligible rounds</option>{Array.from({length:Math.max(1,comps.length||league.targetCompetitions||1)},(_,i)=>
<option key={i+1} value={i+1}>Best {i+1}</option>)}</select>
</label>
<label>Pairs / teams<select value={league.oomSettings?.teamAward||'split'} disabled={!canEdit(league)} onChange={e=>setLeagueOomRule('teamAward',e.target.value)}>
<option value="split">Split team award equally</option>
<option value="each">Full award to each golfer</option>
</select>
</label>
</div>}
{isSwindle(league)&&<SwindleManager league={league} state={state} me={me} disabled={!canEdit(league)} onSaveLeague={patchLeague} onSaveCompetition={(id,fn)=>commit({...state,comps:state.comps.map(c=>c.id===id?fn(c):c)})}/>}
{league.seasonRules&&!isSwindle(league)&&<SeasonRulesEditor key={league.id+league.updatedAt} league={league} comps={comps} state={state} disabled={!canEdit(league)} onSave={seasonRules=>patchLeague(g=>({...g,seasonRules}))}/>}
{!isSwindle(league)&&<div className="card wlHandicapSettings">
<h3>HANDICAP MANAGEMENT</h3>
<p className="muted">Choose how this League handles handicaps. GGC applies it to every linked week.</p>
<label>How should handicaps work?<select value={handicapSettings.mode} disabled={!canEdit(league)} onChange={e=>setHandicapRule('mode',e.target.value)}>
<option value="fixed">Stay the same</option>
{!league.seasonRules&&<><option value="individual">Individual performance</option><option value="team">Team performance</option></>}
<option value="manual">Manual only</option>
</select>
</label>
<label>Starting allowance %<input type="number" min="0" max="100" step="1" value={handicapSettings.allowance} disabled={!canEdit(league)} onChange={e=>setHandicapRule('allowance',Math.max(0,Math.min(100,+e.target.value||0)))}/>
</label>
<label>Player profile handicap changes<select value={handicapSettings.lockStartingHandicaps===false?'follow':'lock'} disabled={!canEdit(league)} onChange={e=>{const lock=e.target.value==='lock';if(lock&&!league.startingHandicaps){const ids=league.memberIds||[];patchLeague(x=>({...x,handicapSettings:{...leagueHandicapSettings(x),lockStartingHandicaps:true},startingHandicaps:Object.fromEntries(ids.map(id=>[id,Number(state.players.find(p=>p.id===id)?.hi)||0]))}))}else setHandicapRule('lockStartingHandicaps',lock)}}>
<option value="lock">Lock when League starts</option>
<option value="follow">Follow current profile HI</option>
</select>
</label>{!['fixed','manual'].includes(handicapSettings.mode)&&<>
<label>Handicaps can<select value={handicapSettings.direction} disabled={!canEdit(league)} onChange={e=>setHandicapRule('direction',e.target.value)}>
<option value="down">Go down only</option>
<option value="both">Go up & down</option>
</select>
</label>
<div className="grid wlHcapRuleGrid">
<label>Net Level Par<input type="number" step="1" value={handicapSettings.netParTarget??0} disabled={!canEdit(league)} onChange={e=>setHandicapRule('netParTarget',Number(e.target.value)||0)}/>
</label>
<label>Cut per shot better than Net Level Par<input type="number" min="0" step="0.1" value={handicapSettings.cutPerPoint} disabled={!canEdit(league)} onChange={e=>setHandicapRule('cutPerPoint',Math.max(0,+e.target.value||0))}/>
</label>
</div>{handicapSettings.mode==='team'&&<label>Apply team adjustment<select value={handicapSettings.teamAdjustment||'split'} disabled={!canEdit(league)} onChange={e=>setHandicapRule('teamAdjustment',e.target.value)}>
<option value="split">To team as a whole — split equally</option>
<option value="each">In full to each player</option>
</select>
</label>}{handicapSettings.direction==='both'&&<label>Shots back per shot worse than Net Level Par<input type="number" min="0" step="0.1" value={handicapSettings.giveBackPerPoint} disabled={!canEdit(league)} onChange={e=>setHandicapRule('giveBackPerPoint',Math.max(0,+e.target.value||0))}/>
</label>}</>}<button type="button" className="wlInfoBtn" aria-label="Handicap management information" onClick={()=>setShowHandicapInfo(v=>!v)}>i</button>{showHandicapInfo&&<div className="wlHcapInfo">
<p>
<b>Net Level Par:</b> The default is 0. Shooting net level par means no handicap adjustment. Increasing the number allows that many strokes over net par before an adjustment is applied. Setting -1 means an adjustment is applied for scoring net level par.</p>
<p>
<b>Cut per shot better than Net Level Par:</b> This is the handicap adjustment for each stroke better than the Net Level Par setting. A value of 1 means a 1-stroke handicap adjustment for every qualifying shot.</p>
<p>
<b>Team performance:</b> The adjustment can be applied to each player individually or to the team as a whole. If a team adjustment is 1 shot and is split equally between two players, each player receives a 0.5-shot adjustment.</p>
<p>
<b>Stableford:</b> GGC treats 36 points as net level par and converts points above/below 36 to equivalent shots better/worse than net level par.</p>
<p>Changes continue forward into future League weeks.</p>
<p>Normal GGC Handicap Indexes entered by the player in their profile are not changed by this method.</p>
</div>}</div>}{canEdit(league)&&linkedMatchplay.length>0&&<div className="card leagueMatchplaySettings">
<h3>MATCHPLAY &amp; KNOCKOUTS</h3>
<p className="muted">Manage this League's linked playoffs and knockout handicap rules here.</p>
{linkedMatchplay.map(record=><div className="settingsItem" key={record.id}><span><b>{record.name}</b><small>{String(record.structure||'matchplay').replaceAll('-',' ').toUpperCase()}</small></span><button className="setupInfoButton" aria-label={`View ${record.name} setup summary`} onClick={()=>setInfoRecord(record)}>i</button><button className="mini secondary" onClick={()=>onManageMatchplay?onManageMatchplay(record):window.dispatchEvent(new CustomEvent('ggc-manage-matchplay',{detail:record}))}>MANAGE</button></div>)}
</div>}{canEdit(league)&&<div className="card">
<h3>LEAGUE SETTINGS</h3>
<p className="muted">Delete this League if you want to start the setup again. Any competitions created inside it will also be deleted.</p>
<button className="danger" onClick={deleteLeague}>DELETE LEAGUE &amp; ALL COMPETITIONS</button>
</div>}</section>
</div>;
 return <section>
<div className="card">
<h2>LEAGUES</h2>
<p className="muted">Leagues created in this Group appear here.</p>
<button id={`league-create-${societyId}`} style={{display:'none'}} onClick={()=>setCreating(true)} aria-hidden="true">CREATE LEAGUE</button>
</div>{infoRecord&&<SetupSummaryDialog record={infoRecord} state={state} onClose={()=>setInfoRecord(null)}/>} {leagues.map(g=>{const n=(state.comps||[]).filter(c=>c.leagueId===g.id).length;return <button className="card compGroupCard" key={g.id} onClick={()=>setSelected(g.id)}>
<span className="leagueCardText">
<b>{g.name}</b>
<small className="leagueEditLabel">EDIT LEAGUE</small>
<small className="leagueCardMeta">{g.memberIds?.length||0} players · {n} competition{n===1?'':'s'}</small>
</span>
<span className="setupInfoButton" role="button" tabIndex="0" aria-label={`View ${g.name} setup summary`} onClick={e=>{e.stopPropagation();setInfoRecord(g)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();setInfoRecord(g)}}}>i</span>
<strong className="leagueCardArrow">›</strong>
</button>})}{!leagues.length&&<p className="muted">No Leagues in this Group yet.</p>}{isAdmin&&standaloneMatchplay.length>0&&<div className="card standaloneMatchplaySettings">
<h3>MATCHPLAY COMPETITIONS</h3>
<p className="muted">Manage standalone knockout, round-robin and group-stage competitions here.</p>
{standaloneMatchplay.map(record=><div className="settingsItem" key={record.id}><span><b>{record.name}</b><small>{String(record.structure||'matchplay').replaceAll('-',' ').toUpperCase()}</small></span><button className="setupInfoButton" aria-label={`View ${record.name} setup summary`} onClick={()=>setInfoRecord(record)}>i</button><button className="mini secondary" onClick={()=>onManageMatchplay?onManageMatchplay(record):window.dispatchEvent(new CustomEvent('ggc-manage-matchplay',{detail:record}))}>MANAGE</button></div>)}
</div>}{creating&&<div className="modalBackdrop" onClick={()=>{setCreating(false);setName('');setTarget(10)}}>
<div className="modal" onClick={e=>e.stopPropagation()}>
<button className="close" onClick={()=>{setCreating(false);setName('');setTarget(10)}}>×</button>
<h2>Create League</h2>
<p className="muted">Create a League inside this Group. You can then add players and configure its weekly competitions.</p>
<label>League name<input value={name} onChange={e=>setName(e.target.value)} placeholder="League name"/>
</label>
<RoundCourseFields courses={state.courses||[]} value={roundCourses} onChange={next=>{setRoundCourses(next);setTarget(next.rounds.length)}} templateId={saved.builderTemplateId} />
<button className="primary" onClick={createLeague}>CREATE LEAGUE</button>
</div>
</div>}</section>
}

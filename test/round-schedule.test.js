import test from 'node:test';
import assert from 'node:assert/strict';
import {validateWindow,validateRoundSchedule,windowStatus,scoringWindowError,defaultDay,activeEclecticDay,standaloneResultCompetitions,fixtureWindow} from '../src/roundSchedule.js';
import {eventScheduleRows,saveEventSchedule} from '../src/eventSchedule.js';
import {prepareEclecticDay,submitEclecticRound,eclecticBestGross} from '../src/eclectic.js';
import {createKnockout,recordFixtureResult,fixtureStageLabel} from '../src/matchplayTournament.js';
import {createTeamEvent,manageTeamEvent,teamEventSessionDraft} from '../src/teamEvent.js';
import {templateById} from '../src/competitionBuilder.js';
const day=(n)=>({id:`day-${n}`,name:`Day ${n} — ${20+n} December`,starts:`2026-12-${20+n}T06:00:00.000Z`,ends:`2026-12-${20+n}T18:00:00.000Z`});
const group={id:'g',ownerId:'admin',admins:['other']};
const base={societies:[group],comps:[],leagues:[],cards:[{id:'card',gross:[4,5],playingHandicap:12}],audit:[]};
const change=(row)=>({...row,name:'Day 1 — 21 December',starts:day(1).starts,ends:day(1).ends});
test('same-day window has exact inclusive opening and exclusive closing boundaries',()=>{
 const d=validateWindow(day(1));assert.equal(windowStatus(d,'2026-12-21T05:59:59Z'),'scheduled');assert.equal(windowStatus(d,d.starts),'live');assert.equal(windowStatus(d,d.ends),'closed');assert.equal((Date.parse(d.ends)-Date.parse(d.starts))/3600000,12);
});
test('invalid windows, duplicate IDs, blank names and overlapping eclectic days are rejected',()=>{
 for(const row of [{...day(1),starts:''},{...day(1),ends:'wrong'},{...day(1),ends:day(1).starts}])assert.throws(()=>validateWindow(row));
 assert.throws(()=>validateRoundSchedule([day(1),day(1)]));assert.throws(()=>validateRoundSchedule([{...day(1),name:' '} ]));assert.throws(()=>validateRoundSchedule([day(2),day(1)],{nonOverlapping:true}));
});
test('default days use calendar dates and editable human names',()=>{const d=defaultDay(0,new Date('2026-12-21T12:00:00'));assert.match(d.name,/Day 1.*21 December/);assert.match(d.starts,/T06:00/);});
for(const name of ['winter-league-farthingstone','club-championship','the-open','order-of-merit','golf-tour','race-to-dubai','fedex-cup'])test(`${name} preserves same-day times, names, other rounds, cards, release rules and venues`,()=>{
 const league={id:'l',societyId:'g',builderTemplateId:name,seasonRules:{scoring:'aggregate-gross'}};
 const comps=[{id:'r1',leagueId:'l',societyId:'g',name:'Round 1',...day(1),id:'r1',courseSnapshot:{id:'course'},resultsEmbargo:{enabled:true,releaseAt:'2026-12-25T18:00:00Z'}},{id:'r2',leagueId:'l',...day(2),id:'r2'}];
 const state={...base,leagues:[league],comps};const before=structuredClone(state);const rows=eventScheduleRows(league,state);const edited=saveEventSchedule(state,'l',[change(rows[0]),rows[1]],'admin',{expected:rows});
 assert.deepEqual(state,before);assert.equal(edited.comps[0].name,'Day 1 — 21 December');assert.equal(edited.comps[0].ends,day(1).ends);assert.equal(edited.comps[1],state.comps[1]);assert.equal(edited.cards,state.cards);assert.deepEqual(edited.comps[0].courseSnapshot,state.comps[0].courseSnapshot);assert.deepEqual(edited.comps[0].resultsEmbargo,state.comps[0].resultsEmbargo);
});
test('schedule saves reject non-admins and stale sessions',()=>{const c={id:'c',societyId:'g',format:'stableford',...day(1)};c.id='c';const state={...base,comps:[c]};const rows=eventScheduleRows(c,state);assert.throws(()=>saveEventSchedule(state,'c',rows,'player'),/organisers/);assert.throws(()=>saveEventSchedule(state,'c',rows,'other',{expected:[]}),/another session/);});
test('standalone names and times save and survive JSON serialization',()=>{const c={...day(1),id:'c',societyId:'g',format:'stableford'};const state={...base,comps:[c]};const result=saveEventSchedule(state,'c',[change({...day(1),id:'c'})],'admin');assert.equal(JSON.parse(JSON.stringify(result)).comps[0].name,'Day 1 — 21 December');});
test('Eclectic schedule edits retain cards and round IDs',()=>{const c={id:'c',societyId:'g',format:'eclectic',roundSchedule:[day(1),day(2)]};const state={...base,comps:[c]};const next=saveEventSchedule(state,'c',[{...day(1),name:'Christmas opener'},day(2)],'admin');assert.equal(next.comps[0].starts,day(1).starts);assert.equal(next.comps[0].ends,day(2).ends);assert.equal(next.cards,state.cards);});
test('Eclectic advances by calendar day even when a golfer misses the first day',()=>{const c={id:'c',format:'eclectic',roundSchedule:[day(1),day(2)],starts:day(1).starts,ends:day(2).ends};const stamp='2026-12-22T12:00:00Z';let card=prepareEclecticDay({gross:['','']},c,stamp);card.gross=[4,3];card=submitEclecticRound(card,c,[0,1],{submittedAt:stamp});assert.equal(card.eclecticRounds[0].round,2);assert.equal(card.eclecticRounds[0].scheduleId,'day-2');assert.throws(()=>prepareEclecticDay(card,c,stamp),/already/);assert.throws(()=>submitEclecticRound({...card,gross:[2,2]},c,[0,1],{submittedAt:day(2).ends}),/open|closed/);});
test('new Eclectic day archives an unfinished earlier card without mixing its scores',()=>{const c={format:'eclectic',roundSchedule:[day(1),day(2)]};const original={gross:[4,5],eclecticDayId:'day-1'};const next=prepareEclecticDay(original,c,'2026-12-22T10:00:00Z');assert.deepEqual(next.gross,['','']);assert.deepEqual(original.gross,[4,5]);assert.equal(next.eclecticRounds[0].scheduleId,'day-1');next.gross=[5,3];assert.deepEqual(eclecticBestGross(next,2),[4,3]);});
test('Eclectic gaps reject starting, editing and submission',()=>{const c={format:'eclectic',roundSchedule:[day(1),day(2)]};assert.equal(activeEclecticDay(c,'2026-12-21T19:00:00Z'),null);assert.match(scoringWindowError(c,'2026-12-21T19:00:00Z'),/No Eclectic/);});
test('standalone Results include Eclectic and ordinary events without duplicating linked rounds',()=>{const comps=['eclectic','stableford','stroke'].map((format,i)=>({id:`c${i}`,societyId:'g',format,status:'live'}));comps.push({id:'linked',societyId:'g',leagueId:'l'},{id:'match',societyId:'g',matchplaySeriesId:'m'},{id:'session',societyId:'g',teamEventId:'t'},{id:'draft',societyId:'g',status:'draft'});assert.equal(standaloneResultCompetitions({...base,comps},'g').length,3);});
test('knockout future round retains its explicit name and times on advancement',()=>{
 let series=createKnockout({id:'ko',entrants:['a','b','c','d'],createdAt:'2026-12-20T00:00:00Z'});const record={id:'ko',societyId:'g',recordType:'matchplay-series',matchplay:series};const state={...base,leagues:[record]};const rows=eventScheduleRows(record,state).map((r,i)=>({...day(i+1),id:r.id,name:i?'Christmas final':'Opening matches'}));series=saveEventSchedule(state,'ko',rows,'admin').leagues[0].matchplay;for(const f of series.fixtures.filter(f=>f.round===1))series=recordFixtureResult(series,f.id,{holesWonA:2,holesWonB:1,holesPlayed:18,completedAt:'2026-12-21T12:00:00Z'});const final=series.fixtures.find(f=>f.round===2);assert.equal(final.activatedAt,day(2).starts);assert.equal(final.expiresAt,day(2).ends);assert.equal(fixtureStageLabel(series,final),'Christmas final');assert.equal(fixtureWindow({matchplay:series},final).ends,day(2).ends);
});
for(const templateId of ['ryder-solheim-cup','presidents-cup'])test(`${templateId} session publication preserves its own times`,()=>{
 const ids=Array.from({length:8},(_,i)=>`p${i}`),holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1})),courses=[{id:'course',tees:[{name:'Green',rating:72,slope:113,holes}]}];
 const created=createTeamEvent({template:templateById(templateId),setup:{societyId:'g',courseId:'course',teeName:'Green',assignments:ids.map((playerId,i)=>({playerId,side:i<4?'A':'B'}))},state:{courses},createdBy:'admin',now:new Date('2026-12-20T00:00:00Z')});
 let state={...base,courses,players:ids.map(id=>({id})),leagues:[created.record],comps:created.competitions};const record=created.record;
 const sessions=record.teamEvent.sessions.map((s,i)=>{const {A,B}=teamEventSessionDraft(record,s.id,state);return {...s,...day(i+1),id:s.id,formatId:s.format==='matchplay'?'singles':s.format==='foursomes-match'?'foursomes':'fourball',lineups:{A,B}}});
 state=manageTeamEvent(state,record.id,'admin',{sessions,publish:sessions[0].id,expectedUpdatedAt:record.updatedAt},new Date('2026-12-20T01:00:00Z'));
 const first=state.comps.filter(c=>state.leagues[0].teamEvent.fixtures.filter(f=>f.sessionId===sessions[0].id).some(f=>f.competitionId===c.id));assert.ok(first.length);for(const c of first){assert.equal(c.starts,day(1).starts);assert.equal(c.ends,day(1).ends);assert.equal(c.status,'scheduled');}
});
test('World Cup group and future knockout schedules remain separate after qualification',async()=>{
 const {createGroupStage,qualifyGroupStage}=await import('../src/matchplayTournament.js');
 let series=createGroupStage({id:'wc',entrants:Array.from({length:8},(_,i)=>`p${i}`),createdAt:'2026-12-20T00:00:00Z'});
 const record={id:'wc',societyId:'g',recordType:'matchplay-series',matchplay:series},state={...base,leagues:[record]};
 const rows=eventScheduleRows(record,state).map((r,i)=>({...day(i+1),id:r.id,name:r.id.startsWith('group:')?`Group day ${i+1}`:`Christmas knockout ${i+1}`}));
 assert.ok(rows.some(r=>r.id.startsWith('group:')));assert.ok(rows.some(r=>r.id.startsWith('knockout:')));
 series=saveEventSchedule(state,'wc',rows,'admin').leagues[0].matchplay;
 for(const f of [...series.fixtures])series=recordFixtureResult(series,f.id,{holesWonA:2,holesWonB:1,holesPlayed:18});
 const ko=qualifyGroupStage(series,{qualifiedAt:'2026-12-21T18:00:00Z'}),first=ko.fixtures.find(f=>f.round===1),planned=rows.find(r=>r.id==='knockout:1');
 assert.equal(first.activatedAt,planned.starts);assert.equal(first.expiresAt,planned.ends);assert.ok(ko.roundSchedule.every(r=>r.id.startsWith('knockout:')));
});
test('Inter-club stage schedule updates child sessions and generated scorecards',()=>{
 const series=createKnockout({id:'ic',entrants:['a','b'],createdAt:'2026-12-20T00:00:00Z'}),f=series.fixtures[0];
 const parent={id:'ic',societyId:'g',recordType:'interclub-series',matchplay:series};
 const child={id:'child',interClubSeriesId:'ic',interClubFixtureId:f.id,teamEvent:{sessions:[{id:'s',name:'Four-ball'}]}};
 const c={id:'c',teamEventId:'child',interClubSeriesId:'ic',status:'draft'};
 const state={...base,leagues:[parent,child],comps:[c]};
 const rows=eventScheduleRows(parent,state).map(r=>({...day(1),id:r.id}));const next=saveEventSchedule(state,'ic',rows,'admin');
 assert.equal(next.comps[0].starts,day(1).starts);assert.equal(next.comps[0].ends,day(1).ends);assert.equal(next.leagues[1].teamEvent.sessions[0].ends,day(1).ends);
});

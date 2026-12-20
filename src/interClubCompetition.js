import {fixtureWindow} from './roundSchedule.js';
import {buildCourseSnapshot} from './competitionCourse.js';
import {correctFixtureResult,createRoundRobin,createKnockout,recordFixtureResult,recordSuddenDeathHole,roundRobinStandings} from './matchplayTournament.js';
import {createTeamEvent,teamEventScore} from './teamEvent.js';
const uid=()=>crypto.randomUUID();
export const isInterClubSeries=record=>record?.recordType==='interclub-series';
export function createInterClubSeries({template,setup,state,createdBy,now=new Date()}){
 const size=template.squadSize||12,groups=setup.assignments||[];
 if(groups.length<2||groups.length>16||groups.some(ids=>ids.length!==size))throw Error(`Choose 2 to 16 complete squads of ${size} golfers.`);
 const ids=groups.flat();if(new Set(ids).size!==ids.length)throw Error('A golfer can only belong to one club squad.');
 const id=uid(),teams=groups.map((memberIds,i)=>({id:`${id}-club-${i+1}`,name:String(setup.clubNames?.[i]||`Club ${i+1}`).trim(),memberIds:[...memberIds]}));
 if(teams.some(t=>!t.name)||new Set(teams.map(t=>t.name.toLowerCase())).size!==teams.length)throw Error('Enter a different name for each club.');
 const args={id,name:setup.name||template.name,societyId:setup.societyId,entrants:teams.map((t,i)=>({...t,seed:i+1})),entrantType:'team',createdAt:now.toISOString()};
 const matchplay=template.id==='inter-club-cup'?createKnockout(args):createRoundRobin({...args,legs:Number(setup.legs)||1});
 const record={id,name:args.name,societyId:setup.societyId,createdBy,builderTemplateId:template.id,recordType:'interclub-series',memberIds:ids,teams,course:setup.courseId,tee:setup.teeName,courseSnapshot:buildCourseSnapshot(state.courses.find(c=>c.id===setup.courseId),setup.teeName),matchplay,eventByFixture:{},createdAt:now.toISOString(),updatedAt:now.toISOString()};
 const next=progressInterClub({...state,leagues:[...(state.leagues||[]),record],comps:state.comps||[],cards:state.cards||[]},record.id,now);
 return {record:next.leagues.find(r=>r.id===id),records:next.leagues.filter(r=>r.id===id||r.interClubSeriesId===id),competitions:next.comps.filter(c=>c.interClubSeriesId===id)};
}
export function progressInterClub(state,id,now=new Date()){
 const original=state.leagues.find(r=>r.id===id&&isInterClubSeries(r));if(!original)return state;
 let record=structuredClone(original),leagues=[...state.leagues],comps=[...state.comps],changed=false;
 for(const f of record.matchplay.fixtures){
  if(!['scheduled','live','complete'].includes(f.status))continue;
  const child=leagues.find(l=>l.id===record.eventByFixture[f.id]);if(!child)continue;
  const result=teamEventScore(child,{...state,leagues,comps},+now);if(!result.complete)continue;
  const holes=result.aggregateHolesUp;
  const resultData={holesWonA:Math.max(0,holes),holesWonB:Math.max(0,-holes),holesPlayed:Math.abs(holes),completedAt:now.toISOString()};
  const startedFixtureIds=record.matchplay.fixtures.filter(item=>{const eventId=record.eventByFixture[item.id];return comps.some(c=>c.teamEventId===eventId&&state.cards.some(card=>card.compId===c.id&&(card.gross||[]).some(v=>v!==''&&v!=null)))}).map(f=>f.id);
  const next=f.status==='complete'?correctFixtureResult(record.matchplay,f.id,resultData,{startedFixtureIds}):recordFixtureResult(record.matchplay,f.id,resultData);
  if(next!==record.matchplay){record.matchplay=next;changed=true;}
 }
 for(const f of record.matchplay.fixtures){
  if(!['scheduled','live'].includes(f.status)||!f.entrantAId||!f.entrantBId)continue;
  const previous=leagues.find(l=>l.id===record.eventByFixture[f.id]);
  if(previous&&JSON.stringify(previous.clubFixtureEntrants)===JSON.stringify([f.entrantAId,f.entrantBId]))continue;
  const a=record.teams.find(t=>t.id===f.entrantAId),b=record.teams.find(t=>t.id===f.entrantBId);
  const child=createTeamEvent({template:{id:'county-handicap-league',name:record.name,family:'team-event',entrantRule:{perSide:a.memberIds.length}},setup:{name:`${record.name} · ${a.name} v ${b.name}`,societyId:record.societyId,courseId:previous?.course||record.course,teeName:previous?.tee||record.tee,courseSnapshot:previous?.courseSnapshot||record.courseSnapshot,assignments:[...a.memberIds.map(playerId=>({playerId,side:'A'})),...b.memberIds.map(playerId=>({playerId,side:'B'}))]},state,createdBy:record.createdBy,now,...(previous?{id:previous.id}:{})});
  const window=fixtureWindow(record,f);if(window){child.record.teamEvent.sessions=child.record.teamEvent.sessions.map(s=>({...s,starts:window.starts,ends:window.ends}));child.competitions=child.competitions.map(c=>({...c,starts:window.starts,ends:window.ends}));}
  child.record.interClubSeriesId=id;child.record.interClubFixtureId=f.id;child.record.clubFixtureEntrants=[f.entrantAId,f.entrantBId];child.record.teamEvent.sides[0].name=a.name;child.record.teamEvent.sides[1].name=b.name;
  if(previous){
   for(const fixture of child.record.teamEvent.fixtures){const old=comps.find(c=>c.teamEventId===previous.id&&c.teamEventFixtureId===fixture.id);if(old){const created=child.competitions.find(c=>c.id===fixture.competitionId);created.id=old.id;fixture.competitionId=old.id;}}
   comps=comps.filter(c=>c.teamEventId!==previous.id);leagues=leagues.filter(l=>l.id!==previous.id);
  }
  record.eventByFixture[f.id]=child.record.id;leagues.push(child.record);comps.push(...child.competitions.map(c=>({...c,interClubSeriesId:id})));changed=true;
 }
 if(!changed)return state;
 record.updatedAt=now.toISOString();leagues=leagues.map(l=>l.id===id?record:l);return {...state,leagues,comps};
}
export function interClubStandings(record,state,now=Date.now()){
 const projected=progressInterClub(state,record.id,new Date(now)).leagues.find(l=>l.id===record.id);
 return projected.matchplay.type==='round-robin'?roundRobinStandings(projected.matchplay):projected.matchplay.fixtures;
}
export function decideInterClubPlayoff(state,id,fixtureId,winnerId,actorId,now=new Date()){
 const record=state.leagues.find(r=>r.id===id&&isInterClubSeries(r)),group=state.societies.find(g=>g.id===record?.societyId);
 if(!group||(group.ownerId!==actorId&&!group.admins?.includes(actorId)))throw Error('Only group organisers can record the playoff result.');
 const matchplay=recordSuddenDeathHole(record.matchplay,fixtureId,{winnerId,playedAt:now.toISOString()});
 return progressInterClub({...state,leagues:state.leagues.map(r=>r.id===id?{...r,matchplay,updatedAt:now.toISOString()}:r)},id,now);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPair,SignJWT} from 'jose';
import {partnerVerifier} from '../supabase/functions/ggc-golf-gain-stats/auth.js';
import {statsHandler} from '../supabase/functions/ggc-golf-gain-stats/handler.js';
import {statsRepository} from '../supabase/functions/ggc-golf-gain-stats/repository.js';
import {projectRound} from '../supabase/functions/ggc-golf-gain-stats/projection.js';

const now=Date.parse('2026-12-20T15:00:00Z');
const link={user_id:'user-a',provider_user_id:'gain-a',consented_at:'2026-12-01T00:00:00Z',linked_at:'2026-12-01T00:00:00Z',revoked_at:null,scopes:['round_stats:read']};
const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1,yards:350}));
const comp={id:'c',name:'My round',format:'stableford',status:'live',course:'course',tee:'Green',
 courseSnapshot:{id:'course',name:'Example club',tee:{name:'Green',rating:72,slope:113,holes}}};
const meta={user_id:'user-a',competition_id:'c',round_key:'round-1',player_id:'player-a',hole_number:0,data:{tracking:true}};
const card={id:'card-a',compId:'c',playerId:'player-a',gross:[4,0,''],playingHandicap:7,handicapIndexUsed:7.6};
const privateStats={...meta,hole_number:1,data:{putts:0,penalties:0,gir:false,teeShot:'left',firstPuttFeet:0,note:'User supplied note',email:'DO NOT EXPORT'}};
const record=(kind,data)=>({kind,record_id:data.id,data,deleted:false});
function database(tables){
 return {from(table){
  let data=[...(tables[table]||[])],start=0,end=Infinity;
  const value=(row,path)=>path.includes('->>')?String(row[path.split('->>')[0]]?.[path.split('->>')[1]]):row[path];
  const q={select(){return q;},eq(key,v){data=data.filter(r=>value(r,key)===v);return q;},
   is(key,v){data=data.filter(r=>r[key]===v);return q;},contains(key,v){data=data.filter(r=>v.every(x=>r[key]?.includes(x)));return q;},
   in(key,values){data=data.filter(r=>values.includes(value(r,key)));return q;},
   order(){return q;},range(a,b){start=a;end=b+1;return q;},limit(n){end=n;return q;},
   then(resolve,reject){return Promise.resolve({data:data.slice(start,end),error:null}).then(resolve,reject);}};
  return q;
 }};
}
function fixture(){return {ggc_golf_gain_links:[structuredClone(link)],ggc_my_hole_stats:[meta,privateStats],
 ggc_records:[record('players',{id:'player-a',authUserId:'user-a',email:'private@example.invalid'}),
 record('comps',comp),record('cards',card)]};}
const request=(query='',method='GET',token='good')=>new Request('https://example.invalid/ggc-golf-gain-stats'+query,
 {method,headers:token?{Authorization:'Bearer '+token}:{}});
function api(tables=fixture(),options={}){return statsHandler({enabled:true,verify:async token=>{
 if(token!=='good')throw Error('invalid');return {subject:'gain-a'};},repository:statsRepository(database(tables)),now:()=>now,...options});}

test('partner JWT uses established signature validation and scoped, expiring identities',async()=>{
 const {privateKey,publicKey}=await generateKeyPair('ES256');
 const iat=Math.floor(now/1000),make=(claims={},audience='ggc-stats-test')=>new SignJWT({scope:'round_stats:read',...claims})
  .setProtectedHeader({alg:'ES256',typ:'at+jwt',kid:'test-key'}).setSubject('gain-a').setIssuer('https://gain.example.invalid')
  .setAudience(audience).setIssuedAt(iat).setExpirationTime(iat+120).sign(privateKey);
 const verify=partnerVerifier({issuer:'https://gain.example.invalid',audience:'ggc-stats-test',key:publicKey,now:()=>new Date(now)});
 assert.deepEqual(await verify(await make()),{subject:'gain-a'});
 await assert.rejects(verify(await make({},'other-app')));
 await assert.rejects(verify(await make({scope:'other:scope'})));
 const expired=partnerVerifier({issuer:'https://gain.example.invalid',audience:'ggc-stats-test',key:publicKey,now:()=>new Date(now+600000)});
 await assert.rejects(expired(await make()));
 assert.throws(()=>partnerVerifier({issuer:'issuer',audience:'aud',jwksUrl:'http://keys.example.invalid'}));
});
test('disabled endpoint and failed authentication never touch private data',async()=>{
 let reads=0;const repository={link(){reads++;throw Error('unexpected');}};
 assert.equal((await api({}, {enabled:false,repository})(request())).status,503);
 assert.equal((await api({}, {repository})(request('','GET',null))).status,401);
 assert.equal((await api({}, {repository})(request('','GET','wrong'))).status,401);
 assert.equal((await api({}, {repository})(request('','POST'))).status,405);
 assert.equal(reads,0);
});
test('read-only round detail preserves missing, zero and N/R and omits unrelated private data',async()=>{
 const response=await api()(request('?competition_id=c&round_key=round-1'));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 const payload=await response.json(),round=payload.round;
 assert.equal(round.holes[0].gross_strokes,4);assert.equal(round.holes[0].stats.putts,0);
 assert.equal(round.holes[0].stats.green_in_regulation,false);assert.equal(round.holes[0].stats.first_putt_distance_ft,0);
 assert.equal(round.holes[1].score_status,'no_return');assert.equal(round.holes[1].gross_strokes,null);
 assert.equal(round.holes[2].score_status,'not_recorded');assert.equal(round.holes[2].stats.putts,null);
 assert.equal(round.course.context_source,'competition_snapshot');
 assert.ok(!JSON.stringify(payload).includes('private@example'));assert.ok(!JSON.stringify(payload).includes('DO NOT EXPORT'));
 assert.ok(!JSON.stringify(payload).includes('user-a'));
});
test('other users, other players and revoked links cannot be exported',async()=>{
 const tables=fixture();tables.ggc_my_hole_stats.push({...meta,user_id:'user-b',competition_id:'secret'});
 assert.equal((await api(tables)(request('?competition_id=secret&round_key=round-1'))).status,404);
 tables.ggc_records.find(r=>r.kind==='players').data={id:'player-a',authUserId:'user-b'};
 assert.equal((await api(tables)(request('?competition_id=c&round_key=round-1'))).status,404);
 tables.ggc_golf_gain_links[0].revoked_at='2026-12-20T14:00:00Z';
 assert.equal((await api(tables)(request())).status,403);
});
test('test-mode stats do not authorize exports and opt-out rounds disappear',async()=>{
 const tables=fixture();tables.ggc_golf_gain_links=[];
 assert.equal((await api(tables)(request())).status,403);
 const optedOut=fixture();optedOut.ggc_my_hole_stats=optedOut.ggc_my_hole_stats.map(r=>r.hole_number===0?{...r,data:{tracking:false}}:r);
 assert.deepEqual((await (await api(optedOut)(request())).json()).rounds,[]);
 assert.equal((await api(optedOut)(request('?competition_id=c&round_key=round-1'))).status,404);
});
test('all excluded formats and unknown formats stay excluded even with old enabled stats',async()=>{
 for(const format of ['scramble','scramble-standard','pairs-scramble','florida','shamble','foursomes','greensomes',
  'gruesomes','pinehurst','matchplay','4bbb-match','fourball-match','foursomes-match','nassau','new-format']){
  const tables=fixture();tables.ggc_records.find(r=>r.kind==='comps').data={...comp,format};
  assert.deepEqual((await (await api(tables)(request())).json()).rounds,[],format);
  assert.equal((await api(tables)(request('?competition_id=c&round_key=round-1'))).status,404,format);
 }
});
test('provisional holes hide scores, stats and timestamps until release',()=>{
 const competition={...comp,resultsEmbargo:{enabled:true,releaseAt:'2026-12-21T18:00:00Z',visibleThroughHole:15}};
 const input={metadata:meta,competition,card:{...card,gross:Array(18).fill(4)},
  stats:[privateStats,{...privateStats,hole_number:16}],now};
 const provisional=projectRound(input);
 assert.equal(provisional.holes[15].score_status,'withheld');assert.equal(provisional.holes[15].stats.putts,null);
 assert.equal(provisional.holes[15].stats.note,null);assert.equal(provisional.holes[15].stats_updated_at,null);
 assert.equal(projectRound({...input,now:now+172800000}).holes[15].gross_strokes,4);
 const blocked=projectRound({...input,competition:{...competition,resultsEmbargo:{enabled:true,releaseAt:'bad'}}});
 assert.ok(blocked.holes.every(h=>h.score_status==='withheld'));
});
test('Eclectic exports the actual requested round, never the current or best-of card',()=>{
 const input={metadata:meta,competition:{...comp,format:'eclectic'},stats:[privateStats],now,
  card:{...card,gross:Array(18).fill(3),eclecticRounds:[{round:1,gross:Array(18).fill(7),submittedAt:'2026-12-19T15:00:00Z'}]}};
 assert.equal(projectRound(input).holes[0].gross_strokes,7);
 assert.equal(projectRound({...input,metadata:{...meta,round_key:'round-2'}}).holes[0].gross_strokes,3);
 const scheduled={...input,metadata:{...meta,round_key:'day-a'},competition:{...comp,format:'eclectic',roundSchedule:[{id:'day-a'}]},
  card:{...card,eclecticDayId:'day-b',eclecticRounds:[{round:1,scheduleId:'day-a',gross:Array(18).fill(6)}]}};
 assert.equal(projectRound(scheduled).holes[0].gross_strokes,6);
 assert.equal(projectRound({...scheduled,metadata:{...meta,round_key:'unknown-day'}}).round_status,'scorecard_unavailable');
});
test('back nine retains holes 10–18; missing course data does not discard saved stats',()=>{
 const result=projectRound({metadata:meta,competition:{...comp,holesMode:'back9'},card,stats:[],now});
 assert.deepEqual(result.holes.map(h=>h.hole_number),[10,11,12,13,14,15,16,17,18]);
 const missing=projectRound({metadata:meta,competition:{...comp,courseSnapshot:null},card,stats:[privateStats],now});
 assert.equal(missing.course.context_source,'unavailable');assert.equal(missing.holes[0].par,null);
 assert.equal(missing.holes[0].stats.putts,0);
});
test('pagination continues past excluded formats and requests cannot select an identity',async()=>{
 const tables=fixture();tables.ggc_my_hole_stats.push({...meta,competition_id:'d'});
 tables.ggc_records.find(r=>r.kind==='comps').data={...comp,format:'scramble'};
 const result=await (await api(tables)(request('?limit=1'))).json();
 assert.equal(result.next_offset,1);assert.deepEqual(result.rounds,[]);
 for(const query of ['?user_id=user-b','?competition_id=c','?limit=101','?offset=-1','?limit=1&limit=2'])
  assert.equal((await api()(request(query))).status,400,query);
});
test('revocation during export and database failures return no partial data',async()=>{
 let calls=0;
 const revoked=api({}, {repository:{link:async()=>calls++?null:link,list:async()=>({rounds:[{private:'data'}]})}});
 assert.equal((await revoked(request())).status,403);
 const failure=api({}, {repository:{link:async()=>{throw Error('private database error');}}});
 const response=await failure(request());assert.equal(response.status,503);
 assert.ok(!(await response.text()).includes('private database'));
});
test('deployed eligibility and course/visibility helpers match the application',()=>{
 for(const file of ['statsEligibility.js','resultVisibility.js','competitionCourse.js']){
  assert.equal(readFileSync(new URL('../src/'+file,import.meta.url),'utf8'),
   readFileSync(new URL('../supabase/functions/ggc-golf-gain-stats/'+file,import.meta.url),'utf8'),file);
 }
});

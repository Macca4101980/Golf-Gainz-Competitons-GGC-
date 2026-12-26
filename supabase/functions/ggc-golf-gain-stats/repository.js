import {exportableCompetition,roundSummary,projectRound} from './projection.js';

async function rows(query){const {data,error}=await query;if(error)throw error;return data||[];}
export function statsRepository(client){
 const records=(kind)=>client.from('ggc_records').select('record_id,data').eq('kind',kind).eq('deleted',false);
 return {
  async link(subject){
   const found=await rows(client.from('ggc_golf_gain_links').select('user_id,provider_user_id,consented_at,linked_at,scopes')
    .eq('provider_user_id',subject).is('revoked_at',null).contains('scopes',['round_stats:read']).limit(1));
   const link=found[0];
   return link&&Date.parse(link.consented_at)<=Date.now()&&Date.parse(link.linked_at)<=Date.now()?link:null;
  },
  async list(link,{offset,limit}){
   const page=await rows(client.from('ggc_my_hole_stats').select('competition_id,round_key,player_id')
    .eq('user_id',link.user_id).eq('hole_number',0).eq('data->>tracking','true')
    .order('competition_id').order('round_key').range(offset,offset+limit));
   const selected=page.slice(0,limit);
   if(!selected.length)return {rounds:[],next_offset:null};
   const [competitions,players]=await Promise.all([
    rows(records('comps').in('record_id',[...new Set(selected.map(r=>r.competition_id))])),
    rows(records('players').in('record_id',[...new Set(selected.map(r=>r.player_id))])),
   ]);
   const ownPlayers=new Set(players.filter(r=>r.data.authUserId===link.user_id).map(r=>r.record_id));
   const comps=new Map(competitions.map(r=>[r.record_id,r.data]));
   return {rounds:selected.filter(r=>ownPlayers.has(r.player_id)&&exportableCompetition(comps.get(r.competition_id)))
    .map(r=>roundSummary(r,comps.get(r.competition_id))),next_offset:page.length>limit?offset+limit:null};
  },
  async round(link,{competitionId,roundKey},now){
   const stats=await rows(client.from('ggc_my_hole_stats').select('competition_id,round_key,player_id,hole_number,data,updated_at')
    .eq('user_id',link.user_id).eq('competition_id',competitionId).eq('round_key',roundKey).order('hole_number').limit(19));
   const metadata=stats.find(r=>r.hole_number===0&&r.data.tracking===true);
   if(!metadata)return null;
   const [players,competitions,cards]=await Promise.all([
    rows(records('players').eq('record_id',metadata.player_id).limit(1)),
    rows(records('comps').eq('record_id',competitionId).limit(1)),
    rows(records('cards').eq('data->>compId',competitionId).eq('data->>playerId',metadata.player_id).limit(2)),
   ]);
   const competition=competitions[0]?.data;
   if(players[0]?.data.authUserId!==link.user_id||!exportableCompetition(competition))return null;
   // Ambiguous duplicate cards are never guessed or combined.
   const card=cards.length===1?cards[0].data:null;
   const courseId=card?.courseId||competition.course;
   const courses=courseId?await rows(records('courses').eq('record_id',courseId).limit(1)):[];
   return projectRound({metadata,competition,card,courses:courses.map(r=>({...r.data,id:r.record_id})),stats,now});
  },
 };
}

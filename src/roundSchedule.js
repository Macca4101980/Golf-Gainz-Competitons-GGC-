// All playing windows use ISO instants; local date/time conversion happens at the editor boundary.
export function localDateTime(value) {
 if(!value)return '';
 const d=new Date(value);if(!Number.isFinite(+d))return '';
 const p=n=>String(n).padStart(2,'0');
 return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function validateWindow(row) {
 const starts=new Date(row.starts),ends=new Date(row.ends);
 if(!Number.isFinite(+starts)||!Number.isFinite(+ends)||!row.starts||!row.ends)throw Error('Choose an opening and closing date and time.');
 if(ends<=starts)throw Error('Closing time must be after opening time.');
 return {...row,starts:starts.toISOString(),ends:ends.toISOString()};
}
export function windowStatus(row,now=Date.now()) {
 if(row?.cancelled)return 'cancelled';
 if(!row?.starts||!row?.ends)return 'unscheduled';
 return +new Date(now)<Date.parse(row.starts)?'scheduled':+new Date(now)>=Date.parse(row.ends)?'closed':'live';
}
export function defaultDay(index,start=new Date()) {
 const opens=new Date(start);opens.setDate(opens.getDate()+index);opens.setHours(6,0,0,0);
 const closes=new Date(opens);closes.setHours(18,0,0,0);
 return {id:`day-${index+1}`,name:`Day ${index+1} — ${opens.toLocaleDateString('en-GB',{day:'numeric',month:'long'})}`,starts:opens.toISOString(),ends:closes.toISOString()};
}
export function validateRoundSchedule(rows,{nonOverlapping=false}={}) {
 const ids=new Set();const result=rows.map((row,index)=>{
  if(!row.id||ids.has(row.id))throw Error('Every round needs a unique ID.');ids.add(row.id);
  if(!row.name?.trim())throw Error(`Enter a name for round ${index+1}.`);
  return validateWindow({...row,name:row.name.trim()});
 });
 if(nonOverlapping)for(let i=1;i<result.length;i++)if(Date.parse(result[i].starts)<Date.parse(result[i-1].ends))throw Error('Eclectic days must be in order and cannot overlap.');
 return result;
}
export function activeEclecticDay(competition,now=Date.now()) {
 return competition?.roundSchedule?.find(row=>windowStatus(row,now)==='live')||null;
}
export function fixtureScheduleKey(fixture) {return `${fixture.stage||'knockout'}:${fixture.round||1}`;}
export function fixtureWindow(record,fixture) {return record?.matchplay?.roundSchedule?.find(row=>row.id===fixtureScheduleKey(fixture))||null;}
export function scoringWindowError(competition,now=Date.now()) {
 if(competition?.format==='eclectic'&&competition.roundSchedule?.length&&!activeEclecticDay(competition,now))return 'No Eclectic day is open for scoring. Check the daily schedule.';
 if(competition?.starts&&+new Date(now)<Date.parse(competition.starts))return 'This round has not opened for scoring yet.';
 if(competition?.ends&&+new Date(now)>=Date.parse(competition.ends))return 'This round is closed for scoring.';
 if(['draft','cancelled','deleted','completed'].includes(competition?.status))return 'This round is not open for scoring.';
 return '';
}
export function standaloneResultCompetitions(state,societyId) {
 const deleted=new Set(state.deletedCompIds||[]);
 return (state.comps||[]).filter(c=>c.societyId===societyId&&!deleted.has(c.id)&&!['deleted','draft','cancelled'].includes(c.status)&&!c.leagueId&&!c.matchplaySeriesId&&!c.teamEventId&&!c.interClubSeriesId)
  .sort((a,b)=>(Date.parse(b.starts)||0)-(Date.parse(a.starts)||0));
}

// Generated labels follow edited dates; an organiser's custom label stays untouched.
export function renamedScheduleDay(row,index,starts,uk=false){
 if(!/^Day \d+ — \d{1,2} [A-Za-z]+$/.test(row.name||''))return row.name;
 const date=new Date(starts);
 if(!Number.isFinite(+date))return row.name;
 return `Day ${index+1} — ${date.toLocaleDateString('en-GB',{day:'numeric',month:'long',...(uk?{timeZone:'Europe/London'}:{})})}`;
}

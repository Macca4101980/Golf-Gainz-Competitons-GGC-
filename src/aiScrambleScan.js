import {scoreValue} from './aiCardScan.js';
import {isEnteredHoleScore} from './scoreInput.js';
import {groupSubmissionError} from './groupRound.js';
import {ghostForTeam,GHOST_DRIVE_ID} from './groupScoring.js';
export const scrambleScanFormats=new Set(['scramble','scramble-standard','pairs-scramble','florida']);
const total=(v,min=0)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=999?v:'';
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function readScrambleScan(data,indexes,players){
 if(!Array.isArray(data?.holes)||!Array.isArray(data?.columns)||data.columns.length>4)throw Error('Could not identify the scramble card. Retake the photo or enter manually.');
 const columns=data.columns.map((col,i)=>{
  const label=typeof col?.label==='string'?col.label.trim().slice(0,80):'';
  const matched=players.filter(p=>norm(label)&&[norm(p.name),norm(p.name?.split(' ')[0]),norm(p.name?.split(' ').map(s=>s[0]).join(''))].includes(norm(label)));
  return {label:label||'Column '+(i+1),drives:total(col?.drives),playerId:matched.length===1?matched[0].id:''};
 });
 const duplicates=columns.filter(c=>c.playerId&&columns.filter(o=>o.playerId===c.playerId).length>1).map(c=>c.playerId);
 for(const col of columns)if(duplicates.includes(col.playerId))col.playerId='';
 const rows=indexes.map(index=>{
  const matches=data.holes.filter(h=>h?.n===index+1),h=matches.length===1?matches[0]:{},dc=h.driveColumns;
  const driveColumn=Array.isArray(dc)&&dc.length===1&&Number.isInteger(dc[0])&&dc[0]>=0&&dc[0]<columns.length?dc[0]:null;
  return {index,gross:h.gross===0?'':scoreValue(h.gross),driveColumn,driveId:null};
 });
 return {columns,rows,printed:{gross:total(data.gross),net:total(data.net,-99)}};
}
export function resolvedDrive(row,columns){return row.driveId??(row.driveColumn===null?'':columns[row.driveColumn]?.playerId||'');}
export function checkedScramble(scan,group,c,state,indexes,holesLength){
 if(!group||group.submitted||!scrambleScanFormats.has(c.format))throw Error('This scramble scorecard is no longer open.');
 const ids=[...(group.playerIds||[]),...(ghostForTeam(c,group)?[GHOST_DRIVE_ID]:[])],mapped=scan.columns.map(col=>col.playerId).filter(Boolean);
 if(new Set(mapped).size!==mapped.length||mapped.some(id=>!ids.includes(id)))throw Error('Assign each golfer to only one column.');
 if(scan.rows.length!==indexes.length||scan.rows.some((r,j)=>r.index!==indexes[j]))throw Error('The competition holes have changed. Scan again.');
 const teamGross=Array.from({length:holesLength},(_,i)=>group.teamGross?.[i]??''),selectedDrivePlayerIds=Array.from({length:holesLength},(_,i)=>group.selectedDrivePlayerIds?.[i]??'');
 for(const row of scan.rows){
  const gross=scoreValue(row.gross),drive=resolvedDrive(row,scan.columns);
  if(gross===''||!ids.includes(drive))throw Error('Check every hole’s gross score and selected drive.');
  const i=row.index;
  if(isEnteredHoleScore(teamGross[i])&&scoreValue(teamGross[i])!==gross)throw Error('Hole '+(i+1)+' already has a different score. Resolve it manually before scanning.');
  if(selectedDrivePlayerIds[i]&&selectedDrivePlayerIds[i]!==drive)throw Error('Hole '+(i+1)+' already has a different selected drive. Resolve it manually before scanning.');
  teamGross[i]=gross;selectedDrivePlayerIds[i]=drive;
 }
 const next={...group,teamGross,selectedDrivePlayerIds};
 const error=groupSubmissionError(next,c,state);if(error)throw Error(error);
 return next;
}

import {FORMAT_RULES} from '../../src/scoring.js';
import {supportsPersonalStats} from '../../src/statsEligibility.js';
const $=id=>document.getElementById(id),frame=$('phone');
const formats=['winter-league',...Object.keys(FORMAT_RULES)];
for(const value of formats){const option=document.createElement('option');option.value=value;option.textContent=value.replaceAll('-',' ');$('format').append(option);}
function players(format){return ['foursomes','greensomes','gruesomes','pinehurst','pairs-scramble','matchplay','nassau'].includes(format)?2:format==='sixes'?3:4;}
function show({format=$('format').value,stats=$('stats').value,width,height,setup=$('setup').value}={}){
 const device=$('device').value.split(',').map(Number);frame.width=width||device[0];frame.height=height||device[1];
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Preview did not load')),20000);frame.onload=()=>setTimeout(()=>{clearTimeout(timer);resolve();},200);frame.src=`frame.html?${new URLSearchParams({format,stats,setup,players:players(format),connection:$('connection').value,run:String(Date.now())})}`;});
}
$('open').onclick=()=>show();for(const id of ['device','format','stats','setup','connection'])$(id).onchange=()=>show();
async function inspect(format,stats,width){
 const d=frame.contentDocument;if(!d.querySelector('#qa-ready'))return {format,stats,width,pass:false,reason:'Component did not render'};
 const body=d.querySelector('.app'),panel=d.querySelector('.myHoleStats');
 if(stats==='on'&&panel){panel.open=true;await new Promise(r=>setTimeout(r,80));}
 const overflow=d.documentElement.scrollWidth>width+1;
 const bad=[...d.querySelectorAll('.myHoleStatsBody button,.trackMyStats,.statsFields textarea')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left<-1||r.right>width+1);});
 const supported=supportsPersonalStats({format:format==='winter-league'?'4bbb-stableford':format});
 const expected=supported&&stats==='on'&&$('connection').value!=='unlinked';const correctStats=expected?!!panel:!panel;
 const correctToggle=supported||!d.querySelector('.trackMyStats');
 return {format,stats,width,pass:!!body&&!overflow&&!bad.length&&correctStats&&correctToggle,reason:!body?'No scorecard':overflow?'Page wider than screen':bad.length?'Stats control clipped':!correctStats||!correctToggle?'Stats visibility mismatch':'Fits screen'};
}
$('run').onclick=async()=>{
 $('run').disabled=true;const rows=[];$('report').replaceChildren();
 try{for(const width of [375,390,428])for(const format of formats)for(const stats of ['off','on']){
  $('status').textContent=`Checking ${format} · ${width}px · stats ${stats} (${rows.length+1}/${formats.length*6})`;
  await show({format,stats,width,height:width===375?667:width===390?844:926,setup:'false'});rows.push(await inspect(format,stats,width));
 }
 const failures=rows.filter(r=>!r.pass);$('status').textContent=`${rows.length} checks complete · ${failures.length} failed`;
 const table=document.createElement('table');table.innerHTML='<thead><tr><th>Format</th><th>Width</th><th>Stats</th><th>Result</th></tr></thead><tbody></tbody>';
 for(const r of rows){const tr=document.createElement('tr');tr.className=r.pass?'pass':'fail';for(const text of [r.format,r.width,r.stats,r.reason]){const td=document.createElement('td');td.textContent=text;tr.append(td);}table.querySelector('tbody').append(tr);}$('report').append(table);
 }catch(error){$('status').textContent=error.message;}finally{$('run').disabled=false;}
};
show();

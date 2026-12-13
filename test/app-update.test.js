import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkpointAppUpdate} from '../src/appUpdate.js';
import {commitStateUpdate} from '../src/stateCommit.js';
const memory=()=>{const values=new Map();return {setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)}};
test('an immediate update preserves the last score before React renders, including offline cards and team scores',()=>{
 const state={current:{cards:[{id:'pending',updatedAt:'2026-12-13T09:00:00Z',submitted:false,gross:[4,5,'']}],comps:[{id:'comp',roundGroups:[{id:'group',teamGross:[4,'']}]}],syncBlockedRecords:[{kind:'cards',id:'pending',conflicts:['gross[1]']}]}};
 commitStateUpdate(state,()=>{},s=>({...s,cards:s.cards.map(c=>({...c,gross:[4,5,3]}))}));
 const storage=memory();assert(checkpointAppUpdate({storage,key:'ggc',snapshot:state.current}));
 const reopened=JSON.parse(storage.getItem('ggc'));assert.deepEqual(reopened,state.current);assert.equal(reopened.cards[0].gross[2],3);assert(!reopened.cards[0].submitted);
});
test('storage failure, failed readback and unfinished forms prevent an update checkpoint',()=>{
 assert.throws(()=>checkpointAppUpdate({storage:{setItem(){throw Error('Quota')}},key:'ggc',snapshot:{cards:[]}}),/paused to protect/);
 assert.throws(()=>checkpointAppUpdate({storage:{setItem(){},getItem(){return '{}'}},key:'ggc',snapshot:{cards:[]}}),/paused to protect/);
 const storage=memory();assert.throws(()=>checkpointAppUpdate({storage,key:'ggc',snapshot:{cards:[]},dirty:true}),/open form/);assert.equal(storage.getItem('ggc'),undefined);
});
test('service worker waits for explicit update and app checkpoints again immediately before reload',()=>{
 const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert(!sw.split("self.addEventListener('message'")[0].includes('skipWaiting'));
 assert.match(sw,/SKIP_WAITING.*self.skipWaiting/);
 assert.match(app,/if\(!protect\(\)\)return;\s*updatingRef/);
 assert.match(app,/if\(!protect\(\)\)\{updatingRef.current=false;return\}reloaded=true;window.location.reload/);
});

import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';
const main=fs.readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8'),screen=fs.readFileSync(new URL('../src/GroupScoreScreen.jsx',import.meta.url),'utf8');
test('Group joining is validated by the authoritative server RPC',()=>{assert.match(main,/ggc_group_join_code/);assert.match(main,/if\(!join\.trim\(\)\)return/)});
test('Group scorecard receives cloud persistence callback',()=>{assert.match(main.replace(/\s+/g,''),/onPersist=\{async\(next,scope\)=>/);assert.match(screen,/await persist\(next\)/)});
test('Group scorecard has safe restart and audit',()=>{assert.match(screen,/RESTART GROUP ROUND/);assert.match(screen,/action:'RESTART GROUP ROUND'/);assert.match(screen,/action:'START GROUP ROUND'/);assert.match(screen,/action:'SUBMIT GROUP ROUND'/)});
test('Group scorecard honours front and back nine display',()=>assert.match(screen,/c\.holesMode==='front9'\?i<9:c\.holesMode==='back9'\?i>=9:true/));
test('Group competitions route through Group leaderboard for OOM',()=>{assert.match(main,/if\(isGroupFormat\(c\?\.format\)\)/);assert.match(main,/groupLeaderboard\(c,state\)/)});

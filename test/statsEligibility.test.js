import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FORMAT_RULES} from '../src/scoring.js';
import {supportsPersonalStats} from '../src/statsEligibility.js';

const excluded=[
 'scramble','scramble-standard','pairs-scramble','florida','shamble',
 'foursomes','greensomes','gruesomes','pinehurst',
 'matchplay','4bbb-match','fourball-match','foursomes-match','nassau',
];
test('every current format is reviewed for personal stats',()=>{
 const menu=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8')
  .split('const formats=[')[1].split('];')[0];
 const formats=[...menu.matchAll(/\['([^']+)'/g)].map(match=>match[1]);
 assert.equal(formats.length,42);
 assert.deepEqual(new Set(formats),new Set(Object.keys(FORMAT_RULES)));
 for(const format of formats){
  assert.equal(supportsPersonalStats({format}),!excluded.includes(format),format);
 }
});
test('shared shots and conceded matchplay formats never permit personal stats',()=>{
 for(const format of excluded){
  assert.equal(supportsPersonalStats({format,tracking:true}),false,format);
 }
});
test('Winter League better ball and own-ball team scoring retain personal stats',()=>{
 for(const format of ['4bbb','4bbb-stableford','4bbb-stroke','aggregate-pairs',
  'multiplier-stableford','best1','best2','best3','yellow-ball','eclectic','par-bogey']){
  assert.equal(supportsPersonalStats({format}),true,format);
 }
});
test('missing and future formats require review before stats become available',()=>{
 for(const competition of [undefined,null,{}, {format:'new-format'}, {format:'ryder-cup'}]){
  assert.equal(supportsPersonalStats(competition),false);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {courseFromScan,rowsFromScan,checkedScores,scanFormats} from '../src/aiCardScan.js';
import {courseEntryErrors} from '../src/courseEntry.js';
import {scoreCard} from '../src/scoring.js';
let id=0;const uid=()=>String(++id);
const holes=(n)=>Array.from({length:n},(_,i)=>({n:i+1,par:4,si:i+1,yards:350}));
test('whole course card keeps 9/18 holes and all tees, requires review',()=>{
 for(const count of [9,18]){
  const course=courseFromScan({name:'Test club',holeCount:count,distanceUnit:'metres',tees:[{name:'White',rating:count===9?36:72,slope:113,holes:holes(count)},{name:'Yellow',rating:count===9?35:70,slope:115,holes:holes(count)}]},uid);
  assert.equal(course.tees.length,2);assert.equal(course.tees[0].holes.length,count);assert.equal(course.distanceUnit,'metres');
  assert(courseEntryErrors(course).includes('Review scanned values against the original scorecard'));
  course.ocrReviewRequired=false;assert.deepEqual(courseEntryErrors(course),[]);
 }
});
test('invalid or absent course values stay blank; duplicates are not guessed',()=>{
 const course=courseFromScan({name:'Test',holeCount:9,tees:[{name:'White',slope:999,holes:[{n:1,par:4,si:1},{n:1,par:5,si:2},{n:2,par:99,si:10,yards:300}]}]},uid);
 assert.equal(course.tees[0].slope,'');assert.equal(course.tees[0].holes[0].par,'');assert.equal(course.tees[0].holes[1].si,'');assert.equal(course.distanceUnit,'');
 assert(courseEntryErrors(course).includes('Select the printed distance units'));
});
test('handwritten score imports map explicit hole numbers and require a unique golfer assignment',()=>{
 const indexes=[9,10,11,12,13,14,15,16,17],ids=['one','two'];
 const result=rowsFromScan({columns:[{label:'A',holes:indexes.map(i=>({n:i+1,gross:4}))},{label:'B',holes:indexes.map(i=>({n:i+1,gross:i===9?'NR':5}))}]},indexes);
 assert.throws(()=>checkedScores(result,ids,indexes,18),/Assign/);
 result[0].playerId='one';result[1].playerId='two';
 const gross=checkedScores(result,ids,indexes,18);
 assert.equal(gross.one.slice(0,9).every(v=>v===''),true);assert.equal(gross.one[9],4);assert.equal(gross.two[9],0);
 result[1].scores[1]='';assert.throws(()=>checkedScores(result,ids,indexes,18),/every hole/);
});
test('ambiguous holes and invalid values remain blank',()=>{
 let result=rowsFromScan({columns:[{holes:[{n:1,gross:4},{n:1,gross:5},{n:2,gross:null},{n:3,gross:-1},{n:4,gross:'4'}]}]},[0,1,2,3]);
 assert.deepEqual(result[0].scores,['','','','']);
});
test('individual scoring accepts the scanned gross card and uses GGC normal handicap rules',()=>{
 const h=holes(18),c={format:'stableford',course:'course',tee:'tee',handicapAllowance:100},state={players:[{id:'one',hi:18}],courses:[{id:'course',tees:[{name:'tee',id:'tee',holes:h,rating:72,slope:113}]}]};
 const gross=checkedScores([{playerId:'one',scores:Array(18).fill(5)}],['one'],Array.from({length:18},(_,i)=>i),18).one;
 const result=scoreCard({playerId:'one',gross,playingHandicap:18,courseHandicap:18},c,state);
 assert.equal(result.gross,90);assert.equal(result.net,72);assert.equal(result.points,36);
 assert(!scanFormats.has('scramble'));assert(!scanFormats.has('matchplay'));
});
test('API refuses unconfigured AI, and denies nonmembers before sending an image',async()=>{
 const {default:handler}=await import('../api/scan-scorecard.js');
 const names=['GGC_SCAN_ENABLED','GGC_SCAN_MODEL','AI_GATEWAY_API_KEY','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'];
 const old=Object.fromEntries(names.map(n=>[n,process.env[n]])),fetchOld=globalThis.fetch;
 const response=()=>({code:0,body:null,setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}});
 try{
  process.env.GGC_SCAN_ENABLED='false';let out=response();await handler({method:'POST',headers:{}},out);assert.equal(out.code,503);
  Object.assign(process.env,{GGC_SCAN_ENABLED:'true',GGC_SCAN_MODEL:'example/model',AI_GATEWAY_API_KEY:'test',VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_ANON_KEY:'test'});
  let aiCalls=0;
  globalThis.fetch=async input=>{
   if(input.includes('/auth/v1/user'))return {ok:true,json:async()=>({id:'member'})};
   if(input.includes('kind=eq.comps'))return {ok:true,json:async()=>[{data:{societyId:'group'}}]};
   if(input.includes('kind=eq.societies'))return {ok:true,json:async()=>[{data:{ownerId:'admin',admins:[]}}]};
   if(input.includes('kind=eq.players'))return {ok:true,json:async()=>[]};
   aiCalls++;throw Error('AI must not be called');
  };
  out=response();await handler({method:'POST',headers:{authorization:'Bearer test'},body:{mode:'scores',image:'data:image/jpeg;base64,AAAA',competitionId:'comp'}},out);
  assert.equal(out.code,403);assert.equal(aiCalls,0);
 }finally{globalThis.fetch=fetchOld;for(const n of names)if(old[n]===undefined)delete process.env[n];else process.env[n]=old[n];}
});
test('a current group member can scan, including a linked golfer identity',async()=>{
 const {default:handler}=await import('../api/scan-scorecard.js');
 const names=['GGC_SCAN_ENABLED','GGC_SCAN_MODEL','AI_GATEWAY_API_KEY','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'];
 const old=Object.fromEntries(names.map(n=>[n,process.env[n]])),fetchOld=globalThis.fetch;
 const response=()=>({code:0,body:null,setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}});
 try{
  Object.assign(process.env,{GGC_SCAN_ENABLED:'true',GGC_SCAN_MODEL:'example/model',AI_GATEWAY_API_KEY:'test',VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_ANON_KEY:'test'});
  for(const linked of [false,true]){
   let aiCalls=0;
   globalThis.fetch=async input=>{
    if(input.includes('/auth/v1/user'))return {ok:true,json:async()=>({id:'member'})};
    if(input.includes('kind=eq.comps'))return {ok:true,json:async()=>[{data:{societyId:'group'}}]};
    if(input.includes('kind=eq.societies'))return {ok:true,json:async()=>[{data:{ownerId:'admin',admins:[],members:[linked?'golfer-id':'member']}}]};
    if(input.includes('kind=eq.players'))return {ok:true,json:async()=>[{record_id:'golfer-id',data:{id:'golfer-id',authUserId:'member'}}]};
    aiCalls++;return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'{"columns":[{"label":"A","holes":[{"n":1,"gross":4}]}]}'}}]})};
   };
   const out=response();await handler({method:'POST',headers:{authorization:'Bearer test'},body:{mode:'scores',image:'data:image/jpeg;base64,AAAA',competitionId:'comp'}},out);
   assert.equal(out.code,200);assert.equal(aiCalls,1);assert.equal(out.body.data.columns[0].holes[0].gross,4);
  }
 }finally{globalThis.fetch=fetchOld;for(const n of names)if(old[n]===undefined)delete process.env[n];else process.env[n]=old[n];}
});
test('deployed scans use the request-scoped OIDC token and prefer a dedicated key',async()=>{
 const {default:handler}=await import('../api/scan-scorecard.js');
 const names=['GGC_SCAN_ENABLED','GGC_SCAN_MODEL','AI_GATEWAY_API_KEY','VERCEL_OIDC_TOKEN','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'];
 const old=Object.fromEntries(names.map(n=>[n,process.env[n]])),fetchOld=globalThis.fetch;
 const response=()=>({code:0,body:null,setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}});
 try{
  Object.assign(process.env,{GGC_SCAN_ENABLED:'true',GGC_SCAN_MODEL:'example/model',VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_ANON_KEY:'test'});
  delete process.env.AI_GATEWAY_API_KEY;delete process.env.VERCEL_OIDC_TOKEN;
  let tokens=[];
  globalThis.fetch=async (input,init)=>{
   if(input.includes('/auth/v1/user'))return {ok:true,json:async()=>({id:'member'})};
   tokens.push(init.headers.Authorization);
   return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'{"name":"Test course"}'}}]})};
  };
  const req={method:'POST',headers:{authorization:'Bearer signed-in'},body:{mode:'course',image:'data:image/jpeg;base64,AAAA'}};
  let out=response();await handler(req,out);assert.equal(out.code,503);assert.equal(tokens.length,0);
  for(const token of ['oidc-1','oidc-2']){
   out=response();await handler({...req,headers:{...req.headers,'x-vercel-oidc-token':token}},out);assert.equal(out.code,200);
  }
  process.env.AI_GATEWAY_API_KEY='dedicated';
  out=response();await handler({...req,headers:{...req.headers,'x-vercel-oidc-token':'oidc-3'}},out);assert.equal(out.code,200);
  assert.deepEqual(tokens,['Bearer oidc-1','Bearer oidc-2','Bearer dedicated']);
 }finally{globalThis.fetch=fetchOld;for(const n of names)if(old[n]===undefined)delete process.env[n];else process.env[n]=old[n];}
});

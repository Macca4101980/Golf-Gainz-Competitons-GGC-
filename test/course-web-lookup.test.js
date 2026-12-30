import test from 'node:test';
import assert from 'node:assert/strict';
import {courseFromWeb,validCourseQuery,apiCourseDraft,parseCourseWebJson} from '../src/courseWebLookup.js';
import {courseEntryErrors} from '../src/courseEntry.js';
import handler from '../api/find-course.js';
let next=0;const id=()=>String(++next);
const data={name:'Fixture Club',holeCount:9,distanceUnit:'yards',sources:['https://example.org/official-card'],tees:[{name:'Yellow',rating:35.1,slope:113,holes:Array.from({length:9},(_,i)=>({n:i+1,par:4,si:i+1,yards:300}))}]};
test('search draft requires review and keeps source; no missing values guessed',()=>{
 const draft=courseFromWeb({...data,tees:[{...data.tees[0],holes:[data.tees[0].holes[0]]}]},id);
 assert.equal(draft.entryStatus,'draft');assert.equal(draft.holeCount,9);assert.equal(draft.tees[0].holes[1].par,'');assert.equal(draft.tees[0].holes[1].si,'');assert.ok(courseEntryErrors(draft).length>1);assert.deepEqual(draft.sourceUrls,data.sources);
});
test('missing or unsafe sources and no actual hole data rejected',()=>{
 assert.throws(()=>courseFromWeb({...data,sources:['javascript:alert(1)']},id));
 assert.throws(()=>courseFromWeb({...data,tees:[{name:'yellow',holes:[]}]},id));
});
test('complete source draft cannot become selectable until checked',()=>{
 const draft=courseFromWeb(data,id);assert.ok(courseEntryErrors(draft).length);assert.deepEqual(courseEntryErrors({...draft,ocrReviewRequired:false}),[]);
});
test('API 9 and 18 hole imports go through a review, without guessing',()=>{
 const make=n=>apiCourseDraft({name:'Club'},{id:'123',name:'Course'},{name:'Yellow',rating:35,slope:113,holes:Array.from({length:n},(_,i)=>({number:i+1,par:i===0?null:4,si:i+1}))},id);
 for(const n of [9,18]){const d=make(n);assert.equal(d.holeCount,n);assert.equal(d.tees[0].holes[0].par,'');assert.equal(d.ocrReviewRequired,true);}
});
test('query boundaries',()=>{assert.equal(validCourseQuery('A'),false);assert.equal(validCourseQuery('a'.repeat(161)),false);assert.equal(validCourseQuery('Golf\nClub'),false);assert.equal(validCourseQuery('Golf Club'),true)});
test('endpoint fails closed without explicit capped key; no gateway fetch',async()=>{
 const original=process.env.AI_GATEWAY_API_KEY,fetcher=globalThis.fetch;
 delete process.env.AI_GATEWAY_API_KEY;globalThis.fetch=()=>{throw Error('unexpected fetch')};
 const res={setHeader(){},status(n){this.code=n;return this},json(v){this.body=v;return this}};
 try{await handler({method:'POST',headers:{authorization:'Bearer fixture','x-vercel-oidc-token':'not-a-capped-key'},body:{query:'Fixture Golf Club'}},res);assert.equal(res.code,503)}finally{if(original!==undefined)process.env.AI_GATEWAY_API_KEY=original;globalThis.fetch=fetcher}
});
test('authenticated lookup requires real tool call and returns review-only draft',async()=>{
 const env={GGC_SCAN_ENABLED:'true',AI_GATEWAY_API_KEY:'fixture',GGC_SCAN_MODEL:'fixture/model',VITE_SUPABASE_URL:'https://fixture.example',VITE_SUPABASE_PUBLISHABLE_KEY:'fixture'};const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);const fetcher=globalThis.fetch;
 const res={setHeader(){},status(n){this.code=n;return this},json(v){this.body=v;return this}};
 let searched=false,confirmed=false;
 globalThis.fetch=async(url,options)=>{if(url.includes('/auth/v1/user'))return new Response(JSON.stringify({id:'user'}));searched=true;const body=JSON.parse(options.body);assert.equal(body.tool_choice,'required');assert.equal(body.tools[0].type,'vercel:deepseek_search');assert.equal(body.tools[0].config.need_content,true);return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(data),provider_metadata:{gateway:{gatewayToolCalls:confirmed?{deepseek_search:1}:{}}}}}]}))};
 try{await handler({method:'POST',headers:{authorization:'Bearer fixture'},body:{query:'Fixture Golf Club'}},res);assert.equal(res.code,422);assert.equal(searched,true);confirmed=true;await handler({method:'POST',headers:{authorization:'Bearer fixture'},body:{query:'Fixture Golf Club'}},res);assert.equal(res.code,200);assert.equal(res.body.course.ocrReviewRequired,true);}finally{globalThis.fetch=fetcher;for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});

test('response parsing handles a code fence or provider preamble without accepting ambiguous objects',()=>{
 const json=JSON.stringify(data);
 assert.deepEqual(parseCourseWebJson('Here is the card:\n'+json+'\nSources above.'),data);
 assert.deepEqual(parseCourseWebJson('\x60\x60\x60json\n'+json+'\n\x60\x60\x60'),data);
 assert.throws(()=>parseCourseWebJson(json+' '+json));
 assert.throws(()=>parseCourseWebJson(json.slice(0,-1)));
});

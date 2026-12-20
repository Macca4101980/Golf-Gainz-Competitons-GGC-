import test from 'node:test';
import assert from 'node:assert/strict';
import {golfGainConnectionStatus,readGolfGainConnection} from '../src/golfGainConnection.js';
test('unlinked and unknown status cannot enable stats',()=>{
 for(const input of [null,{}, {linked:'true',testing:'true'},{linked:false,testing:false}])assert.equal(golfGainConnectionStatus(input).canTrack,false);
});
test('only a real link or explicit server test mode enables tracking',()=>{
 assert.equal(golfGainConnectionStatus({linked:true,testing:false}).canTrack,true);
 assert.equal(golfGainConnectionStatus({linked:false,testing:true}).canTrack,true);
 assert.equal(golfGainConnectionStatus({linked:false,linkedAt:'old-link'}).linkedAt,null);
});
test('connection status uses the signed-in RPC and fails on backend errors',async()=>{
 let rpc;const client={rpc:async name=>{rpc=name;return {data:{linked:true,testing:false}};}};
 assert.equal((await readGolfGainConnection(client)).linked,true);assert.equal(rpc,'ggc_my_golf_gain_link_status');
 await assert.rejects(readGolfGainConnection({rpc:async()=>({error:Error('unavailable')})}));
});

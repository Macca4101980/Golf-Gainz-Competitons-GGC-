export function golfGainConnectionStatus(value){
 const linked=value?.linked===true,testing=value?.testing===true;
 return {linked,testing,canTrack:linked||testing,linkingAvailable:value?.linkingAvailable===true,linkedAt:linked&&typeof value.linkedAt==='string'?value.linkedAt:null};
}
export async function readGolfGainConnection(client){
 if(!client)throw Error('Golf Gain connection unavailable');
 const {data,error}=await client.rpc('ggc_my_golf_gain_link_status');
 if(error)throw error;
 return golfGainConnectionStatus(data);
}

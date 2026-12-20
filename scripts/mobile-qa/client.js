const params=new URLSearchParams(location.search);
const rows={0:{tracking:params.get('stats')==='on'}};
let linked=params.get('connection')==='linked';
const testing=!params.has('connection')||params.get('connection')==='test';
export const statsQAClient={
 from(){return {select(){const query={eq(){return query;},then(resolve){return Promise.resolve({data:Object.entries(rows).map(([hole_number,data])=>({hole_number:Number(hole_number),data}))}).then(resolve);}};return query;}};},
 async rpc(name,args){if(name==='ggc_my_golf_gain_link_status')return {data:{linked,testing,linkingAvailable:false}};if(name==='ggc_unlink_golf_gain'){linked=false;return {data:{linked,testing,linkingAvailable:false}};}if(name==='ggc_save_my_hole_stats'){if(!linked&&!testing)return {error:Error('Link Golf Gain to save stats')};rows[args.p_hole]={...rows[args.p_hole],...args.p_patch};return {data:rows[args.p_hole]};}return {data:{ok:true}};}
};

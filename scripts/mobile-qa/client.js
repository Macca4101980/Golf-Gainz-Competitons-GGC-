const params=new URLSearchParams(location.search);
const rows={0:{tracking:params.get('stats')==='on'}};
export const statsQAClient={
 from(){return {select(){const query={eq(){return query;},then(resolve){return Promise.resolve({data:Object.entries(rows).map(([hole_number,data])=>({hole_number:Number(hole_number),data}))}).then(resolve);}};return query;}};},
 async rpc(name,args){if(name==='ggc_save_my_hole_stats'){rows[args.p_hole]={...rows[args.p_hole],...args.p_patch};return {data:rows[args.p_hole]};}return {data:{ok:true}};}
};

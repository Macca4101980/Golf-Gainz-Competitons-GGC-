export function publicVisibility(c,now=Date.now()){
 const e=c?.resultsEmbargo,release=Date.parse(e?.releaseAt);
 if(e?.enabled&&e.releaseMode==='manual'&&!Number.isFinite(release)){const at=Date.parse(e.provisionalAt);return {provisional:true,visibleThrough:Number.isFinite(at)&&now<at?0:Math.max(1,Math.min(17,Number(e.visibleThroughHole)||15))};}
 if(e?.enabled&&(!Number.isFinite(release)||(e.provisionalAt&&!Number.isFinite(Date.parse(e.provisionalAt)))))return {provisional:true,visibleThrough:0};
 const provisional=!!(e?.enabled&&Number.isFinite(release)&&now<release),at=Date.parse(e?.provisionalAt);
 return {provisional,visibleThrough:provisional?(Number.isFinite(at)&&now<at?0:Math.max(1,Math.min(17,Number(e.visibleThroughHole)||15))):18};
}

export const eclecticPots=[['front9','Front 9',0,9],['back9','Back 9',9,18],['overall','Overall',0,18]];
export function eclecticMoneySettings(c){
 return c?.eclecticMoney||{allowMultiple:true,ties:'share',pots:Object.fromEntries(eclecticPots.map(([key])=>[key,{pence:100,places:[100,0,0]}]))};
}
export function eclecticEntryPence(value){
 if(!/^\d+(?:\.\d{1,2})?$/.test(String(value)))throw Error('Enter the daily fee in pounds with at most two decimal places.');
 return Math.round(Number(value)*100);
}
export function validateEclecticMoney(fee,settings){
 if(!Number.isInteger(fee)||fee<1||fee>100000)throw Error('Set a daily fee between £0.01 and £1,000.');
 if(typeof settings?.allowMultiple!=='boolean'||!['share','countback'].includes(settings?.ties))throw Error('Choose the prize overlap and tie rules.');
 let total=0;
 for(const [key,label] of eclecticPots){
  const pot=settings.pots?.[key];
  if(!Number.isInteger(pot?.pence)||pot.pence<0||pot.pence>100000)throw Error(`${label}: enter an amount in pounds and pennies, or £0 to disable.`);
  if(!Array.isArray(pot.places)||pot.places.length!==3||pot.places.some(n=>!Number.isInteger(n)||n<0||n>100)||pot.places.reduce((n,v)=>n+v,0)!==100||pot.places[0]===0||(pot.places[2]>0&&pot.places[1]===0))throw Error(`${label}: prize percentages must total 100%, with first place paid before second and third.`);
  total+=pot.pence;
 }
 if(total!==fee)throw Error('The Front 9, Back 9 and Overall amounts must add up to the daily fee.');
 return settings;
}
// Largest remainders conserve the pot exactly, including one-penny funds.
export function splitPennies(total,weights){
 const sum=weights.reduce((n,w)=>n+w,0);
 if(!sum)return weights.map(()=>0);
 const base=weights.map(w=>Math.floor(total*w/sum));
 const order=weights.map((w,i)=>({i,remainder:total*w%sum})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
 const left=total-base.reduce((n,v)=>n+v,0);
 for(let i=0;i<left;i++)base[order[i].i]++;
 return base;
}

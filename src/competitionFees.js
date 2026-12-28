// Ordinary competitions store the total entry in pounds; daily Eclectic keeps
// its existing server-validated prize allocation in pennies. Running costs
// are a separate non-prize charge, never part of the 2s pot.
export const moneyPence=value=>Number.isFinite(Number(value))?Math.max(0,Math.round(Number(value)*100)):0;
export function runningCostPence(c){
 const value=c?.runningCostPence;
 if(!Number.isSafeInteger(value)||value<0)return 0;
 return c?.dailyEntryPence>0?value:Math.min(value,moneyPence(c?.fee));
}
export function competitionEntryPence(c){return c?.dailyEntryPence>0?c.dailyEntryPence+runningCostPence(c):moneyPence(c?.fee);}
export function competitionPrizeEntryPence(c){return Math.max(0,competitionEntryPence(c)-runningCostPence(c));}
export function validateRunningCosts(fee,cost){
 const valid=v=>v===''||/^\d+(?:\.\d{1,2})?$/.test(String(v));
 if(!valid(fee)||!valid(cost))throw Error('Enter non-negative fees and running costs in pounds and pennies.');
 const total=moneyPence(fee),deduction=moneyPence(cost);
 if(deduction>total)throw Error('Running costs cannot exceed the entry fee.');
 return {total,deduction,prize:total-deduction};
}

// Refunds are cash movements, not prize payouts. Their allocation is optional
// and applies only while a golfer remains on the competition entry list.
export const refundTransactions=receipt=>(Array.isArray(receipt?.refunds)?receipt.refunds:[]).filter(r=>r&&Number.isSafeInteger(r.amount)&&r.amount>0);
export const refundedPence=receipt=>refundTransactions(receipt).reduce((total,r)=>total+r.amount,0);
export function competitionPlayerCharges(c,playerId){
 if(c.status==='cancelled'||!(c.entries||[]).includes(playerId))return {prize:0,cost:0,twos:0,total:0};
 const parts={prize:competitionPrizeEntryPence(c),cost:runningCostPence(c),twos:c.twoClub?moneyPence(c.twoFee):0};
 for(const r of refundTransactions(c.competitionReceipts?.[playerId])){
  if(r.allocation==='cash')continue;
  let remaining=r.amount;
  for(const key of r.allocation==='cost'?['cost','prize','twos']:['prize','cost','twos']){
   const reduction=Math.min(parts[key],remaining);parts[key]-=reduction;remaining-=reduction;
  }
 }
 return {...parts,total:parts.prize+parts.cost+parts.twos};
}
export function competitionFeeFunds(c){
 const result={prize:0,cost:0,twos:0};
 for(const id of new Set(c.entries||[])){const r=competitionPlayerCharges(c,id);for(const k of Object.keys(result))result[k]+=r[k];}
 return result;
}

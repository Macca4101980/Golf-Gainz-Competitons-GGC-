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

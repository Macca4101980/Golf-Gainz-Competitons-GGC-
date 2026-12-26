// Local Swindle rules never change a golfer's Handicap Index or another league.
export const SWINDLE_DEFAULTS = Object.freeze({
 bestCount:8,minAppearances:8,minPlayers:6,maxMembers:36,maxGuests:2,guestDeduction:3,
 allowance:100,winnerCut:2,clearWinnerCut:3,clearMargin:3,nineCut:1,
 lowestIncrease:2,lowScore:27,lowIncrease:1,recoveryOverlap:'largest',
 tiePolicy:'countback',prizeOverlap:'pass-down',ninePriority:'front',
 entryPence:700,firstEntryPence:1500,runningCostPence:0,seasonPence:50,holeInOnePence:50,
 joiningPence:400,charityPence:400,blobPence:50,overallPercent:50,frontPercent:25,backPercent:25,nearestPinHole:11,
});
// New Roll-ups start without the bespoke fees or handicap adjustments of older Swindles.
export const ROLLUP_DEFAULTS=Object.freeze({...SWINDLE_DEFAULTS,bestCount:10,minAppearances:1,minPlayers:2,maxGuests:36,guestDeduction:0,winnerCut:0,clearWinnerCut:0,nineCut:0,frontCut:0,backCut:0,lowestIncrease:0,lowIncrease:0,entryPence:0,firstEntryPence:0,seasonPence:0,holeInOnePence:0,joiningPence:0,charityPence:0,blobPence:0,overallPercent:100,frontPercent:0,backPercent:0,cutBasis:'prize-winners',cutOverlap:'largest',prizePriority:'overall-first',lockStartingHandicaps:false,nearestPinEnabled:false});
export const isSwindle = league => league?.builderTemplateId==='swindle-rollup';
export const swindleRules = league => ({...SWINDLE_DEFAULTS,...league?.swindleRules,...league?.swindleMoneyDefaults});
export function validateSwindleRules(value){
 const r={...SWINDLE_DEFAULTS,...value};
 for(const [key,n] of Object.entries(r))if(typeof SWINDLE_DEFAULTS[key]==='number'&&(!Number.isSafeInteger(n)||n<0||n>1000000))throw Error('Roll-up amounts and settings must be non-negative whole numbers.');
 if(!r.bestCount||!r.minAppearances||r.minPlayers<2||r.maxMembers<r.minPlayers||r.allowance>100||r.nearestPinHole<1||r.nearestPinHole>18)throw Error('Check counting rounds, field limits, allowance and nearest-pin hole.');
 if(![0,100].includes(r.overallPercent+r.frontPercent+r.backPercent))throw Error('Enabled prize shares must total 100%, or 0% for no prizes.');
 if(r.seasonPence+r.holeInOnePence+r.runningCostPence>r.entryPence||r.firstEntryPence!==r.entryPence+r.joiningPence+r.charityPence)throw Error('First entry must equal regular entry plus joining and charity contributions; regular contributions cannot exceed the entry fee.');
 for(const key of ['frontCut','backCut'])if(r[key]!=null&&(!Number.isSafeInteger(r[key])||r[key]<0||r[key]>1000000))throw Error('Handicap cuts must be non-negative whole numbers.');
 if(r.prizePriority&&!['overall-first','largest-first'].includes(r.prizePriority))throw Error('Choose a valid prize order.');
 if(r.lockStartingHandicaps!=null&&typeof r.lockStartingHandicaps!=='boolean')throw Error('Choose a valid handicap snapshot setting.');
 if(r.nearestPinEnabled!=null&&typeof r.nearestPinEnabled!=='boolean')throw Error('Choose a valid nearest-pin setting.');
 if(r.cutBasis&&!['prize-winners','category-winners'].includes(r.cutBasis))throw Error('Choose a valid handicap cut basis.');
 if(r.cutOverlap&&!['largest','add'].includes(r.cutOverlap))throw Error('Choose how multiple handicap cuts combine.');
 if(!['countback','share'].includes(r.tiePolicy)||!['pass-down','unawarded','allow'].includes(r.prizeOverlap)||!['front','back'].includes(r.ninePriority)||!['largest','add'].includes(r.recoveryOverlap))throw Error('Choose supported tie, prize and recovery rules.');
 return r;
}
export function assertSwindleField(league,ids,guests=[]){
 const r=swindleRules(league),unique=new Set(ids),guestSet=new Set(guests);
 if(unique.size!==ids.length||guests.some(id=>!unique.has(id)))throw Error('Each golfer must appear once and guests must be attending.');
 if(ids.length<r.minPlayers||ids.length-guestSet.size>r.maxMembers||guestSet.size>r.maxGuests)throw Error(`Roll-up needs at least ${r.minPlayers} golfers, at most ${r.maxMembers} members and ${r.maxGuests} guests.`);
}

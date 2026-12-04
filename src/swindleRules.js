// Local Swindle rules never change a golfer's Handicap Index or another league.
export const SWINDLE_DEFAULTS = Object.freeze({
 bestCount:8,minAppearances:8,minPlayers:6,maxMembers:36,maxGuests:2,guestDeduction:3,
 allowance:100,winnerCut:2,clearWinnerCut:3,clearMargin:3,nineCut:1,
 lowestIncrease:2,lowScore:27,lowIncrease:1,recoveryOverlap:'largest',
 tiePolicy:'countback',prizeOverlap:'pass-down',ninePriority:'front',
 entryPence:700,firstEntryPence:1500,seasonPence:50,holeInOnePence:50,
 joiningPence:400,charityPence:400,blobPence:50,overallPercent:50,frontPercent:25,backPercent:25,nearestPinHole:11,
});
export const isSwindle = league => league?.builderTemplateId==='swindle-rollup';
export const swindleRules = league => ({...SWINDLE_DEFAULTS,...league?.swindleRules,...league?.swindleMoneyDefaults});
export function validateSwindleRules(value){
 const r={...SWINDLE_DEFAULTS,...value};
 for(const [key,n] of Object.entries(r))if(typeof SWINDLE_DEFAULTS[key]==='number'&&(!Number.isSafeInteger(n)||n<0||n>1000000))throw Error('Swindle amounts and settings must be non-negative whole numbers.');
 if(!r.bestCount||!r.minAppearances||r.minPlayers<2||r.maxMembers<r.minPlayers||r.allowance>100||r.nearestPinHole<1||r.nearestPinHole>18)throw Error('Check counting rounds, field limits, allowance and nearest-pin hole.');
 if(r.overallPercent+r.frontPercent+r.backPercent!==100)throw Error('Daily prize shares must total 100%.');
 if(r.seasonPence+r.holeInOnePence>r.entryPence||r.firstEntryPence!==r.entryPence+r.joiningPence+r.charityPence)throw Error('First entry must equal regular entry plus joining and charity contributions; regular contributions cannot exceed the entry fee.');
 if(!['countback','share'].includes(r.tiePolicy)||!['pass-down','unawarded'].includes(r.prizeOverlap)||!['front','back'].includes(r.ninePriority)||!['largest','add'].includes(r.recoveryOverlap))throw Error('Choose supported tie, prize and recovery rules.');
 return r;
}
export function assertSwindleField(league,ids,guests=[]){
 const r=swindleRules(league),unique=new Set(ids),guestSet=new Set(guests);
 if(unique.size!==ids.length||guests.some(id=>!unique.has(id)))throw Error('Each golfer must appear once and guests must be attending.');
 if(ids.length<r.minPlayers||ids.length-guestSet.size>r.maxMembers||guestSet.size>r.maxGuests)throw Error(`Swindle needs at least ${r.minPlayers} golfers, at most ${r.maxMembers} members and ${r.maxGuests} guests.`);
}

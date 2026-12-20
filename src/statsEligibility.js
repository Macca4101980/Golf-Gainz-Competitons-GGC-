// Only formats in which every golfer plays their own ball from tee to hole.
// Matchplay (including Nassau) stays excluded because strokes may be conceded.
// New formats must be reviewed before personal stats can be enabled.
const ownBallFormats=new Set([
 'stableford','stroke','gross-stroke','par-bogey','max-score',
 'modified-stableford','flag','eclectic','waltz','skins','quota','sixes',
 '4bbb','4bbb-stableford','4bbb-stroke','aggregate-stableford',
 'multiplier-stableford','aggregate-stroke','blind-pairs','aggregate-pairs',
 'best1','best2','best3','cha-cha-cha','irish-fourball','bowmaker',
 'alliance','yellow-ball',
]);

export function supportsPersonalStats(competition){
 return ownBallFormats.has(competition?.format);
}

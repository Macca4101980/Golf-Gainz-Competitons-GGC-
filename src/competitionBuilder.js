import {resolveRoundCourses} from './roundCourses.js';
export const BUILDER_AUDIENCES = Object.freeze([
  { id: "individual", label: "Individual golfers", detail: "One golfer, one score." },
  { id: "pairs", label: "Pairs", detail: "Teams of two golfers." },
  { id: "groups", label: "Teams of up to 4", detail: "Playing groups or small teams." },
  { id: "societies", label: "Large teams / club vs club", detail: "Society, club or county sides." },
]);

export const BUILDER_STYLES = Object.freeze([
  { id: "course", label: "Stroke Play / Stableford", detail: "Golfers or teams compete against the course, with results determined by strokes or points." },
  { id: "head-to-head", label: "Matchplay", detail: "Golfers or teams play directly against opponents." },
  { id: "unsure", label: "I’m not sure", detail: "See the available competition structures." },
]);

export const BUILDER_STRUCTURES = Object.freeze([
  { id: "swindle", label: "Swindle / Roll-up", detail: "Regular individual Stableford with local handicaps, front/back prizes and season standings." },
  { id: "day", label: "One-off competition", detail: "One competition with a leaderboard." },
  { id: "season", label: "Multiple Events", detail: "Combine results across multiple rounds or competitions to determine an overall winner." },
  { id: "knockout", label: "Straight knockout", detail: "Winners advance until two entrants meet in the final." },
  { id: "round-robin", label: "Round robin", detail: "Each entrant plays every other entrant." },
  { id: "group-stage", label: "Groups then knockout", detail: "Group matches decide who goes into the knockout." },
  { id: "team-event", label: "Two sides with multiple matches", detail: "Combine individual match results into one team result." },
]);

export const BUILDER_SCORING_FORMATS = Object.freeze([
  { id: "stableford", label: "Individual Stableford", audiences: ["individual"] },
  { id: "stroke", label: "Individual Nett Stroke Play", audiences: ["individual"] },
  { id: "gross-stroke", label: "Individual Gross Stroke Play", audiences: ["individual"] },
  { id: "4bbb-stableford", label: "4BBB Stableford", audiences: ["pairs"] },
  { id: "4bbb-stroke", label: "4BBB Stroke Play", audiences: ["pairs"] },
  { id: "aggregate-stableford", label: "Aggregate Stableford", audiences: ["pairs"] },
  { id: "aggregate-stroke", label: "Aggregate Stroke Play", audiences: ["pairs"] },
  { id: "multiplier-stableford", label: "Pairs Multiplier Stableford", audiences: ["pairs"] },
  { id: "foursomes", label: "Foursomes", audiences: ["pairs"] },
  { id: "greensomes", label: "Greensomes", audiences: ["pairs"] },
  { id: "gruesomes", label: "Gruesomes", audiences: ["pairs"] },
  { id: "pinehurst", label: "Pinehurst / Chapman", audiences: ["pairs"] },
  { id: "pairs-scramble", label: "Pairs Scramble", audiences: ["pairs"] },
  { id: "scramble", label: "Texas Scramble", audiences: ["groups"] },
  { id: "florida", label: "Florida Scramble", audiences: ["groups"] },
  { id: "shamble", label: "Shamble", audiences: ["groups"] },
  { id: "best1", label: "Best 1 from Group", audiences: ["groups"] },
  { id: "best2", label: "Best 2 from Group", audiences: ["groups"] },
  { id: "best3", label: "Best 3 from Group", audiences: ["groups"] },
  { id: "cha-cha-cha", label: "Cha Cha Cha", audiences: ["groups"] },
  { id: "irish-fourball", label: "Irish Fourball", audiences: ["groups"] },
  { id: "bowmaker", label: "Bowmaker", audiences: ["groups"] },
  { id: "alliance", label: "Alliance", audiences: ["groups"] },
  { id: "yellow-ball", label: "Yellow Ball", audiences: ["groups"] },
]);

export const builderScoringFormats = (audience, templateId) => {
  if(templateId === 'swindle-rollup')return [{id:'stableford',label:'Individual Stableford · full Swindle handicap'}];
  if(templateId === 'winter-league-farthingstone')return [{id:'stableford',label:'Individual Stableford · pairs Better Ball'}];
  return BUILDER_SCORING_FORMATS.filter(format=>format.audiences.includes(audience) && (!['club-championship','the-open'].includes(templateId)||['stroke','gross-stroke'].includes(format.id)));
};

const t = (template) => Object.freeze(template);

export const COMPETITION_TEMPLATES = Object.freeze([
  t({id:"swindle-rollup",name:"Swindle / Roll-up",family:"league",audiences:["individual"],durations:["series"],styles:["course"],defaultFormat:"stableford",defaultRounds:21,
    summary:"Regular Stableford with local handicaps, daily front/back/overall prizes and three best-eight season tables.",
    overview:"Draw playing groups, retain individual cards, award one prize and one cut per golfer, track attendance, blob fines and separate funds. Local handicap adjustments never change a golfer’s Handicap Index.",
    rules:["100% allowance; guests receive 3 fewer shots","Best 8 front, back and overall scores counted independently","Minimum 6 players; maximum 36 members plus 2 guests","Daily pot: overall 50%, front 25%, back 25%","One prize and one associated cut; front awarded before back","Countback; unresolved ties require organiser decision","Winner cut 2, or 3 when 3 points clear; nine winner cut 1","Lowest score gains 2 shots; scores of 27 or fewer gain 1; no stacking","First visit £15, then £7; 50p per blob","Attendance, nearest pin and audited money records"],entrantRule:{min:6}}),
  t({id:"inter-club-season",name:"Inter-Club Four-Ball Season",family:"interclub",audiences:["societies"],durations:["series"],styles:["head-to-head"],summary:"Several club squads play a complete home or home-and-away league.",overview:"Twelve golfers per club play six Four-Ball matches per fixture. Aggregate holes up decides each fixture and updates the league table.",defaultFormat:"4bbb-match",squadSize:12,rules:["2 to 16 club squads","Six pairs per fixture","Single or double round robin","3 points for a win, 1 for a draw","Aggregate holes-up and automatic standings"],entrantRule:{min:24,multiple:12}}),
  t({id:"inter-club-cup",name:"Inter-Club Four-Ball Knockout",family:"interclub",audiences:["societies"],durations:["series"],styles:["head-to-head"],summary:"Club squads play a knockout cup with automatic advancement.",overview:"Six Four-Ball matches decide each club tie on aggregate holes up. A tied knockout needs a played playoff before the next round opens.",defaultFormat:"4bbb-match",squadSize:12,rules:["2 to 16 club squads","Automatic byes and advancement","Six Four-Ball matches per tie","Playoff required for tied aggregate"],entrantRule:{min:24,multiple:12}}),
  t({
    id: "traditional-golf-day",
    name: "Traditional Golf Day",
    family: "competition",
    audiences: ["individual", "pairs", "groups"],
    durations: ["one-off"],
    styles: ["course"],
    summary: "A one-day competition with automatic handicaps, live scoring and results.",
    overview: "Choose an individual, pairs or group format. GGC applies the format allowance, locks the course card and produces the leaderboard.",
    defaultFormat: "stableford",
    rules: ["One competition", "Automatic Playing Handicap", "Live leaderboard", "Optional prizes and 2s"],
    entrantRule: { min: 1 },
  }),
  t({
    id: "traditional-matchplay",
    name: "Single Matchplay Match",
    family: "matchplay",
    audiences: ["individual", "pairs"],
    durations: ["one-off", "series"],
    styles: ["head-to-head"],
    summary: "Singles or pairs head-to-head matchplay.",
    overview: "GGC calculates shots off the lowest player, follows the match hole by hole and detects the result automatically.",
    defaultFormat: "matchplay",
    matchplayMode: "knockout",
    rules: ["Singles or pairs", "Automatic match allowances", "Sudden death available", "Concessions supported"],
    entrantRule: { min: 2 },
  }),
  t({
    id: "club-championship",
    name: "Traditional Club Championship",
    family: "league",
    audiences: ["individual"],
    durations: ["series"],
    styles: ["course", "mixed"],
    summary: "Multi-round gross or nett championship with optional knockout stages.",
    overview: "Run qualifying rounds, retain complete score history and optionally progress the leading golfers into matchplay.",
    defaultFormat: "gross-stroke",
    defaultRounds: 2,
    rules: ["Multi-round championship", "Gross or nett scoring", "Optional qualification", "Optional knockout"],
    entrantRule: { min: 2 },
  }),
  t({
    id: "golf-tour",
    name: "Golf Tour",
    family: "league",
    audiences: ["individual", "pairs", "groups"],
    durations: ["series"],
    styles: ["course", "mixed"],
    summary: "A schedule of competitions across one or more courses.",
    overview: "Create the rounds, points table and counting-round rules while each event keeps its own course snapshot.",
    defaultFormat: "stableford",
    defaultRounds: 4,
    rules: ["Multiple venues", "Order of Merit", "Best-X counting", "Automatic schedule"],
    entrantRule: { min: 2 },
  }),
  t({
    id: "winter-league-farthingstone",
    name: "Pairs Winter League",
    family: "league",
    audiences: ["pairs"],
    durations: ["series"],
    styles: ["course", "mixed"],
    summary: "GGC’s established pairs Winter League rules packaged as a reusable template.",
    overview: "Weekly Individual Stableford cards combine as Better Ball. A solo card still counts. Starting allowance is 90% and team cuts carry forward.",
    defaultFormat: "stableford",
    defaultRounds: 10,
    rules: ["Pairs Better Ball", "Best 8 of 10 by default", "90% starting allowance", "Team cuts split equally", "Optional top-four playoff"],
    entrantRule: { min: 2, multiple: 2 },
  }),
  t({
    id: "order-of-merit",
    name: "Traditional Order of Merit",
    family: "league",
    audiences: ["individual", "pairs", "groups"],
    durations: ["series"],
    styles: ["course"],
    summary: "A season table built from linked competitions.",
    overview: "Choose points or cumulative scoring, decide how many rounds count and let every linked competition update the standings.",
    defaultFormat: "stableford",
    defaultRounds: 8,
    rules: ["Automatic standings", "Best-X option", "Multiple formats", "Cancelled rounds excluded"],
    entrantRule: { min: 2 },
  }),
  t({
    id: "race-to-dubai",
    name: "Weighted Order of Merit",
    family: "league",
    audiences: ["individual"],
    durations: ["series"],
    styles: ["course"],
    summary: "Season-long points race with weighted events and a final.",
    overview: "Use Order of Merit points, optional enhanced points for selected events and a named season finale.",
    defaultFormat: "stableford",
    defaultRounds: 8,
    rules: ["Season points", "Weighted events", "Counting rounds", "Final standings"],
    entrantRule: { min: 2 },
  }),
  t({
    id: "fedex-cup",
    name: "Order of Merit with Playoffs",
    family: "league",
    audiences: ["individual"],
    durations: ["series"],
    styles: ["course", "mixed"],
    summary: "Points season followed by progressive playoff events.",
    overview: "Build a season table, qualify a reduced field and carry the competition through staged playoffs.",
    defaultFormat: "stroke",
    defaultRounds: 8,
    rules: ["Points season", "Qualification cut", "Playoff stages", "Automatic progression"],
    entrantRule: { min: 4 },
  }),
  t({
    id: "football-league",
    name: "Round-Robin Matchplay League",
    family: "matchplay",
    audiences: ["individual", "pairs", "societies"],
    durations: ["series"],
    styles: ["head-to-head"],
    summary: "Every entrant plays a round-robin fixture list with a league table.",
    overview: "GGC generates every fixture, records wins, draws and losses and calculates the table automatically.",
    defaultFormat: "matchplay",
    matchplayMode: "round-robin",
    rules: ["Automatic fixtures", "Single or double round robin", "Configurable W/D/L points", "Holes-difference tiebreak"],
    entrantRule: { min: 2 },
  }),
  t({
    id: "fa-cup",
    name: "Straight Knockout Matchplay",
    family: "matchplay",
    audiences: ["individual", "pairs", "societies"],
    durations: ["series", "one-off"],
    styles: ["head-to-head"],
    summary: "Straight knockout with automatic byes and progression.",
    overview: "Enter 2 to 64 golfers or pairs. GGC builds the bracket, allocates byes and advances winners.",
    defaultFormat: "matchplay",
    matchplayMode: "knockout",
    rules: ["Automatic bracket", "Odd fields receive byes", "Configurable round deadlines", "Automatic final"],
    entrantRule: { min: 2, knockout: true },
  }),
  t({
    id: "world-cup",
    name: "Group Stage + Knockout Matchplay",
    family: "matchplay",
    audiences: ["individual", "pairs", "societies"],
    durations: ["series"],
    styles: ["mixed", "head-to-head"],
    summary: "Play round-robin matches in groups, then send the qualifiers into a knockout (WGC Match Play).",
    overview: "GGC seeds the groups, generates each group fixture and progresses qualifiers into the complete knockout bracket.",
    defaultFormat: "matchplay",
    matchplayMode: "group-stage",
    rules: ["Balanced groups", "Round-robin group fixtures", "Automatic qualification", "Knockout progression"],
    entrantRule: { min: 4 },
  }),
  t({
    id: "champions-league",
    name: "Pairs Matchplay with Two-Leg Knockout",
    family: "matchplay",
    audiences: ["pairs"],
    durations: ["series"],
    styles: ["mixed", "head-to-head"],
    summary: "Pairs qualify from groups into two-leg knockout ties (Champions League-style).",
    overview: "Use team entrants, group tables and an automatically generated knockout phase.",
    defaultFormat: "4bbb-match",
    matchplayMode: "group-stage",
    rules: ["Pairs group stage", "Two 18-hole legs per knockout tie", "Total holes won across both legs", "Sudden death if tied on aggregate"],
    entrantRule: { min: 4 },
  }),
  t({
    id: "ryder-solheim-cup",
    name: "Team Matchplay Cup",
    family: "team-event",
    audiences: ["societies"],
    durations: ["one-off", "series"],
    styles: ["head-to-head", "mixed"],
    summary: "Two sides play Four-Ball, Foursomes and Singles for an overall team result (The Ryder Cup).",
    overview: "GGC groups the selected golfers into two sides, generates draft matches and totals completed match points on the event scoreboard.",
    defaultFormat: "4bbb-match",
    rules: ["Two sides", "Four-Ball session", "Foursomes session", "Singles session", "Aggregate event points"],
    entrantRule: { min: 8, sides: 2, perSide: 4 },
  }),
  t({
    id: "presidents-cup",
    name: "Team Matchplay Sessions",
    family: "team-event",
    audiences: ["societies"],
    durations: ["one-off", "series"],
    styles: ["head-to-head", "mixed"],
    summary: "Large-team matchplay event with configurable pairs and singles sessions.",
    overview: "Build two squads, set each session format and let GGC generate the line-up slots and overall points scoreboard.",
    defaultFormat: "4bbb-match",
    rules: ["Two squads", "Multiple sessions", "Pairs and singles", "Event scoreboard"],
    entrantRule: { min: 8, sides: 2, perSide: 4 },
  }),
  t({
    id: "county-handicap-league",
    name: "Inter-Club Four-Ball League",
    family: "team-event",
    audiences: ["societies"],
    durations: ["series"],
    styles: ["head-to-head"],
    summary: "Club-v-club fixtures using six Four-Ball pairs and aggregate holes-up.",
    overview: "Designed from the county Handicap League pattern: 12 players per side, six 4BBB matches and a fixture result from aggregate holes-up.",
    defaultFormat: "4bbb-match",
    rules: ["12 players per side", "Six Four-Ball matches", "Aggregate holes-up", "Single inter-club fixture"],
    entrantRule: { min: 24, sides: 2, perSide: 12 },
  }),
  t({
    id: "hollingsworth-trophy",
    name: "Inter-Club Foursomes Match",
    family: "team-event",
    audiences: ["societies"],
    durations: ["one-off", "series"],
    styles: ["head-to-head"],
    summary: "Club-v-club handicap Foursomes arranged as five matches.",
    overview: "Ten players per side form five Foursomes pairs. Match results combine into the overall fixture.",
    defaultFormat: "foursomes-match",
    rules: ["10 players per side", "Five Foursomes matches", "Automatic pair handicaps", "Overall fixture result"],
    entrantRule: { min: 20, sides: 2, perSide: 10 },
  }),
  t({
    id: "the-open",
    name: "Stroke Play Championship with a Cut",
    family: "league",
    audiences: ["individual"],
    durations: ["series"],
    styles: ["course"],
    summary: "Play multiple rounds of stroke play, with the leading golfers advancing after the cut (The Open).",
    overview: "Schedule qualifying rounds, apply a cut after the configured round and retain cumulative gross or nett totals.",
    defaultFormat: "gross-stroke",
    defaultRounds: 4,
    rules: ["Multi-round stroke play", "Cut after qualifying rounds", "Cumulative total", "Countback-ready results"],
    entrantRule: { min: 2 },
  }),
]);

export function templateById(id) {
  return COMPETITION_TEMPLATES.find((template) => template.id === id) || null;
}

// Keep existing template IDs for saved favourites and competition records.
const availableStructures = {
  "swindle-rollup":"swindle",
  "inter-club-season":"season", "inter-club-cup":"knockout",
  "traditional-golf-day": "day",
  "club-championship": "season",
  "golf-tour": "season",
  "winter-league-farthingstone": "season",
  "order-of-merit": "season",
  "race-to-dubai": "season",
  "fedex-cup": "season",
  "football-league": "round-robin",
  "fa-cup": "knockout",
  "world-cup": "group-stage",
  "champions-league": "group-stage",
  "ryder-solheim-cup": "team-event",
  "presidents-cup": "team-event",
  "county-handicap-league": "team-event",
  "hollingsworth-trophy": "team-event",
  "the-open": "season",
};

export function recommendTemplates(answers = {}, favourites = []) {
  return COMPETITION_TEMPLATES.filter((template) => {
    const structure = availableStructures[template.id];
    if (!structure || !template.audiences.includes(answers.audience || "individual")) return false;
    if (answers.audience === "societies" && structure !== "team-event" && template.family!=="interclub") return false;
    if (answers.style && answers.style !== "unsure" && !template.styles.includes(answers.style)) return false;
    if (answers.duration && answers.duration !== "unsure" && !template.durations.includes(answers.duration)) return false;
    return !answers.structure || structure === answers.structure;
  }).sort((a, b) => Number(favourites.includes(b.id)) - Number(favourites.includes(a.id)) || a.name.localeCompare(b.name));
}

// Only ask a question when it usefully narrows the actual supported templates.
export function builderStyleChoices(audience) {
  const choices = BUILDER_STYLES.filter(item => item.id !== "unsure" && recommendTemplates({ audience, style: item.id }).length);
  return choices.length > 1 ? [...choices, BUILDER_STYLES.find(item => item.id === "unsure")] : choices;
}

export function builderStructureChoices(answers) {
  return BUILDER_STRUCTURES.filter(item => recommendTemplates({ ...answers, structure: item.id }).length);
}

export function builderNextQuestion(answers, fromStep) {
  if (fromStep === 0 && builderStyleChoices(answers.audience).length > 1) return { step: 1, answers };
  const styles = builderStyleChoices(answers.audience);
  const resolved = { ...answers, style: answers.style || (styles.length === 1 ? styles[0].id : "") };
  const structures = builderStructureChoices(resolved);
  if (structures.length === 1) return { step: 3, answers: { ...resolved, structure: structures[0].id } };
  const templates = recommendTemplates(resolved);
  // A short list is easier to choose from directly; grouping is useful only for longer lists.
  if (templates.length <= 4 || structures.every(item => recommendTemplates({ ...resolved, structure: item.id }).length === 1))
    return { step: 3, answers: resolved };
  return { step: 2, answers: resolved };
}

export function builderTemplateAnswers(answers, template) {
  return { ...answers, structure: availableStructures[template.id],
    style: template.styles.includes(answers.style) ? answers.style : template.styles.includes("course") ? "course" : "head-to-head" };
}

export function builderRosterCounts(target, entrants, invitees) {
  const members = new Set(entrants);
  const invitations = new Set(invitees.filter((id) => !members.has(id)));
  return {
    members: members.size,
    invitations: invitations.size,
    shortfall: Math.max(0, target - members.size - invitations.size),
  };
}

export function validateBuilderSetup({ template, entrantIds = [], courseId, teeName, state, teamAssignments = [], audience, format, roundCourses } = {}) {
  const issues = [];
  if (!template) return [{ level: "red", code: "template", message: "Choose a competition template." }];
  const count = new Set(entrantIds).size;
  const rule = template.entrantRule || {};
  if (count < (rule.min || 1)) {
    const detail = rule.perSide
      ? `This template needs at least ${rule.perSide} golfers per side (${rule.min} in total).`
      : `This template needs at least ${rule.min || 1} golfer${(rule.min || 1) === 1 ? "" : "s"}.`;
    issues.push({ level: "red", code: "entrants-min", message: detail });
  }
  if (rule.multiple && count >= (rule.min || 1) && count % rule.multiple !== 0)
    issues.push({ level: "amber", code: "entrants-multiple", message: `This format works in groups of ${rule.multiple}. GGC will leave one golfer unassigned until another is added.` });
  if (template.id !== "winter-league-farthingstone" && audience && !builderScoringFormats(audience,template.id).some((item) => item.id === format) && template.family !== "matchplay" && template.family !== "team-event" && template.family !== "interclub")
    issues.push({ level: "red", code: "format", message: "Choose a supported scoring format for these entrants." });
  const grouped = teamAssignments.length > 0 && Array.isArray(teamAssignments[0]);
  const bracketSize = grouped ? teamAssignments.length : count;
  if (grouped && template.family === "matchplay") {
    const minimum = template.matchplayMode === "group-stage" ? 4 : 2;
    if (teamAssignments.some((team) => team.length !== 2) || bracketSize < minimum)
      issues.push({ level: "red", code: "matchplay-pairs", message: `Choose at least ${minimum} complete pairs for this format.` });
  }
  if (rule.knockout && bracketSize > 64)
    issues.push({ level: "red", code: "knockout-limit", message: "A knockout field can have up to 64 golfers or pairs." });
  if (rule.knockout && bracketSize > 2 && (bracketSize & (bracketSize - 1)) !== 0)
    issues.push({ level: "amber", code: "knockout-byes", message: `A ${bracketSize}-entrant knockout is not a power of two. GGC will give the highest seeds automatic byes.` });
  if (rule.sides === 2 && teamAssignments.length) {
    const sides = [teamAssignments.filter((item) => item.side === "A").length, teamAssignments.filter((item) => item.side === "B").length];
    if (Math.min(...sides) < rule.perSide)
      issues.push({ level: "red", code: "side-min", message: `Each side needs at least ${rule.perSide} golfers. Current sides: ${sides[0]} and ${sides[1]}.` });
    else if (sides[0] !== sides[1])
      issues.push({ level: "red", code: "side-balance", message: `The sides contain ${sides[0]} and ${sides[1]} golfers. Balance them before launch.` });
    else if (sides[0] % 2 !== 0)
      issues.push({ level: "red", code: "side-pairs", message: "Each side needs an even number of golfers to form complete pairs." });
    else if(template.id==='county-handicap-league'&&sides[0]!==12)
      issues.push({level:'red',code:'county-side-size',message:'Choose exactly 12 golfers per side for six Four-Ball matches.'});
    else if (template.id === "hollingsworth-trophy" && sides[0] !== 10)
      issues.push({ level: "red", code: "foursomes-side-size", message: "Choose exactly 10 golfers per side for five Foursomes matches." });
  }
  if(template.family==='interclub'&&(teamAssignments.length<2||teamAssignments.length>16||teamAssignments.some(ids=>!Array.isArray(ids)||ids.length!==template.squadSize)))issues.push({level:'red',code:'club-squads',message:`Choose 2 to 16 complete squads of ${template.squadSize} golfers.`});
  if(roundCourses)try{resolveRoundCourses(roundCourses,roundCourses.rounds.length,null,state)}catch(error){issues.push({level:'red',code:'round-venue',message:error.message})}
  const snapshot=roundCourses?.rounds?.[0]?.courseSnapshot;
  const course = (state?.courses || []).find((item) => item.id === courseId) || (snapshot && snapshot.id===courseId?{id:snapshot.id,tees:[snapshot.tee]}:null);
  const tee = course?.tees?.find((item) => item.name === teeName || item.id === teeName);
  if (!courseId) issues.push({ level: "red", code: "course", message: "Choose or add the golf course before creating the competition." });
  else if (!course) issues.push({ level: "red", code: "course-missing", message: "The selected course is no longer available." });
  if (!teeName) issues.push({ level: "red", code: "tee", message: "Choose the tees before creating the competition." });
  else if (!tee) issues.push({ level: "red", code: "tee-missing", message: "The selected tees are not available for this course." });
  else {
    const holes = Array.isArray(tee.holes) ? tee.holes : [];
    const complete = holes.length === 18 && holes.every((hole) => Number(hole.par) >= 3 && Number(hole.si) >= 1);
    if (!complete || !(Number(tee.rating) > 0) || !(Number(tee.slope) >= 55))
      issues.push({ level: "red", code: "tee-incomplete", message: "The selected tee needs a complete 18-hole card, Course Rating and Slope." });
  }
  if (!issues.some((issue) => issue.level === "red"))
    issues.push({ level: "green", code: "ready", message: "Entrants, format, course and tees are ready. GGC will calculate handicaps and fixtures automatically." });
  return issues;
}

export function seededShuffle(values, seed = Date.now()) {
  const output = [...values];
  let value = Number(seed) || 1;
  const random = () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
  for (let index = output.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [output[index], output[target]] = [output[target], output[index]];
  }
  return output;
}

export function automaticAssignments(playerIds, { size = 2, sides = 0, seed = Date.now() } = {}) {
  const shuffled = seededShuffle([...new Set(playerIds)], seed);
  if (sides === 2)
    return shuffled.map((playerId, index) => ({ playerId, side: index % 2 ? "B" : "A" }));
  const groups = [];
  for (let index = 0; index < shuffled.length; index += size)
    groups.push(shuffled.slice(index, index + size));
  return groups;
}

export function templatePreset(template, setup = {}) {
  if (!template) return {};
  const base = {
    name: setup.name || template.name,
    societyId: setup.societyId,
    format: setup.format || template.defaultFormat || "stableford",
    entries: [...new Set(setup.entrantIds || [])],
    course: setup.courseId || "",
    tee: setup.teeName || "",
    handicapAllowance: setup.handicapAllowance,
    builderTemplateId: template.id,
  };
  if (Array.isArray(setup.assignments) && setup.assignments.length && !template.entrantRule?.sides) {
    if (setup.audience === "groups")
      base.roundGroups = setup.assignments.map((ids, index) => ({ id: `builder-team-${Date.now()}-${index}`, name: `Team ${index + 1}`, playerIds: ids }));
    else base.pairs = setup.assignments.map((ids, index) => ({ id: `builder-team-${Date.now()}-${index}`, name: `Team ${index + 1}`, ids }));
    base.pairingMode = "preset";
  }
  return base;
}

export function builderRulesText(template) {
  if (!template) return "";
  return [
    template.name,
    template.summary,
    "",
    template.overview,
    "",
    "DEFAULT RULES",
    ...template.rules.map((rule) => `• ${rule}`),
    "",
    "GGC AUTOMATION",
    "• Handicap allocations use the selected format and saved Handicap Indexes.",
    "• Fixtures, brackets or groups are generated by GGC when the template requires them.",
    "• The selected course and tee are saved as an immutable competition snapshot.",
    "• The organiser can review every setting before launch.",
  ].join("\n");
}

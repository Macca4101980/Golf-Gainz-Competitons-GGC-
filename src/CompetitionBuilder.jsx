import {courseSelectable} from './courseEntry.js';
import SwindleRulesFields from './SwindleRulesFields.jsx';
import {ROLLUP_DEFAULTS,validateSwindleRules} from './swindleRules.js';
import {FORMAT_RULES} from './scoring.js';
import InterClubRosterEditor from './InterClubRosterEditor.jsx';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Download, Info, Shuffle, Star, X } from "lucide-react";
import {
  BUILDER_AUDIENCES,
  BUILDER_STRUCTURES,
  BUILDER_STYLES,
  COMPETITION_TEMPLATES,
  automaticAssignments,
  builderRulesText,
  builderRosterCounts,
  builderScoringFormats,
  builderStyleChoices,
  builderStructureChoices,
  builderNextQuestion,
  builderTemplateAnswers,
  recommendTemplates,
  validateBuilderSetup,
} from "./competitionBuilder.js";
import { plannedTeamEventMatchCount } from "./teamEvent.js";

import RoundCourseFields from './RoundCourseFields.jsx';
import { resizeRoundCourses, roundLabel, resolveRoundCourses, snapshotRoundConfig } from './roundCourses.js';
import { teamEventSessionPlan } from './teamEvent.js';

const labels = (items, id) => items.find((item) => item.id === id)?.label || "Not chosen";

function ChoiceList({ title, help, items, value, onChange }) {
  return (
    <section className="builderQuestion">
      <h2>{title}</h2>
      <p className="muted">{help}</p>
      <div className="builderChoices">
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`builderChoice${value === item.id ? " selected" : ""}`}
            onClick={() => onChange(item.id)}
          >
            <span><b>{item.label}</b><small>{item.detail}</small></span>
            {value === item.id ? <Check /> : <ChevronRight />}
          </button>
        ))}
      </div>
    </section>
  );
}

function RulesDialog({ template, onClose, context = [] }) {
  if (!template) return null;
  const text = [builderRulesText(template), ...(context.length ? ["", "YOUR CURRENT SETUP", ...context.map(([label, value]) => `${label}: ${value}`)] : [])].join("\n");
  const printRules = () => {
    const win = window.open("", "_blank");
    if (!win) return alert("Allow pop-ups to open the printable rules.");
    win.opener = null;
    const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
    win.document.write(`<!doctype html><html><head><title>${escape(template.name)} rules</title><style>body{font:16px system-ui;max-width:760px;margin:48px auto;padding:0 24px;color:#142319}h1{font-size:30px}li{margin:10px 0}.note{padding:16px;background:#eef5ef;border-radius:12px}@media print{button{display:none}}</style></head><body><h1>${escape(template.name)}</h1><p>${escape(template.summary)}</p><p>${escape(template.overview)}</p>${context.length ? `<h2>Your current setup</h2><dl>${context.map(([label,value]) => `<dt><b>${escape(label)}</b></dt><dd>${escape(value)}</dd>`).join("")}</dl>` : ""}<h2>Default rules</h2><ul>${template.rules.map((rule) => `<li>${escape(rule)}</li>`).join("")}</ul><div class="note"><b>GGC automation</b><p>Handicaps, team allocations and fixtures are calculated from the final setup. The selected course and tee are saved with the competition.</p></div><button onclick="window.print()">PRINT / SAVE AS PDF</button></body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };
  const downloadText = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${template.id}-rules.txt`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="builderInfoBackdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="builderInfo" style={{maxHeight:"min(78dvh, 740px)",boxSizing:"border-box",paddingTop:20}} role="dialog" aria-modal="true" aria-label={`${template.name} information`}>
        <button type="button" className="secondary" style={{width:"100%",marginBottom:16}} onClick={onClose}><ArrowLeft size={18} /> BACK TO COMPETITION BUILDER</button>
        <p className="builderEyebrow">COMPETITION OVERVIEW</p>
        <h2>{template.name}</h2>
        <p>{template.summary}</p>
        <p className="muted">{template.overview}</p>
        {context.length > 0 && <><h3>YOUR CURRENT SETUP</h3><dl>{context.map(([label, value]) => <div key={label}><dt><b>{label}</b></dt><dd style={{margin: "4px 0 12px"}}>{value}</dd></div>)}</dl></>}
        <h3>DEFAULT RULES (may be customised later)</h3>
        <ul>{template.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        <div className="builderInfoActions">
          <button className="secondary" onClick={downloadText}><Download /> DOWNLOAD RULES</button>
          <button className="primary" onClick={printRules}><Download /> PRINT / SAVE PDF</button>
        </div>
      </section>
    </div>
  );
}

export default function CompetitionBuilder({
  state,
  groups,
  memberGroups,
  canInvite,
  groupId,
  onGroupChange,
  onCreateGroup,
  personalFavourites = [],
  onToggleFavourite,
  onUseTemplate,
  courseManager,
  onClose,
}) {
  const [draft] = useState(() => { try { const d = JSON.parse(sessionStorage.getItem('ggc-builder-draft') || '{}'); return d.groupId === groupId ? d : {}; } catch { return {}; } });
  const [step, setStep] = useState(draft.step ?? -1);
  const [answers, setAnswers] = useState(draft.answers ?? { audience: "", style: "", structure: "" });
  const [questionHistory, setQuestionHistory] = useState(draft.questionHistory ?? []);
  const [selectedId, setSelectedId] = useState(draft.selectedId ?? "");
  const [infoId, setInfoId] = useState("");
  const [name, setName] = useState(draft.name ?? "");
  const [format, setFormat] = useState(draft.format ?? "");
  const [entrantIds, setEntrantIds] = useState(draft.entrantIds ?? []);
  const [target, setTarget] = useState(draft.target ?? "");
  const [inviteGroupId, setInviteGroupId] = useState(draft.inviteGroupId ?? "");
  const [inviteIds, setInviteIds] = useState(draft.inviteIds ?? []);
  const [fillPlaceholders, setFillPlaceholders] = useState(draft.fillPlaceholders ?? false);
  const [placeholderPrefix] = useState(() => draft.placeholderPrefix || `unclaimed-${crypto.randomUUID()}`);
  const [swindleRules,setSwindleRules]=useState(draft.swindleRules || {...ROLLUP_DEFAULTS});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [setupError, setSetupError] = useState("");
  const [courseId, setCourseId] = useState(draft.courseId ?? "");
  const [teeName, setTeeName] = useState(draft.teeName ?? "");
  const [assignments, setAssignments] = useState(draft.assignments ?? []);
  const [clubNames,setClubNames]=useState(draft.clubNames ?? []);
  const [showCourses, setShowCourses] = useState(false);
  const [roundCourses, setRoundCourses] = useState(draft.roundCourses || { sameCourse: true, rounds: [{}] });

  const society = groups.find((group) => group.id === groupId);
  const groupFavourites = society?.competitionBuilderFavourites || [];
  const allFavourites = [...new Set([...personalFavourites, ...groupFavourites])];
  const recommendations = useMemo(() => recommendTemplates(answers, allFavourites), [answers, allFavourites.join("|")]);
  const styles = builderStyleChoices(answers.audience);
  const structures = builderStructureChoices(answers);
  const template = COMPETITION_TEMPLATES.find((item) => item.id === selectedId) || null;
  const groupPlayers = (society?.members || []).map((id) => state.players.find((player) => player.id === id)).filter(Boolean);
  const memberIds = new Set(groupPlayers.map((player) => player.id));
  const otherGroups = memberGroups.filter((group) => group.id !== groupId);
  const eligibleInviteIds = new Set(otherGroups.flatMap((group) => group.members || []));
  const inviteable = new Map(state.players
    .filter((player) => eligibleInviteIds.has(player.id) && !memberIds.has(player.id)
      && !player.unclaimed && !player.placeholder && !player.guest)
    .map((player) => [player.id, player]));
  const invitees = canInvite ? inviteIds.filter((id) => inviteable.has(id)) : [];
  const inviteOptions = [...new Set(otherGroups.find((group) => group.id === inviteGroupId)?.members || [])]
    .map((id) => inviteable.get(id)).filter(Boolean);
  const targetCount = Number(target);
  const validTarget = Number.isSafeInteger(targetCount) && targetCount >= 1;
  const roster = builderRosterCounts(validTarget ? targetCount : 0, entrantIds, invitees);
  const tooManySelected = validTarget && roster.members + roster.invitations > targetCount;
  const placeholderLimitExceeded = fillPlaceholders && roster.shortfall > 1000;
  const placeholderCount = fillPlaceholders && !placeholderLimitExceeded ? roster.shortfall : 0;
  const placeholderIds = useMemo(() => Array.from({ length: placeholderCount }, (_, index) =>
    `${placeholderPrefix}-${groupId}-${index + 1}`), [placeholderCount, placeholderPrefix, groupId]);
  const plannedEntrantIds = [...entrantIds, ...placeholderIds];
  const selectedCourse = (state.courses || []).find((course) => course.id === courseId);
  const [groupSize, setGroupSize] = useState(draft.groupSize ?? 4);
  const [legs,setLegs]=useState(draft.legs ?? 1);
  useEffect(() => { sessionStorage.setItem('ggc-builder-draft', JSON.stringify({groupId,step,answers,questionHistory,selectedId,name,format,entrantIds,target,inviteGroupId,inviteIds,fillPlaceholders,placeholderPrefix,courseId,teeName,assignments,clubNames,roundCourses,groupSize,legs,swindleRules})); }, [groupId,step,answers,questionHistory,selectedId,name,format,entrantIds,target,inviteGroupId,inviteIds,fillPlaceholders,courseId,teeName,assignments,clubNames,roundCourses,groupSize,legs,swindleRules]);
  const scoringFormats = builderScoringFormats(answers.audience,template?.id);
  const teamSize = template?.squadSize || (answers.audience === "groups" ? groupSize : 2);
  const plannedAssignments = useMemo(() => placeholderIds.length
    ? (()=>{const ids=assignments.flatMap(item=>Array.isArray(item)?item:[item.playerId]);return ids.length===plannedEntrantIds.length&&plannedEntrantIds.every(id=>ids.includes(id))?assignments:allocate(plannedEntrantIds)})()
    : assignments, [placeholderIds, assignments, entrantIds, template, teamSize, answers.audience]);
  const [sideA, sideB] = ["A", "B"].map((side) => plannedAssignments.filter((item) => item.side === side).length);
  const entrantCount = answers.audience === "individual" ? plannedEntrantIds.length : plannedAssignments.length;
  const chosenAnswers = template ? builderTemplateAnswers(answers, template) : answers;
  const structureLabel = labels(BUILDER_STRUCTURES, chosenAnswers.structure);

  function allocate(ids, chosen = template, size = teamSize) {
    if (chosen?.entrantRule?.sides) return automaticAssignments(ids, { sides: 2 });
    if (answers.audience === "individual") return [];
    return automaticAssignments(ids, { size });
  }
  const multiVenue = template?.family === 'league' || (template?.family === 'team-event' && teamEventSessionPlan(template.id).length > 1);
  const sessionLabels = template?.family === 'team-event' ? teamEventSessionPlan(template.id).map(s => s.name) : null;
  const firstVenue = multiVenue ? roundCourses.rounds[0] : {course:courseId,tee:teeName};
  let venueIssue = '';
  if (multiVenue) try { resolveRoundCourses(roundCourses, roundCourses.rounds.length, null, state); } catch (e) { venueIssue = e.message; }
  const validation = validateBuilderSetup({
    template,
    entrantIds: plannedEntrantIds,
    courseId: firstVenue?.course,
    teeName: firstVenue?.tee,
    state,
    teamAssignments: answers.audience === "individual" ? [] : plannedAssignments,
    audience: answers.audience,
    format,
    roundCourses:multiVenue?roundCourses:null,
  });
  const blocked = saving || !validTarget || tooManySelected || placeholderLimitExceeded || !society || validation.some((issue) => issue.level === "red");
  const stage = [1, 1, 1, 2, 3, 3, 4][step] || 1;

  function advanceQuestion(nextAnswers, fromStep) {
    setQuestionHistory(history => [...history, { step, answers }]);
    const next = fromStep === 2 ? { step: 3, answers: nextAnswers } : builderNextQuestion(nextAnswers, fromStep);
    setAnswers(next.answers);
    setStep(next.step);
  }
  function goBack() {
    if (step >= 4) { setStep(step - 1); return; }
    if (questionHistory.length) {
      const previous = questionHistory[questionHistory.length - 1];
      setQuestionHistory(history => history.slice(0, -1));
      setAnswers(previous.answers);
      setStep(previous.step);
    } else if (step === 0) setStep(-1);
    else onClose();
  }
  function chooseTemplate(id) {
    if(id === selectedId) { setStep(4); return; }
    const chosen = COMPETITION_TEMPLATES.find((item) => item.id === id);
    setSelectedId(id);
    setRoundCourses({sameCourse:true,rounds:resizeRoundCourses([],chosen?.family === "team-event" ? teamEventSessionPlan(id).length : chosen?.defaultRounds || 1,{course:courseId,tee:teeName})});
    setName(chosen?.name || "");
    const chosenFormats = builderScoringFormats(answers.audience,chosen?.id);
    const chosenFormat = chosen?.id === 'winter-league-farthingstone' ? 'stableford' : chosenFormats.some((item) => item.id === chosen?.defaultFormat)
      ? chosen.defaultFormat
      : chosenFormats[0]?.id || chosen?.defaultFormat || "stableford";
    setFormat(chosenFormat);
    const ids = groupPlayers.map((player) => player.id);
    setEntrantIds(ids);
    setTarget(String(ids.length || 1));
    setInviteGroupId("");
    setInviteIds([]);
    setFillPlaceholders(false);
    setAssignments(allocate(ids, chosen));
    setStep(4);
  }

  function updateEntrants(ids) {
    setEntrantIds(ids);
    setAssignments(allocate(ids));
  }

  function toggleEntrant(id) {
    updateEntrants(entrantIds.includes(id) ? entrantIds.filter((value) => value !== id) : [...entrantIds, id]);
  }

  async function finishSetup() {
    if (blocked || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSetupError("");
    try {
      if(template.id==='swindle-rollup')validateSwindleRules(swindleRules);
      await onUseTemplate(template, {legs,clubNames,swindleRules,
        name: name || template.name, societyId: society.id, audience: answers.audience,
        structure: chosenAnswers.structure, style: chosenAnswers.style, entrantIds: plannedEntrantIds,
        courseId: firstVenue?.course || courseId, teeName: firstVenue?.tee || teeName,
        ...(multiVenue ? {roundCourses:snapshotRoundConfig(roundCourses,roundCourses.rounds.length,null,state),roundCount:roundCourses.rounds.length} : {}),
        format, assignments: plannedAssignments, placeholderIds, inviteIds: invitees,
      });
      sessionStorage.removeItem('ggc-builder-draft');
    } catch (error) {
      setSetupError(error?.message || "Could not finish this setup. Try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const summaryAnswers = [
    answers.audience && labels(BUILDER_AUDIENCES, answers.audience),
    answers.structure && labels(BUILDER_STRUCTURES, answers.structure),
    answers.style && answers.style !== "unsure" && labels(BUILDER_STYLES, answers.style),
  ].filter(Boolean);

  const scoringDescriptions = {
    stableford: "Each golfer plays their own ball; nett hole scores earn Stableford points. Highest total wins.",
    stroke: "Each golfer totals strokes less Playing Handicap. Lowest nett total wins.",
    "gross-stroke": "Actual strokes count without handicap deductions. Lowest total wins.",
    "4bbb-stableford": "Both partners play their own ball; the higher Stableford points on each hole count.",
    "4bbb-stroke": "Both partners play their own ball; the lower nett score on each hole counts.",
    "aggregate-stableford": "Both partners' Stableford points are added.",
    "aggregate-stroke": "Both partners' nett stroke totals are added.",
    "multiplier-stableford": "Multiply the partners' Stableford points on each hole.",
    foursomes: "Partners alternate strokes with one ball and alternate tee shots.",
    greensomes: "Both drive, choose a drive, then alternate strokes starting with the other partner.",
    gruesomes: "Both drive; opponents choose the drive, then partners alternate strokes.",
    pinehurst: "Partners drive, swap balls for second shots, choose a ball and alternate thereafter.",
    "pairs-scramble": "Both partners play from the selected ball position until holed.",
    scramble: "All team members play from the selected ball position until holed.",
    florida: "After selecting a shot, its player sits out the next stroke.",
    shamble: "Choose a team drive, then each golfer finishes with their own ball.",
    best1: "The best individual Stableford score on each hole counts.",
    best2: "The best two individual Stableford scores on each hole count.",
    best3: "The best three individual Stableford scores on each hole count.",
    "cha-cha-cha": "Count the best 1, then 2, then 3 Stableford scores, repeating every three holes. Highest total wins.",
    "irish-fourball": "Count best 1 on holes 1–6, best 2 on 7–12, best 3 on 13–17 and all 4 on 18. Highest points wins.",
    bowmaker: "Count the best two Stableford scores on each hole. Highest total wins.",
    alliance: "Count the best two Stableford scores on each hole. Highest total wins.",
    "yellow-ball": "Rotate the yellow ball through the team each hole; its points plus the best other score count. Highest total wins.",
  };
  const fixedFormat = template && ["matchplay", "team-event", "interclub"].includes(template.family);
  const currentContext = template ? [
    ["Competition name", name || template.name],
    ["Competition structure", structureLabel],
    ["Scoring", fixedFormat || template.id === "winter-league-farthingstone" ? template.overview : (scoringFormats.find(item => item.id === format)?.label || format || "Not selected") + (scoringDescriptions[format] ? " — " + scoringDescriptions[format] : "") + " " + (FORMAT_RULES[format]?.result || "")],
    ["Entrants", roster.members + " selected; " + (validTarget ? targetCount + " planned" : "planned field not confirmed") + (invitees.length ? "; " + invitees.length + " pending invitations" : "") + (placeholderCount ? "; " + placeholderCount + " placeholders" : "")],
    ["Teams", template.entrantRule?.sides ? sideA + " v " + sideB + " currently allocated" : answers.audience === "individual" ? "Individual golfers" : teamSize + " golfers per team; " + plannedAssignments.length + " currently allocated teams (including incomplete teams)" + (validTarget && targetCount % teamSize === 0 ? "; " + targetCount / teamSize + " full teams planned" : "")],
    ...(template.id === "inter-club-season" ? [["Fixtures", legs === 2 ? "Home and away" : "Play each club once"]] : []),
    ...(multiVenue ? [["Scheduled rounds", String(roundCourses.rounds.length)], ["Venues", roundCourses.sameCourse ? "All rounds at the same course and tees" : "Individual courses and tees"],
      ...roundCourses.rounds.map((r,i) => { const v=roundCourses.sameCourse?roundCourses.rounds[0]:r; return [sessionLabels?.[i] || roundLabel(template.id,i), ((state.courses||[]).find(c=>c.id===v?.course)?.name || v?.courseSnapshot?.name || 'Course not selected') + " / " + (v?.tee || "Tees not selected")]; }),
      ["Round handicaps", "Each round uses its own saved Course Rating, Slope, pars and stroke indexes with the selected format allowance. Venue changes do not change scoring or overall aggregation."]]
      : [["Course and tees", (selectedCourse?.name || "Course not selected") + " / " + (teeName || "Tees not selected")]]),
    ["Handicaps", format === "gross-stroke" && !fixedFormat ? "Gross scoring: no handicap deduction." : template.id === 'winter-league-farthingstone' ? "90% starting allowance; team cuts split equally and carried forward. Each round uses its own course and tees." : fixedFormat ? "Match allowances use the selected session/fixture format, with shots relative to the lowest applicable handicap. Confirm the handicap basis in final setup." : template.id==='swindle-rollup' ? `${swindleRules.allowance}% allowance with configured Roll-up handicap adjustments. Guest deduction: ${swindleRules.guestDeduction}.` : `Course Handicap uses Handicap Index × Slope / 113 plus Course Rating minus par. The format's default allowance is ${FORMAT_RULES[format]?.defaultAllowance ?? 95}%; shared-ball formats use their team calculation. Review adjustable allowances in final setup.`],
    ...(template.family === "league" ? [["Overall standings", template.overview + " Default events: " + (roundCourses.rounds.length || "to be configured") + ". Final counting and qualification rules are confirmed in later setup."]] : []),
    ["Still to configure", validation.filter(i=>i.level === 'red').map(i=>i.message).join(' ') || (template.family === 'league' ? 'Review schedule, counting rounds, cuts, playoffs and prizes in final league setup.' : 'Review final competition settings before launch.')],
    ...(['matchplay','interclub'].includes(template.family) ? [["Fixture venues", "Choose the venue and tees for each fixture in its competition setup; brackets and opponents determine the fixture list."]] : []),
  ] : [];

  return (
    <div className="competitionBuilder" data-ggc-dirty={saving ? "true" : undefined}>
      <div className="builderHeader">
        <button className="builderBack" aria-label="Back" disabled={saving} onClick={goBack}><ArrowLeft /></button>
        <div><small>COMPETITION BUILDER</small><b>{step < 4 ? "Let GGC build your competition" : template?.name || "Build your competition"}</b></div>
        <span>Step {stage} of 5</span>
      </div>
      <div className="builderProgress"><i style={{ width: `${stage * 20}%` }} /></div>

      {step === -1 && (
        <section className="builderCourseStep">
          <h2>Which group is this for?</h2>
          <label>Group
            <select value={society?.id || ""} onChange={(event) => onGroupChange(event.target.value)}>
              <option value="">Choose a group</option>
              {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </label>
          <button className="secondary" onClick={onCreateGroup}>CREATE A NEW GROUP</button>
          <button className="primary" disabled={!society} onClick={() => setStep(0)}>CONTINUE <ChevronRight /></button>
        </section>
      )}

      {step === 0 && <ChoiceList title="Who is taking part?" help="Choose the size of the competitive unit. You can select the actual golfers later." items={BUILDER_AUDIENCES} value={answers.audience} onChange={(audience) => { advanceQuestion({ audience, style: "", structure: "" }, 0); }} />}
      {step === 1 && <ChoiceList title="How will golfers compete?" help="Choose how scores or matches are compared." items={styles} value={answers.style} onChange={(style) => { advanceQuestion({ ...answers, style, structure: "" }, 1); }} />}
      {step === 2 && <ChoiceList title="How should the event be organised?" help="Choose the structure that fits your competition." items={structures} value={answers.structure} onChange={(structure) => { advanceQuestion({ ...answers, structure }, 2); }} />}

      {step === 3 && (
        <section className="builderTemplates">
          <h2>Choose your competition</h2>
          <div className="builderAnswerChips">{summaryAnswers.map((answer) => <span key={answer}>{answer}</span>)}</div>
          <p className="muted">{recommendations.length} suitable competition template{recommendations.length === 1 ? "" : "s"}. Press ⓘ for an overview and full rules.</p>
          <div className="builderTemplateList">
            {recommendations.map((item) => {
              const favourite = allFavourites.includes(item.id);
              return <article className="builderTemplate" key={item.id}>
                <button className="builderTemplateMain" onClick={() => chooseTemplate(item.id)}>
                  <span><b>{item.name}</b><small>{item.summary}</small></span><ChevronRight />
                </button>
                <button className="builderTemplateIcon" aria-label={`Information about ${item.name}`} onClick={() => setInfoId(item.id)}><Info /></button>
                <button className={`builderTemplateIcon${favourite ? " active" : ""}`} aria-label={`${favourite ? "Remove" : "Add"} ${item.name} favourite`} onClick={() => onToggleFavourite?.(item.id, "personal")}><Star fill={favourite ? "currentColor" : "none"} /></button>
              </article>;
            })}
          </div>
          <button className="textbtn" onClick={() => { setAnswers({ audience: "", style: "", structure: "" }); setQuestionHistory([]); setStep(-1); }}>START AGAIN</button>
        </section>
      )}

      {step === 4 && template && (
        <section className="builderPersonalise">
          <p className="builderEyebrow">PERSONALISE</p><h2>Players and teams</h2>
          {template.id==='swindle-rollup'&&<details><summary>ROLL-UP OPTIONS</summary><SwindleRulesFields value={swindleRules} onChange={setSwindleRules}/></details>}
          <label>Competition name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
          {!fixedFormat && <div style={{display:"grid",gap:6}}><label htmlFor="builder-scoring-format">Scoring format</label><div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) 44px",gap:8,alignItems:"center"}}>
            <select id="builder-scoring-format" value={format} onChange={(event) => setFormat(event.target.value)}>
              {scoringFormats.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select><button type="button" className="secondary" style={{width:44,minHeight:44,padding:0,color:"var(--green)",display:"grid",placeItems:"center"}} aria-label={`Information about ${scoringFormats.find(item=>item.id===format)?.label || template.name} and current competition setup`} onClick={() => setInfoId(template.id)}><Info size={22}/></button></div><button type="button" className="textbtn" style={{justifySelf:"end",fontSize:12}} onClick={() => setInfoId(template.id)}>FORMAT & COMPETITION RULES</button></div>}
          {fixedFormat && <button type="button" className="secondary" onClick={() => setInfoId(template.id)}><Info /> FORMAT & COMPETITION RULES</button>}
          {answers.audience === "groups" && <label>Golfers per team
            <select value={groupSize} onChange={(event) => {
              const size = Number(event.target.value);
              setGroupSize(size);
              setAssignments(allocate(entrantIds, template, size));
            }}><option value={3}>3</option><option value={4}>4</option></select>
          </label>}
          {template.id==='inter-club-season'&&<label>Club fixtures<select value={legs} onChange={e=>setLegs(+e.target.value)}><option value="1">Play each club once</option><option value="2">Home and away</option></select></label>}
          <div className="builderSelectAll"><b>ENTRANTS</b><button className="textbtn" onClick={() => updateEntrants(groupPlayers.map((player) => player.id))}>SELECT ALL</button></div>
          <div className="builderEntrants">{groupPlayers.map((player) => <label key={player.id}><input type="checkbox" checked={entrantIds.includes(player.id)} onChange={() => toggleEntrant(player.id)} /><span><b>{player.name}</b><small>HI {Number(player.hi || 0).toFixed(1)}</small></span></label>)}</div>
          <label>How many golfers are you planning for?
            <input type="number" min="1" step="1" value={target} onChange={(event) => setTarget(event.target.value)} />
          </label>
          <p className="muted">{groupPlayers.length} in {society?.name} · {roster.members} selected{validTarget ? ` of ${targetCount} planned` : ""}</p>
          {tooManySelected && <p className="autherror" role="alert">Deselect golfers or raise the planned field size.</p>}
          {canInvite && otherGroups.length > 0 && (roster.shortfall > 0 || inviteIds.length > 0) && <>
            <label>Invite golfers from another group
              <select value={inviteGroupId} onChange={(event) => setInviteGroupId(event.target.value)}>
                <option value="">Choose another group</option>
                {otherGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </label>
            {inviteGroupId && (inviteOptions.length ? <div className="builderEntrants">
              {inviteOptions.map((player) => <label key={player.id}>
                <input type="checkbox" checked={inviteIds.includes(player.id)}
                  disabled={!inviteIds.includes(player.id) && roster.shortfall === 0}
                  onChange={() => setInviteIds((ids) => ids.includes(player.id) ? ids.filter((id) => id !== player.id) : [...ids, player.id])} />
                {player.name}
              </label>)}
            </div> : <p className="muted">No eligible golfers in this group.</p>)}
            {invitees.length > 0 && <p className="muted">{invitees.length} group invite{invitees.length === 1 ? "" : "s"} to send after saving. Add these golfers to the competition once they accept.</p>}
          </>}
          {roster.shortfall > 0 && <fieldset>
            <legend>{roster.shortfall} place{roster.shortfall === 1 ? "" : "s"} still to fill</legend>
            <label className="check"><input type="radio" name="builder-shortfall" checked={fillPlaceholders} onChange={() => setFillPlaceholders(true)} />
              Create {roster.shortfall} placeholder golfer{roster.shortfall === 1 ? "" : "s"}</label>
            <label className="check"><input type="radio" name="builder-shortfall" checked={!fillPlaceholders} onChange={() => setFillPlaceholders(false)} />
              Leave the remaining places open</label>
            {fillPlaceholders && <p className="muted">Edit their names, handicaps and emails under Groups, then send their GGC invites. GGC adds the placeholders to the group when you continue from the review. Their initial Handicap Index is 0.0.</p>}
          </fieldset>}
          {(answers.audience !== "individual" || template.entrantRule?.sides) && <><button className="secondary builderRandomise" onClick={() => setAssignments(allocate(entrantIds))}><Shuffle /> RANDOMISE {template.entrantRule?.sides ? "SIDES" : "TEAMS"}</button><div className="builderAssignments">{template.entrantRule?.sides ? ["A", "B"].map((side) => <div key={side}><b>SIDE {side}</b><span>{assignments.filter((item) => item.side === side).map((item) => state.players.find((player) => player.id === item.playerId)?.name).filter(Boolean).join(", ") || "No golfers"}</span></div>) : assignments.map((ids, index) => <div key={index}><b>TEAM {index + 1}</b><span>{ids.map((id) => state.players.find((player) => player.id === id)?.name).filter(Boolean).join(" + ")}</span></div>)}</div></>}
          {template.family==='interclub'&&<InterClubRosterEditor assignments={plannedAssignments} names={clubNames} onNames={setClubNames} onAssignments={setAssignments} players={state.players}/>}
          {placeholderLimitExceeded && <p className="autherror" role="alert">Create up to 1,000 placeholder golfers at a time.</p>}
          <button className="primary" disabled={!validTarget || tooManySelected || placeholderLimitExceeded} onClick={() => setStep(5)}>COURSE & TEES <ChevronRight /></button>
        </section>
      )}

      {step === 5 && template && (
        <section className="builderCourseStep">
          <p className="builderEyebrow">COURSE & TEES</p><h2>Choose where you’re playing</h2><button type="button" className="secondary" onClick={() => setInfoId(template.id)}><Info /> FORMAT & COMPETITION RULES</button>
          <p className="muted">GGC saves a complete copy of the course and tee with the competition so later library changes cannot alter scoring.</p>
          {multiVenue ? <RoundCourseFields courses={state.courses || []} value={roundCourses} onChange={setRoundCourses} templateId={template.id} fixedCount={template.family === 'team-event'} labels={sessionLabels} /> : <>
          <label>Golf course<select value={courseId} onChange={(event) => { setCourseId(event.target.value); setTeeName(""); }}><option value="">Choose a course</option>{(state.courses || []).filter(courseSelectable).map((course) => <option value={course.id} key={course.id}>{course.name}</option>)}</select></label>
          <label>Tees<select value={teeName} onChange={(event) => setTeeName(event.target.value)} disabled={!selectedCourse}><option value="">Choose tees</option>{(selectedCourse?.tees || []).map((tee) => <option value={tee.name} key={tee.id || tee.name}>{tee.name}{tee.rating ? ` · CR ${tee.rating} / ${tee.slope}` : ""}</option>)}</select></label>
          </>}
          {venueIssue && <p role="alert">{venueIssue}</p>}
          <button className="secondary" onClick={() => setShowCourses(!showCourses)}>{showCourses ? "CLOSE COURSE MANAGEMENT" : "ADD / MANAGE COURSES & TEES"}</button>
          {showCourses && <div className="builderCourseManager">{courseManager}</div>}
          <button className="primary" disabled={multiVenue && !!venueIssue} onClick={() => setStep(6)}>REVIEW SETUP <ChevronRight /></button>
        </section>
      )}

      {step === 6 && template && (
        <section className="builderReview">
          <p className="builderEyebrow">PREVIEW</p><h2>Review before creating</h2>
          {multiVenue && <div className="card builderRoundSummary"><h3>{roundCourses.rounds.length} scheduled {sessionLabels ? 'sessions' : 'rounds'}</h3>{currentContext.filter(([label])=>label==='Venues'||sessionLabels?.includes(label)||roundCourses.rounds.some((_,i)=>roundLabel(template.id,i)===label)).map(([label,value])=><p key={label}><b>{label}</b>: {value}</p>)}</div>}
          <article className="builderPreviewCard"><small>{structureLabel}</small><h3>{name || template.name}</h3><p>{template.summary}</p><dl><div><dt>Creating in</dt><dd>{society?.name || "Choose a group"}</dd></div><div><dt>Entrants</dt><dd>{plannedEntrantIds.length}</dd></div>{template.family !== "matchplay" && template.family !== "team-event" && <div><dt>Scoring</dt><dd>{scoringFormats.find((item) => item.id === format)?.label || format}</dd></div>}{placeholderCount > 0 && <div><dt>New placeholders</dt><dd>{placeholderCount}</dd></div>}{invitees.length > 0 && <div><dt>Group invites</dt><dd>{invitees.map((id) => inviteable.get(id).name).join(", ")}</dd></div>}<div><dt>Course</dt><dd>{(multiVenue ? (state.courses||[]).find(c=>c.id===firstVenue?.course)?.name : selectedCourse?.name) || "Not selected"}</dd></div><div><dt>Tees</dt><dd>{(multiVenue ? firstVenue?.tee : teeName) || "Not selected"}</dd></div><div><dt>Handicaps</dt><dd>Automatic</dd></div>{template.entrantRule?.sides && <div><dt>Side sizes</dt><dd>{sideA} v {sideB}</dd></div>}
            {chosenAnswers.structure === "round-robin" && <div><dt>Fixtures per leg</dt><dd>{entrantCount * (entrantCount - 1) / 2}</dd></div>}
            {chosenAnswers.structure === "knockout" && entrantCount >= 2 && <div><dt>Bracket</dt><dd>{entrantCount - 1} matches · {2 ** Math.ceil(Math.log2(entrantCount)) - entrantCount} byes</dd></div>}
            {chosenAnswers.structure === "group-stage" && <div><dt>Stages</dt><dd>Group matches → Knockout</dd></div>}
            {chosenAnswers.structure === "season" && <div><dt>Scheduled rounds</dt><dd>{roundCourses.rounds.length}</dd></div>}
            {chosenAnswers.structure === "team-event" && <div><dt>Draft matches</dt><dd>{plannedTeamEventMatchCount(template.id, Math.min(sideA, sideB))}</dd></div>}</dl></article>
          <div className="builderValidation">{invitees.length > 0 && blocked && <p className="muted">Pending invitations do not meet a format’s minimum entrant or team requirements.</p>}{validation.map((issue) => <div className={issue.level} key={issue.code}><span>{issue.level === "green" ? "✓" : issue.level === "amber" ? "!" : "×"}</span><p>{issue.message}</p></div>)}</div>
          <div className="builderFavouriteActions"><button className="secondary" onClick={() => onToggleFavourite?.(template.id, "personal")}><Star /> {personalFavourites.includes(template.id) ? "PERSONAL FAVOURITE SAVED" : "SAVE PERSONAL FAVOURITE"}</button><button className="secondary" onClick={() => onToggleFavourite?.(template.id, "group")}><Star /> {groupFavourites.includes(template.id) ? "GROUP FAVOURITE SAVED" : "SAVE FOR THIS GROUP"}</button></div>
          {setupError && <p className="autherror" role="alert">{setupError}</p>}
          <button className="primary" disabled={blocked} onClick={finishSetup}>{saving ? "SAVING…" : template.family === "team-event" ? "CREATE DRAFT EVENT" : "CONTINUE TO STEP 5"} <ChevronRight /></button>
          <button className="secondary" onClick={() => setInfoId(template.id)}><Info /> VIEW / DOWNLOAD FULL RULES</button>
        </section>
      )}

      {infoId && <RulesDialog template={COMPETITION_TEMPLATES.find((item) => item.id === infoId)} context={step >= 4 && infoId === selectedId ? currentContext : []} onClose={() => setInfoId("")} />}
    </div>
  );
}

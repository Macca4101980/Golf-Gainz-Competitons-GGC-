import {courseSelectable} from './courseEntry.js';
import React from 'react';
import { resizeRoundCourses, roundLabel } from './roundCourses.js';

export function CourseTeeFields({ courses, value = {}, onChange, label = 'Golf course', disabled = false }) {
  // Include the saved venue when it is absent from this organiser's library.
  const saved = value.courseSnapshot;
  const options = courses.some(c => c.id === value.course) || !saved ? courses
    : [...courses, { id: saved.id, name: saved.name, tees: [saved.tee] }];
  const course = options.find(c => c.id === value.course);
  const tees = course?.tees || [];
  const teeOptions = saved?.id === value.course && saved.tee?.name === value.tee && !tees.some(t => t.name === value.tee)
    ? [...tees, saved.tee] : tees;
  return <fieldset disabled={disabled} style={{ minWidth: 0, border: 0, padding: 0, margin: 0 }}>
    <label>{label}<select value={value.course || ''} onChange={e => onChange({ course: e.target.value, tee: '' })}>
      <option value="">Choose a course</option>{options.filter(courseSelectable).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select></label>
    <label>Tees<select value={value.tee || ''} disabled={!course} onChange={e => onChange({ course: value.course, tee: e.target.value })}>
      <option value="">Choose tees</option>{teeOptions.map(t => <option key={t.id || t.name} value={t.name}>{t.name} · CR {t.rating} / Slope {t.slope}</option>)}
    </select></label>
  </fieldset>;
}

export default function RoundCourseFields({ courses = [], value, onChange, templateId, fixedCount = false, labels, disabled = false }) {
  const rounds = value.rounds;
  const changeCount = count => {
    if (Number.isInteger(count) && count >= 1 && count <= 52)
      onChange({ ...value, rounds: resizeRoundCourses(rounds, count, rounds.at(-1)) });
  };
  const changeVenue = (index, venue) => onChange({ ...value, rounds: rounds.map((r, i) => i === index ? venue : r) });
  return <fieldset className="roundCourseFields" disabled={disabled} style={{ minWidth: 0, border: 0, padding: 0, margin: 0 }}>
    {!fixedCount && <label>Number of rounds<input type="number" min="1" max="52" value={rounds.length} onChange={e => changeCount(Number(e.target.value))} /></label>}
    <label className="roundSameCourse"><input type="checkbox" checked={value.sameCourse} onChange={e => onChange({ ...value, sameCourse: e.target.checked, rounds:e.target.checked?rounds:rounds.map(r=>r.course?r:{...rounds[0]}) })} />All rounds at the same course</label>
    {value.sameCourse ? <CourseTeeFields courses={courses} value={rounds[0]} onChange={venue => changeVenue(0, venue)} />
      : rounds.map((venue, index) => <section className="card roundVenueCard" key={index}>
        <h3>{labels?.[index] || roundLabel(templateId, index)}</h3>
        <CourseTeeFields courses={courses} value={venue} onChange={next => changeVenue(index, next)} />
        {!fixedCount && rounds.length > 1 && <button type="button" className="secondary" onClick={() => onChange({ ...value, rounds: rounds.filter((_, i) => i !== index) })}>Remove round {index + 1}</button>}
      </section>)}
    {!fixedCount && <button type="button" className="secondary" disabled={rounds.length >= 52} onClick={() => changeCount(rounds.length + 1)}>+ Add another round</button>}
  </fieldset>;
}

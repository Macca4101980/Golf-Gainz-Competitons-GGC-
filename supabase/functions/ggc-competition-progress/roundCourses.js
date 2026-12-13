import { buildCourseSnapshot } from './competitionCourse.js';

export const roundLabel = (templateId, index) => templateId === 'golf-tour'
  ? `Day ${index + 1} – Round ${index + 1}`
  : (!templateId || templateId === 'winter-league-farthingstone') ? `Week ${index + 1}` : `Round ${index + 1}`;

export function resizeRoundCourses(rounds = [], count, fallback = {}) {
  if (!Number.isInteger(Number(count)) || count < 1 || count > 52) throw Error('Choose between 1 and 52 rounds.');
  return Array.from({ length: Number(count) }, (_, i) => ({ ...(rounds[i] || fallback) }));
}

export function validateRoundCourse(venue) {
  const tee = venue?.courseSnapshot?.tee;
  const holes = tee?.holes;
  const count=holes?.length===9?9:18;
  if (!venue?.course || !venue?.tee || venue.courseSnapshot?.id !== venue.course || tee?.name !== venue.tee ||
      !Array.isArray(holes) || ![9,18].includes(holes.length) ||
      holes.some(h => !Number.isInteger(h.par) || h.par < 3 || h.par > 6 || !Number.isInteger(h.si) || h.si < 1 || h.si > count) ||
      new Set(holes.map(h => h.si)).size !== count || new Set(holes.map(h => h.n)).size !== count ||
      holes.some(h => !Number.isInteger(h.n) || h.n < 1 || h.n > count) ||
      !(tee.rating > 0) || !(tee.slope >= 55 && tee.slope <= 155))
    throw Error('Choose a course and tees with a complete 9- or 18-hole card, Course Rating and Slope.');
  return venue;
}

// Resolve once at setup; downstream creation works even without a local library.
export function resolveRoundCourse(selection, state) {
  const course = selection?.course || selection?.courseId || '';
  const tee = selection?.tee || selection?.teeName || '';
  const saved = selection?.courseSnapshot;
  const courseSnapshot = saved?.id === course && saved?.tee?.name === tee
    ? structuredClone(saved)
    : buildCourseSnapshot(state?.courses?.find(c => c.id === course), tee);
  return validateRoundCourse({ course, tee, courseSnapshot });
}

export function resolveRoundCourses(config, count, fallback, state) {
  if (config && config.rounds?.length !== count) throw Error('Every scheduled round needs its own venue configuration.');
  return Array.from({ length: count }, (_, i) => {
    try { return resolveRoundCourse(config ? (config.sameCourse ? config.rounds[0] : config.rounds[i]) : fallback, state); }
    catch (error) { throw Error(`Round ${i + 1}: ${error.message}`); }
  });
}

export function snapshotRoundConfig(config, count, fallback, state) {
  return { sameCourse: config?.sameCourse !== false, rounds: resolveRoundCourses(config, count, fallback, state) };
}

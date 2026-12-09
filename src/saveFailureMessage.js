const recordLabels = Object.freeze({
  cards: 'Scorecard',
  comps: 'Competition update',
  leagues: 'League update',
  players: 'Golfer update',
  societies: 'Group update',
  societyInvites: 'Invitation update',
  courses: 'Course update',
  appFields: 'App update',
  audit: 'History update',
});

const wrappedFailure = /^GGC_RECORD_SAVE_FAILED \[([A-Za-z]+)\/[^\]\r\n]+\]:\s*(.*)$/s;
const retention = 'changes kept here';

function readFailure(error) {
  const message = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : '';
  const wrapped = wrappedFailure.exec(message);
  const cause = error?.cause;
  const reasonText = [
    wrapped ? wrapped[2] : message,
    typeof cause?.message === 'string' ? cause.message : '',
  ].join(' ');
  const code = String(cause?.code ?? error?.code ?? '');
  const status = Number(cause?.status ?? error?.status ?? cause?.statusCode ?? error?.statusCode);
  const reason = code + ' ' + reasonText;
  let category;
  if (/\b(?:GGC_RECORD_BASELINE_REQUIRED|GGC_RECORD_SYNC_NOT_READY|GGC_STALE_RECORD_LOAD|GGC_STALE_RECORD_BASELINE|GGC_BASELINE_NOT_INITIALIZED|GGC_BASELINE_REQUIRED|GGC_RECORD_LOAD_INCOMPLETE|GGC_RECORD_READ_INCOMPLETE)\b/.test(reason)) {
    category = 'needs to sync first';
  } else if (status === 401 || /^(?:PGRST301|PGRST302|PGRST303|bad_jwt|jwt_expired|session_expired|session_not_found|refresh_token_not_found)$/.test(code) ||
    /\b(?:JWT expired|invalid JWT|auth session missing|not authenticated|authentication required|session expired|sign[- ]in required)\b/i.test(reasonText)) {
    category = 'sign-in needed';
  } else if (status === 403 || code === '42501' || /\bGGC_ACCESS_DENIED\b/.test(reason) ||
    /\b(?:permission denied|row.level security policy)\b/i.test(reasonText)) {
    category = 'permission denied';
  } else if (status === 409 || /\b(?:GGC_VERSION_CONFLICT|GGC_RECORD_ALREADY_EXISTS|GGC_CARD_DELETED)\b/.test(reason)) {
    category = 'changed on the server';
  } else if (status === 400 || status === 422 || /^(?:22[A-Z0-9]{3}|23502|23503|23514)$/.test(code) ||
    /\b(?:GGC_INVALID_[A-Z_]+|GGC_DUPLICATE_RECORD|GGC_FIELDS_REQUIRED)\b/.test(reason) ||
    /\b(?:invalid record type|invalid record ID|invalid field patch|expected version required|patch fields do not match payload)\b/i.test(reasonText)) {
    category = 'invalid data';
  } else if (status === 429 || status >= 500 && status <= 599 || /^(?:PGRST000|PGRST001|PGRST002|57P01)$/.test(code)) {
    category = 'service unavailable';
  } else if (/\b(?:failed to fetch|networkerror|network request failed|load failed|fetch failed|connection lost|network is offline)\b/i.test(reasonText)) {
    category = 'could not reach GGC';
  }
  return { kind: wrapped?.[1], category };
}

/** Describe only allowlisted reasons/types. Never render raw errors, IDs, or payloads. */
export function formatSaveFailure(error, { online = true, kind, priorError } = {}) {
  const current = readFailure(error);
  const prior = priorError ? readFailure(priorError) : {};
  const category = current.category ?? (online === false ? 'offline' : prior.category) ?? 'reason unknown';
  const recordKind = current.kind ?? prior.kind ?? kind;
  const label = Object.hasOwn(recordLabels, recordKind) ? recordLabels[recordKind] : null;
  return (label ? label + ' not saved' : 'Save failed') + ': ' + category + ' (' + retention + ')';
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSaveFailure } from '../src/saveFailureMessage.js';

const wrapped = (kind, reason, cause) => new Error(
  'GGC_RECORD_SAVE_FAILED [' + kind + '/private-identifier]: ' + reason,
  { cause },
);

test('distinguishes an unsaved competition update and scorecard', () => {
  assert.equal(formatSaveFailure(wrapped('comps', 'GGC_ACCESS_DENIED')),
    'Competition update not saved: permission denied (changes kept here)');
  assert.equal(formatSaveFailure(wrapped('cards', 'GGC_VERSION_CONFLICT')),
    'Scorecard not saved: changed on the server (changes kept here)');
});

test('recognizes missing baseline, sign-in, network and offline', () => {
  assert.match(formatSaveFailure(wrapped('cards', 'GGC_RECORD_BASELINE_REQUIRED')), /sync first/);
  assert.match(formatSaveFailure(wrapped('cards', 'session error', { code: 'PGRST301' })), /sign-in needed/);
  assert.match(formatSaveFailure(new TypeError('Failed to fetch')), /could not reach GGC/);
  assert.match(formatSaveFailure(new Error('unknown'), { online: false }), /offline/);
});

test('recognizes known validation and service errors from the original cause', () => {
  assert.match(formatSaveFailure(wrapped('cards', 'bad write', { code: '22P02' })), /invalid data/);
  assert.match(formatSaveFailure(wrapped('cards', 'unavailable', { status: 503 })), /service unavailable/);
  assert.match(formatSaveFailure(wrapped('comps', 'Patch fields do not match payload', { code: 'P0001' })), /invalid data/);
});

test('does not leak unknown details, record identifiers or codes inside identifiers', () => {
  const label = formatSaveFailure(new Error(
    'GGC_RECORD_SAVE_FAILED [cards/GGC_ACCESS_DENIED-uuid]: private@email.example token=secret',
  ));
  assert.equal(label, 'Scorecard not saved: reason unknown (changes kept here)');
  assert.doesNotMatch(label, /secret|uuid|private@|GGC_ACCESS_DENIED/);
  assert.match(formatSaveFailure(wrapped('toString', 'GGC_ACCESS_DENIED')), /^Save failed:/);
});

test('preserves a known reason when retry raises a less specific error', () => {
  assert.equal(formatSaveFailure(new Error('unknown rebase error'), {
    priorError: wrapped('comps', 'GGC_ACCESS_DENIED'),
  }), 'Competition update not saved: permission denied (changes kept here)');
  assert.match(formatSaveFailure(new Error('GGC_ACCESS_DENIED'), {
    online: false, kind: 'cards',
  }), /Scorecard not saved: permission denied/);
});

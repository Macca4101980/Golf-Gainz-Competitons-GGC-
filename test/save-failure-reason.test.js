import test from 'node:test';
import assert from 'node:assert/strict';
import {saveFailureReason,saveFailureMessage,saveFailureStatus} from '../src/saveFailureReason.js';
test('failed saves show actionable, sanitised reasons without exposing raw data',()=>{
 const fixtures=[
  ['GGC_RECORD_SAVE_FAILED [cards/id]: GGC_ACCESS_DENIED','permission_denied'],
  ['GGC_VERSION_CONFLICT: another scorecard','duplicate_record'],
  ['GGC_VERSION_CONFLICT: record changed elsewhere','version_conflict'],
  ['GGC_ENTRY_DAY_LOCKED','entry_locked'],
  ['GGC_RECORD_SYNC_NOT_READY','sync_not_ready'],
  ['GGC_ROUND_UNCONFIRMED','unconfirmed'],
  ['GGC_INVALID_RECORD_VERSION','invalid_record'],
  ['JWT expired','authentication'],
  ['TypeError: Failed to fetch','connection'],
  ['429 Too Many Requests','rate_limit'],
  ['503 Service Unavailable','server_unavailable'],
  ['Unexpected SECRET_TOKEN','unknown']
 ];
 for(const [message,code] of fixtures){
  const error=Error(message+' SECRET_TOKEN');
  assert.equal(saveFailureReason(error).code,code);
  assert.match(saveFailureMessage(error),/not been confirmed/);
  assert.doesNotMatch(saveFailureMessage(error),/SECRET_TOKEN/);
  assert.doesNotMatch(saveFailureStatus(error),/SECRET_TOKEN/);
 }
 assert.match(saveFailureStatus(Object.assign(Error('GGC_ACCESS_DENIED'),{savedCount:1})),/Some saved; Permission denied/);
});

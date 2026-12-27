// Never render or persist arbitrary server/transport messages (which may
// contain personal information). Classify them into actionable safe reasons.
const reasons=[
 [/GGC_ACCESS_DENIED|GGC_GROUP_(?:ADMIN|MEMBER)_REQUIRED|not_authorized|permission denied|\b42501\b|\b403\b/i,'permission_denied','Permission denied','GGC rejected the save because this account does not have permission for that record. Check the group membership or ask an organiser.'],
 [/GGC_RECORD_ALREADY_EXISTS|another scorecard|duplicate key|\b23505\b/i,'duplicate_record','Existing record','A record or scorecard already exists. Review the saved copy before retrying; do not create another.'],
 [/GGC_VERSION_CONFLICT|GGC_STALE_RECORD_LOAD|GGC_CONFLICT|version conflict/i,'version_conflict','Conflicting edit','The cloud record changed before your save could finish. Refresh and review the conflict rather than overwriting another device’s changes.'],
 [/GGC_ENTRY_(?:CLOSED|DAY_LOCKED|LOCKED|CORRECTION_CLOSED|ALREADY_SUBMITTED|PROTECTED)/i,'entry_locked','Round locked','The scoring window or submitted entry is locked. Ask the organiser to reopen it if a correction is needed.'],
 [/GGC_RECORD_SYNC_NOT_READY|GGC_BASELINE|GGC_RECORD_BASELINE|GGC_RECORD_READ_DURING_SAVE|GGC_RECORD_READ_INCOMPLETE|GGC_SEED_DURING_SAVE/i,'sync_not_ready','Sync not ready','GGC has not finished loading or reconciling the cloud records. Wait for syncing, then retry.'],
 [/GGC_(?:ROUND|COURSE|DAILY)_UNCONFIRMED|not been confirmed/i,'unconfirmed','Cloud not confirmed','GGC could not confirm that all required records were saved. Check the saved record before retrying.'],
 [/GGC_INVALID|GGC_ENTRY_(?:INVALID|SETUP|SCHEDULE|CORRECTION_INVALID)|GGC_RECORD_ID_REQUIRED|GGC_DUPLICATE_RECORD_ID|\b23502\b|\b23514\b|\b22P02\b/i,'invalid_record','Invalid record','GGC rejected data that did not pass its validation rules. Review the entries or ask an organiser to check the record.'],
 [/JWT|session expired|not authenticated|\b401\b/i,'authentication','Sign-in required','Your sign-in is no longer valid. Reconnect to GGC before retrying.'],
 [/failed to fetch|networkerror|network request|offline|connection|timed? ?out|timeout|aborterror/i,'connection','Connection problem','The connection did not complete. Check your internet connection and retry.'],
 [/\b429\b|rate limit/i,'rate_limit','Too many requests','The server is temporarily limiting requests. Wait a moment before retrying.'],
 [/\b50[0234]\b|server error|service unavailable/i,'server_unavailable','Server unavailable','The server is temporarily unavailable. Try again shortly.'],
];
export function saveFailureReason(error){
 const message=String(error?.message||error||'');
 const found=reasons.find(([pattern])=>pattern.test(message));
 return found?{code:found[1],label:found[2],description:found[3]}:{code:'unknown',label:'Unknown rejection',description:'The server did not provide a recognised reason. Retry after syncing; if it continues, contact GGC support.'};
}
export function saveFailureMessage(error,{retained=true}={}){
 const reason=saveFailureReason(error);
 return reason.description+(retained?' Your changes remain on this device; they have not been confirmed in the cloud.':'');
}
export function saveFailureStatus(error){
 return (error?.savedCount?'Some saved; ':'Save failed: ')+saveFailureReason(error).label+' — changes retained';
}

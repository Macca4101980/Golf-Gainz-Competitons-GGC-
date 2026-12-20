import {changedFields,reconcileRecord} from './editProtection.js';
import {eclecticMoneySettings} from './eclecticMoneySettings.js';
// The form's opening snapshot is its edit baseline. A later cloud refresh must
// not turn untouched inputs into writes against the refreshed record.
export function reconcileCompetitionEdit(baseline,draft,current){
 const normalise=c=>c?.dailyEntryPence?{...c,eclecticMoney:eclecticMoneySettings(c)}:c;
 const base=normalise(baseline),local=normalise(draft),remote=normalise(current);
 const dirty=changedFields(base,local).filter(key=>key!=='updatedAt');
 const result=reconcileRecord({baseline:base,local,remote,dirtyFields:dirty});
 result.merged.updatedAt=draft.updatedAt;
 return result;
}

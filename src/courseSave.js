import {planRecordChanges} from './recordChanges.js';

// A course save succeeds only when the coordinator has acknowledged every
// requested course change. Unrelated failed records remain queued for review.
export function courseChangesAcknowledged(coordinator,desired){
 const baseline=coordinator?.getBaseline();
 return !!baseline&&planRecordChanges(baseline,{courses:desired.courses,deletedCourseIds:desired.deletedCourseIds}).length===0;
}

export function courseSavePriority(coordinator,desired){
 const baseline=coordinator?.getBaseline();
 if(!baseline)return [];
 return planRecordChanges(baseline,{courses:desired.courses,deletedCourseIds:desired.deletedCourseIds})
  .filter(change=>!change.deleted).map(({kind,id})=>({kind,id}));
}

import {courseHoleCount} from './courseEntry.js';
export const isPracticeCourse=course=>course?.ratingStatus==='unrated';

// Use only the selected nine or eighteen holes, independently for every tee.
export function withPracticeRatings(course){
 if(!isPracticeCourse(course))return course;
 const count=courseHoleCount(course);
 return {...course,tees:(course.tees||[]).map(tee=>({...tee,slope:113,rating:(tee.holes||[]).filter(h=>Number(h.n)>=1&&Number(h.n)<=count).reduce((sum,h)=>sum+(Number(h.par)||0),0)}))};
}
export function setPracticeCourse(course,enabled){
 if(enabled===isPracticeCourse(course))return withPracticeRatings(course);
 if(enabled)return withPracticeRatings({...course,ratingStatus:'unrated',tees:(course.tees||[]).map(t=>({...t,publishedRatings:{rating:t.rating,slope:t.slope}}))});
 return {...course,ratingStatus:'rated',tees:(course.tees||[]).map(({publishedRatings,...t})=>({...t,rating:publishedRatings?.rating??'',slope:publishedRatings?.slope??''}))};
}
export function setCourseHoleCount(course,count){
 if(Number(count)===courseHoleCount(course))return course;
 return withPracticeRatings({...course,holeCount:Number(count),tees:(course.tees||[]).map(({publishedRatings,...t})=>({...t,rating:'',slope:''}))});
}

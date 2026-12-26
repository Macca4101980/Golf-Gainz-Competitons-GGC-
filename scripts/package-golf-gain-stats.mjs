import {copyFile} from 'node:fs/promises';
for(const name of ['statsEligibility.js','resultVisibility.js','competitionCourse.js']){
 await copyFile(new URL('../src/'+name,import.meta.url),
  new URL('../supabase/functions/ggc-golf-gain-stats/'+name,import.meta.url));
}

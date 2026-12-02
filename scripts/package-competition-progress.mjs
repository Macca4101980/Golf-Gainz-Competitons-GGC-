import {copyFile,readFile,mkdir} from 'node:fs/promises';
const target=new URL('../supabase/functions/ggc-competition-progress/',import.meta.url),seen=new Set();
await mkdir(target,{recursive:true});
async function include(name){if(seen.has(name))return;seen.add(name);const source=new URL('../src/'+name,import.meta.url),text=await readFile(source,'utf8');await copyFile(source,new URL(name,target));for(const match of text.matchAll(/from\s*['"]\.\/([^'"]+\.js)['"]/g))await include(match[1]);}
await include('competitionProgression.js');console.log('Packaged '+seen.size+' shared competition engines.');

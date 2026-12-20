import {build} from 'vite';
import {resolve} from 'node:path';
if(process.env.GGC_MOBILE_QA!=='true')process.exit(0);
// Test-only synthetic UI fixture: no production or test database credentials.
await build({root:resolve('scripts/mobile-qa'),base:'./',define:{
 'import.meta.env.VITE_SUPABASE_URL':'""','import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':'""','import.meta.env.VITE_SUPABASE_ANON_KEY':'""'
},plugins:[{name:'synthetic-scorecard-export',enforce:'pre',transform(code,id){
 if(!id.endsWith('/src/main.jsx'))return;
 return code.replace('function ScoreScreen(', 'export function ScoreScreen(')
  .replace(/const supabase=CLOUD\?createClient[^\n]+;/,`const supabase=statsQAClient;`)
  .replace("createRoot(document.getElementById('root')).render(<Root/>);",'')
  .replace("import React",`import {statsQAClient} from '${resolve('scripts/mobile-qa/client.js')}';\nimport React`);
}}],build:{outDir:resolve('dist/qa'),emptyOutDir:true,rollupOptions:{input:{index:resolve('scripts/mobile-qa/index.html'),frame:resolve('scripts/mobile-qa/frame.html')}}}});

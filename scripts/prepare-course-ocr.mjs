import {mkdir,copyFile} from 'node:fs/promises';
const target=new URL('../public/course-ocr/',import.meta.url);
await mkdir(new URL('core/',target),{recursive:true});
await mkdir(new URL('lang/',target),{recursive:true});
await mkdir(new URL('lang-legacy/',target),{recursive:true});
await copyFile(new URL('../node_modules/tesseract.js/dist/worker.min.js',import.meta.url),new URL('worker.min.js',target));
for(const file of ['tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','tesseract-core-relaxedsimd-lstm.wasm.js'])await copyFile(new URL('../node_modules/tesseract.js-core/'+file,import.meta.url),new URL('core/'+file,target));
await copyFile(new URL('../node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',import.meta.url),new URL('lang/eng.traineddata.gz',target));

for(const file of ['tesseract-core.wasm.js','tesseract-core-simd.wasm.js','tesseract-core-relaxedsimd.wasm.js'])await copyFile(new URL('../node_modules/tesseract.js-core/'+file,import.meta.url),new URL('core/'+file,target));
await copyFile(new URL('../node_modules/@tesseract.js-data/eng/4.0.0/eng.traineddata.gz',import.meta.url),new URL('lang-legacy/eng.traineddata.gz',target));

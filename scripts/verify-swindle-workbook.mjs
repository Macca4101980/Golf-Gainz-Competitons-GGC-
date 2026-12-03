import {readFileSync} from 'node:fs';
import {verifySwindleWorkbook,replaySwindleWorkbook} from '../src/swindleVerification.js';
if(!process.argv[2])throw Error('Pass the local extracted workbook JSON path. Keep private source data outside the repository.');
const workbook=JSON.parse(readFileSync(process.argv[2]));
const result=verifySwindleWorkbook(workbook);
console.log(JSON.stringify({source:workbook.source,checked:result.checked,differences:result.differences,seasonReplay:replaySwindleWorkbook(workbook)},null,2));

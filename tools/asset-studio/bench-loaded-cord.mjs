// Run all cases or pass part of a case name. JSON lines retain the
// material indices and the time of the peaks for comparison across runs.
import {auditCord,cordCases} from '../../src/experiments/construction/cord-audit.js';
const query=process.argv.slice(2).join(' ').toLowerCase();
for(const [name,options] of cordCases){
 if(!name.toLowerCase().includes(query))continue;
 const {history,...summary}=await auditCord(options);
 console.log(JSON.stringify({name,...summary}));
}

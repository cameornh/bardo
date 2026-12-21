import {runLoadStudy} from '../src/experiments/construction/load-study.js';
import {measureRodStrains} from '../src/experiments/rod-strain-audit.js';

self.onmessage=async({data:{shock,mass}})=>{
 try{
  const cases=[['Bare hitch',{}],['Uncrossed',{crossed:false}],['Wet green film',{finish:'wet'}],
   ['Shock',{shock}],['Extra passes',{extraPasses:6}],['Shock + extra',{shock,extraPasses:6}]];
  for(const [name,setup] of cases){
   const {records,...result}=runLoadStudy({...setup,mass});
   const check=await measureRodStrains(records);
   if(Math.abs(check.peak-result.peak)>1e-5)throw Error('Strain sample mismatch');
   self.postMessage({name,result,check,total:cases.length});
  }
  self.postMessage({done:true});
 }catch(error){
  self.postMessage({error:error.message});
 }
};

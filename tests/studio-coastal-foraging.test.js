import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site} from '../tools/coastal-recovery.mjs';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {gulfTideState} from '../src/asset-studio/coastal-climate.js';

test('a dated interval tracks the sun and tide once across midnight, even after reload',()=>{
 const batch=world(2187,150),split=world();
 const wind={speed:5,heading:65};
 const at=(dayOfYear,solarHour)=>({dayOfYear,solarHour,airTemperature:26});
 batch.step(2,at(150,20),wind,null,{dated:true});
 split.restore(JSON.parse(JSON.stringify(batch.snapshot())));
 batch.step(4,at(150,22),wind,null,{dated:true});
 for(let i=0;i<16;i++){
  const hour=22+i/4;
  split.step(.25,at(hour<24?150:151,hour%24),wind,null,{dated:true});
 }
 assert.deepEqual(batch.tide,gulfTideState(at(151,2),0,wind));
 for(const k of ['tide','resources','guilds','dunes','succession','insects','energyFlow']){
  assert.deepEqual(batch[k],split[k],k);
 }
});

test('blue crabs can probe a settled shell in grass but must locate a jetting scallop through cover',()=>{
 const e=world();
 const tryShell=(x,y,state,bedCanopy=1)=>{
  const crab={speciesId:'blue-crab',guild:'swimmingCrabs',x:0,y:.035,z:0,bedY:0,energy:.4};
  const shell={guild:'bayScallops',speciesId:'bay-scallop',foodSector:site,x,y,z:0,bedY:0,
   alive:true,state,width:.07,bedCanopy};
  const before=e.foodAt(shell.guild,site);
  const caught=consumePrey(crab,shell,.3,{ecology:e,seaLevel:1});
  assert.equal(e.foodAt(shell.guild,site)<before,caught);
  return caught;
 };
 assert.equal(tryShell(.20,.015,'filter-feeding'),true);
 assert.equal(tryShell(.20,.015,'jet-swimming'),false);
 assert.equal(tryShell(.20,.10,'jet-swimming',.15),true);
 assert.equal(tryShell(.10,.30,'jet-swimming',.15),false);
 assert.equal(tryShell(.23,.015,'filter-feeding'),false);
});

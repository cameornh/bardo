import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {advanceInsects} from '../src/asset-studio/coastal-insects.js';
import {duneHunters} from '../src/asset-studio/coastal-dune-hunters.js';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function balanced(e){
 for(const value of Object.values(residuals(e)))close(value);
}

test('a visible beetle catch survives reload and replaces regional feeding once',()=>{
 const e=world(2187,245),meal=.000018;
 const a={speciesId:'racerunner',guild:'racerunners',energy:.3,x:0,y:.01,z:0};
 const p={speciesId:'tiger-beetle',guild:'tigerBeetles',x:0,y:.01,z:0,foodSector:site,airborne:true};
 const {tigerBeetles,racerunners}=e.guilds;
 assert.equal(consumePrey(a,p,.001,{ecology:e}),false);
 p.airborne=false;
 assert.ok(consumePrey(a,p,.001,{ecology:e}));
 assert.equal(p.alive,false);
 close(tigerBeetles-e.guilds.tigerBeetles,meal);
 close(e.guilds.racerunners-racerunners,.4*meal);
 const copy=world();
 copy.restore(e.snapshot());
 const b=copy.duneHunterBudgets;
 close(b.tigerBeetles.predators.racerunners,meal);
 close(b.racerunners.observed.tigerBeetles,meal);
 const before=copy.energyFlow.replacedFeeding;
 advance(copy,245,12,.25);
 advance(copy,245,12.25,1);
 close(copy.energyFlow.replacedFeeding-before,meal);
 assert.ok(b.tigerBeetles.catches.racerunners>0);
 close(b.tigerBeetles.catches.racerunners,b.racerunners.background.tigerBeetles);
 close(b.tigerBeetles.catches.ghostCrabs,copy.ghostCrabBudget.background.tigerBeetles);
 for(const k of duneHunters)close(copy.hopperBudget.background[k],b[k].background.beachHoppers);
 balanced(copy);
});

test('a beetle taking a nymph leaves the lizard feeding allowance intact',()=>{
 const e=world(2187,245),other=world(),kind='sand-field-cricket',key=kind+'.nymphs';
 close(e.recordPredation('tigerBeetles',kind,.001,'adults',site));
 close(e.recordPredation('tigerBeetles',kind,.001,'nymphs',site),1);
 other.restore(e.snapshot());
 other.foodPatches[key].cells[site].beetleHunts.paid=0;
 for(const sim of [e,other])advanceInsects(sim,.25,245,{airTemperature:27});
 const replaced=e.energyFlow.replacedFeeding-other.energyFlow.replacedFeeding;
 assert.ok(replaced>0);
 const delta=k=>other.duneHunterBudgets[k].background[key]-e.duneHunterBudgets[k].background[key];
 close(delta('tigerBeetles'),replaced);
 close(delta('racerunners'));
 balanced(e);
});

test('old saves divide edible biomass and outstanding meals only once',()=>{
 const e=world(),s=e.snapshot();
 delete s.duneHunterBudgets;
 for(const k of duneHunters)delete s.guilds[k];
 s.guilds.dunePredators=.82;
 s.mealCredits.dunePredators={beachHoppers:{amount:1e-6,remaining:.25}};
 e.restore(s);
 e.restore(e.snapshot());
 assert.equal(e.guilds.dunePredators,undefined);
 for(const k of duneHunters){
  close(e.guilds[k]-.02,.4);
  close(e.mealCredits[k].beachHoppers.amount,5e-7);
 }
 balanced(e);
});

test('food shortages reduce both hunters and neither repopulates an empty stock',()=>{
 const control=world(2187,245),short=world(2187,245);
 for(let i=0;i<24;i++){
  for(const k of ['beachHoppers','sandGnats','kelpFlies'])short.transfer(k,null,5,0);
  for(const e of [control,short])advance(e,245,i,1);
 }
 balanced(short);
 for(const k of duneHunters){
  assert.ok(short.guilds[k]<control.guilds[k]);
  const e=world(2187,245);
  e.transfer(k,null,5,0);
  for(let d=0;d<14;d++)for(let i=0;i<24;i+=6)advance(e,245+d,i,6);
  close(e.guilds[k],.02);
  assert.equal(e.targetCount(k,100),0);
  assert.ok(e.guilds[duneHunters.find(x=>x!==k)]>.02);
  balanced(e);
 }
});

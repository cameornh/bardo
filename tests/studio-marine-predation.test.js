import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,world} from '../tools/coastal-recovery.mjs';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const links=[
 ['spottedSeatrout','surfFish','spotted-seatrout'],
 ['southernFlounder','surfFish','southern-flounder'],
 ['royalTerns','surfFish','royal-tern'],
 ['redDrum','swimmingCrabs','red-drum'],
 ['rays','swimmingCrabs','atlantic-stingray'],
 ['coastalSharks','swimmingCrabs','bonnethead-shark']
];
const sites=['gulf:0','gulf:1'];
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const budget=(e,k)=>e.hunterBudgets[k]??e.seabirdBudgets[k]??e.swimmingCrabBudget;
function audit(e){
 for(const [hunter,source] of links){
  const prey=budget(e,source),b=budget(e,hunter);
  close(prey.predators[hunter]??0,b.observed[source]??0);
  close(prey.catches[hunter],b.background[source]);
 }
 for(const k in e.hunterBudgets){
  for(const v of Object.values(e.hunterBalance(k)))close(v);
  assert.ok(e.hunterBudgets[k].respiration>0);
 }
 close(e.swimmingCrabBalance());
 close(e.marineBalance());
}
function strike(e,[guild,source,speciesId],i){
 const site=sites[i],origin=sites[1-i];
 const hunter={guild,speciesId,len:.45,energy:.4,x:0,y:0,z:0,foodSector:origin};
 const prey={guild:source,len:.11,x:.01,y:0,z:0,bedY:0,foodSector:site};
 const before=e.foodAt(source,site),other=e.foodAt(source,origin);
 const amount=.1*hourlyLocalMeal(e,guild,source,site);
 if(source==='surfFish' && guild!=='royalTerns'){
  assert.equal(consumePrey({...hunter,len:.22},prey,.28,{ecology:e}),false);
 }
 assert.ok(amount>0 && consumePrey(hunter,prey,.28,{ecology:e}),guild);
 assert.equal(consumePrey({...hunter,digestUntil:0},prey,.28,{ecology:e}),false);
 close(before-e.foodAt(source,site),amount*PATCH_COUNT);
 close(other,e.foodAt(source,origin));
 return amount;
}
test('shared prey claims survive a move and reload and settle only once',()=>{
 const e=world(788,245),copy=world(788,245);
 let paid=0;
 for(const i of [0,1])for(const link of links)paid+=strike(e,link,i);
 copy.restore(e.snapshot());
 for(const sim of [e,copy])for(let i=0;i<3;i++){
  sim.step(1);
  close(sim.energyFlow.replacedFeeding,paid);
  audit(sim);
 }
 assert.deepEqual(e.hunterBudgets,copy.hunterBudgets);
});

test('scarce prey in two adjacent stretches under three visit schedules',t=>{
 const arms=[0,1,2].map(()=>world(788,245));
 let peak=0;
 for(let tick=0;tick<288;tick++){
  for(const [mode,e] of arms.entries()){
   if(tick<96 && tick%4===0)for(const site of sites)for(const k of ['surfFish','swimmingCrabs']){
    e.transfer(k,null,(e.foodAt(k,site)-.02)*.65/PATCH_COUNT,0,undefined,site);
   }
   if(tick<96 && (mode===2 || mode===1 && tick%48<8))
    for(const link of links)strike(e,link,tick%2);
   advance(e,245+Math.floor(tick/96),tick%96/4,.25);
   if(mode)for(const site of sites)for(const k of ['surfFish','swimmingCrabs','sedimentFood',...links.map(l=>l[0])])
    peak=Math.max(peak,Math.abs(e.foodAt(k,site)/arms[0].foodAt(k,site)-1));
  }
 }
 let drift=0;
 for(const e of arms){
  audit(e);
  for(const [hunter,key] of links){
   const intake=b=>(b.observed[key]??0)+b.background[key];
   drift=Math.max(drift,Math.abs(intake(budget(e,hunter))/intake(budget(arms[0],hunter))-1));
  }
 }
 t.diagnostic(JSON.stringify({peak,drift,captures:arms.map(e=>e.energyFlow.captures)}));
 assert.ok(peak<.01 && drift<.001);
});

test('overflow is exported and older saves keep their unattributed totals',()=>{
 const e=world(788,245);
 e.step(6);
 const old=e.snapshot();
 for(const b of Object.values(old.hunterBudgets)){
  for(const key of ['predators','catches','sediment','carcasses','assimilated'])delete b[key];
 }
 const copy=world();
 copy.restore(old);
 const surf=copy.hunterBudgets.surfFish;
 close(surf.priorPredation,surf.predation);
 assert.ok(surf.priorPredation>0);
 const b=copy.hunterBudgets.spottedSeatrout;
 const {overflow,waste}=b;
 copy.resources.sedimentFood=5;
 assert.ok(copy.recordPredation('spottedSeatrout','surfFish',.001)>0);
 assert.ok(b.waste>waste);
 close(b.overflow-overflow,b.waste-waste);
 copy.step(1);
 for(const k in copy.hunterBudgets)for(const v of Object.values(copy.hunterBalance(k)))close(v);
});

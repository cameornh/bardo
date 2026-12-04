import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,world,residuals} from '../tools/coastal-recovery.mjs';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {PATCH_COUNT,mealChannel} from '../src/asset-studio/coastal-food.js';
import {feedingRates,hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';

const sites=['gulf:0','gulf:1'],source='tigerBeetles';
const hunters=['racerunners','ghostCrabs'];
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const budget=(e,k)=>e.duneHunterBudgets[k]??e.ghostCrabBudget;
function audit(e){
 for(const k of hunters){
  const b=budget(e,k),prey=budget(e,source);
  close(prey.predators[k]??0,b.observed[source]??0);
  close(prey.catches[k],b.background[source]);
 }
 for(const v of Object.values(residuals(e)))close(v);
}
function catchAt(e,guild,i,climate){
 const activity=k=>climate?e.activity(k,climate,{speed:5}):1;
 const hunter={guild,activity:activity(guild),energy:.4,x:0,y:0,z:0,foodSector:sites[1-i]};
 const prey={guild:source,activity:activity(source),x:.01,y:0,z:0,foodSector:sites[i]};
 const ok=consumePrey(hunter,prey,.3,{ecology:e});
 if(ok){
  assert.equal(consumePrey(hunter,{...prey,alive:true},.3,{ecology:e}),false);
  assert.equal(consumePrey({...hunter,digestUntil:0},prey,.3,{ecology:e}),false);
 }
 return ok;
}

test('only exposed beetles within reach can be caught',()=>{
 const e=world();
 for(const guild of hunters){
  const a={guild,x:0,y:0,z:0};
  for(const props of [{activity:.1},{airborne:true},{state:'wind-sheltering'},{state:'resting'},{state:'burrowed'},{x:.3},{y:.2}]){
   assert.equal(consumePrey(a,{guild:source,x:0,y:0,z:0,foodSector:sites[0],...props},.3,{ecology:e}),false);
  }
 }
 close(e.energyFlow.captures);
});

test('each hunter pays in the prey stretch and settles once across a reload',()=>{
 const e=world(788,245),copy=world();
 let paid=0;
 for(const i of [0,1])for(const guild of hunters){
  const site=sites[i],other=sites[1-i],b=budget(e,guild);
  const amount=hourlyLocalMeal(e,guild,source,site)*(guild==='racerunners'?.5:1/6);
  const gain=guild==='racerunners'?.4:.48,cost=guild==='racerunners'?.16:.15;
  const before=e.foodAt(source,site),away=e.foodAt(source,other),growth=e.foodAt(guild,site);
  const litter=e.cycles.detritusPool,resp=b.respiration;
  assert.ok(catchAt(e,guild,i));
  close(before-e.foodAt(source,site),amount*PATCH_COUNT);
  close(away,e.foodAt(source,other));
  close(e.foodAt(guild,site)-growth,amount*PATCH_COUNT*gain);
  close(b.respiration-resp,amount*cost);
  close(e.cycles.detritusPool-litter,amount*(1-gain-cost));
  close(e.foodPatches[source].cells[site][mealChannel(guild)].paid,amount*PATCH_COUNT);
  paid+=amount;
 }
 copy.restore(e.snapshot());
 for(const sim of [e,copy])for(let i=0;i<3;i++){
  advance(sim,245,12+i,1);
  close(sim.energyFlow.replacedFeeding,paid);
  audit(sim);
 }
 assert.deepEqual(e.duneHunterBudgets,copy.duneHunterBudgets);
});

test('full litter pool exports the unretained share',()=>{
 for(const guild of hunters){
  const e=world(788,245);
  e.cycles.detritusPool=3.2;
  assert.ok(catchAt(e,guild,0));
  const b=budget(e,guild);
  close(e.energyFlow.recycled);
  close(e.energyFlow.exported,b.waste+b.respiration);
  close(e.energyFlow.exported+e.energyFlow.assimilated,b.observed[source]);
 }
});

test('local beetle shortages with absent, occasional and frequent visits',t=>{
 const arms=[0,1,2].map(()=>world(788,245));
 let peak=0,drift=0;
 for(let tick=0;tick<288;tick++){
  for(const [mode,e] of arms.entries()){
   if(tick<96 && tick%4===0)for(const site of sites){
    e.transfer(source,null,(e.foodAt(source,site)-.02)*.65/PATCH_COUNT,0,undefined,site);
   }
   if(tick<96 && (mode===2 || mode===1 && (tick+12)%48<8))
    for(const guild of hunters)catchAt(e,guild,tick%2,{dayOfYear:245,solarHour:tick/4,airTemperature:28});
   advance(e,245+Math.floor(tick/96),tick%96/4,.25);
   if(mode)for(const site of sites)for(const k of [source,'detritusPool',...hunters])
    peak=Math.max(peak,Math.abs(e.foodAt(k,site)/arms[0].foodAt(k,site)-1));
  }
 }
 for(const e of arms){
  audit(e);
  for(const k of hunters){
   const intake=b=>(b.observed[source]??0)+b.background[source];
   drift=Math.max(drift,Math.abs(intake(budget(e,k))/intake(budget(arms[0],k))-1));
  }
 }
 const captures=arms.map(e=>e.energyFlow.captures);
 t.diagnostic(JSON.stringify({peak,drift,captures}));
 assert.ok(captures[2]>captures[1] && captures[1]>0);
 assert.ok(peak<.01 && drift<.001);
});

test('shelter lowers background exposure without reducing unrelated prey',()=>{
 const e=world(788,245);
 const rates=activity=>feedingRates(e.resources,e.guilds,e,1,false,1,0,1,1,
  {racerunners:1,tigerBeetles:activity});
 const open=rates(1),hidden=rates(.1);
 for(const guild of hunters){
  assert.ok(open.duneCatches[source][guild]>0);
  close(hidden.duneCatches[source][guild],.1*open.duneCatches[source][guild]);
  close(hidden.hopperCatches[guild],open.hopperCatches[guild]);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals} from '../tools/coastal-recovery.mjs';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {dietFor} from '../src/asset-studio/coastal-diets.js';

const birds={laughingGulls:'ghostCrabs',royalTerns:'surfFish'};
const sites=['gulf:0','gulf:1'];
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,`${x} vs ${y}`);
function catchAt(e,guild,prey,foodSector){
 return consumePrey({guild,energy:.4},{guild:prey,foodSector,alive:true},.30,{ecology:e});
}

function compare(shortage,t){
 const arms=['unloaded','intermittent','continuous'].map(mode=>{
  const e=world(788,145);
  if(shortage)for(const guild in birds)for(const prey in dietFor(guild))e.transfer(prey,null,5,0);
  return {mode,e,peak:{},caught:{laughingGulls:0,royalTerns:0}};
 });
 const control=arms[0].e;
 for(let tick=0;tick<192;tick++){
  for(const {mode,e,peak,caught} of arms){
   if(mode==='continuous'||mode==='intermittent'&&tick%96<12){
    for(const guild in birds)if(catchAt(e,guild,birds[guild],sites[tick%2]))caught[guild]++;
   }
   advance(e,145+Math.floor(tick/96),tick%96/4,.25);
   for(const key of [...Object.keys(birds),...Object.values(birds),'duneNutrients','detritusPool'])for(const site of sites){
    peak[key]=Math.max(peak[key]??0,Math.abs(e.foodAt(key,site)/control.foodAt(key,site)-1));
   }
  }
 }
 for(const {mode,e,peak,caught} of arms)t.diagnostic(JSON.stringify({shortage,mode,peak,caught,broods:Object.keys(birds).map(k=>{
  const {laid,chickLoss,fledged}=e.seabirdBudgets[k];return {laid,chickLoss,fledged};
 })}));
 return arms;
}

test('gull and tern catches replace local feeding and provision the same broods across visits',t=>{
 const normal=compare(false,t),short=compare(true,t);
 for(const arms of [normal,short])for(const {mode,e,peak,caught} of arms){
  for(const v of Object.values(residuals(e)))close(v,0);
  for(const guild in birds){
   if(mode!=='unloaded'&&arms===normal)assert.ok(caught[guild]>0);
   const b=e.seabirdBudgets[guild];
   for(const v of Object.values(e.seabirdBalance(guild)))close(v,0);
   close(b.guano+b.litter+b.overflow+b.carcasses+b.sediment,b.waste+b.mortality+b.eggLoss+b.chickLoss);
   for(const metric of ['laid','hatched','chickLoss','fledged']){
    const baseline=arms[0].e.seabirdBudgets[guild][metric];
    assert.ok(Math.abs(b[metric]-baseline)<.001*baseline+1e-10,metric);
   }
  }
  assert.ok(Object.values(peak).every(x=>x<.0001));
 }
 for(const guild in birds){
  const fed=normal[0].e.seabirdBudgets[guild],hungry=short[0].e.seabirdBudgets[guild];
  assert.ok(hungry.laid<fed.laid && hungry.chickLoss>fed.chickLoss && hungry.fledged<fed.fledged);
 }
});

test('each food source pays into its own stretch and preserves outstanding meals on reload',()=>{
 const e=world(788,145),copy=world(788,145);
 const [here,next]=sites;
 for(const guild in birds)for(const prey in dietFor(guild)){
  const keys=[prey,guild,'duneNutrients','detritusPool'];
  const before=keys.map(k=>e.foodAt(k,here)),neighbor=keys.map(k=>e.foodAt(k,next));
  const fed=prey==='wrack'?e.feedLocal(guild,prey,here,.001,.1):catchAt(e,guild,prey,here);
  assert.ok(fed,prey);
  const spent=before[0]-e.foodAt(prey,here);
  assert.ok(spent>0 && spent<before[0]*.05,prey);
  close(e.foodAt(guild,here)-before[1],spent*.35);
  close(e.foodAt('duneNutrients',here)-before[2]+e.foodAt('detritusPool',here)-before[3],spent*.65);
  keys.forEach((k,i)=>close(e.foodAt(k,next),neighbor[i]));
 }
 copy.restore(e.snapshot());
 for(const sim of [e,copy])advance(sim,145,12,.25);
 assert.deepEqual(copy.seabirdBudgets,e.seabirdBudgets);
 for(const guild in birds)for(const prey in dietFor(guild))assert.deepEqual(copy.foodPatches[prey],e.foodPatches[prey]);
});

test('unobserved feeding follows available prey and returns more nutrients while roosting',()=>{
 const e=world(788,145);
 for(const guild in birds)for(const prey in dietFor(guild))changeFood(e,prey,sites[0],-1);
 assert.equal(catchAt(e,'royalTerns','surfFish',sites[0]),false);
 advance(e,145,0,.25);
 for(const key of [...Object.keys(birds),'duneNutrients','detritusPool'])assert.ok(e.foodAt(key,sites[1])>e.foodAt(key,sites[0]),key);
 const night=e.externalState.avianRoostBoost;
 advance(e,145,12,.25);
 assert.ok(night>e.externalState.avianRoostBoost);
});

test('gulls feeding on stranded wrack return guano before litter decays',()=>{
 const e=world(788,145);
 e.insects['sand-field-cricket']={eggs:0,nymphs:0,adults:0};
 e.depositFood('wrack',sites[0],.012);
 const contrast=k=>e.foodAt(k,sites[0])-e.foodAt(k,sites[1]);
 close(contrast('duneNutrients'),0);
 advance(e,145,8,.25);
 assert.ok(contrast('laughingGulls')>0);
 assert.ok(contrast('duneNutrients')>0);
 close(contrast('duneFloraVigor'),0);
});

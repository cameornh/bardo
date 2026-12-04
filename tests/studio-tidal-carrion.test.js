import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {advanceRemains,exposedShare,submergedShare} from '../src/asset-studio/coastal-carrion.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`);
const feeders=['ghostCrabs','hermitCrabs','beachHoppers','kelpFlies','laughingGulls'];

test('deaths at sea return tissue to the local bed, including birds over deep water',()=>{
 for(const k of ['hermitCrabs','royalTerns','laughingGulls','ghostCrabs']){
  const e=world(788,152),bed=e.resources.sedimentFood,remote=e.foodAt('sedimentFood','bay:4'),litter=e.cycles.detritusPool;
  assert.equal(e.recordDeath(k,'senescence',false,site,.8),0);
  const mass=e.energyFlow.withdrawn;
  assert.ok(mass>0);
  near(e.cycles.detritusPool,litter);
  near(e.resources.sedimentFood-bed,mass);
  near(e.foodAt('sedimentFood','bay:4'),remote);
  if(e.seabirdBudgets[k])near(e.seabirdBudgets[k].sediment,mass);
  near(e.marineBalance(),0);
 }
});

test('inundation reaches the swash before the upper beach',()=>{
 const flood={effectiveDatumM:.32},ebb={effectiveDatumM:-.32};
 for(const k of ['hermitCrabs','fiddlerCrabs','shorebirds','royalTerns','laughingGulls']){
  assert.ok(submergedShare(k,flood)>submergedShare(k,ebb));
  assert.ok(submergedShare(k,flood)>submergedShare('ghostCrabs',flood));
 }
 assert.ok(submergedShare('royalTerns',ebb)>.4);
});

// Sample real placements and let the AI choose its own meals. Advance the age
// of a subset to the end of life so the test doesn't require years of frames.
function trial(seed,hour,period){
 const e=world(seed,152),sim=new CoastalFaunaSim(seed),land=new Wetland(seed);
 for(let i=0;i<hour;i++)advance(e,152,i,1);
 const level=e.tide.effectiveDatumM;
 sim.ecology=e;
 sim.bioHours=e.ecoHours;
 sim.spawnSector(0,land);
 sim.agents=sim.agents.filter(a=>exposedShare(a.guild)!=null||a.guild==='kelpFlies');
 let wet=0,dry=0,wetCrabs=0,wetBirds=0;
 for(const [i,a] of sim.agents.entries()){
  if(a.guild==='royalTerns'||a.guild==='fiddlerCrabs'||i%5===0){
   a.age=a.maxAge-.001;
   if(land.height(a.x,a.z)<level-.02){
    wet++;
    if(a.guild.endsWith('Crabs'))wetCrabs++;
    if(e.seabirdBudgets[a.guild])wetBirds++;
   }else dry++;
  }
 }
 advance(e,152,hour,.0064);
 sim.step(0,land,null,{seaLevel:level},e);
 const f=e.energyFlow;
 assert.equal(f.deaths,wet+dry);
 assert.equal(sim.carcasses.length+sim.hiddenRemains.length,dry);
 const initial=f.carrion;
 let feedingFrames=0;
 // Everyone ages on the same ecological clock. In gaps the same finite
 // remains continue to feed unattended scavengers.
 for(let i=0;i<150;i++){
  advance(e,152,hour+i*.0064,.0064);
  if(period && i%period===0){
   sim.step(.08,land,null,{seaLevel:e.tide.effectiveDatumM},e);
   if(sim.carcasses.some(c=>c.portions))feedingFrames++;
  }else{
   advanceRemains(sim,0,.0064);
   sim.bioHours=e.ecoHours;
  }
 }
 advance(e,152,hour+.96,10);
 advanceRemains(sim,0,10);
 near(f.carrion,0);
 for(const err of Object.values(residuals(e)))near(err,0);
 near(f.withdrawn,f.assimilated+f.exported+f.recycled+f.carrion);
 const intake=(e.hopperBudget.scavenged??0)+[e.ghostCrabBudget,e.shoreCrabBudgets.hermitCrabs,
  e.flierBudgets.kelpFlies,e.seabirdBudgets.laughingGulls].reduce((s,b)=>s+(b.observed.carrion??0),0);
 return {level,wetCrabs,wetBirds,feedingFrames,initial,intake,stocks:feeders.map(k=>e.foodAt(k,site))};
}
test('free shoreline encounters across visit schedules and tidal phases',t=>{
 let encounters=0;
 for(const seed of [788,2187])for(const hour of [4,10]){
  const absent=trial(seed,hour,0);
  if(hour===4)assert.ok(absent.wetCrabs>0 && absent.wetBirds>0);
  else assert.equal(absent.wetCrabs,0);
  for(const period of [8,1]){
   const run=trial(seed,hour,period);
   near(run.initial,absent.initial);
   encounters+=run.feedingFrames;
   const drift=run.stocks.map((v,i)=>v-absent.stocks[i]);
   const maxShift=Math.max(...drift.map((d,i)=>Math.abs(d)/absent.stocks[i]));
   const mealShift=Math.abs(run.intake-absent.intake)/absent.intake;
   t.diagnostic(JSON.stringify({seed,hour,period,level:run.level,maxShift,mealShift}));
   assert.ok(maxShift<.01);
   assert.ok(mealShift<.005);
  }
 }
 assert.ok(encounters>0);
});

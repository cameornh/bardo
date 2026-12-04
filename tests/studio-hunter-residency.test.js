import {Wetland} from '../src/asset-studio/wetland.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {FishNeighborhood} from '../src/asset-studio/fish-swimming.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {dietFor,hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {hunterYield} from '../src/asset-studio/coastal-hunter-budget.js';
import {PATCH_COUNT,FAUNA_SECTOR_M} from '../src/asset-studio/coastal-food.js';
import {world,residuals} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=245,wind={speed:3,heading:65};
const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
const hunters=['redDrum','spottedSeatrout','southernFlounder','surfFish'];
const sites=['gulf:0','gulf:1'];
const prey=['baitfish','pinfish','seagrassShrimp','swimmingCrabs','moleCrabs','coquinaClams','hermitCrabs'];
function setup(mode){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),e=world(seed,day);
 e.liveCalendar=true;
 for(let i=0;i<2;i++)sim.spawnSector(i,land,'gulf');
 const group=(...keys)=>sim.agents.filter(a=>keys.includes(a.guild));
 const fish=group(...hunters),food=group(...prey);
 const ctx={land,windSpd:3,windX:3,windZ:0,alongWorldFn,worldAtShoreFn:worldAtShore,
  waterHeightAtFn:()=>ctx.seaLevel+.08*Math.sin(ctx.time*1.2),elapsedHours:.1/frames,
  fishNeighborhood:new FishNeighborhood(),time:1,seaLevel:0,ecology:e,
  forageFish:group('baitfish','pinfish'),shrimp:group('seagrassShrimp'),swimmingCrabs:group('swimmingCrabs'),
  moleCrabs:group('moleCrabs'),snails:group('hermitCrabs','coquinaClams'),raysAndSharks:[],
  onDeath:(a,cause)=>e.recordDeath(a.guild,cause,false,a.foodSector)};
 // Concentrate a mixed prey bed around the boundary. Hunters choose targets
 // and must swim into striking range. Hold prey fixed to isolate pursuit and accounting.
 function place(a,d,u){
  [a.x,a.z]=worldAtShore(land,d,FAUNA_SECTOR_M+u);
  a.bedY=land.height(a.x,a.z);
  a.y=a.bedY+.08;
  a.visibility=1;
  a.foodSector=sites[Number(u>=0)];
 }
 fish.forEach((a,i)=>{
  a.homeAlong=FAUNA_SECTOR_M;
  a.homeD=-9;
  a.energy=.52;
  a.satiation=.15;
  place(a,-7-i%7,i%2?1:-1);
 });
 food.forEach((a,i)=>place(a,-6-i*7%11,(i*17%53-26)*.31));
 return {mode,e,ctx,fish,food,peak:{},crossings:0};
}
function hunt(arm){
 const {ctx,fish,food}=arm;
 ctx.fishNeighborhood.clear();
 for(const a of food)if(a.alive!==false && a.guild==='baitfish')ctx.fishNeighborhood.add(a);
 for(const a of fish)if(a.alive!==false){
  const key='gulf:'+Math.floor(alongWorldFn(ctx.land,a.x,a.z)/FAUNA_SECTOR_M);
  if(key!==a.foodSector)arm.crossings++;
  a.foodSector=key;
  updateAgentAI(a,1/hz,ctx);
 }
}
function compare(t,shortage){
 const arms=['unloaded','visits','resident'].map(setup);
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  for(const arm of arms){
   const {e,mode,ctx}=arm,c=ctx.land.climate;
   c.dayOfYear=day+Math.floor((6+tick/10)/24);
   c.solarHour=hour+.05;
   if(tick<240){
    if(shortage && tick%10===0)for(const site of sites)e.transfer('baitfish',null,1,0,undefined,site);
    if(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20)){
     ctx.seaLevel=e.forcing(c,wind).tide.effectiveDatumM;
     for(let j=0;j<frames;j++){
      ctx.time=(tick*frames+j)/hz;
      hunt(arm);
     }
    }
   }
   e.step(.1,c,wind);
   for(const key of [...hunters,...prey,'sedimentFood'])for(const site of sites){
    const delta=e.foodAt(key,site)/arms[0].e.foodAt(key,site)-1;
    arm.peak[key]=Math.max(arm.peak[key]??0,Math.abs(delta));
   }
   if(tick===239)arm.low=e.foodAt('baitfish',sites[0]);
  }
 }
 for(const {mode,e,peak,crossings,low,fish} of arms){
  const meals=hunters.map(k=>e.hunterBudgets[k].observed);
  const catches=fish.reduce((n,a)=>n+(a.captures??0),0);
  const end=e.foodAt('baitfish',sites[0]);
  t.diagnostic(JSON.stringify({speed,shortage,mode,peak,crossings,low,end,catches}));
  assert.equal(catches,e.energyFlow.captures);
  if(mode!=='unloaded'){
   assert.ok(crossings>0 && catches>0);
   for(const meal of meals)assert.ok(meal.baitfish>0 && sum(meal)>meal.baitfish);
  }
  for(const [key,value] of Object.entries(peak))assert.ok(value<.01,key+' '+value);
  if(shortage)assert.ok(end>2*low);
  for(const k of hunters){
   const intake=b=>sum(b.observed)+sum(b.background);
   const ratio=intake(e.hunterBudgets[k])/intake(arms[0].e.hunterBudgets[k]);
   assert.ok(Math.abs(ratio-1)<.001,k+' '+ratio);
  }
  for(const v of [...Object.values(residuals(e)),...Object.values(e.baitfishBalance()),...hunters.flatMap(k=>Object.values(e.hunterBalance(k)))])assert.ok(Math.abs(v)<1e-9,String(v));
 }
 return arms;
}
const sum=o=>Object.values(o).reduce((s,v)=>s+v,0);
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);

test('free hunting across two stretches, prey shortage and recovery',t=>{
 const control=compare(t,false),scarce=compare(t,true);
 for(const i of [1,2]){
  const share=arm=>{
   const meals=hunters.map(k=>arm.e.hunterBudgets[k].observed);
   return meals.reduce((n,m)=>n+m.baitfish,0)/meals.reduce((n,m)=>n+sum(m),0);
  };
  assert.ok(share(scarce[i])<share(control[i]));
  assert.ok(Math.abs(scarce[i].e.foodAt('baitfish',sites[0])/control[i].e.foodAt('baitfish',sites[0])-1)<.01);
 }
});

test('cross-boundary catches and deaths settle once after restoration',()=>{
 const e=world(seed,day),copy=world(seed,day),[origin,site]=sites;
 let consumed=0,loss=0;
 for(const guild of hunters){
  for(const source of Object.keys(dietFor(guild))){
   const keys=[source,guild,'sedimentFood'];
   const stocks=where=>keys.map(k=>e.foodAt(k,where));
   const before=stocks(site),other=stocks(origin);
   const amount=.1*hourlyLocalMeal(e,guild,source,site);
   assert.ok(amount>0);
   const hunter={guild,energy:.5,x:0,z:0,foodSector:origin};
   const target={guild:source,x:.01,z:0,foodSector:site};
   assert.ok(consumePrey(hunter,target,.28,{ecology:e}));
   const after=stocks(site);
   close(before[0]-after[0],amount*PATCH_COUNT);
   close(after[1]-before[1],amount*hunterYield*PATCH_COUNT);
   close(after[2]-before[2],amount*(1-hunterYield)*PATCH_COUNT);
   stocks(origin).forEach((v,i)=>close(v,other[i]));
   consumed+=amount;
  }
  e.recordDeath(guild,'starvation',false,site);
  const mortality=e.hunterBudgets[guild].mortality;
  assert.ok(mortality>0 && mortality<.0001);
  loss+=mortality;
 }
 copy.restore(e.snapshot());
 for(const sim of [e,copy])for(let i=0;i<2;i++){
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,consumed);
  close(sim.energyFlow.replacedMortality,loss);
  for(const guild of hunters)for(const v of Object.values(sim.hunterBalance(guild)))close(v,0);
 }
 assert.deepEqual(e.hunterBudgets,copy.hunterBudgets);
});

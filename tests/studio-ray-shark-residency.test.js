import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {FAUNA_SECTOR_M} from '../src/asset-studio/coastal-food.js';
import {world,residuals} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=245,wind={speed:3,heading:65};
const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
const hunters=['rays','coastalSharks'],sites=['gulf:0','gulf:1'];
const stocks=[...hunters,'seagrassShrimp','swimmingCrabs','coquinaClams','bedWorms','sedimentFood'];
function setup(mode){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),e=world(seed,day);
 e.liveCalendar=true;
 for(let i=0;i<2;i++)sim.spawnSector(i,land,'gulf');
 const group=(...keys)=>sim.agents.filter(a=>keys.includes(a.guild));
 const ctx={land,windSpd:3,windX:3,windZ:0,alongWorldFn,worldAtShoreFn:worldAtShore,
  waterHeightAtFn:()=>ctx.seaLevel+.08*Math.sin(ctx.time*1.2),elapsedHours:.1/frames,
  time:1,seaLevel:0,ecology:e,shrimp:group('seagrassShrimp'),swimmingCrabs:group('swimmingCrabs'),
  raysAndSharks:group(...hunters),onDeath:(a,cause)=>e.recordDeath(a.guild,cause,false,a.foodSector)};
 // Start a mixed bed at the seam. Animals then move freely, including the prey.
 function place(a,d,u){
  a.homeAlong=FAUNA_SECTOR_M+u;
  a.homeD=d;
  [a.x,a.z]=worldAtShore(land,d,a.homeAlong);
  a.homeX=a.shelterX=a.x;
  a.homeZ=a.shelterZ=a.z;
  a.bedY=land.height(a.x,a.z);
  a.y=a.bedY+.06;
  a.visibility=1;
  a.foodSector=sites[Number(u>=0)];
 }
 ctx.raysAndSharks.forEach((a,i)=>{
  a.energy=.45;
  a.satiation=.1;
  place(a,-10-i,i%2?1:-1);
 });
 const prey=[...ctx.shrimp,...ctx.swimmingCrabs];
 prey.forEach((a,i)=>place(a,-9-i*7%13*.32,(i*17%41-20)*.15));
 return {mode,e,ctx,agents:[...prey,...ctx.raysAndSharks],peak:{},crossings:[0,0]};
}
function hunt(arm){
 const {ctx,agents}=arm;
 for(const a of agents)if(a.alive!==false){
  const along=alongWorldFn(ctx.land,a.x,a.z);
  const key='gulf:'+Math.floor(along/FAUNA_SECTOR_M);
  if(key!==a.foodSector)arm.crossings[Number(hunters.includes(a.guild))]++;
  a.foodSector=key;
  a.bedCanopy=ctx.ecology.canopyAt(key,a.bedY,along);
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
    if(shortage && tick%10===0)for(const site of sites)e.transfer('swimmingCrabs',null,1,0,undefined,site);
    if(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20)){
     ctx.seaLevel=e.forcing(c,wind).tide.effectiveDatumM;
     for(let j=0;j<frames;j++){
      ctx.time=(tick*frames+j)/hz;
      hunt(arm);
     }
    }
   }
   e.step(.1,c,wind);
   for(const key of stocks)for(const site of sites){
    const delta=e.foodAt(key,site)/arms[0].e.foodAt(key,site)-1;
    arm.peak[key]=Math.max(arm.peak[key]??0,Math.abs(delta));
   }
   if(tick===239)arm.low=e.foodAt('swimmingCrabs',sites[0]);
  }
 }
 for(const {mode,e,peak,crossings,low,ctx} of arms){
  const meals=hunters.map(k=>e.hunterBudgets[k].observed);
  const end=e.foodAt('swimmingCrabs',sites[0]);
  const worst=Math.max(...[...Object.values(residuals(e)),...hunters.flatMap(k=>Object.values(e.hunterBalance(k)))].map(Math.abs));
  assert.ok(worst<1e-9,String(worst));
  if(mode!=='unloaded'){
   assert.ok(crossings.every(n=>n>0));
   // A successful mobile catch can fill the ray before it encounters shrimp.
   assert.ok(meals[0].coquinaClams>0 && meals[0].bedWorms>0);
   assert.ok(meals[0].seagrassShrimp>0 || meals[0].swimmingCrabs>0);
   for(const [key,value] of Object.entries(peak)){
    const limit=shortage?.035:hunters.includes(key)?.015:.003;
    assert.ok(value<limit,key+' '+value);
   }
  }
  t.diagnostic(JSON.stringify({speed,shortage,mode,peak,crossings,low,end,meals,worst}));
 }
 return arms;
}
test('rare patrols across two stretches with mobile prey and temporary crab loss',t=>{
 const normal=compare(t,false),scarce=compare(t,true);
 for(const [i,arm] of scarce.entries()){
  const control=normal[i];
  assert.ok(arm.low<.65*control.low);
  assert.ok(Math.abs(arm.e.foodAt('swimmingCrabs',sites[0])/control.e.foodAt('swimmingCrabs',sites[0])-1)<.04);
  if(i){
   const crabs=a=>hunters.reduce((s,k)=>s+(a.e.hunterBudgets[k].observed.swimmingCrabs??0),0);
   assert.ok(crabs(arm)<crabs(control));
   const shrimp=a=>a.e.hunterBudgets.rays.observed.seagrassShrimp??0;
   assert.ok(shrimp(arm)>0 && shrimp(arm)>=shrimp(control));
  }
 }
});

test('a bonnethead must descend into reach before taking a crab',()=>{
 const {ctx}=setup('resident');
 const shark=ctx.raysAndSharks.find(a=>a.guild==='coastalSharks');
 const crab=ctx.swimmingCrabs[0];
 ctx.seaLevel=.5;
 ctx.swimmingCrabs=[crab];
 ctx.shrimp=[];
 Object.assign(shark,{energy:.1,satiation:0,y:-.1,yaw:0,speed:.7,fear:0});
 Object.assign(crab,{x:shark.x,z:shark.z,bedCanopy:0,bedY:shark.bedY,y:shark.bedY+.035});
 assert.ok(shark.y-crab.y>.3);
 updateAgentAI(shark,1/hz,ctx);
 assert.equal(shark.state,'hunting');
 assert.notEqual(crab.alive,false);
 crab.x+=1.2;
 crab.bedY=ctx.land.height(crab.x,crab.z);
 crab.y=crab.bedY+.035;
 for(let i=0;i<60 && crab.alive!==false;i++){
  ctx.time+=1/hz;
  updateAgentAI(shark,1/hz,ctx);
 }
 assert.equal(crab.alive,false);
 assert.ok(Math.abs(shark.y-crab.y)<.18);
 assert.ok(ctx.ecology.hunterBudgets.coastalSharks.observed.swimmingCrabs>0);
});

test('cover blocks a strike and the exposed catch belongs to the prey stretch',()=>{
 const ecology=world(seed,day);
 const ray={guild:'rays',x:0,y:.05,z:0,energy:.4,foodSector:sites[0]};
 const shrimp={guild:'seagrassShrimp',x:.25,z:0,y:.04,bedY:0,bedCanopy:1,foodSector:sites[1]};
 const stock=site=>ecology.foodAt(shrimp.guild,site);
 const before=sites.map(stock);
 assert.equal(consumePrey(ray,shrimp,.28,{ecology}),false);
 assert.deepEqual(sites.map(stock),before);
 shrimp.bedCanopy=0;
 assert.ok(consumePrey(ray,shrimp,.28,{ecology}));
 assert.ok(stock(sites[1])<before[1]);
 assert.ok(Math.abs(stock(sites[0])-before[0])<1e-10);
 assert.equal(consumePrey(ray,{...shrimp,alive:true,visibility:1},.28,{ecology}),false);
});

test('natural deaths replace local losses exactly once across a reload',()=>{
 const e=world(seed,day),copy=world(seed,day);
 let loss=0;
 for(const guild of [...hunters,'swimmingCrabs','seagrassShrimp']){
  const before=e.guilds[guild];
  e.recordDeath(guild,'starvation',false,sites[1]);
  assert.ok(before>e.guilds[guild]);
  loss+=before-e.guilds[guild];
 }
 copy.restore(e.snapshot());
 for(const sim of [e,copy])for(let i=0;i<2;i++){
  sim.step(2);
  assert.ok(Math.abs(sim.energyFlow.replacedMortality-loss)<1e-10);
  for(const v of Object.values(residuals(sim)))assert.ok(Math.abs(v)<1e-9,String(v));
 }
});

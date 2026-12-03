import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {drawNurseries} from '../src/asset-studio/coastal-nurseries.js';
import {broodTarget,raidBrood,chickMetabolism,activeNest} from '../src/asset-studio/coastal-reproduction.js';

const gull=sim=>sim.sectorRecords.get('gulf:-1').nurseries.find(s=>s.parent.speciesId==='laughing-gull');
function island(energy=.95){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 sim.spawn(land);sim.ecology=eco;
 const site=gull(sim),adult=site.parent;
 adult.energy=energy;
 function visit(age){land.setClimate({...land.climate,dayOfYear:site.start+age});sim.syncCalendar();}
 visit(0);
 adult.x=site.x+4;adult.z=site.z;adult.airborne=false;
 const crab={x:site.x,z:site.z,guild:'ghostCrabs',len:.05,hunger:.9,energy:.25,satiation:.12};
 const ctx={ecology:eco,time:1,land,nests:[site],seaLevel:0};
 return {sim,land,eco,site,adult,visit,crab,ctx};
}
function shells(sim,s){
 const out=[];
 drawNurseries(sim,{x:s.x,y:s.y,z:s.z},1,out,(rows,...row)=>rows.push(row));
 return out.filter(r=>r[10]===.59).length;
}

test('reserves limit laying and a paid clutch is charged only once',()=>{
 for(const [reserve,count] of [[.18,0],[.26,1],[.95,3]]){
  const {adult,visit,site,sim}=island(reserve);
  visit(.2);visit(10);
  assert.equal(shells(sim,site),count);
  assert.equal(activeNest(site),count>0);
  assert.ok(Math.abs(adult.energy-(reserve-count*.059))<1e-9);
 }
});

test('cover, hunger, parental attendance and contact gate egg loss',()=>{
 const {site,adult,crab,ctx,eco}=island();
 crab.x+=2;
 eco.cycles.duneFloraVigor=1.8;
 assert.equal(broodTarget(crab,ctx,36),undefined);
 eco.cycles.duneFloraVigor=.15;
 assert.equal(broodTarget(crab,ctx,36),site);
 assert.equal(raidBrood(crab,site,ctx),false);
 crab.x=site.x;crab.hunger=.2;
 assert.equal(broodTarget(crab,ctx,36),undefined);
 crab.hunger=.9;adult.x=site.x;
 assert.equal(broodTarget(crab,ctx,36),undefined);
 adult.airborne=true;
 assert.equal(broodTarget(crab,ctx,36),site);
 const before=eco.guilds.seabirds;
 assert.ok(raidBrood(crab,site,ctx));
 assert.ok(!raidBrood(crab,site,ctx));
 assert.equal(eco.energyFlow.eggsTaken,1);
 assert.ok(eco.guilds.seabirds<before&&crab.energy>.25);
 const f=eco.energyFlow;
 assert.ok(Math.abs(f.withdrawn-f.assimilated-f.recycled-f.exported)<1e-9);
});

test('raided shells stay missing on reload and fewer young hatch and fledge',()=>{
 const control=island(),{sim,land,site,crab,ctx,eco,visit}=island();
 assert.ok(raidBrood(crab,site,ctx));
 const saved=sim.populationSnapshot(),cost=eco.energyFlow.breedingCost;
 sim.restorePopulation(saved,land,eco);
 const s=gull(sim);
 assert.equal(shells(sim,s),2);
 assert.equal(eco.energyFlow.breedingCost,cost);
 visit(25);control.visit(25);
 assert.equal(control.site.children.length,3);
 assert.equal(s.children.length,2);
 ctx.nests=[s];ctx.time=22;
 s.parent.airborne=true;
 const chick=s.children[0];
 crab.x=chick.x;crab.z=chick.z;
 assert.equal(broodTarget(crab,ctx,36),chick);
 assert.ok(raidBrood(crab,chick,ctx));
 assert.equal(eco.energyFlow.chicksTaken,1);
 visit(68);control.visit(68);
 assert.equal(s.children.filter(a=>a.alive).length,1);
 assert.equal(control.site.children.filter(a=>a.alive).length,3);
});

test('dependent chicks can starve and parental meals can prevent the loss',()=>{
 const {site,visit,ctx}=island();
 visit(25);
 const [fed,hungry]=site.children;
 let deaths=0;
 ctx.onDeath=()=>deaths++;
 for(const a of [fed,hungry]){a.energy=.01;a.satiation=0;}
 fed.satiation=.2;
 for(let i=0;i<80;i++)for(const a of [fed,hungry])chickMetabolism(a,.05,ctx);
 assert.ok(fed.alive&&fed.energy>.01);
 assert.equal(hungry.deathCause,'starvation');
 assert.equal(deaths,1);
});

test('live beach behavior pays for incubation and transfers food at the nest',()=>{
 const {sim,land,site,eco,adult,visit}=island();
 Object.assign(adult,{x:site.x,z:site.z,state:'incubating',satiation:.9,fear:0});
 sim.step(.04,land,{speed:2},null,eco);
 assert.ok(eco.energyFlow.careCost>0);
 visit(25);
 const chick=site.children[0];
 Object.assign(adult,{x:chick.x,z:chick.z,airborne:false,state:'brood-guard',satiation:.9,fear:0});
 Object.assign(chick,{fear:0,satiation:.1,hatchProgress:1});
 sim.step(.04,land,{speed:2},null,eco);
 assert.ok(chick.satiation>.1&&adult.satiation<.9&&eco.energyFlow.provisioned>0);
});

test('a hungry wild crab at an unattended scrape takes one egg during a live step',()=>{
 const {sim,land,site,eco,adult}=island();
 const crab=sim.agents.find(a=>a.speciesId==='ghost-crab'&&a.emerged);
 Object.assign(crab,{x:site.x,z:site.z,burrowX:site.x,burrowZ:site.z,y:site.y+.02,
  energy:.25,hunger:.9,satiation:.05,fear:0,activity:1,alertStage:0});
 adult.carried=true;
 sim.step(.04,land,{speed:2},null,eco);
 assert.equal(crab.state,'feeding');
 assert.equal(eco.energyFlow.eggsTaken,1);
 assert.equal(shells(sim,site),2);
});

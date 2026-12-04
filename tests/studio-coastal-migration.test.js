import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceMigration} from '../src/asset-studio/coastal-migration.js';
import {collectFaunaEllipsoids,CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {stepMackerel} from '../src/asset-studio/gulf-visitors.js';
import {DEFAULT_COASTAL_CLIMATE as climate} from '../src/asset-studio/coastal-climate.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const fish='spanish-mackerel',ray='cownose-ray';
const summer={season:{day:155},waterTempC:26};
function balance(c){
 assert.ok(Math.abs(c.imports+c.meals-c.exports-c.mass-c.waste)<1e-10);
}

test('seasonal passages turn over even with a fixed warm calendar and export all tissue in winter',()=>{
 const eco=new CoastalEcologySim();
 for(let i=0;i<24*4*60;i++)advanceMigration(eco,.25,summer);
 for(const c of Object.values(eco.migration)){
  assert.ok(c.visits>=4 && c.exports>0 && c.meals>0);
  balance(c);
 }
 advanceMigration(eco,.25,{season:{day:10},waterTempC:26});
 for(const c of Object.values(eco.migration)){
  assert.equal(c.mass,0);
  balance(c);
 }
 assert.equal(eco.recordPredation(ray,'benthicMollusks',.25),0);
});

test('depletion and cold interrupt passages independently, without borrowing resident rays',()=>{
 const eco=new CoastalEcologySim(),rays=eco.guilds.rays;
 advanceMigration(eco,.25,{...summer,waterTempC:19});
 assert.equal(eco.migration[fish].mass,0);
 assert.ok(eco.migration[ray].mass>0);
 eco.guilds.benthicMollusks=.03;
 advanceMigration(eco,.25,summer);
 assert.equal(eco.migration[ray].mass,0);
 assert.equal(eco.guilds.rays,rays);
 const other=new CoastalEcologySim();
 other.restore(eco.snapshot());
 assert.deepEqual(other.migration,eco.migration);
});

test('a mackerel catches a nearby fish, depletes its patch and offsets background consumption',()=>{
 const ecology=new CoastalEcologySim(),land={height:()=>-3};
 const prey={guild:'baitfish',foodSector:'gulf:0',x:0,y:-1,z:0,alive:true};
 const v={speciesId:fish,guild:fish,x:0,y:-1,z:0,homeX:0,homeZ:0,route:0,phase:0,
  size:.26,yaw:0,visibility:1,presence:1,rank:0};
 stepMackerel([v],.04,{land,ecology,time:1,seaLevel:0,fishNeighborhood:{closestBait:()=>prey}});
 assert.equal(prey.alive,false);
 assert.ok(ecology.foodAt('baitfish','gulf:0')<ecology.foodAt('baitfish','gulf:1'));
 const left=ecology.guilds.baitfish,paid=ecology.energyFlow.replacedFeeding;
 const neighbor=ecology.foodAt('baitfish','gulf:1');
 advanceMigration(ecology,.25,summer);
 assert.ok(ecology.energyFlow.replacedFeeding>paid);
 assert.ok(ecology.guilds.baitfish<left);
 assert.ok(ecology.foodAt('baitfish','gulf:1')<neighbor);
 balance(ecology.migration[fish]);
 const study={agents:[],land,sectorRecords:new Map([['test',{mackerel:[v]}]])};
 assert.ok(collectFaunaEllipsoids(study,v).length>15);
});

test('seeded schools persist across sector snapshots and use the live water surface',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 sim.spawn(land);
 for(let i=3;i<12;i++)sim.spawnSector(i,land);
 sim.step(.04,land,null,null,eco);
 const schools=s=>[...s.sectorRecords.values()].flatMap(r=>r.mackerel??[]);
 const visible=schools(sim).filter(v=>v.visibility>.5);
 assert.ok(visible.length);
 for(const v of visible)assert.ok(v.bed<v.y && v.y<v.surface);
 const other=new CoastalFaunaSim(2187);
 other.restorePopulation(sim.populationSnapshot(),land,new CoastalEcologySim());
 assert.deepEqual(schools(other),schools(sim));
});

test('both visitors return after a winter on the full island food web',()=>{
 const eco=new CoastalEcologySim();
 eco.reset(2187,{...climate,dayOfYear:1});
 const present=new Set();
 for(let day=1;day<=365;day++){
  eco.step(24,{...climate,dayOfYear:day});
  for(const [id,c] of Object.entries(eco.migration)){
   if(day<=50 || day>330)assert.equal(c.mass,0);
   if(c.mass>0)present.add(id);
   balance(c);
  }
 }
 assert.deepEqual(present,new Set([ray,fish]));
 for(const c of Object.values(eco.migration))assert.ok(c.visits>1 && c.meals>0);
});

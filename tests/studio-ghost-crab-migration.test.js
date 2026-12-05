import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector,exchange} from '../src/asset-studio/coastal-population.js';
import {foodSupply} from '../src/asset-studio/coastal-diets.js';

const guild='ghostCrabs',id='ghost-crab',target='gulf:0',source='gulf:1';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(count){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild && a.sectorKey===source).slice(0,count);
 for(const a of sim.agents)a.age=10;
 for(const key of [target,source]){
  eco.transfer('beachHoppers',null,5,0,undefined,key);
  if(key===target || !count)eco.transfer(guild,null,5,0,undefined,key);
 }
 return sim;
}
function leave(sim,key){
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);
 sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
}
function census(sim,key){
 return (sim.crabColonies.get(key)?.residents??sim.agents.filter(a=>a.guild===guild && a.sectorKey===key))
  .map(a=>[a.slot,a.age,a.energy,a.width,a.clawRight]).sort((a,b)=>a[0]-b[0]);
}

test('burrow settlement after hopper loss matches across viewing boundaries and reload',t=>{
 for(const [count,alternatives] of [[0,true],[4,true],[4,false]]){
  let reference;
  for(const away of [[],[source],[target],[target,source]]){
   let sim=setup(count),eco=sim.ecology;
   const land=sim.land,history=[];
   for(const key of away)leave(sim,key);
   if(away.length===2){
    for(let i=10;i<76;i++){
     sim.spawnSector(i,land);
     leave(sim,'gulf:'+i);
    }
    assert.ok(!sim.archive.has(target) && !sim.archive.has(source));
   }
   for(let tick=1;tick<=48;tick++){
    eco.step(.5);
    // Hold the shortage in place despite mixing from the wider coast.
    if(!alternatives)for(const k of ['moleCrabs','wrack','kelpFlies','sandGnats','tigerBeetles'])
     eco.transfer(k,null,5,0,undefined,target);
    close(eco.foodAt('beachHoppers',target),.02);
    const supply=foodSupply(eco,guild,id,target);
    if(!alternatives)close(supply);
    const total=()=>eco.foodAt(guild,target)+eco.foodAt(guild,source);
    const before=total();
    sim.bioHours+=.5;
    for(const a of sim.agents)a.age+=.5;
    sim.exchangeGhostCrabs(.5);
    close(total(),before);
    close(eco.ghostCrabBalance());
    const arrivals=census(sim,target),remaining=census(sim,source);
    assert.equal(arrivals.length+remaining.length,count);
    for(const group of [arrivals,remaining])assert.equal(new Set(group.map(a=>a[0])).size,group.length);
    if(!arrivals.length)close(eco.foodAt(guild,target),.02);
    history.push([arrivals,remaining,eco.foodAt(guild,target),eco.foodAt(guild,source)]);
    if(tick===24 && away.length===2){
     const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
     sim=new CoastalFaunaSim(2187);
     sim.restorePopulation(saved,land,eco=new CoastalEcologySim());
    }
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of away)sim.spawnSector(Number(key.split(':')[1]),land);
   assert.deepEqual([census(sim,target),census(sim,source)],history.at(-1).slice(0,2));
   for(const a of sim.agents.filter(a=>a.guild===guild)){
    const site=sim.sectorRecords.get(a.sectorKey).habitat.get(id)[a.slot];
    close(a.burrowX,site.x);
    close(a.burrowZ,site.z);
    close(a.burrowRadius,.92*a.width);
   }
  }
  const first=reference.findIndex(r=>r[0].length);
  t.diagnostic(JSON.stringify({count,alternatives,firstHour:first<0?null:(first+1)/2,final:reference.at(-1).slice(0,2).map(a=>a.length)}));
  assert.equal(first>=0,count>0 && alternatives);
 }
});

test('a vacant stretch cannot spend local food or summon a scavenger',()=>{
 const sim=setup(0),eco=sim.ecology;
 close(eco.transfer('wrack',guild,.0001,.28,undefined,target));
 const car={foodSector:target,nutrition:eco.recordDeath('moleCrabs','age',true,target,.4)};
 assert.ok(car.nutrition>0);
 close(eco.consumeRemains(car,1,guild));
 close(eco.foodAt(guild,target),.02);
});

test('a juvenile occupies a free burrow and costs its parent reserves',()=>{
 const sim=setup(1),rec=sim.sectorRecords.get(source),parent=sim.agents[0];
 Object.assign(parent,{lifeStage:'adult',energy:.6});
 rec.random=()=>0;
 rec.habitat=new Map([[id,rec.habitat.get(id)]]);
 exchange(sim,source,rec,.5);
 close(parent.energy,.32);
 assert.equal(sim.agents.length,2);
 assert.notEqual(sim.agents[1].slot,parent.slot);
 assert.equal(sim.agents[1].lifeStage,'juvenile');
});

test('settlement transfers the donor share once and keeps the same crab on reload',()=>{
 const sim=setup(4),eco=sim.ecology,rec=sim.sectorRecords.get(target);
 const before=eco.foodAt(guild,source)-.02,regional=eco.guilds[guild];
 const first=sim.agents[0];
 rec.habitat=new Map([[id,rec.habitat.get(id)]]);
 let draw=0;
 exchange(sim,target,{...rec,random:()=>draw++?1:0},.5);
 assert.equal(first.sectorKey,target);
 close(eco.foodAt(guild,target)-.02,before/4);
 close(eco.foodAt(guild,source)-.02,3*before/4);
 close(eco.guilds[guild],regional);
 assert.equal(eco.energyFlow.immigrants,1);
 assert.equal(eco.energyFlow.emigrants,1);
 const copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),sim.land,new CoastalEcologySim());
 assert.deepEqual(census(copy,target),census(sim,target));
 const crab=copy.agents.find(a=>a.guild===guild && a.sectorKey===target);
 close(crab.burrowRadius,.92*first.width);
 assert.deepEqual(crab.color,first.color);
});

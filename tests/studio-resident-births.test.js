import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim, SP_PER_SECTOR_MAP} from '../src/asset-studio/coastal-fauna.js';

test('same-tick births share a limit only within one sector and species',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawnSector(0,land,'gulf');
 sim.spawnSector(1,land,'gulf');
 const species=['hermit-crab','ghost-crab'];
 sim.agents=sim.agents.filter(a=>species.includes(a.speciesId));
 const groups=[];
 for(const id of species)for(const sector of [0,1]){
  const members=()=>sim.agents.filter(a=>a.speciesId===id&&a.sectorIdx===sector);
  const limit=Math.ceil(SP_PER_SECTOR_MAP.get(id)*1.45);
  const start=members().length;
  assert.ok(start<limit&&2*start>limit);
  groups.push({members,limit});
 }
 function breed(){
  for(const a of sim.agents)Object.assign(a,{lifeStage:'adult',energy:.96,satiation:.92,stamina:.95,
   reproEnergy:1,age:1,rank:0});
  sim.step(.05,land);
 }
 breed();
 for(const {members,limit} of groups)assert.equal(members().length,limit);
 // Only the sector and species that lost an animal should recruit again.
 const lost=groups[0].members()[0];
 sim.agents=sim.agents.filter(a=>a!==lost);
 const firstNewId=sim.nextId;
 breed();
 assert.equal(sim.nextId,firstNewId+1);
 assert.ok(groups[0].members().some(a=>a.id===firstNewId));
 for(const {members,limit} of groups)assert.equal(members().length,limit);
});

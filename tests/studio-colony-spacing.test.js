import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,nestingCensus,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {shoreCare} from '../src/asset-studio/shorebird-families.js';
import {spacingWeight,surveyColony} from '../src/asset-studio/shorebird-sites.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';

const gull=shoreCare.laughingGulls.plot,tern=shoreCare.royalTerns.plot;
const profiles={laughingGulls:gull,royalTerns:tern};
const d=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);

test('low stems reduce visual defence but cannot make room for two seated parents',()=>{
 const ctx={land:{height:()=>0},plantSites:(x,z)=>x||z?[]:[{id:1,x:8,z:8,yaw:0,variant:0,size:1}],
  plantAssets:[{screen:{radius:.1,parts:[{id:'grass',segments:[{a:{x:0,y:0,z:0},b:{x:0,y:.3,z:0},r:.1}]}]}}]};
 const from={x:7.5,y:0,z:8},at=(x,profile=gull)=>({x,z:8,y:0,profile});
 const weight=(end=8.5)=>spacingWeight(ctx,from,gull,[at(end)]);
 assert.equal(spacingWeight(ctx,from,gull,[]),1);
 assert.ok(weight()>1);
 assert.equal(spacingWeight(ctx,at(7.9),gull,[at(8.1)]),0);
 assert.equal(spacingWeight(ctx,from,gull,[at(7.3,tern)]),0);
 assert.equal(spacingWeight(ctx,from,gull,[at(9,tern)]),1);
 ctx.marshStand={parked:new Map([[1,{saved:new Map([['grass',{sawn:true}]])}]])};
 assert.equal(weight(),0);
 assert.ok(weight(11)>weight(18));
 assert.ok(spacingWeight(ctx,from,tern,[at(7.9,tern)])>1);
});

test('a joint survey concentrates nests without changing the number of pairs or accepting flooded ground',()=>{
 const sim=new CoastalFaunaSim(733);
 const land={height:()=>1,shoreDistance:x=>x,seed:733};
 const sites=[];
 for(let i=-30;i<30;i++){
  const census=nestingCensus(sim,land,i);
  const survey=surveyColony(sim,land,i,worldAtShore,census);
  const expected=census.applicants(i);
  for(const guild in profiles){
   const p=survey[guild];
   assert.equal(p.hasNest,expected[guild]);
   if(p.hasNest)sites.push({x:p.nestX,z:p.nestZ,guild,i});
  }
  const wet=surveyColony(sim,{...land,height:()=>.04},i,worldAtShore,census);
  for(const guild in profiles)assert.equal(wet[guild].hasNest,false);
 }
 let close=0;
 for(const p of sites)for(const q of sites){
  if(p===q)continue;
  assert.ok(d(p,q)>=profiles[p.guild].radius+profiles[q.guild].radius);
  if(p.guild===q.guild){
   if(p.guild==='royalTerns'&&d(p,q)<1)close++;
   assert.ok(d(p,q)>=profiles[p.guild].defence,p.guild+' '+d(p,q));
  }
 }
 assert.ok(close>8);
});

test('real families keep both sites through reversed streaming, save, eviction and return',()=>{
 const seed=733,land=new Wetland(seed,{dayOfYear:142,solarHour:12},null,1,initialRunup);
 const make=()=>Object.assign(new CoastalFaunaSim(seed),{nestCare:true,speciesCare:true,habitatTravel:true,
  ecology:new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true})});
 const load=order=>{
  const sim=make();
  for(const i of order)sim.spawnSector(i,land);
  sim.syncCalendar(land);
  return sim;
 };
 const sites=sim=>Array.from(sim.sectorRecords,([key,rec])=>rec.nurseries.filter(s=>profiles[s.parent.guild]).map(s=>{
  assert.ok(s.mate&&s.mate.brood===s&&s.mate!==s.parent);
  assert.equal(s.parent.nestX,s.x);assert.equal(s.mate.nestZ,s.z);
  return [key,s.parent.guild,s.x,s.z,s.start];
 })).flat().sort();
 const order=[-2,-1,0,1,2,3];
 const sim=load(order),before=sites(sim);
 assert.ok(before.length>=order.length);
 assert.deepEqual(sites(load(order.reverse())),before);
 const copy=make();
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,copy.ecology);
 assert.deepEqual(sites(copy),before);
 const key='gulf:0';
 archiveSector(copy,key);
 copy.sectorRecords.delete(key);copy.loadedSectors.delete(key);
 copy.agents=copy.agents.filter(a=>a.sectorKey!==key);
 copy.spawnSector(0,land);
 assert.deepEqual(sites(copy),before);
});

test('an edited survey cannot occupy a neighbouring territory already in the archive',()=>{
 const sim=new CoastalFaunaSim(733),land={height:()=>1,shoreDistance:x=>x,seed:733};
 const {stream}=nestingCensus(sim,land,0);
 const census={stream:(salt,i)=>salt===46027?()=>Number(i===0):stream(salt,i),
  applicants:()=>({royalTerns:true})};
 const survey=i=>surveyColony(sim,land,i,worldAtShore,census).royalTerns;
 const plot=survey(0);
 assert.ok(plot.hasNest);
 sim.ternFlocks.set('gulf:1',{sites:[plot]});
 const next=survey(0);
 assert.ok(next.hasNest&&Math.hypot(next.nestX-plot.nestX,next.nestZ-plot.nestZ)>=tern.defence);
 assert.deepEqual(survey(1),plot);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseScrape,scrapePlot,scrapeWeight,surveyScrapes} from '../src/asset-studio/shorebird-sites.js';
import {shoreCare} from '../src/asset-studio/shorebird-families.js';
import {Wetland,plantedCrowns} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';

const gull=shoreCare.laughingGulls.plot,tern=shoreCare.royalTerns.plot;
const draw=()=>.5;

test('both species require support, elevation and a clear landing. Low stems change relative preference',()=>{
 const open={x:0,z:0,low:0,tall:0,grade:.03,clearance:.7};
 const cover={...open,x:2,low:.6};
 const sites=[open,cover];
 assert.equal(chooseScrape(sites,gull,draw),cover);
 assert.equal(chooseScrape(sites,tern,draw),open);
 assert.equal(chooseScrape(sites,gull,draw,[cover]),open);
 for(const profile of [gull,tern]){
  for(const change of [{clearance:.05},{grade:.45},{blocked:true},{tall:1}]){
   assert.equal(chooseScrape(sites.map(p=>({...p,...change})),profile,draw),null);
  }
  assert.ok(scrapeWeight({...open,clearance:.2},profile)<scrapeWeight(open,profile));
 }
 const land={height:()=>.07,shoreDistance:(x,z)=>x};
 assert.equal(chooseScrape(surveyScrapes({land},24,worldAtShore,draw),gull,draw),null);
});

test('survey counts standing material, ignores cut stems and distinguishes low cover from a tall canopy',()=>{
 const plants=[];
 for(let i=0;i<12;i++)for(let j=0;j<12;j++){
  const x=7.12+.16*i,z=7.12+.16*j;
  if(Math.hypot(x-8,z-8)>.22)plants.push({id:plants.length,x,z,size:1,yaw:0,variant:0});
 }
 const screen=h=>[{screen:{radius:.125,parts:[{id:'stem',segments:[
  {a:{x:0,y:0,z:0},b:{x:0,y:h,z:0},r:.125}]}]}}];
 const ctx={land:{height:()=>.8},plantSites:(i,j)=>!i&&!j?plants:[],plantAssets:screen(.45)};
 const sample=()=>scrapePlot(ctx,8,8);
 const low=sample();
 assert.ok(low.low>.6&&!low.tall&&!low.blocked);
 ctx.plantAssets=screen(1.4);
 assert.ok(sample().tall>.6&&!sample().low);
 ctx.marshStand={parked:new Map(plants.map(p=>[p.id,{saved:new Map([['stem',{sawn:true}]])}]))};
 assert.equal(sample().tall,0);
});

test('the pair and egg bed keep the surveyed territory across an edit, archive and restore',()=>{
 const seed=2187,key='gulf:0';
 const land=new Wetland(seed,{dayOfYear:142,solarHour:12},null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const assets=reedFamily(exampleWorlds.find(w=>w.id==='wetland').create(null,seed),true);
 const make=()=>Object.assign(new CoastalFaunaSim(seed),{nestCare:true,speciesCare:true,habitatTravel:true,
  ecology:new CoastalEcologySim({barrierWildlife:true}),marshAssets:assets,
  marshCrowns:(x,z)=>plantedCrowns(land,x,z,assets,[])});
 const survey=sim=>sim.sectorRecords.get(key).nurseries.filter(n=>shoreCare[n.parent.guild]?.plot)
  .map(n=>{
   assert.ok(n.mate&&n.mate.brood===n);
   assert.equal(n.x,n.parent.nestX);
   assert.equal(n.z,n.mate.nestZ);
   assert.equal(n.y,land.height(n.x,n.z));
   return [n.parent.guild,n.x,n.z,n.start];
  }).sort();
 const sim=make();
 sim.spawnSector(0,land);sim.syncCalendar(land);
 const sites=survey(sim);
 assert.equal(sites.length,2);
 const restored=make();
 // All vegetation removed. Empty tiles must still be available for the
 // periwinkle habitat survey when the rest of the sector reopens.
 restored.marshCrowns=()=>[];
 restored.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,restored.ecology);
 assert.deepEqual(survey(restored),sites);
 archiveSector(restored,key);
 restored.sectorRecords.delete(key);restored.loadedSectors.delete(key);
 restored.agents=restored.agents.filter(a=>a.sectorKey!==key);
 restored.spawnSector(0,land);
 assert.deepEqual(survey(restored),sites);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceInsects,insectBalance,seaside} from '../src/asset-studio/coastal-insects.js';
import {insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {stepGrasshoppers,drawGrasshoppers} from '../src/asset-studio/seaside-grasshopper.js';
import {stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {finStroke,seedCroakers} from '../src/asset-studio/atlantic-croaker.js';
import {advanceMigration,passageError,visitorStrike} from '../src/asset-studio/coastal-migration.js';
import {gulfPassages,accessiblePrey} from '../src/asset-studio/gulf-cohorts.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {probeTarget} from '../src/asset-studio/bottom-probe.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {fishHead,fishPose,drawCoastalFish} from '../src/asset-studio/fish-form.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland,plantedCrowns} from '../src/asset-studio/wetland.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';

const site='gulf:0',fish='atlantic-croaker',route=gulfPassages[fish];
const summer={season:{day:184},waterTempC:26},winter={season:{day:2},waterTempC:12};
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const live=()=>{
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(2187,{dayOfYear:184,airTemperature:27});
 return e;
};
const json=a=>JSON.parse(JSON.stringify(a));
const ctx=(ecology,seaLevel=-1)=>({ecology,time:0,seaLevel,bioHours:0,foodSector:site,windSpeed:1,land:{height:()=>0},
 habitatTravel:true,stimuli:{player:null,senseThreat:()=>null}});
const insect=()=>({id:'h',kind:seaside,voice:1,x:0,y:.008,z:0,homeX:0,homeZ:0,bed:0,phase:0,yaw:0,rank:0,rest:0});
const graze=e=>advanceInsects(e,.25,184,{airTemperature:27,windSpeed:2});
const walk=(a,c,n)=>{for(let i=0;i<n;i++){c.time+=1/60;stepGrasshoppers([a],1/60,c);}};
const swim=(a,c,n)=>{for(let i=0;i<n;i++){c.time+=1/60;stepGulfHunters([a],1/60,c);}};
function visitor(){
 const [v]=seedCroakers({height:()=>-1},()=>[.22,0],0,()=>.35,[]);
 return Object.assign(v,{homeX:.22,homeZ:0,x:.22,y:.16,z:0,yaw:0,rank:0,size:.116,bed:0,surface:1});
}
const worm=()=>({x:.41,y:-.004,z:0,bedY:0,id:'worm',speciesId:'clam-worm',guild:'clamWorms',emerged:true,alive:true,
 visibility:1,bedAnimal:true,foodSector:site,len:.064,width:.006,height:.004});

test('only grass can fund the grazing cohort and hunters debit the correct life stage',()=>{
 const e=live(),bare=live(),cut=live();
 assert.ok(!new CoastalEcologySim().insects[seaside]);
 bare.succession.background.foredune=0;
 changeFood(cut,'duneFloraVigor',site,-5);
 const opening=e.cycles.duneFloraVigor;
 for(const world of [e,bare,cut])graze(world);
 const b=e.insectBudgets[seaside];
 assert.ok(b.leaves>0&&b.growth>0&&b.laid>0);
 close(b.litter);
 close(opening-e.cycles.duneFloraVigor,b.leaves+e.insectBudgets['sand-field-cricket'].leaves+e.insectBudgets['american-bird-grasshopper'].leaves);
 close(bare.insectBudgets[seaside].leaves);
 close(cut.insectBudgets[seaside].rations[site].fraction);
 assert.ok(cut.insectBudgets[seaside].rations.rest.fraction>0);
 for(const stage of ['nymphs','adults'])assert.ok(e.recordPredation('racerunners',seaside,.0002,stage,site)>0);
 assert.ok(e.recordPredation('tigerBeetles',seaside,.0002,'nymphs',site)>0);
 graze(e);
 close(insectBalance(e,seaside));close(insectTransferError(e,seaside));
 const copy=live();copy.restore(json(e.snapshot()));
 graze(e);graze(copy);
 assert.deepEqual(copy.insects[seaside],e.insects[seaside]);
 close(insectTransferError(copy,seaside));
});

test('a wide backshore shifts the first grazing survey inland with the rooted stand',()=>{
 const seed=2187,land=new Wetland(seed,undefined,null,1,initialRunup);
 const assets=reedFamily(exampleWorlds.find(w=>w.id==='wetland').create(null,seed),true);
 const eco=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true,briefSquid:true,sketchWildlife:true,shoreGels:true});
 const weather=new CoastalWeatherSim(seed),c=land.climate;
 c.dayOfYear=205;weather.reset(seed,'steady',c);
 establishEcology(eco,seed,c,null,weather);
 const sim=new CoastalFaunaSim(seed),placed=[];
 Object.assign(sim,{land,ecology:eco,habitatTravel:true,smallBedWildlife:true,marshAssets:assets,marshPlaced:placed,
  marshCrowns:(i,j,h=land)=>plantedCrowns(h,i,j,assets,placed)});
 const stock=eco.cycles.duneFloraVigor;
 for(let i=-1;i<=1;i++)sim.spawnSector(i,land,'gulf');
 const sites=[...sim.sectorRecords.values()].flatMap(r=>r.grasshoppers).filter(a=>a.present);
 const grazing=sites.filter(a=>a.feeding);
 assert.ok(grazing.length>0&&grazing.length<sites.length);
 assert.ok(grazing.every(a=>a.tuft&&Math.hypot(a.x-a.tuft.x,a.z-a.tuft.z)<=a.tuft.r+.019));
 const active={...ctx(eco,c.seaLevelOffset),land,plantSites:sim.marshCrowns,plantAssets:assets,placedPlants:placed};
 for(const a of grazing)walk(a,{...active,foodSector:a.foodSector},2);
 assert.ok(grazing.some(a=>a.feeding));
 close(eco.cycles.duneFloraVigor,stock);
 close(eco.insectBudgets[seaside].leaves);
});

test('grasshopper gaze, rooted meals, loss of footing, recovery and saved stance',()=>{
 const e=live(),a=insect(),c=ctx(e);
 graze(e);
 c.plantAssets=[{speciesId:'sea-oats',screen:{guild:'foredune',radius:.1,parts:[{id:'stem'}]}}];
 c.plantSites=()=>[{x:.024,z:.008,variant:0,size:1,id:'leaf'}];
 const before=e.cycles.duneFloraVigor;
 walk(a,c,6);
 assert.equal(a.feeding,'duneFloraVigor');
 assert.equal(a.attention.id,'leaf');assert.ok(a.gazeYaw>0);
 assert.ok(a.stride.contacts>=3);
 close(e.cycles.duneFloraVigor,before);
 const cut=json(a);
 const marshStand={parked:new Map([['leaf',{saved:new Map([['stem',{sawn:true}]])}]])};
 walk(cut,{...c,marshStand},48);
 assert.ok(!cut.tuft&&!cut.feeding);
 const prev=a.yaw;c.stimuli.player={x:0,y:.17,z:.15};
 walk(a,c,1);
 assert.equal(a.attention.kind,'player');
 assert.ok(Math.abs(a.yaw-prev)<.3);
 const copy=json(a),fork={...c};
 const beforeDraw=json(a);
 for(const x of [.2,4,20])drawGrasshoppers([a],{x,y:0,z:0},15,[],()=>{});
 assert.deepEqual(json(a),beforeDraw);
 walk(copy,fork,30);walk(a,c,30);
 assert.deepEqual(json(a),json(copy));
 assert.ok(a.z<-.01);
 c.stimuli.player=null;walk(a,c,220);
 assert.ok(!a.hop&&!a.releaseAlarm&&a.stride.contacts);
 const falling=insect(),jumping=insect(),flat=ctx(e),drop=ctx(e);
 walk(falling,drop,3);walk(jumping,flat,3);
 drop.land={height:()=>-.5};
 for(const env of [drop,flat])env.stimuli.player={x:-.24,y:.1,z:0};
 walk(jumping,flat,4);walk(falling,drop,4);
 assert.ok(jumping.vy>.3&&jumping.x>.01);
 assert.ok(falling.vy<0&&!falling.stride.contacts&&falling.x<.001);
});

test('only supported seasonal visits eat, with separate receipts and one time budget',()=>{
 const e=live(),empty=live(),c=e.migration[fish];
 assert.ok(!new CoastalEcologySim().migration[fish]);
 for(const k of ['clamWorms','sandAmphipods'])empty.resources[k]=.02;
 advanceMigration(e,1,winter);
 advanceMigration(empty,1,winter);
 assert.equal(c.mass,0);
 for(let i=0;i<=route.gap;i++)for(const world of [e,empty])advanceMigration(world,1,winter);
 advanceMigration(empty,1,summer);assert.equal(empty.migration[fish].mass,0);
 advanceMigration(e,1,summer);assert.ok(c.mass>0);
 for(const k of ['clamWorms','sandAmphipods']){
  const before=e.resources[k],other=c.bed.rows[k].background;
  assert.ok(other>0&&visitorStrike(e,fish,k,.2,site));
  close(before-e.resources[k],c.bed.rows[k].observed);
 }
 assert.equal(visitorStrike(e,fish,'bayScallops',.02,site),0);
 assert.equal(visitorStrike(e,fish,'clamWorms',.02,'bay:0'),0);
 const copy=live();copy.restore(json(e.snapshot()));
 for(const world of [e,copy]){
  advanceMigration(world,.25,summer);close(passageError(world));
  advanceMigration(world,1,winter);close(passageError(world));
 }
 assert.equal(c.mass,0);assert.ok(c.exports>0);
 assert.deepEqual(copy.migration[fish],c);
});

test('a moving croaker must bring its lip close enough to a worm to eat it',()=>{
 const e=live(),c=ctx(e,1),v=visitor(),p=worm();
 advanceMigration(e,.25,summer);
 c.bedPrey=[p];
 const meal=()=>e.migration[fish].bed.rows.clamWorms.observed;
 assert.equal(consumePrey(v,p,.16,c),false);
 const opening=meal();
 swim(v,c,1);
 assert.equal(v.attention.id,p.id);
 for(let i=0;i<480&&p.alive;i++)swim(v,c,1);
 assert.ok(!p.alive&&meal()>opening);
 assert.ok(v.pitch>.1&&v.x>.22);
 close(passageError(e));
 const lip=fishHead(v).lip;
 const target={...worm(),x:lip.x,z:lip.z,y:-.045};
 assert.ok(!probeTarget(v,target,route.probing,c));
 const point={...target,y:-.001};
 assert.ok(probeTarget(v,point,route.probing,c).contact);
 assert.ok(!probeTarget({...v,yaw:Math.PI},point,route.probing,c)?.contact);
 assert.ok(!probeTarget(v,{...point,carried:true},route.probing,c));
 const high={...v,y:v.y+.12};
 assert.ok(!probeTarget(high,point,route.probing,c).contact);
 assert.ok(accessiblePrey(route,{depth:.005})>accessiblePrey(route,{depth:.055}));
});

test('tail effort, drift and food tracking are independent of display detail',()=>{
 const c=ctx(live(),1),v=visitor();
 advanceMigration(c.ecology,.25,summer);
 const idle={size:v.size},working={size:v.size};
 let thrust=0;
 for(let i=0;i<120;i++){
  close(finStroke(idle,1/120,0,0,0).thrust);
  thrust+=finStroke(working,1/120,.7,0,0).thrust;
 }
 assert.ok(thrust>0);
 const drift=json(v),flow={...c,sea:{flow:()=>({x:0,z:.22})}};
 swim(drift,flow,60);swim(v,c,60);
 assert.ok(drift.z>v.z+.03);
 const tail=envelope(v,dimensions(v),c.land).at(-1);
 const at=fishPose(v).at;
 const tip=at(.973),base=at(.813);
 for(const key of ['x','y','z'])close(tail.center[key],(base[key]+tip[key])/2);
 const other=json(v),copy={...c};
 for(const d of [.1,6,28])drawCoastalFish([],v,2*v.size,1,d,()=>null);
 swim(other,copy,20);swim(v,c,20);
 assert.deepEqual(json(v),json(other));
});

test('new survey slots keep identities and stages through active saves and release their pose on travel',()=>{
 const e=live(),land=new Wetland(2187,undefined,null,1,initialRunup);
 advanceMigration(e,1,summer);graze(e);
 const sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{land,ecology:e,smallBedWildlife:true,habitatTravel:true});
 sim.spawnSector(0,land,'gulf');
 const r=sim.sectorRecords.get(site);
 const groups=['grasshoppers','croakers'];
 const ids=groups.flatMap(g=>r[g].map(a=>a.id));
 assert.ok(ids.length===new Set(ids).size&&groups.every(g=>r[g].length));
 const snapshot=json(sim.populationSnapshot());
 sim.restorePopulation(snapshot,land,e);
 const current=sim.sectorRecords.get(site);
 for(const g of groups)assert.deepEqual(json(current[g]),json(r[g]));
 const saved=json({hour:0,grasshoppers:r.grasshoppers,croakers:r.croakers});
 archiveSites(saved,land,0,sim.time);
 sim.time+=30;
 for(const g of groups){
  for(const a of saved[g])assert.ok(!a.stride&&!a.fishSpine&&!('x' in a));
  const back=returnSites(sim,land,site,saved,g,0);
  assert.deepEqual(back.map(a=>a.id),r[g].map(a=>a.id));
  if(g==='croakers')assert.notEqual(back[0].route,r[g][0].route);
  assert.ok(back.every(a=>Number.isFinite(a.x+a.y+a.z)));
 }
});

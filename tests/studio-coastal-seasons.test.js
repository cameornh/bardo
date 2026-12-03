import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {birdCallFor,synthesize} from '../src/asset-studio/sound-synthesis.js';
import {COASTAL_SPECIES,growCoastalSpecies} from '../src/asset-studio/coastal-flora.js';
import {seasonalMarks,plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {chooseCoastalSupport} from '../src/asset-studio/coastal-props.js';
import {drawNurseries,registerNursery} from '../src/asset-studio/coastal-nurseries.js';

test('a laid clutch keeps the same shell and speckle poses during movement, tide and sector reload',()=>{
 const land={climate:{seaLevelOffset:0},height:(x,z)=>2+.12*x-.04*z};
 for(const speciesId of ['laughing-gull','royal-tern']){
  const adult={speciesId,hasNest:true,nestX:1,nestZ:2,x:1,z:2,phase:.5,rank:.6,yaw:0};
  const spawn=()=>{const sector={};registerNursery(sector,adult,land);sector.nurseries[0].phase='eggs';return sector;};
  const sim={land,sectorRecords:new Map([[0,spawn()]]),time:0};
  const collect=(distance=1)=>{
   const out=[];drawNurseries(sim,{x:1,y:2,z:2+distance},30,out,(rows,...row)=>rows.push(row));
   return out.filter(row=>row[10]===.59||row[10]===.17);
  };
  const laid=collect();assert.equal(laid.length,speciesId==='royal-tern'?7:21);
  for(let i=0;i<60;i++){
   sim.time+=.1;adult.x+=.14;adult.phase+=.25;adult.yaw+=.15;land.climate.seaLevelOffset=.2*Math.sin(sim.time);
   assert.deepEqual(collect(20),laid);
  }
  sim.sectorRecords.set(0,spawn());assert.deepEqual(collect(),laid);
 }
});

test('Shell Island advances existing broods, respects mortality and retains independent survivors between seasons',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 const sites=[...sim.sectorRecords.values()].flatMap(sector=>sector.nurseries);
 const siteFor=id=>sites.find(site=>site.parent.speciesId===id);
 function visit(day){land.setClimate({...land.climate,dayOfYear:day});sim.syncCalendar();}
 for(const id of ['laughing-gull','royal-tern','killifish','baitfish','grass-shrimp','racerunner','beach-hopper']){
  const s=siteFor(id);
  visit(s.start+1-(s.plan.eggs===1?1:0));
  assert.equal(s.phase,'eggs',id);
  assert.equal(s.children.length,0);
  visit(s.start+s.plan.eggs);
  const chick=s.children[0];
  assert.equal(chick.lifeStage,'juvenile');
  assert.equal(chick.len,s.plan.hatch);
  assert.equal(!!chick.downy,s.plan.type==='nest');
  chick.alive=false;
  visit(s.start+s.plan.eggs+3);
  assert.equal(s.children[0],chick);
  assert.equal(chick.alive,false);
  assert.ok(chick.len>s.plan.hatch);
  if(s.plan.type==='nest'){
   visit(s.start+s.plan.eggs+s.plan.young);
   assert.equal(s.phase,'fledged');assert.equal(chick.downy,false);
  }
 }
 for(const id of ['bonnethead-shark','atlantic-stingray']){
  const s=siteFor(id);visit(s.start-1);assert.equal(s.phase,'inactive');
  visit(s.start);assert.equal(s.phase,'young');assert.equal(s.children[0].len,s.plan.hatch);
  assert.ok(s.children.every(a=>a.y<land.climate.seaLevelOffset&&a.y>land.height(a.x,a.z)));
 }
 assert.ok(!siteFor('sanderling'));
 const residents=sim.agents.filter(a=>!a.natalSite).length;
 const nest=siteFor('laughing-gull');visit(nest.start);
 const nestGeometry=()=>{
  const points=[];drawNurseries(sim,{x:nest.x,y:nest.y,z:nest.z},1,points,(out,...point)=>out.push(point));
  return points;
 };
 const clutch=nestGeometry();assert.ok(clutch.length>nest.plan.count);
 nest.parent.phase+=1.3;assert.deepEqual(nestGeometry(),clutch);
 for(let year=0;year<3;year++)for(const day of [24,145,177,255,309,365]){
  visit(day);assert.equal(new Set(sim.agents.map(a=>a.id)).size,sim.agents.length);
 }
 assert.ok(sim.agents.length>residents && sim.agents.length<=1800);
 assert.ok(sim.agents.every(a=>!a.natalSite));
});

test('one bird changes its synthesized phrase as its behavior changes',()=>{
 for(const id of ['laughing-gull','royal-tern','sanderling']){
  const a={speciesId:id,airborne:true,x:0,z:0};
  const contact=birdCallFor(a);a.fear=.8;
  const alarm=birdCallFor(a);
  assert.notEqual(alarm,contact);
  const sound=kind=>synthesize(kind,{},.2,41,12000);
  assert.notDeepEqual(sound(alarm),sound(contact));
  assert.ok(sound(alarm).some(sample=>Math.abs(sample)>.01));
  if(id==='sanderling')continue;
  a.brood={phase:'young',x:0,z:0};a.state='landing';
  if(id==='laughing-gull')assert.equal(birdCallFor(a),id+'/defend');
  a.fear=0;
  if(id==='royal-tern')assert.equal(birdCallFor(a),id+'/return');
  a.tucked=true;a.state='incubating';assert.equal(birdCallFor(a),null);
  a.downy=true;a.state='begging';assert.equal(birdCallFor(a),id+'/beg');
 }
});

test('all coastal crown species have separate flowering and fruiting or seed-bearing windows',()=>{
 for(const s of COASTAL_SPECIES){
  const asset=growCoastalSpecies(s.id,2187);
  const windows=new Set(asset.parts.flatMap(part=>seasonalMarks(s.id,part)).map(mark=>plantWindow(s.id,mark.id)));
  windows.delete(0);
  assert.equal(windows.size,asset.palm?3:2,s.id);
  for(const win of windows){
   const days=Array.from({length:365},(_,i)=>growthOnDay(win,i+1));
   assert.ok(days.includes(0)&&days.includes(1),s.id);
   assert.ok(days.every((d,i)=>!i||Math.abs(d-days[i-1])<=.112),s.id);
  }
 }
 const berry=plantWindow('wax-myrtle','fruit-season-leaf-1');
 assert.equal(growthOnDay(berry,1),1);
 const culm={id:'culm-0',marks:[{id:'blade-0',length:.22}]};
 const tip=seasonalMarks('seashore-dropseed',culm).slice(1);
 assert.equal(tip.length,2);
 assert.ok(tip.every(m=>m.seasonHinge===0&&plantWindow('seashore-dropseed',m.id)>0));
});

test('resting wildlife chooses exposed real prop surfaces with species-appropriate widths',()=>{
 const land={height:()=>0,climate:{seaLevelOffset:0}};
 const branch={cx:0,cy:.25,cz:0,ax:.3,ay:0,az:0,bx:0,by:0,bz:.017,nx:0,ny:.017,nz:0};
 const boulder={...branch,cx:1,cy:.35,bz:.20,ny:.18};
 const tile={groups:[{itemIndices:[0],indices:[0]},{itemIndices:[1],indices:[1]}],
  items:[{materialId:'driftwood'},{materialId:'coquina-rock'}],ellipsoids:[branch,boulder]};
 assert.equal(chooseCoastalSupport(tile,{speciesId:'dragonlet',perchX:0,perchZ:0},land).i,0);
 assert.equal(chooseCoastalSupport(tile,{speciesId:'laughing-gull',roostX:0,roostZ:0},land).y,.53);
 land.climate.seaLevelOffset=.60;
 assert.equal(chooseCoastalSupport(tile,{speciesId:'laughing-gull',roostX:0,roostZ:0},land),null);
});

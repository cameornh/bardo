import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalFaunaSim,findVault,REGIONAL_FAUNA} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {TimberSwash} from '../src/asset-studio/island-shore/timber-swash.js';
import {solveStock} from '../src/asset-studio/island-shore/stock-contact.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from '../src/asset-studio/coastal-fauna-assets.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {surveyBedBody} from '../src/asset-studio/island-shore/bed-impact.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {forEachAnimal} from '../src/asset-studio/wildlife-presence.js';
import {animalMass,dimensions,contactReach} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {advanceRecoil,separateRecoil} from '../src/asset-studio/wildlife-recoil.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';

const level={height:()=>0},sea={height:()=>-2,flow:()=>({x:0,z:0}),seaLevel:-2};
const target=()=>({x:0,y:1,z:0,vx:0,vy:0,vz:0,len:.1,width:.1,height:.1,emerged:true,alive:true});
const rock=()=>({px:-.5,pz:0,lift:.98,floor:0,radius:.02,thickness:.04,vx:20,vy:0,vz:0,invMass:10});
const props=(sim,land=level)=>({view:{garden:{fauna:{sim}}},land});
const world=a=>({agents:[a],sectorRecords:new Map()});
const near=(v,w,e=1e-8)=>assert.ok(Math.abs(v-w)<e,v+' vs '+w);
const speed2=s=>s.vx*s.vx+s.vy*s.vy+s.vz*s.vz;

function shot(a,s,dt=.05,sim=world(a),land=level){
 const contacts=animalContacts(props(sim,land),a.level==null?sea:{height:()=>a.level},dt);
 const time=contacts.sweep(s,dt);
 s.px+=time*s.vx;s.pz+=time*s.vz;s.lift+=time*s.vy;
 return time;
}

test('a fast crossing conserves linear momentum in all three axes without creating kinetic energy',()=>{
 for(const dx of [0,.04])for(const scale of [.6,1,3]){
  const a={...target(),sizeScale:scale,yaw:.85,vx:-1},s={...rock(),pz:dx,lift:dx?.99:.98};
  const m=animalMass(a),k=1/s.invMass,E=m*speed2(a)+k*speed2(s);
  const P=['vx','vy','vz'].map(v=>m*a[v]+k*s[v]);
  assert.ok(shot(a,s)>0);
  assert.ok(s.vx<20&&a.vx>-1);
  for(const [i,v] of ['vx','vy','vz'].entries())near(m*a[v]+k*s[v],P[i]);
  assert.ok(m*speed2(a)+k*speed2(s)<E);
  if(!dx)near(s.vx,P[0]/(m+k));
  else assert.ok(s.vz>0&&a.vz<0);
 }
});

test('ordered contact, open paths, receding and absent animals and a superseded worker pose',()=>{
 for(const opt of [{z:.071},{emerged:false},{hidden:1},{alive:false},{carried:true},{vx:24}]){
  const a={...target(),...opt},s=rock();
  shot(a,s);near(s.px,.5);near(s.vx,20);assert.ok(!a.recoil);
 }
 const a=target(),b={...target(),x:.4},sim={...world(b),agents:[b,a]};
 shot(a,rock(),.05,sim);assert.ok(a.vx>0);near(b.vx,0);
 const c=target(),s=rock();
 let edits=0;
 shot(c,s,.05,{...world(c),beforeWorldEdit(){edits++;c.z=.2;}});
 near(s.vx,20);near(c.vx,0);assert.equal(edits,1);
});

test('a released pebble hits both aloft and after it begins rolling, even with dropped cleared',()=>{
 for(const lift of [0,1]){
  const a={...target(),y:lift+.022},sim=world(a),stones=new RollingStones(sea,level.height,0,0);
  stones.motion.props=props(sim);
  const g={x:-.23,z:0,baseH:0,id:1,indices:[],itemIndices:[0],grain:{
   ux:1,uz:0,length:.048,thickness:.044,relativeDensity:2.6,stone:'pebble-dark'}};
  stones.release({g,tile:{items:[]},key:'0,0:1',dx:0,dy:lift,dz:0,vx:14,vy:0,vz:0,vPitch:0,vRoll:0});
  const s=stones.body(g);
  if(!lift)s.dropped=false;
  stones.motion.advance(stones.local,sea,level.height,1/30,false);
  assert.ok(a.vx>0&&s.vx<14&&s.px<0);
  assert.ok(sim.hasRecoil);
 }
});

test('recoil survives steering and save/restore, then brakes harder in water, with an opposite fluid impulse',()=>{
 const a=target(),sim=world(a);
 shot(a,rock());
 const saved=checkpointPose(a),prior=a.vx;
 const step=(sim,a,wet)=>{
  const active=separateRecoil(sim);
  near(a.vx,0);
  const column={mass:50,jx:0,jy:0,jz:0,u:0,w:0};
  advanceRecoil(active,{land:level,seaLevel:wet?2:-2,exchange:{point:()=>column}},.04);
  return column;
 };
 step(sim,a,false);
 assert.ok(a.x>0&&a.vx>0&&a.vx<prior);
 const b=target(),copy=world(b);
 restoreCheckpointPose(copy,b,saved);
 const column=step(copy,b,true);
 assert.ok(b.x>0&&b.x<a.x&&b.vx<a.vx);
 near(column.jx,(prior-b.vx)*animalMass(b));near(saved.recoil.vx,prior);
});

test('the shared collision shape receives an impulse across the resident, site and visitor roster',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sim=new CoastalFaunaSim(2187),forms=new Map();
 sim.spectralWildlife=true;
 for(let i=-12;i<12;i++)for(const band of ['gulf','bay'])sim.spawnSector(i,land,band);
 const add=a=>{
  // A vacant survey point has no physical body to hit.
  if(!a.emptyShell&&(!a.kind||a.present||a.voice!=null))forms.set(a.kind??a.speciesId,a);
 };
 forEachAnimal(sim,add);
 const live=new CoastalFaunaSim(2187);
 live.smallBedWildlife=live.sketchWildlife=live.habitatTravel=live.articulatedBirds=true;
 // Use the full live roster, including the two residents of sediment burrows.
 live.articulatedWorms=true;
 live.ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 live.ecology.reset(land.seed,land.climate);
 for(let i=0;i<6;i++)for(const band of ['gulf','bay'])live.spawnSector(i,land,band);
 // The offshore visit can unload the bay flats and every reef in the live survey.
 forEachAnimal(live,add);
 // Seasonal flights and nocturnal strand visitors can be absent from
 // the daylight survey. Use occupied sites under their own forcing.
 const plants=reedFamily(exampleWorlds.find(w=>w.id==='wetland').create(null,2187,{live:true}),true);
 // Include winter bay meadows and banks. The Gulf-only seasonal
 // transects can miss the entire diving flock and its shore neighbours.
 for(const [weather,count,band='gulf'] of [
  [{dayOfYear:78},1],[{dayOfYear:115,solarHour:8.2,airTemperature:24},2],[{dayOfYear:200,solarHour:0},5],
  [{dayOfYear:21,solarHour:1},3,'bay']
 ]){
  const shore=new Wetland(2187,{...land.climate,...weather},null,1,initialRunup);
  const local=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,land:shore,marshAssets:plants,
   ecology:new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true})});
  local.ecology.reset(2187,shore.climate);
  if(band==='bay')local.smallBedWildlife=local.articulatedBirds=true;
  for(let i=0;i<count;i++)local.spawnSector(i,shore,band);
  forEachAnimal(local,a=>{if(!forms.has(a.kind??a.speciesId))add(a);});
 }
 for(const rec of live.sectorRecords.values())for(const a of rec.encrusters??[]){
  // Count attached species too, but keep any loose specimen for the impulse check.
  if(!a.cement||!forms.has(a.speciesId))add(a);
 }
 const site=findVault(live,land,'lantern-hermit',{x:0,z:0});
 live.ensureSectorsAround(site.x,site.z,land);
 forEachAnimal(live,a=>{if(!forms.has(a.kind??a.speciesId))add(a);});
 for(const {id} of REGIONAL_FAUNA)assert.ok(forms.has(id),id);
 const other=new Set(['white-coral','crown-coral','live-sand-dollar','live-sea-star','sea-whip','sea-sponge','pore-sponge','pen-shell',
  'spionid','zooplankton','swale-larvae']);
 for(const {id,status,kind} of inventory){
  if(kind==='Animals'&&status==='Beach'&&!other.has(id))assert.ok(forms.has(id),id);
 }
 let count=0;
 for(const [id,a] of forms){
  if(a.cement||a.sessile)continue;
  count++;
  Object.assign(a,{vx:0,vy:0,vz:0,alive:true,emerged:true,present:true,hidden:0,outOfHabitat:false,visibility:1});
  const parts=envelope(a,dimensions(a),land);
  const volume=e=>e.l*e.h*e.w;
  assert.ok(parts.length&&parts.every(e=>Number.isFinite(volume(e))&&volume(e)>0),id);
  const {center}=parts.reduce((p,q)=>volume(p)>volume(q)?p:q);
  const r=.5+contactReach(a),s={...rock(),px:center.x-r,lift:2,pz:center.z,floor:center.y-2.02};
  shot(a,s,2*r/s.vx,world(a),land);
  assert.ok(s.vx<20&&a.vx>0&&Number.isFinite(speed2(a)),id);
  near((20-s.vx)/s.invMass,animalMass(a)*a.vx);
 }
 t.diagnostic(count+' mobile forms received momentum');
});

test('cement takes compression, releases under shear and transfers the remaining momentum',()=>{
 const mounted=()=>({...target(),len:.024,height:.016,width:.024,baseId:'base',cement:true,
  nx:0,ny:1,nz:0,rank:.3125,yaw:0,plume:0,openness:0});
 const a=mounted(),s={...rock(),px:0,lift:1.3,vx:0,vy:-14};
 shot(a,s);
 assert.ok(a.cement&&a.alarm);near(s.vy,0);near(a.vy,0);
 const b=mounted(),p=rock();
 shot(b,p);
 assert.ok(!b.cement&&b.falling&&b.vx>0);
 near((20-p.vx)/p.invMass,animalMass(b)*b.vx);
});

test('a thrown rock strikes attached and loose seafloor groups even outside the draw list',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const ids=new Set(['white-coral','crown-coral','live-sand-dollar','live-sea-star','sea-whip','sea-sponge','pore-sponge','pen-shell']);
 for(const [i,j] of [[-8,-5],[-8,-4],[-7,-3],[-7,-6]]){
  const tile=coastalPropsForTile(land,i,j,null,true,true,true);
  for(const g of tile.groups){
   const name=tile.items[g.itemIndices[0]]?.materialId;
   if(!ids.delete(name))continue;
   const shore={},view=props({agents:[]},land);
   view.view.activePhysics={shore};
   const body={g,tile,vx:0,vy:0,vz:0,sleeping:true};
   Object.assign(view,{dynamicGroups:new Map(),settledEdits:new Map(),
    _loadTile:()=>tile,_activateGroup:()=>body});
   surveyBedBody(shore,i+','+j,tile,g);
   const site=[...shore.bedBodies.values()][0];
   const {center}=site.parts[0],s={...rock(),px:center.x-.6,pz:center.z,floor:center.y-2,lift:1.98};
   animalContacts(view,sea,.05).sweep(s,.05);
   assert.ok(s.vx<20,name);
   if(g.fixed)assert.ok(body.sleeping&&!body.vx,name);
   else{
    assert.ok(!body.sleeping&&body.vx>0,name);
    near((20-s.vx)/s.invMass,body.vx*g.mass);
   }
  }
 }
 assert.deepEqual([...ids],[]);
});

test('a live wildlife decision integrates an incoming shove after normal steering',()=>{
 const run=hit=>{
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
  sim.spawnSector(0,land,'gulf');
  const a=sim.agents.find(a=>a.speciesId==='ghost-crab');
  Object.assign(a,{emerged:true,burrowDepth:0,hidden:0,vx:0,vz:0,vy:0});
  sim.agents=[a];
  const s={...rock(),px:a.x-.25,pz:a.z,lift:1.98,floor:a.y-2,vx:8};
  if(hit){
   shot(a,s,.05,sim,land);
   assert.ok(a.vx>0&&a.recoil);
  }
  sim.step(1/30,land);
  return a;
 };
 const free=run(false),hit=run(true);
 assert.ok(hit.x>free.x&&hit.vx>free.vx);
});

test('placed animals receive the same throw through their existing rigid bodies, once',async t=>{
 const lib=seedLibrary();
 installCoastalFaunaMaterials(lib);
 const crab=growCoastalFaunaAsset('ghost-crab',2187,true);
 lib.assets.push(crab);
 lib.world.instances=[{id:crab.id,assetId:crab.id,
  transform:{position:[0,2,0],rotation:[0,0,0],scale:Array(3).fill(crab.fauna.defaultScale)}}];
 const fauna=new CoastalFaunaSim(2187);
 fauna.syncPlaced(lib);
 const sim=await StudioPhysics.create(lib,'world','arch');
 const original=sim.shore;
 t.after(()=>{sim.shore=original;sim.dispose();});
 const view=props(fauna);
 Object.assign(view.view,{islandShore:{},activePhysics:sim});
 view.dynamicGroups=new Map();view.tiles=new Map();
 const {body}=[...sim.bodies.values()].find(r=>r.instance.id===crab.id),p=body.worldCom();
 const stones=new RollingStones(sea,level.height,0,0);
 const shore={sim,props:view,sea,stones,land:level};
 sim.shore=shore;stones.motion.props=view;
 stones.motion.timber=new TimberSwash(shore);
 const dt=1/24;
 const g={x:p.x-.31,z:p.z,baseH:0,id:1,indices:[],itemIndices:[0],grain:{
  ux:1,uz:0,length:.048,thickness:.044,relativeDensity:2.6,stone:'pebble-dark'}};
 stones.release({g,tile:{items:[]},key:'0,0:1',dx:0,dy:p.y-.022,dz:0,vx:14,vy:0,vz:0,vPitch:0,vRoll:0});
 solveStock(view,dt,level);
 stones.motion.advance(stones.local,sea,level.height,dt,false);
 const s=stones.body(g);
 assert.ok(body.linvel().x>0&&s.vx<14);
 near((14-s.vx)/s.invMass,body.mass()*body.linvel().x,1e-4);
});

test('support takes downward impulse, while a free body takes it directly',()=>{
 for(const landed of [false,true]){
  const a={...target(),y:landed?.05:1},s={...rock(),px:0,lift:a.y+.4,vx:0,vy:-12};
  let load=0;
  const dt=.05,pores={press(x,z,r,f){load+=dt*f;}};
  const contacts=animalContacts(props(world(a)),sea,dt,pores);
  contacts.sweep(s,dt);
  near((s.vy+12)/s.invMass,load-animalMass(a)*a.vy);
  if(landed){near(a.vy,0);near(s.vy,0);assert.ok(load>0);}
  else{near(load,0);near(s.vy,a.vy);assert.ok(a.vy<0);}
 }
});

test('a moving body meets the same rock at the same point with one sweep or sixteen',()=>{
 const run=n=>{
  const a={...target(),vx:2,x:1.99},s={...rock(),px:1.49};
  const contacts=animalContacts(props(world(a)),sea,.05);
  for(let i=0;i<n;i++){
   const left=contacts.sweep(s,.05/n,i*.05/n);
   s.px+=left*s.vx;
  }
  return {a,s};
 };
 const single=run(1),fine=run(16);
 near(single.s.px,fine.s.px);near(single.a.vx,fine.a.vx);
 assert.ok(single.a.vx>2);
});

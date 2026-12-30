import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Scene,Vector3} from 'three';
import {weaveBasket} from '../src/asset-studio/island-shore/basket.js';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {moundView,sitesNear} from '../src/asset-studio/island-shore/mound-survey.js';
import {houseLots} from '../src/asset-studio/island-shore/mound-huts.js';
import {yardLayout} from '../src/asset-studio/island-shore/mound-yard.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {react} from '../src/asset-studio/material-reactions.js';

import {surveyFires} from '../src/asset-studio/island-shore/hearth.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {AeolianBed,STEP,COUNT} from '../src/asset-studio/island-shore/aeolian.js';
import {stepVessels,belowLip,catchWater,waterRows} from '../src/asset-studio/island-shore/open-water.js';

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
function coast(seed){
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 const [x,,z]=moundView(land).target;
 return {land,sites:sitesNear(land,x,z,230)};
}
function household(t){
 const {land,sites:[site]}=coast(17);
 const lib=seedLibrary();
 installCoastalMaterials(lib,true);
 const w=new MaterialWorld(lib.materials);
 w.fire=new FireDynamics(w);w.liquids=new LiquidHeat();
 w.lightning=new LightningHeat({fuelWetness:0,rainRateMmHr:0});
 const sand={version:0,offset:()=>0,height:(x,z)=>land.height(x,z)};
 const sea={seaLevel:0,time:0,height:()=>0,flow:()=>new Vector3(),pools:{get:()=>null}};
 const stones=sea.stones=new RollingStones(sea,sand.height,0,0);
 const sim={time:0,wind:{speed:1,heading:0},world:{gravity:new Vector3(0,-9.81,0)},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)},materialWorld:w,pondSea:sea,shore:{land,stones}};
 sim.waterMaterial=w.palette.get('water');sim.shore.sim=sim;sim.sandTerrain=sand;
 sea.drops=[];
 const props=sim.shore.props=new CoastalPropsView({scene:new Scene(),library:lib,sea,uniforms:{},liveStudio:true,
  islandShore:{},sketchWildlife:true,spectralOptics:true,activePhysics:sim},'');
 props.land=land;props.sand=sand;
 t.after(()=>props.dispose());
 const key=Math.floor(site.x/REED_TILE)+','+Math.floor(site.z/REED_TILE);
 const tile=props._loadTile(key,land,sand);
 const find=label=>tile.items.find(p=>p.label===label).anchor;
 return {props,land,sand,sea,w,sim,site,stones,key,tile,find};
}

test('an earlier firing hands off consumed fuel and live heat, with no second ignition on a visit',t=>{
 const {sim,tile,w,key,props,sea,land,sand}=household(t);
 const total=()=>tile.groups.filter(g=>g.hearth).reduce((sum,g)=>sum+g.mass,0);
 const before=total();
 surveyFires(sim.shore);
 const hot=[...w.lightning.sites.values()].filter(s=>s.flameW>0);
 assert.ok(hot.length&&total()<before);
 const left=total();
 for(let i=0;i<8;i++){
  w.lightning.update(sim,[],.125);
  for(const s of hot)w.liquids.finish(sim,s,react(s,w.air,w.air.at(s.position),.125,1,w.fire),.125);
  w.air.advance(.125,sim.wind);
 }
 assert.ok(total()<left);
 sea.height=()=>100;
 w.lightning.update(sim,[],.125);
 for(const s of hot){
  react(s,w.air,w.air.at(s.position),.125,1,w.fire);
  assert.equal(s.flameW,0);
 }
 sea.height=()=>0;
 const old=hot.map(s=>s.h);
 props.tiles.clear();props.dynamicGroups.clear();
 const again=props._loadTile(key,land,sand);
 surveyFires(sim.shore);
 assert.deepEqual(hot.map(s=>s.h),old);
 for(const g of tile.groups.filter(g=>g.hearth))near(again.groups[g.id].mass,g.mass);
});

test('a flooded fireplace receives no combustible heat and late discovery cannot restart a spent fire',t=>{
 for(const flooded of [true,false]){
  const {sim,w,sea}=household(t);
  if(flooded)sea.height=()=>100;
  else sim.time=2000;
  surveyFires(sim.shore);
  const sites=[...w.lightning.sites.values()];
  assert.ok(sites.length&&sites.every(s=>!s.flameW&&s.t<350));
  assert.ok(flooded?sites.every(s=>s.fuel===1):sites.some(s=>s.fuel<1));
 }
});

test('closed panels stop saltation, open doors transmit it and both sides of page edges balance',()=>{
 const {land,sites}=coast(10);
 const climate={...land.climate,prevailingWindSpeed:19,prevailingWindHeading:0};
 const sand={density:1600,moisture:0,friction:.65,cohesion:0,adhesion:0};
 land.setClimate(climate,sand);
 const wind=new WindSand(land);
 wind.prepareCoast(sand);
 const bed=wind.aeolian=new AeolianBed(land,climate,4,()=>[]);
 const walls=bed.screens;
 let covered=0;
 for(const s of sites)for(const p of yardLayout(s))if(p.kind==='hearth'&&p.indoor){
  const {x,z}=p,probe={};
  near(wind.driftHeight(x,z,wind.bed,probe),0);
  near(wind.driftAt(wind.driftSite(x,z)),0);
  near(probe.mobile,0);
  covered++;
 }
 assert.ok(covered>=2);
 const site=sites[1],h=houseLots(site)[0],d=h.depth-h.overhang;
 const u=Math.cos(h.angle),v=Math.sin(h.angle);
 const at=(x,z)=>[h.x+u*x-v*z,h.z+v*x+u*z];
 const hit=(a,y)=>walls.intercept(...at(a,d+1),y,...at(a,d-1),y);
 assert.equal(hit(0,site.h),false);
 assert.equal(hit(h.door+1,site.h),true);
 assert.equal(hit(h.door+1,site.h+h.eave+5),false);
 for(const [wx,wz,entering] of [[u,v,false],[v,-u,true]]){
  let delta=0,nodes=0,through=0;
  const door=at(0,d-.45);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const tx=Math.floor(h.x/REED_TILE)+i,tz=Math.floor(h.z/REED_TILE)+j;
   const a=bed.solve(tx,tz,wx,wz,1);
   bed.screens=null;
   const b=bed.solve(tx,tz,wx,wz,1);
   bed.screens=walls;
   for(let k=0;k<a.mobile.length;k++){
    delta+=a.relief[k]-b.relief[k];
    if(a.mobile[k]!==b.mobile[k])nodes++;
    const x=tx*REED_TILE+k%COUNT*STEP,z=tz*REED_TILE+Math.floor(k/COUNT)*STEP;
    if(Math.hypot(x-door[0],z-door[1])<.35)through+=a.mobile[k];
   }
  }
  assert.ok(nodes>1000);
  near(delta,0);
  assert.equal(through>1,entering);
 }
});

test('scoop a finite volume, carry it, save it, tip part out, then invert and account for every drop',t=>{
 for(const name of ['Wooden cup','Wooden bowl']){
  const {sim,props,find,stones,key,sea,sand,land}=household(t);
  const g=find(name),b=g.basin,dry=g.mass,body=stones.track(g,key);
  const rho=sim.waterMaterial.density,take=b.capacity*.75;
  let source=take;
  sea.pools={get:()=>null,availableAt:()=>source,withdrawAt:(_,v)=>{source-=v;}};
  // Immerse only the chosen piece, with the rim fully under.
  sea.height=(x,z)=>Math.hypot(x-g.x,z-g.z)<b.lip+.001?g.baseH+1:0;
  const tick=()=>stepVessels(props,1/24);
  for(let j=0;j<12;j++)tick();
  near(source,0);near(b.water.mass,take*rho);near(1/body.invMass,dry+take*rho);
  const p=new Vector3(g.x,g.baseH+b.bottom,g.z);
  assert.equal(props.beginGrab(p,.04,g),1);
  sea.height=()=>0;
  props.moveGrab(p.clone().add(new Vector3(1,.6,.2)));
  tick();
  near(sea.openVessels.get(g).frame.mouth.x,g.x+1);
  near(b.water.mass,take*rho);assert.equal(sea.drops.length,0);
  const rows=[];waterRows(sea.openVessels,p,rows);
  assert.ok(rows.length&&rows.every(row=>row.cy===rows[0].cy));
  props.endGrab();
  props.tiles.clear();props.dynamicGroups.clear();
  const copy=props._loadTile(key,land,sand).groups[g.id];
  near(copy.mass,g.mass);near(copy.basin.water.mass,take*rho);
  const theta=.34;
  body.rotation.setFromAxisAngle(new Vector3(1,0,0),theta);
  // The diminishing head above the low point drains asymptotically.
  for(let j=0;j<480;j++)tick();
  const expected=belowLip(b,Math.cos(theta),-b.lip*Math.sin(theta));
  near(copy.basin.water.mass/rho,Math.min(expected,take),.000003);
  assert.ok(copy.basin.water.mass>0);
  body.rotation.setFromAxisAngle(new Vector3(0,0,1),Math.PI);
  for(let j=0;j<40;j++)tick();
  near(copy.basin.water.mass,0);near(copy.mass,dry);
  near(sea.drops.reduce((v,d)=>v+d.poolVolume,0),take,1e-10);
 }
});

test('a poured parcel crosses the mouth, with overflow retained in flight and no catch through the side',t=>{
 const {props,find,sea}=household(t);
 const g=find('Wooden cup'),b=g.basin;
 stepVessels(props,1/24);
 const mouth=sea.openVessels.get(g).frame.mouth;
 const volume=b.capacity*1.23;
 const d={x:g.x,y:mouth.y-.04,z:g.z,r:Math.cbrt(volume*3/(4*Math.PI)),poolVolume:volume,vx:0,vy:-1,vz:0};
 catchWater(sea,d,{...d,x:g.x+.3});
 near(b.water.mass,0);
 catchWater(sea,d,{...d,y:mouth.y+.04});
 near(b.water.mass,b.capacity*1000);near(d.poolVolume,volume-b.capacity);
 assert.equal(find('Woven basket').basin,undefined);
});

test('a finger can draw a complete open weft out through contacts, retaining all the reed stock on reload',t=>{
 const {props,land,sand,tile,stones,key,find}=household(t);
 const g=find('Woven basket'),mass=g.mass,body=stones.track(g,key);
 const strand=g.weave.at(-1),slot=strand.slots[0],end=tile.ellipsoids[slot];
 const p=new Vector3(end.cx,end.cy,end.cz);
 assert.equal(g.weave.flatMap(a=>a.slots).length,g.walls.length);
 assert.equal(props.beginGrab(p,.027,g,slot),1);
 const st=props.hand[0].st,rod=st.line.rod;
 const parts=tile.groups.filter(part=>part.cord);
 assert.ok(body.dormant&&g.spent&&parts.length===g.weave.length);
 near(parts.reduce((sum,s)=>sum+s.mass,0),mass);
 near(rod.arc.at(-1),strand.length);
 assert.equal(rod.p.length,strand.points.length);
 const base=g.baseH;
 for(let j=0;j<96;j++){
  props.moveGrab(p.clone().add(new Vector3(0,.018*j,0)));
  props.stepDynamic(1/24,land,sand);
 }
 assert.ok(rod.p.every(q=>q.y>base+.5));
 assert.ok(parts.filter(part=>part!==st.g).every(part=>part.manual.line.rod.p.every(q=>q.y<base+.48)));
 for(const part of parts)assert.ok(part.manual.line.rod.edges.every(e=>!e.cut));
 props.endGrab();
 const endY=rod.p[0].y;
 for(let i=0;i<9;i++)props.stepDynamic(1/24,land,sand);
 assert.ok(rod.p[0].y<endY);
 const positions=rod.p.map(p=>p.toArray()),speeds=rod.vel.map(p=>p.toArray());
 props.dynamicGroups.clear();props.tiles.clear();
 const restored=props._loadTile(key,land,sand);
 const restoredRod=restored.groups[st.g.id].manual.line.rod;
 assert.deepEqual(restoredRod.p.map(p=>p.toArray()),positions);
 assert.deepEqual(restoredRod.vel.map(p=>p.toArray()),speeds);
 assert.equal(restored.groups[st.g.id].manual.sleeping,false);
 assert.equal(restored.groups[g.id].indices.length,0);
 near(restored.groups.filter(a=>a.cord).reduce((sum,s)=>sum+s.mass,0),mass);
});

test('basket floor and wall alternate at each crossing and every course has free ends',()=>{
 for(const [r,h] of [[.195,.44],[.274,.23]]){
  const g={indices:[]};
  weaveBasket(g,{r,h,angle:0},()=>g.indices.push(g.indices.length),()=>.5);
  const rods=g.weave.map(a=>a.points.map(p=>new Vector3(...p)));
  const diameter=2*g.weave[0].gauge;
  const stakes=[],floor=[];
  for(const path of rods.slice(0,10)){
   stakes.push(path[0],path.at(-1));
   const base=path.filter(p=>Math.hypot(p.x,p.z)<.75*r);
   // The centre span is split about its pivot.
   if(base.length===6)base.splice(2,1);
   assert.equal(base.length,5);
   floor.push(base);
   for(let i=1;i<5;i++)assert.ok(Math.abs(base[i].y-base[i-1].y)>diameter);
  }
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
   const a=floor[i][j],b=floor[5+j][i];
   assert.ok(Math.abs(a.y-b.y)>diameter);
   if(i!==2||j!==2){near(a.x,b.x);near(a.z,b.z);}
  }
  const angle=p=>Math.atan2(p.z,p.x),previous=new Map();
  for(const [j,course] of rods.slice(10).entries()){
   assert.ok(course[0].distanceTo(course.at(-1))>diameter);
   assert.equal(course.length-2,stakes.length);
   for(const [i,p] of course.slice(1,-1).entries()){
    const stake=stakes.find(q=>Math.cos(angle(p)-angle(q))>1-1e-7);
    assert.ok(stake);
    const radius=Math.hypot(stake.x,stake.z)*(.76+.24*(p.y-diameter)/(h-diameter));
    const d=Math.hypot(p.x,p.z)-radius;
    assert.ok(d*(i%2?-1:1)>diameter);
    if(j)assert.ok(previous.get(stake)*d<0);
    previous.set(stake,d);
   }
  }
 }
});

test('one palm can brace a basket while a second hand picks a single reed through ray selection',t=>{
 const {sim,props,tile,land,sand,sea,find}=household(t);
 const g=find('Woven basket'),hands=new BeachHands(sim,{props},sea);
 const aim=slot=>{
  const e=tile.ellipsoids[slot];
  const ray=new Ray(new Vector3(e.cx,e.cy+.2,e.cz),new Vector3(0,-1,0));
  const hit=props.pick(ray,null,true);
  assert.equal(hit.propGroup,g);assert.ok(g.indices.includes(hit.propSlot));
  const p=hit.point.clone();
  sim.sphereGrip={target:p,forceLimit:825,bounded:true,items:[],packets:[],soft:[],mass:g.mass,
   carrier:{position:p.clone(),velocity:new Vector3()}};
  return hit;
 };
 const rim=g.weave.at(-1);
 const a=aim(rim.slots[10]);
 assert.equal(props.beginGrab(a.point,.062,g,a.propSlot),1);
 hands.select(1);
 const b=aim(rim.slots[0]);
 assert.equal(props.beginGrab(b.point,.027,g,b.propSlot),1);
 const first=hands.parked.props;
 assert.ok(first.length>1&&first.length<g.weave.length&&first.every(h=>h.knuckles.length));
 assert.equal(props.hand[0].knuckles.length,1);
 assert.ok(props.hand[0].st.g.indices.includes(b.propSlot));
 sim.sphereGrip.mass=props.hand[0].st.g.mass;
 props.moveGrab(b.point.clone().add(new Vector3(0,.04,0)));
 props.stepDynamic(1/24,land,sand);
 assert.ok(props.hand[0].reaction.f.length()>0);
 props.endGrab();hands.select(0);
 assert.ok(first.every(h=>h.st.held));
 props.endGrab();
 assert.ok(first.every(h=>!h.st.held));
});

test('pouring mixed water between vessels conserves heat, dissolved load and the sea share',t=>{
 const {sim,props,find,sea,stones,w}=household(t);
 const a=find('Wooden cup'),b=find('Wooden bowl');
 const tick=()=>stepVessels(props,1/24);
 tick();
 const vol=a.basin.capacity/3;
 const pour=(g,d)=>{
  const p=sea.openVessels.get(g).frame.mouth;
  Object.assign(d,{x:p.x,y:p.y-.01,z:p.z});
  return catchWater(sea,d,{...d,y:p.y+.02});
 };
 const sample=()=>({vx:0,vy:-.4,vz:0,r:Math.cbrt(vol*3/(4*Math.PI)),x:0,y:0,z:0});
 const first={...sample(),poolVolume:vol},second={...sample(),flow:true};
 const hot=w.liquids.drop(sim,first),cold=w.liquids.drop(sim,second);
 hot.h+=30000;hot.solutes={binder:.001};
 const energy=(hot.h+cold.h)*hot.mass;
 assert.equal(pour(a,sample()),false);
 assert.equal(pour(a,first),true);
 assert.equal(pour(a,second),true);
 near(a.basin.water.mass*a.basin.water.h,energy);
 const body=stones.body(a);
 assert.ok(body.vy<0);
 body.rotation.setFromAxisAngle(new Vector3(1,0,0),Math.PI);
 sea.appendDrop=()=>false;
 tick();
 near(a.basin.water.mass,vol*2000);
 delete sea.appendDrop;
 for(let i=0;i<12;i++)tick();
 assert.ok(sea.drops.length);
 for(const d of sea.drops)assert.equal(pour(b,d),true);
 tick();
 near(b.basin.water.mass*b.basin.water.h,energy);
 near(b.basin.water.solutes.binder,.001);
 near(b.basin.water.pooled,vol,1e-12);
 near(a.basin.water.mass,0);
});

test('a partly immersed tilted bowl reaches the outside waterline without cycling water',t=>{
 const {props,find,sea,key,stones}=household(t);
 const g=find('Wooden bowl'),b=g.basin,body=stones.track(g,key);
 let drawn=0;
 sea.pools={get:()=>null,availableAt:()=>Infinity,withdrawAt:(_,v)=>{drawn+=v;}};
 let level=g.baseH+1;
 sea.height=(x,z)=>Math.hypot(x-g.x,z-g.z)<g.r+.001?level:0;
 const tick=()=>stepVessels(props,1);
 tick();
 near(drawn,b.capacity);
 const theta=.65;
 body.rotation.setFromAxisAngle(new Vector3(1,0,0),theta);
 tick();
 const {rim,mouth}=sea.openVessels.get(g).frame;
 level=(rim.y+mouth.y)/2;
 const expected=belowLip(b,Math.cos(theta),level-mouth.y);
 assert.ok(expected>0&&expected<.9*b.capacity);
 for(let i=0;i<12;i++)tick();
 near(b.water.mass/1000,expected);
 near(sea.drops.reduce((v,d)=>v+d.poolVolume,0),drawn-expected,1e-10);
 near(drawn,b.capacity,1e-10);
});

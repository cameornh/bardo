import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Scene,PerspectiveCamera,Ray} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {leafObstacles,projectLeaf} from '../src/asset-studio/island-shore/leaf-contact.js';
import {pickLeaves,missingLeaf} from '../src/asset-studio/island-shore/rhizomes.js';

test('a falling case bears on the actual carried house, blocking a drop but leaving an adjacent path free',()=>{
 const land=new Wetland(2187,{dayOfYear:195}),sim=new CoastalFaunaSim(2187);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 ecology.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology});
 for(let i=0;i<5;i++)for(const band of ['gulf','bay'])sim.spawnSector(i,land,band);
 const a=sim.agents.find(a=>a.hermit?.home&&!a.hermit.home.spiral);
 assert.ok(a);
 sim.agents=[a];sim.sectorRecords.clear();
 const tile=coastalPropsForTile(new Wetland(2187),-1,-3,null,true,true,true);
 const g=tile.groups.find(g=>g.emptyShell);
 assert.ok(g);
 const rest=tile.ellipsoids.map(e=>e.cy);
 for(const yaw of [0,1.2]){
  Object.assign(a,{x:0,y:a.height*.5,z:0,yaw,bodyYaw:yaw,bed:0,emerged:true,alive:true,hidden:0,outOfHabitat:false});
  const parts=envelope(a,dimensions(a),land);
  const peak=parts.reduce((p,q)=>p.center.y+p.h>q.center.y+q.h?p:q);
  const top=peak.center.y+peak.h;
  const drop=(offset,enabled)=>{
   a.vx=a.vy=a.vz=0;a.emerged=enabled;
   const sea={height:()=>-2,flow:()=>({x:0,z:0})};
   const stones=new RollingStones(sea,()=>0,0,0);
   stones.motion.props={land,view:{garden:{fauna:{sim}}}};
   const st={g,tile,key:'-1,-3:'+g.id,dx:peak.center.x+offset-g.x,dy:top+.18-g.baseH,
    dz:peak.center.z-g.z,vx:0,vy:-2.8,vz:0,vPitch:0,vRoll:0};
   for(const i of g.indices)tile.ellipsoids[i].cy=rest[i]+st.dy;
   stones.release(st);
   const s=stones.body(g);
   assert.equal(s.material,'empty-hobbleshell');
   assert.ok(s.bearingHeight>s.thickness*2);
   for(let i=0;i<5;i++)stones.motion.advance(stones.local,sea,stones.bed,1/30,false);
   return s;
  };
  assert.ok(drop(0,true).lift>=top-.015);
  assert.ok(drop(0,false).lift<top*.5);
  assert.ok(drop(2,true).lift<top*.5);
 }
});

test('leaf contact resolves inclined mineral and sponge envelopes without touching a clear tip',()=>{
 for(const sponge of [0,1]){
  const e={cx:0,cy:-1,cz:0,ax:.1,ay:0,az:.1,bx:-.1,by:0,bz:.1,nx:0,ny:.05,nz:0,boundR:.34,sponge};
  const grid=leafObstacles([{groups:[{indices:[0],hardbottom:!sponge,openings:sponge?[{}]:null}],ellipsoids:[e]}]);
  const point=new Vector3(.03,-.99,.02);
  assert.ok(projectLeaf(grid,point,.003));
  assert.ok(point.distanceTo(new Vector3(.03,-.99,.02))>.01);
  assert.equal(projectLeaf(grid,point,.0029,true),false);
  const clear=new Vector3(.7,-1,0);
  assert.equal(projectLeaf(grid,clear,.003),false);
  assert.equal(clear.x,.7);
 }
});

test('pinching a submerged blade, tension, buoyancy, current and restore preserve its material points',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sea={time:0,height:()=>0,flow:()=>new Vector3(.16,0,0)};
 const sim={shore:{},world:{gravity:new Vector3(0,-9.81,0)},matter:{groundHeight:(_,x,z)=>land.height(x,z)},pondSea:sea};
 const camera=new PerspectiveCamera(55,1.42,.01,120);
 const props=new CoastalPropsView({scene:new Scene(),camera,sea,uniforms:{},spectralOptics:true,islandShore:{},activePhysics:sim},'');
 sim.shore.props=props;
 t.after(()=>props.dispose());
 const [x,z]=worldAtShore(land,-37,-24),y=land.height(x,z);
 camera.position.set(x,y+.42,z+.5);camera.lookAt(x,y+.1,z);camera.updateMatrixWorld(true);
 props.update(land,camera,0,{version:0,offset:()=>0,height:(x,z)=>land.height(x,z)});
 const [key,tile]=[...props.tiles].sort((a,b)=>(b[1].canopy?.size??0)-(a[1].canopy?.size??0))[0];
 const ray=new Ray(camera.position,new Vector3(0,-1,0));
 const g=[...tile.canopy].find(g=>g.item.materialId==='manatee-grass'&&g.r>.3);
 assert.ok(g);
 ray.origin.set(g.x,g.baseH+.5,g.z);
 const blades=pickLeaves(props,tile,g,ray);
 const e=blades.get(7);
 assert.ok(e&&e.blade===7);
 for(let i=1;i<8;i++)for(const k of 'xyz'){
  const a=blades.get(i-1),b=blades.get(i);
  assert.ok(Math.abs(a['c'+k]+a['a'+k]-b['c'+k]+b['a'+k])<1e-8);
 }
 const point=new Vector3(e.cx,e.cy,e.cz);
 const grip=sim.sphereGrip={bounded:true,forceLimit:825,target:point.clone(),carrier:{position:point.clone(),velocity:new Vector3()},mass:.1};
 function grab(){
  assert.equal(props.beginGrab(point,.012,g),1);
  const st=props.hand[0].st;
  assert.ok(st.g.leaf&&st.g.rows.length<g.rows.length);
  assert.equal(g.rows.filter(e=>missingLeaf(tile,e)).length,st.g.rows.length);
  return st;
 }
 const touch=grab();
 props.endGrab();
 assert.equal(tile.plucked.size,0);
 const held=grab();
 assert.equal(held.g.frond,touch.g.frond);
 for(let i=0;i<30;i++){
  const p=grip.carrier.position.copy(point).add(new Vector3(.004*i,.012*i,0));
  grip.strandForce(new Vector3(),grip.carrier,1/90);props.moveGrab(p);
 }
 assert.ok(held.torn);
 const last=held.drape.nodes.at(-1).p.clone();
 props.endGrab();
 const loose=tile.groups.at(-1),st=loose.manual;
 assert.ok(st?.falling);
 assert.ok(st.drape.nodes.at(-1).p.distanceTo(last)<1e-6);
 const center=st=>st.drape.nodes.reduce((p,n)=>p.add(n.p),new Vector3()).divideScalar(st.drape.nodes.length);
 const from=center(st);
 for(let i=0;i<60;i++)props.stepDynamic(1/30,land);
 const after=center(st);
 assert.ok(after.x>from.x+.1&&after.y>from.y+.01);
 props.tiles.clear();props.dynamicGroups.clear();
 props.cuts=new Map(JSON.parse(JSON.stringify([...props.cuts])));
 const back=props._loadTile(key,land),part=back.groups.at(-1);
 assert.ok(part.manual.falling);
 assert.ok(center(part.manual).distanceTo(after)<1e-5);
 assert.ok(back.plucked.has(held.g.frond));
});

import {trackMinerals,observeSettlement,colonists} from '../src/asset-studio/island-shore/succession.js';
import {jointPlanes} from '../src/asset-studio/island-shore/rock-shape.js';
test('exposed limestone, cut shelves and loose blocks share recruitment and lose cover under burial',()=>{
 for(const form of [{hardbottom:true},{outcrop:true},{grain:{stone:'coquina-rock'}}]){
  const results=new Set();
  let barnacles=0;
  for(let seed=0;seed<45;seed++){
   const g={id:0,x:0,z:0,baseH:-2.4,indices:[0],...form};
   const e={cx:0,cy:-2,cz:0,ax:.32,ay:0,az:0,bx:0,by:0,bz:.38,nx:0,ny:.28,nz:0,boundR:.6,anchor:g};
   if(!g.hardbottom)e.planes=jointPlanes(e);
   const land={coastVersion:1,seed,height:()=>-2.4,shoreDistance:()=>-30};
   const sea={seaLevel:0,flow:()=>({x:0,z:0})};
   const ecology={sketchWildlife:true,ecoHours:10,resources:{plankton:1}};
   const alive=new Set();
   const props={ecology,dynamicGroups:new Map(),settledEdits:new Map(),setRecruit(l,s,p,k){
    if(k){alive.add(p.id);results.add(p.kind==='alga'?p.form:p.kind);}
    else alive.delete(p.id);
   }};
   const shore={land,props,sea,sim:{}};
   trackMinerals(shore,'0,0',{groups:[g],ellipsoids:[e]});
   observeSettlement(shore,.5);
   ecology.ecoHours+=80;observeSettlement(shore,.5);
   barnacles+=Object.values(props.settlementBases).flat().length;
   land.height=()=>0;
   observeSettlement(shore,.5);
   assert.equal(alive.size,0);
   assert.deepEqual(props.settlementBases,{});
  }
  assert.ok(barnacles>0);
  assert.deepEqual(results,new Set(['upright','turf','sheet','sponge','whip','antler','crown']));
 }
});

test('a mineral face has to stay still before the film can support recruits',()=>{
 const g={id:0,x:0,z:0,baseH:-1.5,grain:{stone:'coquina-rock',length:.6,thickness:.4,ux:1,uz:0},
  indices:[0]};
 const e={cx:0,cy:-1,cz:0,ax:.32,ay:0,az:0,bx:0,by:0,bz:.38,nx:0,ny:.28,nz:0,boundR:.88,anchor:g};
 e.planes=jointPlanes(e);
 const land={coastVersion:1,seed:42,height:()=>-1.5,shoreDistance:()=>-30};
 const body={travel:0,speed:0,held:true};
 const sea={seaLevel:0,flow:()=>({x:0,z:0}),stones:{body:()=>body}};
 const ecology={sketchWildlife:true,ecoHours:20,resources:{plankton:1}};
 const props={ecology,dynamicGroups:new Map(),settledEdits:new Map(),setRecruit(){}};
 const shore={land,props,sea,stones:sea.stones,sim:{}};
 trackMinerals(shore,'0,0',{groups:[g],ellipsoids:[e]});
 observeSettlement(shore,.5);
 assert.deepEqual(ecology.stableRoots,{});
 body.held=false;body.speed=.4;
 ecology.ecoHours+=20;observeSettlement(shore,.5);
 assert.deepEqual(ecology.stableRoots,{});
 body.speed=0;
 ecology.ecoHours+=20;observeSettlement(shore,.5);
 const sites=Object.values(ecology.stableRoots);
 assert.ok(sites.length&&sites.every(p=>p.film===0&&!p.kind));
 ecology.ecoHours+=40;observeSettlement(shore,.5);
 assert.ok(sites.some(p=>p.kind));
 body.held=true;observeSettlement(shore,.5);
 assert.deepEqual(ecology.stableRoots,{});
});

test('a fork stays joined during a pinch and movement of the camera cannot remove a physical obstacle',async()=>{
 const {contactsFor}=await import('../src/asset-studio/island-shore/leaf-contact.js');
 const {makeDrape}=await import('../src/asset-studio/island-shore/wrack-drape.js');
 const {macroalga}=await import('../src/asset-studio/coastal-benthos.js');
 const {randomSequence}=await import('../src/asset-studio/family.js');
 const g={fixed:true,id:0,indices:[],itemIndices:[0],x:0,z:0,baseH:-1,r:.25};
 const ellipsoids=[],tile={groups:[g],ellipsoids,items:[]};
 tile.items.push(macroalga([0,-1,0],1,false,randomSequence(4),(cx,cy,cz,axes,color,rough,maxRange,grassRoot,trait,blade)=>{
  const [ax,ay,az,bx,by,bz,nx,ny,nz]=axes,[r,green,b]=color;
  g.indices.push(ellipsoids.length);
  ellipsoids.push({anchor:g,cx,cy,cz,ax,ay,az,bx,by,bz,nx,ny,nz,r,g:green,b,rough,maxRange,
    grassRoot,benthic:[cx,cy+1,cz,trait],blade});
 },false,true));
 const view={camera:new PerspectiveCamera(),scene:new Scene(),sea:{},uniforms:{},spectralOptics:true,islandShore:{},activePhysics:{time:0}};
 const props=new CoastalPropsView(view,'');
 try{
  props.tiles.set('0,0',tile);
  const shore=view.activePhysics.shore={props,sea:{seaLevel:0}};
  const support={hardbottom:true,indices:[0],id:1,x:2,z:0};
  trackMinerals(shore,'0,0',{groups:[support],ellipsoids:[{cx:2,cy:-1,cz:0,ax:.2,ay:0,az:0,bx:0,by:0,bz:.33,nx:0,ny:.15,nz:0,boundR:.68}]});
  const hit=()=>projectLeaf(contactsFor(props,shore),new Vector3(2,-.97,0),.001,true);
  assert.ok(hit());
  const ray=new Ray(new Vector3(0,0,0),new Vector3(0,-1,0));
  const posed=pickLeaves(props,tile,g,ray),tip=posed.get(1);
  const p=new Vector3(tip.cx,tip.cy,tip.cz);
  view.activePhysics.sphereGrip={bounded:true,target:p,forceLimit:825};
  assert.equal(props.beginGrab(p,.008,g),1);
  const {st}=props.hand[0],drape=makeDrape(st);
  assert.equal(drape.pieces.length,3);
  assert.equal(drape.pieces[2].part[0],drape.pieces[0].part[4]);
  assert.equal(pickLeaves(props,tile,g,ray).size,posed.size-3);
  props.endGrab();
  assert.equal(pickLeaves(props,tile,g,ray).size,posed.size);
  props.tiles.clear();
  view.activePhysics.time++;
  assert.ok(hit());
 }finally{props.dispose();}
});

test('salmon crown recruits need offshore room, food and a nearly level foothold',()=>{
 const suitable=(overrides,depth=2,food=1)=>new Map(colonists({offshore:30,ny:1,span:.45,...overrides},depth,food)).get('crown');
 assert.ok(suitable({})>0);
 for(const control of [{ny:.8},{offshore:5},{offshore:110},{span:.13}]){
  assert.equal(suitable(control),0);
 }
 assert.equal(suitable({},.9),0);
 assert.equal(suitable({},2,0),0);
 const props=new CoastalPropsView({camera:new PerspectiveCamera(),scene:new Scene(),sea:{},uniforms:{},spectralOptics:true,islandShore:{}},'');
 try{
  const land=new Wetland(2187,undefined,null,1,initialRunup);
  const p={x:1,z:1,y:-2,ny:1,nx:0,nz:0,id:'foothold',kind:'crown',seed:112};
  props.setRecruit(land,null,p,.4);
  const g=props.tiles.get('0,0').groups.at(-1);
  assert.equal(g.coral.colony.speciesId,'crown-coral');
  const m=g.mass;
  assert.ok(m>0&&g.coral.attached&&g.sections.some(s=>s.mouth));
  props.setRecruit(land,null,p,.8);
  assert.ok(Math.abs(g.mass-8*m)<1e-7);
  props.setRecruit(land,null,p,0);
  assert.equal(g.coral.attached,false);
 }finally{props.dispose();}
});

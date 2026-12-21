import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray} from 'three';
import R from '@dimforge/rapier3d-compat';
import {animalMass,available,collectHand,pickAnimal} from '../src/asset-studio/island-shore/animal-contact.js';
import {dimensions,spinePoint} from '../src/asset-studio/wildlife-anatomy.js';
import {bindBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {rockTop} from '../src/asset-studio/island-shore/rock-shape.js';
import {heldMass} from '../src/asset-studio/sound-work.js';

const V=Vector3;
const flat=()=>({height:()=>0,faunaHeight:()=>0,shoreDistance:()=>-8});
const actor=()=>({speciesId:'unlisted',emerged:true,alive:true,x:0,y:.12,z:0,yaw:0,len:.24,width:.04,height:.05,sectorKey:'bay:1'});
const world=(...agents)=>({land:flat(),habitatTravel:true,agents,sectorRecords:new Map()});
function hand(sim,p,r,physics,aimed){
 const items=[];
 collectHand(sim,p,r,items,aimed,physics);
 for(const {animal} of items)animal.carried=false;
 return items.map(i=>i.animal);
}
const down=p=>new Ray(p,new V(0,-1,0));

test('an unfamiliar elongated body turns, grows and rotates the same way for pointing and gathering',()=>{
 const a=actor(),sim=world(a),p=new V(.135,a.y,0);
 for(const visibility of [0,.04,.149,.151,1]){
  a.visibility=visibility;
  assert.deepEqual(hand(sim,p,.016),[a]);
  assert.deepEqual(hand(sim,p,.014,null,a),[]);
  assert.deepEqual(hand(sim,new V(0,a.y,.08),.05,null,a),[]);
  const ray=down(new V(.1,.3,0));
  assert.equal(pickAnimal(sim,ray,null,1).animal,a);
  assert.equal(pickAnimal(sim,ray,null,.05),null);
  const nearer={distance:.02};
  assert.equal(pickAnimal(sim,ray,nearer,1),nearer);
  a.yaw=Math.PI/2;
  assert.equal(pickAnimal(sim,ray,null,1),null);
  assert.deepEqual(hand(sim,p,.04),[]);
  a.yaw=0;
 }
 const full=animalMass(a);
 a.sizeScale=.5;
 assert.deepEqual(hand(sim,p,.016),[]);
 const caught=[];
 collectHand(sim,a,.005,caught);
 assert.equal(caught[0].mass,full/8);
 assert.equal(heldMass(null,null,{fauna:{hand:caught}},1000),full/8);
 assert.equal(available(a),false);
 a.carried=false;
 for(const flag of [{emerged:false},{alive:false},{sessile:true},{outOfHabitat:true}]){
  assert.equal(available({...a,...flag}),false);
 }
});

test('a real coquina roof blocks both queries until displaced, even with stale shelter memory',()=>{
 const tile=coastalPropsForTile(new Wetland(2187),-4,-2,null,true,true,true);
 const stone=tile.groups.filter(g=>g.grain?.stone==='coquina-rock').sort((a,b)=>b.grain.length-a.grain.length)[0];
 const e=tile.ellipsoids[stone.indices[0]],top=rockTop(e),x=e.cx,z=e.cz;
 const a={...actor(),x,z,y:top.height(x,z,true)-.016,len:.02,width:.012,height:.008};
 const sim=world(a),p=new V(x,top.height(x,z)+.01,z),r=p.y-a.y+.01;
 sim.land.height=()=>a.y-.009;
 const physics={shelterEdits:new Map([['stone',[{...e}]]])};
 for(const raised of [false,true,false]){
  physics.shelterEdits.get('stone')[0].cy=e.cy+(raised?1:0);
  a.refuge=raised?{gap:.024,key:'stone'}:null;
  for(const visibility of [0,.07,1]){
   a.visibility=visibility;
   assert.equal(pickAnimal(sim,down(p),null,1,physics)?.animal,raised?a:undefined);
   assert.deepEqual(hand(sim,p,r,physics,a),raised?[a]:[]);
   assert.deepEqual(hand(sim,new V(x+.02,a.y,z),.025,physics),[a]);
  }
 }
});

test('a shell opening admits an axial reach, rejects a side reach and follows its host',()=>{
 const o={kind:'shell',index:0,x:0,y:.17,z:0,dx:0,dy:-1,dz:0,radius:.017,depth:.082};
 const a={...actor(),len:.038,width:.01,height:.01,refuge:{gap:.034,door:{...o}}};
 const physics={shelterEdits:new Map([['case',[o]]])},sim=world(a);
 const through=new V(0,.2,0),side=new V(.08,.12,0);
 assert.deepEqual(hand(sim,through,.062,physics),[a]);
 assert.deepEqual(hand(sim,side,.09,physics,a),[]);
 assert.equal(pickAnimal(sim,down(through),null,1,physics).animal,a);
 o.x=1;
 assert.deepEqual(hand(sim,side,.09,physics),[a]);
 assert.deepEqual(hand(sim,through,.062,physics),[]);
});

test('a current squid visit survives camera and detail changes, fade-out cannot revive a depleted or spent slot',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim({briefSquid:true}),sim=new CoastalFaunaSim(2187);
 sim.spectralWildlife=true;
 const [x,,z]=land.transectViewpoints().nearshore.target;
 sim.ensureSectorsAround(x,z,land);sim.ecology=eco;
 const a=sim.surveySquidPassage({x,z},land,{seaLevel:0});
 assert.ok(a);
 const sea=world(),cohort=eco.migration['brief-squid'];
 Object.assign(sea,{land,ecology:eco,sectorRecords:new Map([[a.foodSector,{squid:[a]}]])});
 const eye=new V(a.x,a.y+.3,a.z),before=structuredClone(cohort);
 const drawn=[];
 for(const [camera,detail,fade] of [[eye,2,1],[eye,.2,1],[new V(x+200,40,z),.25,1],[eye,1,0]]){
  a.visibility=a.presence=fade;
  drawn.push(collectFaunaEllipsoids(sea,camera,68,[],null,null,detail).length);
  const hit=pickAnimal(sea,down(eye),null,1);
  assert.equal(hit?.animal,a);
  assert.deepEqual(hand(sea,hit.point,.002),[a]);
 }
 assert.ok(drawn[0]>0&&drawn[2]===0&&drawn[3]===0);
 assert.deepEqual(cohort,before);
 a.visibility=a.presence=1;
 cohort.schools={[a.foodSector]:0};
 assert.deepEqual(hand(sea,a,.5),[]);
 Object.assign(cohort,before);cohort.schools=before.schools;
 a.consumedVisit=a.visit;
 assert.equal(pickAnimal(sea,down(eye),null,1),null);
 a.consumedVisit=0;
 cohort.visits++;
 assert.deepEqual(hand(sea,a,.5),[]);
 cohort.visits--;cohort.mass=0;
 assert.deepEqual(hand(sea,a,.5),[]);
});

test('a returning animal can be reached inside a cage and through its moving door, never across a solid wall',async t=>{
 await R.init();
 const sim=world(),physics={bodies:new Map()},world3d=new R.World({x:0,y:0,z:0});
 t.after(()=>world3d.free());
 function panel(x,y,z,w,h,d){
  const body=world3d.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x,y,z));
  physics.bodies.set(body.handle,{body,colliders:[world3d.createCollider(R.ColliderDesc.cuboid(w,h,d),body)]});
  return body;
 }
 const east=panel(.48,.24,0,.005,.24,.49);
 panel(-.48,.24,0,.005,.24,.49);
 for(const z of [-.48,.48])panel(0,.24,z,.49,.24,.005);
 panel(0,.48,0,.49,.005,.49);
 const land=sim.land;
 bindBarriers(land,physics);
 const original={kind:'spiders',homeX:0,homeZ:0,x:0,y:0,z:0,present:true,size:.027,visibility:1};
 const saved={hour:0,duneSites:[original]};
 archiveSites(saved,land,-1,0);
 assert.ok(!('x' in saved.duneSites[0])&&saved.duneSites[0].pocket);
 Object.assign(sim,{seed:42,time:60,bioHours:.3});
 const [a]=returnSites(sim,land,'bay:0',structuredClone(saved),'duneSites',-1);
 assert.ok(a.confined&&Math.abs(a.x)<.48&&Math.abs(a.z)<.48&&Math.hypot(a.x,a.z)>0);
 sim.sectorRecords.set('bay:0',{duneSites:[a]});
 a.visibility=0;
 const p=new V(.54,a.y+.005,a.z);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:true,activePhysics:physics}});
 assert.deepEqual(hand(sim,a,.01,physics),[a]);
 assert.equal(fauna.beginGrab(p,.56-a.x,a),0);
 east.setTranslation({x:.48,y:1,z:0},true);
 world3d.propagateModifiedBodyPositionsToColliders();
 assert.equal(fauna.beginGrab(p,.56-a.x),1);
 assert.equal(fauna.hand[0].animal,a);
 a.carried=false;a.present=false;
 assert.deepEqual(hand(sim,a,.01,physics),[]);
});

test('articulated reach follows flight and the curved spine, mass ignores a perch and shrinks with a nymph',()=>{
 const a={...actor(),speciesId:'laughing-gull',airborne:true,len:.4,width:.11,height:.09,wingSpan:1.05};
 const tip=new V(-.108,a.y+.018,.54),sim=world(a),mass=animalMass(a);
 assert.deepEqual(hand(sim,tip,.012),[a]);
 a.airborne=false;
 assert.deepEqual(hand(sim,tip,.012,null,a),[]);
 assert.equal(animalMass(a),mass);
 const snake={kind:'snakes',size:1.1,x:0,y:0,z:0,yaw:0,present:true,phase:0};
 const [x,,z]=spinePoint(snake,.75,snake.size);
 sim.sectorRecords.set('gulf:0',{duneSites:[snake]});
 assert.deepEqual(hand(sim,new V(x,.01,z),.01),[snake]);
 assert.deepEqual(hand(sim,new V(-x,.01,z),.1,null,snake),[]);
 const bee={kind:'bees',size:.013,height:1.2};
 assert.equal(animalMass(bee),animalMass({...bee,height:.12}));
 const cricket={kind:'sand-field-cricket',voice:1,adult:true};
 const nymph={...cricket,adult:false};
 assert.ok(Math.abs(animalMass(nymph)/animalMass(cricket)-.62**3)<1e-9);
 assert.ok(dimensions(nymph).w<dimensions(cricket).w);
});

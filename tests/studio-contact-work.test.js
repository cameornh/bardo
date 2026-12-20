import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import R from '@dimforge/rapier3d-compat';
import {boxFaces,clip,hullShape} from '../src/asset-studio/fracture-cells.js';
import {hullEdges} from '../src/asset-studio/island-shore/hull-edges.js';
import {edgeFrame,inTargetFrame,transported} from '../src/asset-studio/island-shore/edge-motion.js';
import {rigidEndpoint,exchangeWork,releaseWork} from '../src/asset-studio/island-shore/contact-work.js';
import {contactStroke,spend,sweepEdges} from '../src/asset-studio/island-shore/cutting.js';
import {TimberSwash} from '../src/asset-studio/island-shore/timber-swash.js';
import {collide} from '../src/asset-studio/island-shore/rigid-swash.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';

const V=(...args)=>new Vector3(...args);
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
function body(x,m,v,spin=0){
 return {id:x,px:x,pz:0,lift:1,floor:0,thickness:.1,radius:.1,invMass:1/m,
  vx:v.x,vy:v.y,vz:v.z,wx:0,wy:spin,wz:0,stone:'pebble-quartz'};
}
const kinetic=s=>(s.vx**2+s.vy**2+s.vz**2+.4*s.radius**2*s.wy**2)*.5/s.invMass;
const momentum=s=>V(s.vx,s.vy,s.vz).divideScalar(s.invMass);
function impact(shift=0,wet=false){
 let event;
 const rocks=new RockContacts({sim:{},sea:{height:()=>wet?2:-1},onContactWork:e=>{event=e;}});
 rocks.begin(1/24);
 const a=body(0,2,V(4+shift,0,1.5),-2),b=body(.199,.4,V(shift,0,-.5),5);
 const energy=()=>kinetic(a)+kinetic(b),p=()=>momentum(a).add(momentum(b));
 const prior=energy(),initial=p();
 collide(a,b,rocks);
 close(p().distanceTo(initial),0);
 close(prior-energy(),event.total);
 close(event.normalImpulse,2*(4+shift-a.vx));
 close(event.first+event.second+event.emitted,event.total);
 close(event.emitted,rocks.sparks.emittedJ);
 assert.ok(event.shear>0&&event.normal>event.shear);
 return event;
}
test('an oblique collision pays for heat and both fracture budgets once, including yaw and rebound',()=>{
 const dry=impact(),swapped=impact(-4),wet=impact(18,true);
 close(dry.total,swapped.total);
 close(dry.total,wet.total);
 assert.ok(dry.emitted>0);
 close(wet.emitted,0);
});
test('overlap correction alone cannot buy separation or eject hot particles',()=>{
 const rocks=new RockContacts({sim:{},sea:{height:()=>-1},onContactWork:()=>assert.fail()});
 const a=body(0,1,V(8,2,-1)),b=body(.15,1,V(8,2,-1));
 collide(a,b,rocks);
 close(b.px-a.px,.2);
 close(rocks.sparks.emittedJ,0);
 close(rocks.breaks.size,0);
});

const wedge=material=>{
 let faces=boxFaces({center:[0,0,0],half:[.03,.03,.02]});
 for(const sign of [1,-1]){
  const n=V(.18,sign,0);
  faces=clip(faces,n.clone().normalize(),.0054/n.length(),'slice');
 }
 return hullShape(faces,material);
};
test('only exposed portions of a sharp edge cut, regardless of material name or cell seams',()=>{
 const scale=V(1,1,1);
 const tips=shapes=>hullEdges(shapes,scale).filter(e=>e.normal.x>.999);
 const [tip]=tips([wedge('bronze')]);
 close(tip.a.distanceTo(tip.b),.04);
 close(tip.angle,2*Math.atan(.18));
 assert.deepEqual(tips([wedge('glass')]),[tip]);
 const collar={type:'box',half:[.01,.01,.006],center:[.03,0,0]};
 const ends=tips([wedge('glass'),collar]);
 assert.equal(ends.length,2);
 for(const edge of ends)close(edge.a.distanceTo(edge.b),.014,2e-7);
 assert.equal(tips([wedge('glass'),{...collar,half:[.05,.05,.05]}]).length,0);
 assert.deepEqual(hullEdges([{type:'ball',center:[0,0,0],radius:.1}],scale),[]);
});
test('two solids turning together have no cutting stroke, even about a distant pivot',()=>{
 const edges=hullEdges([wedge('glass')],V(1,1,1));
 const before={p:V(-2,5,4),q:new Quaternion()},after={p:V(-1.94,5,4),q:new Quaternion().setFromAxisAngle(V(0,1,0),.024)};
 const now=transported(edges,before,after).map(({a,b},i)=>({...edges[i],a,b,normal:edges[i].normal.clone().applyQuaternion(after.q)}));
 assert.ok(sweepEdges(edges,now,1,1/24).length);
 assert.equal(sweepEdges(transported(edges,before,after),now,1,1/24).length,0);
});
test('a solved timber impact pays once despite overlapping facets, with no second impulse',()=>{
 const source={id:{},inverse:1,endpoint:()=>assert.fail('solver already resolved the contact')};
 const target={g:{mass:1}},pool={remaining:.021};
 const shore={timber:{impacts:new Map([[source.id,new Map([[target,pool]])]])},edgePoses:new WeakMap()};
 const at=x=>[{a:V(x,0,-.03),b:V(x,0,.03),normal:V(1,0,0),sharp:.8}];
 const swing=edgeFrame(shore,source,at(-.02),at(.02),1/24);
 const hit=()=>contactStroke(inTargetFrame(swing,target),V(0,-.1,0),V(0,.1,0),.01);
 close(spend(hit().sweep,1,V()),.021);
 close(spend(hit().sweep,1,V()),0);
 close(pool.remaining,0);
});
test('an eccentric impulse pays less work than a central one and updates real rigid momentum',async t=>{
 await R.init();
 const world=new R.World({x:0,y:0,z:0});
 t.after(()=>world.free());
 const bar=world.createRigidBody(R.RigidBodyDesc.dynamic()),support=world.createRigidBody(R.RigidBodyDesc.fixed());
 world.createCollider(R.ColliderDesc.cuboid(.1,.1,.1).setMass(2),bar);
 const pull=(x,angle)=>{
  const q=new Quaternion().setFromAxisAngle(V(0,0,1),angle),p=V(x,0,0).applyQuaternion(q),n=V(0,-1,0).applyQuaternion(q);
  bar.setAngvel(V(),true);bar.setLinvel(n,true);
  const event=exchangeWork(rigidEndpoint(bar,p,n),rigidEndpoint(support,p,n),100);
  const linear=V().copy(bar.linvel()).lengthSq(),spin=V().copy(bar.angvel()).lengthSq();
  close(linear+spin*.02/3+event.work,1,3e-6);
  close(n.dot(bar.velocityAtPoint(p)),0,2e-6);
  releaseWork(rigidEndpoint(bar,p,n),rigidEndpoint(support,p,n),.031);
  close(V().copy(bar.linvel()).lengthSq()+V().copy(bar.angvel()).lengthSq()*.02/3+event.work,1.031,3e-6);
  return event.work;
 };
 close(pull(0,0),1);
 close(pull(.1,0),.4,2e-6);
 close(pull(.1,1.23),.4,2e-6);
 // The rigid record has no coastal prop wrapper. An advancing bar can
 // supply all the work at a stationary ridge.
 bar.setLinvel(V(0,1,0),true);bar.setAngvel(V(),true);
 const target={body:bar},q=new Quaternion();
 const poses=new WeakMap([[target,{p:V(),q,old:{p:V(0,-.04,0),q}}]]);
 const source={id:support,inverse:0,endpoint:(p,n)=>rigidEndpoint(support,p,n)};
 const ridge=[{a:V(0,.01,-.03),b:V(0,.01,.03),normal:V(0,-1,0),sharp:.75}];
 const frame=edgeFrame({edgePoses:poses},source,ridge,ridge,.04);
 const [stroke]=inTargetFrame(frame,target);
 close(spend(stroke,.25,V()),.25);
 close(bar.linvel().y**2,.75,1e-6);
});

test('swash records only the kinetic loss shared by a free log and a striking grain',()=>{
 const props={dynamicGroups:new Map(),_applyGroupTransform(){}};
 const timber=new TimberSwash({props});
 const stone=Object.assign(body(0,2,V(0,0,1)),{pz:-.1,lift:0,faceted:true});
 const e={cx:0,cy:.05,cz:0,ax:.5,ay:0,az:0,bx:0,by:.02,bz:0,nx:0,ny:0,nz:.02};
 const st={g:{x:0,z:0,baseH:0,mass:1,r:.5,indices:[0]},dx:0,dy:0,dz:0,
  vx:0,vy:0,vz:0,tile:{ellipsoids:[e]}};
 timber.pairs.push({x:0,z:0,r:.5,sx:0,sy:0,sz:0},st,stone);
 timber.solve(1,1/24);
 close(2*stone.vz+st.vz,2);
 close(timber.impacts.get(stone).get(st).remaining,1-kinetic(stone)-.5*st.vz**2);
 timber.candidates([],1/24,new Map(),.42,0);
 assert.equal(timber.impacts.size,0);
});

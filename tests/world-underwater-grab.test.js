import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {StudioView} from '../src/asset-studio/view.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {grabStartsInLiquid} from '../src/asset-studio/grab-gesture.js';
import {fixtureDepth,physicalGrip} from '../src/asset-studio/physical-hand.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {WindSea,MAX_PARCELS} from '../src/asset-studio/ocean.js';
import {MaterialBed} from '../src/asset-studio/material-bed.js';

test('an underwater ray passes droplets, liquid packets and the wave surface to pick solids or empty space',()=>{
 const eye=new Vector3(0,-1,0),ray=new Ray(eye,new Vector3(0,1,0));
 const view=Object.create(StudioView.prototype);
 const water={id:'water',phase:'liquid'},glass={id:'glass',phase:'solid',opacity:.1};
 const packet=(y,material)=>({key:'placed:sample',material,packets:[{position:new Vector3(0,y,0),radius:.08}]});
 const parts=new Map([['liquid',packet(-.6,water)],['glass',packet(.8,glass)]]);
 Object.assign(view,{camera:{position:eye,far:30},ray:()=>ray,groups:new Map(),
  sea:{height:()=>0,drops:[{x:0,y:-.8,z:0,r:.03}]},waterMaterial:water,
  activePhysics:{matter:{parts,beds:new Map()}}});
 const grab=()=>view.pick(null,{grab:true,ignoreFluids:grabStartsInLiquid(view,view.activePhysics)});
 assert.equal(view.pick(null)?.materialId,'water');
 assert.equal(grab().looseGroup,'glass');
 parts.delete('glass');assert.equal(grab(),null);
 // From air the same hand still targets the free surface.
 eye.y=1;ray.direction.y=-1;
 assert.ok(Math.abs(grab().point.y)<1e-5);
});

test('an empty offshore prop tile still lets a submerged ray acquire the seabed',()=>{
 const land={height:()=>-8,shoreDistance:()=>-160};
 const props=Object.create(CoastalPropsView.prototype);
 props.tiles=new Map([['offshore',coastalPropsForTile(land,0,0)]]);props.visibleItems=[];
 const eye=new Vector3(0,-2,0),ray=new Ray(eye,new Vector3(0,-1,0));
 const view=Object.create(StudioView.prototype),pass=(ray,nearest)=>nearest;
 Object.assign(view,{camera:{position:eye,far:30},ray:()=>ray,groups:new Map(),
  sand:land,sea:{height:()=>0},garden:{reeds:{pick:pass},props,fauna:{pick:pass}}});
 const hit=view.pick(null,{grab:true,ignoreFluids:grabStartsInLiquid(view)});
 assert.ok(hit.ground);assert.ok(Math.abs(hit.distance-6)<1e-5);
 eye.y=-9;assert.equal(grabStartsInLiquid(view),false);
});

test('the physical ray skips a nearer fluid collider and the selected underwater volume comes up with the solid',async()=>{
 const library=seedLibrary();library.world.instances=[];library.world.groundMaterialId='water';
 const sim=await StudioPhysics.create(library,'world','arch',0);
 try{
  const ray=new Ray(new Vector3(0,-2,0),new Vector3(0,0,-1));
  function place(z,material){
   const b=sim.world.createRigidBody(sim.R.RigidBodyDesc.dynamic().setTranslation(0,-2,z));
   const c=sim.world.createCollider(sim.R.ColliderDesc.ball(.1).setMass(.2),b);
   c.soundMaterial=material;return b;
  }
  const intervening=place(-.7,sim.waterMaterial),solid=place(-3,{phase:'solid'});
  sim.world.step();
  assert.ok(Math.abs(fixtureDepth(sim,ray,18)-.6)<1e-5);
  const depth=fixtureDepth(sim,ray,18,0,true);
  assert.ok(Math.abs(depth-2.9)<1e-5);
  const point=ray.at(depth,new Vector3()),radius=.15;
  assert.equal(physicalGrip(sim,point,radius),1);
  assert.equal(sim.sphereGrip.items[0].body.handle,solid.handle);
  assert.notEqual(sim.sphereGrip.items[0].body.handle,intervening.handle);
  assert.ok(grabBulkMaterials(sim,sim.sea,point,radius));
  const volume=sim.sea.held.reduce((sum,{drop})=>sum+4*Math.PI*drop.r**3/3,0);
  assert.ok(Math.abs(volume-4*Math.PI*radius**3/3)<1e-9);
 }finally{sim.dispose();}
});

test('the eye enters and leaves a finite liquid deposit at its own surface',async()=>{
 const library=seedLibrary();library.world.instances=[];library.world.groundMaterialId='sand';
 const sim=await StudioPhysics.create(library,'world','arch');
 try{
  const bed=new MaterialBed(sim.waterMaterial,true),y=sim.matter.groundHeight(sim,0,0);
  bed.node(0,0,'pour').h=.4;sim.matter.beds.set('water',bed);
  const eye=new Vector3(0,y+.2,0),view={camera:{position:eye}};
  assert.equal(grabStartsInLiquid(view,sim),true);
  eye.y=y+.41;assert.equal(grabStartsInLiquid(view,sim),false);
  eye.y=y-.1;assert.equal(grabStartsInLiquid(view,sim),false);
 }finally{sim.dispose();}
});

test('a submerged scoop still takes a full sphere when every water parcel is already inside the hand',()=>{
 const sea=new WindSea(0),center=new Vector3(0,-2,0),r=.15;
 const volume=r=>4*Math.PI*r**3/3;
 const previous=sea.ripple(0,0,0,true);
 for(let i=0;i<MAX_PARCELS;i++){
  const drop={x:i*.0005,y:-2,z:0,r:.01,vx:0,vy:0,vz:0,scoop:previous};
  previous.volume+=volume(drop.r);sea.appendDrop(drop);
 }
 const initial=previous.volume;
 assert.ok(sea.grabDrops(center,r));assert.ok(sea.liftSphere(center,r));
 assert.equal(sea.drops.length,MAX_PARCELS);assert.equal(sea.held.length,MAX_PARCELS);
 const total=sea.held.reduce((v,{drop})=>v+volume(drop.r),0);
 assert.ok(Math.abs(total-initial-volume(r))<1e-9);
 assert.ok(Math.abs(previous.volume-initial)<1e-9);
 const latest=sea.ripples.at(-1);assert.ok(Math.abs(latest.volume-volume(r))<1e-9);
 sea.release();for(const d of sea.drops)sea.returnDrop(d);
 assert.ok(previous.volume<1e-9&&latest.volume<1e-9);
});

import {Quaternion,Vector3} from 'three';
import {loadPhysics,StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';

export async function vesselRig(rotation=new Quaternion()){
 const R=await loadPhysics(),sim=new StudioPhysics(R,9.81);
 const materials=seedLibrary().materials;
 const w=sim.materialWorld=new MaterialWorld(materials);
 const liquids=w.liquids=new LiquidHeat(),solver=liquids.pressureSolver;
 sim.waterMaterial=materials.find(m=>m.id==='water');
 const sea=sim.pondSea={drops:[],height:()=>-1};
 const byBody=liquids.vessels=new Map();
 const point=(x,y,z)=>new Vector3(x,y,z).applyQuaternion(rotation).add(new Vector3(0,1,0));
 function box(x,y,z,a,b,c,material){
  const pos=point(x,y,z),body=sim.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...pos.toArray()).setRotation(rotation));
  const half=[a,b,c];
  sim.world.createCollider(R.ColliderDesc.cuboid(a,b,c),body);
  const r={key:'wall/'+byBody.size,body,scale:new Vector3(1,1,1)};
  byBody.set(body.handle,r);sim.bodies.set(r.key,r);
  w.bind(r,[{type:'box',center:[0,0,0],half,materialId:'stone'}]);
  if(material)for(const s of r.field.sites)s.material={...s.material,...material};
  w.positionBody(r);
  return body;
 }
 function walls(height){
  box(0,-.01,0,.1,.01,.1);
  for(const sign of [-1,1]){
   box(sign*.09,height/2,0,.01,height/2,.1);
   box(0,height/2,sign*.09,.08,height/2,.01);
  }
 }
 // Plate with a square aperture. Different offsets on successive plates
 // leave a continuous path with no straight line in the vertical direction.
 function plate(y,x=0,z=0,r=.006,half=.004){
  for(const sign of [-1,1]){
   const a=(.08-r-sign*x)/2,b=(.08-r-sign*z)/2;
   box(sign*(.08-a),y,0,a,half,.08);
   box(x,y,sign*(.08-b),r,half,b);
  }
 }
 function drop(y,r=.02,x=0,z=0){
  const d={...point(x,y,z),r,vx:0,vy:0,vz:0,releaseId:1};
  sea.drops.push(d);
  const s=liquids.drop(sim,d);
  return s;
 }
 const connect=()=>{
  sim.world.step();
  solver.connect(sim,liquids,sea.drops.map(d=>liquids.drop(sim,d)));
 };
 const advance=(dt=1/120)=>solver.advance(sim,liquids,dt);
 return {sim,w,box,point,plate,drop,connect,advance,walls,solver,liquids,sea};
}

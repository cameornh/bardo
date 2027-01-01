import {beforeRigidEdges,rigidContacts,resolveRigidEdges} from './island-shore/rigid-edge-work.js';
import {seatDetachedStems,stemRadius,stemFlexure} from './island-shore/plant-pull.js';
import {RodRigidContacts} from './rod-rigid-contact.js';
import {RodWorld} from '../xpbd-rod.js';
import {FabricContactWorld} from '../fabric-contact.js';
import {createFabricBody} from '../fabric-mesh.js';
import {Deformable,DEFORM_STEP} from '../deformable.js';
import {ImpactContacts} from './sound-contacts.js';
import {ReedStand,MAX_WIND_REFERENCE_PARTS,instancedReed,stemGroups,reedContactFilter} from './reed-stand.js';
import {MaterialWorld} from './material-world.js';
import {pressureForces} from './chamber-load.js';
import {PaintedHinges} from './painted-hinges.js';
import {BearingLoad} from './bearing-load.js';
import {beamSection,bindBuckledSection} from './structural-section.js';
import {attachStructure,structureBody,recordLoad,beforeFractureStep,advanceFractures} from './fracture.js';
import {GroundCuts} from './ground-tools.js';
import {advanceGrip} from './sphere-grip.js';
import {stepChunks} from './ground-interaction.js';
import {parcelObstacle,resolveParcel} from './parcel-contact.js';
import {LooseMatter,DuneContacts,looseKind} from './loose-matter.js';
import {SandTerrain} from './sand-terrain.js';
import {windAt} from './wind.js';
import {Wetland} from './wetland.js';
import {WindSand} from './wind-sand.js';
import {WindSea} from './ocean.js';
import {flotationSamples,applyEnvironment,waveImpact} from './fluid-forces.js';
import {prepareLoads,releaseOverloaded} from './joint-load.js';
import * as THREE from 'three';
import {collisionProxy} from './collision.js';
import {anchorRetention} from './attachment-material.js';
import {sampleForces} from './physics-data.js';
const v=x=>new THREE.Vector3(x.x,x.y,x.z),q=x=>new THREE.Quaternion(x.x,x.y,x.z,x.w),V=a=>new THREE.Vector3(...a),rad=Math.PI/180;
const _v1=new THREE.Vector3(),_v2=new THREE.Vector3(),_v3=new THREE.Vector3(),_v4=new THREE.Vector3(),_v5=new THREE.Vector3();
const _q1=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_q3=new THREE.Quaternion(),_zero=new THREE.Vector3();
const compose=t=>new THREE.Matrix4().compose(V(t.position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...t.rotation.map(x=>x*rad))),V(t.scale));
function partTransform(p){const m=compose({...p.transform,position:p.transform.position.map((x,k)=>x+p.pivot[k])});return m.multiply(new THREE.Matrix4().makeTranslation(...p.pivot.map(x=>-x)));}
// An elastic flexure has three rotational modes. A slender member can bend
// easily yet have orders of magnitude less inertia about its long axis.
// Implicitly damp each mode with the relative inverse inertia of both bodies.
function flexureTorquePair(outA, outB, child, parent, respA, respB, matrix, degChild = 1, degParent = 1){
 // Rapier returns a view of shared WASM scratch space. Copy the child
 // tensor before asking for the parent's, even when the parent is fixed.
 const b=child.effectiveWorldInvInertia();
 const b11=b.m11*degChild,b22=b.m22*degChild,b33=b.m33*degChild,b12=b.m12*degChild,b13=b.m13*degChild,b23=b.m23*degChild;
 const a=parent.effectiveWorldInvInertia();
 const c11=b11+a.m11*degParent,c12=b12+a.m12*degParent,c13=b13+a.m13*degParent;
 const c22=b22+a.m22*degParent,c23=b23+a.m23*degParent,c33=b33+a.m33*degParent;
 matrix.set(c11,c12,c13,c12,c22,c23,c13,c23,c33).multiplyScalar(respA);
 matrix.elements[0]++;matrix.elements[4]++;matrix.elements[8]++;
 outA.applyMatrix3(matrix.invert());
 matrix.set(c11,c12,c13,c12,c22,c23,c13,c23,c33).multiplyScalar(respB);
 matrix.elements[0]++;matrix.elements[4]++;matrix.elements[8]++;
 outB.applyMatrix3(matrix.invert());
}
let engine;
export async function loadPhysics(){if(!engine)engine=import('@dimforge/rapier3d-compat').then(async m=>{const R=m.default;await R.init();return R;});return engine;}
export class StudioPhysics {
 // Registered XPBD meshes share a fixed contact clock, including meshes added
 // during play. Empty scenes do not allocate a world or schedule fabric work.
 addRod(descriptor){
  const world=this.paintedHinges.rodWorld??=new RodWorld();
  return world.add(descriptor);
 }
 removeRod(rod){return this.paintedHinges.rodWorld?.rods.delete(rod)??false;}
 addFabric(source,triangles=source.triangles,options={}) {
  const body=source instanceof Deformable ? source : createFabricBody(source);
  const material=source.material??options.material;
  if(this.shore&&material){
   body.cutMaterial=material;body.fibreRadius=material.thickness ? .5*material.thickness : undefined;
   if(triangles?.length&&material.density&&material.volumeCompliance===undefined)
    body.cutMesh={triangles:Array.from(triangles),onCut:options.onCut,enabled:options.faceEnabled};
  }
  const world=this.fabrics??new FabricContactWorld();
  const floorHeight=this.sandTerrain ? (x,z)=>this.sandTerrain.height(x,z) : null;
  const collide=options.collide??(dt=>body.collide(null,dt,world.contacts.skin,options.spheres,floorHeight));
  world.add(body,triangles,{...options,collide});
  if (!this.fabrics) {
   this.fabrics=world;
   this.fabricRemainder=0;
   this.fabricSteps=0;
  }
  return body;
 }
 removeFabric(body) {
  this.fabrics?.remove(body);
  if (!this.fabrics?.objects.size) this.fabrics=null;
 }
 advanceFabrics(dt) {
  this.fabricRemainder+=dt;
  while(this.fabricRemainder>=DEFORM_STEP-1e-10) {
   this.fabrics.step(DEFORM_STEP,2,{forces:{gravity:-this.world.gravity.y}});
   this.fabricSteps++;
   this.fabricRemainder-=DEFORM_STEP;
  }
 }
 setImpactListener(report){
  this.soundContacts?.dispose();
  this.soundContacts=report?new ImpactContacts(this,report):null;
  if(this.materialWorld)this.materialWorld.reportSound=report;
 }
 static async create(library,mode,assetId,gravity=9.81,sea=null,sand=null,reference=false){const R=await loadPhysics(),p=new StudioPhysics(R,gravity);p.reference=reference;if(reference)p.world.numSolverIterations=4;p.wind=library.world.wind||{speed:0,heading:0};
 p.materialWorld=reference?null:new MaterialWorld(library.materials);
 if(p.materialWorld&&library.world.climate){
  p.materialWorld.air.temperature=273.15+library.world.climate.airTemperature;
  p.materialWorld.air.humidity=library.world.climate.relativeHumidity;
 }
 p.groundMaterial=library.materials.find(m=>m.id===library.world.groundMaterialId);
 const kind=mode==='world'?looseKind(p.groundMaterial):0,liquid=kind===2;p.sand=kind===1&&!reference?(sand??new WindSand(Number.isInteger(library.world.wetlandSeed)?new Wetland(library.world.wetlandSeed,library.world.climate,p.groundMaterial,library.world.coastVersion,library.world.barrierRunup):null)):null;
 p.bearing=mode==='world'&&p.groundMaterial.phase==='solid'?new BearingLoad():null;
 p.sandTerrain=p.sand?new SandTerrain(p.sand,p.groundMaterial):null;
 p.waterMaterial=library.materials.find(m=>m.id==='water');
 p.pondDensity=p.sand?.landscape?p.waterMaterial?.density:undefined;
 if(p.pondDensity){
  p.pondSea=sea??new WindSea(p.wind.speed,p.wind.heading,p.wind.turbulence);
  if(!sea)p.pondSea.seaLevel=library.world.climate?.seaLevelOffset??0;
  p.pondSea.coastal=p.sand?.landscape?{land:p.sand.landscape,waveDecayLen:p.sand.landscape.hydrology.waveDecayLen}:null;
  p.pondSea.organicLoad=p.waterMaterial.organicLoad||0;
  if(!sea)p.pondSea.bedHeight=(x,z)=>p.sandTerrain.height(x,z);
 }
 p.matter=new LooseMatter();p.dunes=new DuneContacts();p.sea=liquid?(sea??new WindSea(p.wind.speed,p.wind.heading,p.wind.turbulence)):null;
 if(p.sea)p.sea.organicLoad=p.groundMaterial.organicLoad??0;
 p.broken=0;
 try{
  if(p.pondSea||reference)p.reedContacts=reedContactFilter(p);
  if(p.pondSea)p.stand=new ReedStand(p,library);
  await p.build(library,mode,assetId);
  if(p.stand)await p.stand.prepareWind((world)=>StudioPhysics.create({...library,world},'world',null,gravity,null,null,true));
  return p;
 }catch(e){p.dispose();throw e;}
 }

 constructor(R,gravity){this.paintedHinges=new PaintedHinges();this.R=R;this.cuts=new GroundCuts();this.chunks=new Map();this.chunkSerial=0;this.parcelObstacles=[];this.collideDrop=(d,from,onHit)=>resolveParcel(this.parcelObstacles,d,from,onHit);this.world=new R.World({x:0,y:-gravity,z:0});this.world.timestep=1/120;this.world.numSolverIterations=8;this.bodies=new Map();this.joints=[];this.sections=[];this.structures=[];this.internalLinks=[];this.pulses=[];this.time=0;this.accumulator=0;this.steps=0;this.skipped=[];this.maxProxySpacing=0;this.motorEnabled=true;this.lastStepMs=0;this.colliderCount=0;}
 async proxy(part){if(typeof Worker==='undefined')return collisionProxy(part);const worker=new Worker(new URL('./collision-worker.js',import.meta.url),{type:'module'});try{return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Collision preparation exceeded six seconds; simplify or split this part.')),6000);worker.onmessage=({data})=>{clearTimeout(timer);data.error?reject(Error(data.error)):resolve(data.proxy);};worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message));};worker.postMessage(part);});}finally{worker.terminate();}}
 async build(library,mode,assetId){
  const materials=new Map(library.materials.map(m=>[m.id,m]));
  const R=this.R,ground=materials.get(library.world.groundMaterialId);
  this.ground=this.world.createRigidBody(R.RigidBodyDesc.fixed());
  this.waterDensity=ground.density;
  if(!this.sea&&!this.sand){
   // A true plane avoids the contact precision loss of a 200 km-wide box against thin shards.
   const floor=new R.ColliderDesc(new R.HalfSpace({x:0,y:1,z:0}));
   this.flatFloor=this.world.createCollider(floor.setCollisionGroups(this.reedContacts?0x0004ffff:0xffffffff).setFriction(ground.friction).setRestitution(ground.restitution),this.ground);
  }
  const instances=mode==='asset'?[{id:'editor',assetId,transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}}]:library.world.instances,cache=new Map();let total=0;
  const partCount=instances.reduce((n,i)=>n+library.assets.find(a=>a.id===i.assetId).parts.length,0);
  let yieldAt=performance.now()+6;
  for(const i of instances){
   const asset=library.assets.find(a=>a.id===i.assetId),im=compose(i.transform);
   if(this.stand?.isPlanted(i.id))continue;
   for(const p of asset.parts){
    const key=asset.id+':'+p.id;
    if(!cache.has(key))cache.set(key,p.stamps.length===1?collisionProxy(p):await this.proxy(p));
    const original=cache.get(key);if(!original.shapes.length)continue;
    if(++total>(this.reference?MAX_WIND_REFERENCE_PARTS:32))throw Error(this.reference?'Wind reference part limit exceeded':'Physics preview is limited to 32 parts');
    this.instantiatePart(library,materials,i,asset,p,im,original,partCount);
    // Yield by work budget. One timer per stem can otherwise cost a whole
    // rendered frame for every wind reference part on a busy beach.
    if(!this.reference || (typeof document!=='undefined' && performance.now()>=yieldAt)){
     await new Promise(resolve=>setTimeout(resolve,0));
     yieldAt=performance.now()+6;
    }
   }
  }
  for(const initial of this.bodies.values())this.attachPartJoint(library,initial);
 }
 instantiatePart(library,materials,i,asset,p,im,original,partCount,saved){
    const R=this.R,reed=!!this.reedContacts&&instancedReed(asset);
    const m=im.clone().multiply(partTransform(p)),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3();m.decompose(position,rotation,scale);
    const proxy={...original,shapes:[]},loose=new Map();
    for(const shape of original.shapes){
     const mat=library.materials.find(v=>v.id===shape.materialId);
     if(mat.phase!=='gas'&&!looseKind(mat)){proxy.shapes.push(shape);continue;}
     if(!loose.has(mat))loose.set(mat,[]);loose.get(mat).push(shape);
    }
    const budget=Math.max(1,Math.min(64,Math.floor(768/(Math.max(1,partCount)*Math.max(1,loose.size)))));
    for(const [mat,shapes] of loose)this.matter.add(this,i.id+':'+p.id,shapes,m,mat,budget);
    if(!proxy.shapes.length){if(p.joint)this.skipped.push(p.name+': loose material cannot retain a rigid joint');return;}
    // Nonuniform placement scale plus part rotation produces shear; reject instead of mismatching the visible shape.
    const rebuilt=new THREE.Matrix4().compose(position,rotation,scale);if(m.elements.some((x,k)=>Math.abs(x-rebuilt.elements[k])>.001))throw Error('Physics needs uniform placement scale for rotated parts. Apply scale inside the sculpt first.');
    const recordKey=i.id+':'+p.id;
    const mat=library.materials.find(item=>item.id===proxy.shapes[0].materialId);
    const anchor=(p.joint?V(p.joint.anchor).applyMatrix4(im).applyMatrix4(m.clone().invert()):V(p.pivot)).multiply(scale);
    const section=beamSection(p,proxy.shapes,scale,rotation,anchor,mat);
    const makeBody=(shapes,recordKey,fixed,stamps,densityScale=1,origin=position,orientation=rotation)=>{
     const desc=(fixed?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic()).setTranslation(origin.x,origin.y,origin.z).setRotation(orientation).setCcdEnabled(!this.reference).setCanSleep(this.world.gravity.y!==0).setLinearDamping(.025).setAngularDamping(.04);
     const body=this.world.createRigidBody(desc);
     const colliders=[];
     for(const s of shapes){const mat=library.materials.find(x=>x.id===s.materialId),center=V(s.center).multiply(scale);let shape;
      if(s.type==='box')shape=R.ColliderDesc.cuboid(...V(s.half).multiply(scale).toArray());
      else if(s.type==='hull')shape=R.ColliderDesc.convexHull(Float32Array.from(s.vertices,(v,k)=>v*scale.getComponent(k%3)));
      else if(s.type==='ball'&&Math.abs(scale.x-scale.y)+Math.abs(scale.x-scale.z)<1e-6)shape=R.ColliderDesc.ball(s.radius*scale.x);
      else if(s.type==='capsule'&&Math.abs(scale.x-scale.y)+Math.abs(scale.x-scale.z)<1e-6)shape=R.ColliderDesc.capsule(s.halfHeight*scale.y,s.radius*scale.x);
      else {const points=[];for(let y=0;y<=12;y++)for(let x=0;x<24;x++){const a=Math.PI*y/12,b=2*Math.PI*x/24;points.push(s.radius*Math.sin(a)*Math.cos(b)*scale.x,(s.radius*Math.cos(a)+(s.type==='capsule'?(Math.cos(a)>=0?1:-1)*s.halfHeight:0))*scale.y,s.radius*Math.sin(a)*Math.sin(b)*scale.z);}shape=R.ColliderDesc.convexHull(new Float32Array(points));}
      if(!shape)throw Error('Cannot build collision shape for '+p.name);
      if(reed)shape.setCollisionGroups(stemGroups(p)).setActiveHooks(R.ActiveHooks.FILTER_CONTACT_PAIRS);
      colliders.push(this.world.createCollider(shape.setTranslation(...center.toArray()).setDensity(mat.density*densityScale).setFriction(mat.friction).setRestitution(mat.restitution),body));this.colliderCount++;
      const collider=colliders[colliders.length-1];collider.soundMaterial=mat;this.soundContacts?.watch(collider);
     }
     if(reed){
      const woody=mat.density>=620||body.mass()>=8;
      body.setLinearDamping(woody?2.2:1.2);
      body.setAngularDamping(woody?2.6:1.5);
     }
     const record={body,colliders,mass:body.mass(),isPlant:reed,part:p,asset,instance:i,scale,initialRotation:rotation.clone(),matrix:m.clone(),key:recordKey};if(this.sea||this.pondSea){
      const obstacle=parcelObstacle(stamps,()=>record.matrix,library.materials,true);
      if(obstacle){record.obstacle=obstacle;this.parcelObstacles.push(obstacle);}
     }
     record.floats=flotationSamples(shapes,scale);record.fluidVolume=record.floats.reduce((sum,p)=>sum+p.volume,0);const bounds=new THREE.Box3();
     for(const s of record.floats){const reach=s.extent.clone().multiplyScalar(2);bounds.expandByPoint(s.p.clone().sub(reach));bounds.expandByPoint(s.p.clone().add(reach));}
     record.probeCenter=bounds.getCenter(new THREE.Vector3());record.probeRadius=bounds.getSize(new THREE.Vector3()).length()*.5;
     if(reed)this.reedContacts.owners.set(body.handle,i.id);
     if(this.materialWorld)this.materialWorld.bind(record,shapes);
     else record.field={scale:1};
     record.cutFactory=makeBody;record.cutAnchor=anchor;
     record.nextProbe=(this.bodies.size%7)*.024;this.bodies.set(recordKey,record);return record;
    };
    // Use the same section for weight, displaced volume and bending.
    const radius=reed&&proxy.shapes.length===1&&proxy.shapes[0].type==='capsule'?stemRadius(proxy.shapes[0],mat):0;
    if(this.shore&&radius)proxy.shapes[0]={...proxy.shapes[0],radius};
    const record=makeBody(saved?.regions??proxy.shapes,recordKey,p.physics?.fixed,p.stamps,1,saved?.p,saved?.q);
    if(radius){
     record.stemMaterial=mat;record.stemRadius=radius;
     if(this.reference)record.stemShape=proxy.shapes[0];
    }
    if(!reed)attachStructure(this,record,proxy.shapes,materials,anchor,section,makeBody);
    this.paintedHinges.attach(record,materials);
    if(!saved)this.materialWorld?.attachMarks(record,this.paintedHinges.parts.get(record.key));
    this.maxProxySpacing=Math.max(this.maxProxySpacing,proxy.spacing*Math.max(...scale.toArray()));
    return record;
 }
 // The reference world is created before the live shore is attached.
 // Its broad plant envelopes include empty air. Use the same material
 // volume as the individual bodies before either wind solver starts.
 prepareShoreReference(){
  if(this.shoreReference)return;
  this.shoreReference=true;
  for(const r of this.bodies.values())if(r.stemShape){
   const radius=r.stemRadius;
   r.colliders[0].setRadius(radius*r.scale.x);
   r.body.recomputeMassPropertiesFromColliders();
   r.mass=r.body.mass();
   r.floats=flotationSamples([{...r.stemShape,radius}],r.scale);
   r.fluidVolume=r.floats.reduce((sum,p)=>sum+p.volume,0);
  }
 }
 attachPartJoint(library,initial){
   if(initial.structure&&initial.structure.root!==initial)return;
   let child=initial;
   const joint=child.part.joint;if(!joint)return;
   const j=joint.type==='flexure'&&joint.bending==='section'&&child.stemRadius
    ?stemFlexure(joint,child.stemRadius*child.scale.x,2*child.part.stamps[0].size[1]*child.scale.y,child.stemMaterial)
    :joint;
   const R=this.R;
   let parent=j.parentId==='ground'?null:this.bodies.get(child.instance.id+':'+j.parentId);
   if(j.parentId!=='ground'&&!parent){this.skipped.push(child.part.name+': joint parent has no rigid support');return;}
   const im=compose(child.instance.transform),anchor=V(j.anchor).applyMatrix4(im);
   child=structureBody(child,this.localPoint(child,anchor));if(parent)parent=structureBody(parent,this.localPoint(parent,anchor));
   const a=parent?this.localPoint(parent,anchor):anchor.clone(),b=this.localPoint(child,anchor),pa=parent?.body||this.ground;
   const atAnchor=(r,p)=>anchorRetention(r.part,library.materials,p.clone().divide(r.scale).toArray());
   const support=Math.min(atAnchor(child,b),parent?atAnchor(parent,a):1);
   if(support<1e-4){this.skipped.push(child.part.name+': material cannot retain a joint');return;}
   let data;
   if(j.type==='spring')data=R.JointData.spring(0,j.extensionStiffness*support,2*Math.sqrt(j.extensionStiffness*support*child.body.mass())*.3,a,b);
   else if(j.type==='fixed'){const frame=q(pa.rotation()).invert().multiply(q(child.body.rotation()));data=R.JointData.fixed(a,frame,b,new THREE.Quaternion());}
   else if(j.type==='hinge'){
    // Rapier's revolute factory uses the same local axis on both bodies. Set the two local frames explicitly for differing rest poses.
    const axis=V(j.axis).normalize().transformDirection(im),axisParent=axis.clone().applyQuaternion(q(pa.rotation()).invert());data=R.JointData.revolute(a,b,axisParent);
    data.axis=axisParent;
   }else data=R.JointData.spherical(a,b);
   const rest=q(pa.rotation()).invert().multiply(q(child.body.rotation()));
   const link={child,parent,j,data,support,rest,restInv:rest.clone().invert(),anchorParent:a,anchorChild:b};
   if(j.type==='hinge'){
    const axis=V(j.axis).normalize().transformDirection(im),frame=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),axis);
    link.frames=[q(pa.rotation()).invert().multiply(frame),q(child.body.rotation()).invert().multiply(frame)];
   }
   this.rebindJoint(link);this.joints.push(link);return link;
 }
 rebindJoint(link){
  const {parent,child,data,frames}=link;
  link.joint=this.world.createImpulseJoint(data,parent?.body||this.ground,child.body,true);
  link.joint.setContactsEnabled(!!link.parent && link.j.collideWithParent===true);
  if(frames){link.joint.setLocalFrame1(link.anchorParent,frames[0]);link.joint.setLocalFrame2(link.anchorChild,frames[1]);}
 }
 buckle(section,parent,child){bindBuckledSection(this,section,parent,child);}
 localPoint(r,point){return point.clone().sub(v(r.body.translation())).applyQuaternion(q(r.body.rotation()).invert());}
 worldPoint(r,local){return local.clone().applyQuaternion(q(r.body.rotation())).add(v(r.body.translation()));}
 get(instanceId,partId){const key=instanceId+':'+partId;return this.bodies.get(key)??this.stand?.records.get(key);}
 addPulse(key,localPoint,force,duration,loose=false){if(this.pulses.length>=64)this.pulses.shift();this.pulses.push({key,loose,localPoint:localPoint.clone(),force:force.clone().clampLength(0,100000),until:this.time+Math.max(0,Math.min(5,duration))});}
 setDrag(key,localPoint,force,loose=false){this.drag={key,loose,localPoint:localPoint.clone(),force:force.clone().clampLength(0,100000)};}
 clearDrag(){this.drag=null;}
 applyForce(f){const r=this.bodies.get(f.key)||this.stand?.records.get(f.key)||this.chunks.get(f.key);if(r&&!f.loose){const pt=this.worldPoint(r,f.localPoint);recordLoad(r,f.force,pt);r.body.addForceAtPoint(f.force,pt,true);this.soundContacts?.push(r,pt,f.force,this.world.timestep);}else this.matter.nudge(f.key,f.localPoint,f.force,this.world.timestep,this.soundContacts);}
 set wind(settings){this.windSettings=settings;this.airflow=settings;(this.sea??this.pondSea)?.setWind(settings.speed,settings.heading,settings.turbulence);}
 get wind(){return this.airflow;}
 step(dt=1/120){
  if(dt<=0||dt>1/60)throw Error('Invalid physics timestep');const start=performance.now();this.world.timestep=dt;
  this.airflow=windAt(this.windSettings,this.time,0,0,this.gust??={});
  this.stand?.step(dt);
  if(this.structures.length||this.sawnParts?.size)beforeFractureStep(this);
  const liquids=this.materialWorld?.liquids;
  const pool=!this.sea&&(this.pondDensity||this.matter.beds.size)?(x,z)=>this.matter.liquidColumn(this,x,z):null;
  const bodyAir=this._bodyAir??={speed:0,heading:0,turbulence:0};
  const bodyGust=this.bodyGust??={};
  const currents=this.materialWorld?.air.currents;
  const activeAir=currents?.volumes.length?currents:null;
  const hasTurb=!!this.windSettings.turbulence,hasLandExp=!!(this.sand?.landscape?.windExposure&&!this.reference);
  for(const r of this.bodies.values()){
   r.body.resetForces(false);r.body.resetTorques(false);
   if(!this.sea&&!this.wind.speed&&!pool&&!r.isPlant&&!activeAir){this.soundContacts?.wake(r);continue;}
   let air=this.airflow;
   if((hasTurb||hasLandExp)&&air.speed){
    const point=r.body.translation();
    if(hasTurb){
     air=windAt(this.windSettings,this.time,point.x,point.z,bodyGust);
    }else{
     bodyAir.speed=air.speed;bodyAir.heading=air.heading;bodyAir.turbulence=air.turbulence;
     air=bodyAir;
    }
    if(hasLandExp){
     const topo=this.sand.landscape.windExposure(point.x,point.z);
     bodyAir.speed=air.speed*topo;bodyAir.heading=air.heading;bodyAir.turbulence=0;
     air=bodyAir;
    }
   }
   applyEnvironment(r,this.sea??this.pondSea,this.waterDensity,air,-this.world.gravity.y,dt,pool,this.soundContacts,activeAir);
   this.soundContacts?.wake(r);
  }
  const links=this.internalLinks.length?this.joints.concat(this.internalLinks):this.joints;
  const deg=this._flexDeg??=new Map();
  if(this._flexDegLen!==links.length||this._flexDegBroken!==this.broken||this._flexDegInternal!==this.internalLinks.length){
   deg.clear();
   for(let i=0;i<links.length;i++){
    const link=links[i];
    if(link.j.type!=='flexure')continue;
    const ch=link.child.body.handle;deg.set(ch,(deg.get(ch)||0)+1);
    if(link.parent){const ph=link.parent.body.handle;deg.set(ph,(deg.get(ph)||0)+1);}
   }
   this._flexDegLen=links.length;this._flexDegBroken=this.broken;this._flexDegInternal=this.internalLinks.length;
  }
  for(let i=0;i<links.length;i++){const link=links[i],{child,parent,j,support}=link,b=child.body,a=parent?.body||this.ground;
   if(j.type!=='fixed'){
    const restInv=link.restInv??=link.rest.clone().invert();
    _q1.copy(a.rotation());_q2.copy(b.rotation());
    _q3.copy(_q1).invert().multiply(_q2).multiply(restInv);
    if(_q3.w<0)_q3.set(-_q3.x,-_q3.y,-_q3.z,-_q3.w);
    const angle=2*Math.acos(Math.min(1,Math.max(-1,_q3.w)));
    _v1.set(_q3.x,_q3.y,_q3.z).normalize().applyQuaternion(_q1);
    const vb=b.angvel(),va=a.angvel();
    _v2.set(vb.x-va.x,vb.y-va.y,vb.z-va.z);
    // Passive elastic rest is distinct from the open-loop animation. No pose motor is used.
    const k=j.stiffness*support,d=j.damping*support;
    const degB=deg.get(b.handle)||1,degA=parent?(deg.get(a.handle)||1):1;
    _v3.copy(_v1).multiplyScalar(-Math.max(0,angle-j.looseness*rad)*k);
    _v4.copy(_v2).multiplyScalar(-d);
    if(j.type==='flexure'){
     const mx=this.springMatrix??=new THREE.Matrix3();
     flexureTorquePair(_v3,_v4,b,a,dt*dt*k,dt*d,mx,degB,degA);
    }else{
     const pi=b.principalInertia();
     const invI=1/Math.max(.00001,Math.min(pi.x,pi.y,pi.z));
     _v3.multiplyScalar(1/(1+dt*dt*k*invI));
     _v4.multiplyScalar(1/(1+dt*d*invI));
    }
    _v3.add(_v4).clampLength(0,j.type==='flexure'?450000:100000);
    if(this.soundContacts)this.soundContacts.joint(link,_v2.length(),_v3.dot(_v2),dt);
    if((this.shore||this.shoreReference)&&child.isPlant)(link.flexTorque??=new THREE.Vector3()).copy(_v3);
    if(child.forceSamples)recordLoad(child,_zero,this.worldPoint(child,link.anchorChild),_v3);
    b.addTorque(_v3,true);
    if(parent){_v3.negate();if(parent.forceSamples)recordLoad(parent,_zero,this.worldPoint(parent,link.anchorParent),_v3);a.addTorque(_v3,true);}
   }
   if(this.motorEnabled&&!link.section&&child.part.forceKeys?.length){const f=sampleForces(child.part.forceKeys,this.time,child.asset.duration),orientation=q(a.rotation());
    const force=V(f.force).applyQuaternion(orientation),torque=V(f.torque).applyQuaternion(orientation),anchor=this.worldPoint(child,link.anchorChild);
    recordLoad(child,force,anchor,torque);b.addForceAtPoint(force,anchor,true);b.addTorque(torque,true);if(parent){force.negate();torque.negate();recordLoad(parent,force,anchor,torque);a.addForceAtPoint(force,anchor,true);a.addTorque(torque,true);}
   }
  }
  if(this.beachHands)this.beachHands.step(advanceGrip,dt);
  else if(this.sphereGrip)advanceGrip(this,dt);
  if(this.chunks.size)stepChunks(this,dt);
  // Body and terrain forces have both been reset for this rigid step.
  liquids?.pressureSolver.advance(this,liquids,dt,pressureForces);
  if(this.pulses.length){this.pulses=this.pulses.filter(f=>f.until>this.time);for(const pulse of this.pulses){const fraction=Math.min(1,(pulse.until-this.time)/dt);this.applyForce({...pulse,force:pulse.force.clone().multiplyScalar(fraction)});}}if(this.drag)this.applyForce(this.drag);
  const loads=prepareLoads(links,this.world.gravity,this._loadRecords??=new Map());
  if(this.sand)this.sand.advance(dt,this.wind,this.groundMaterial);
  this.sandTerrain?.advance(dt,this.wind,this.soundContacts?.report,this.shore?.soil);if(this.cuts.nodes.size)this.cuts.relax(dt);
  if(!this.flatFloor&&!this.sea||this.matter.beds.size&&[...this.matter.beds.values()].some(b=>!b.liquid))this.dunes.update(this);
  if(this.matter.parts.size||this.matter.beds.size)this.matter.update(this,dt);
  const edges=this.shore?.stones?.motion?.rocks&&beforeRigidEdges(this);
  if(this.shore)this.shore.edgeBodies=edges?.records;
  this.world.step(this.soundContacts?.queue??this.reedContacts?.events,this.reedContacts?.hooks);
  const contacts=edges&&rigidContacts(this,edges);
  this.soundContacts?.drain();this.bearing?.advance(this,dt);if(this.sea||this.pondSea)for(const record of this.bodies.values())waveImpact(this,record);releaseOverloaded(this,loads,dt,links);if(this.structures.length||this.sawnParts?.size)advanceFractures(this,dt,edges?.records);
  if(contacts)resolveRigidEdges(this,contacts,dt);
  this.time+=dt;this.steps++;
  if(this.shoreReference&&this.broken)seatDetachedStems(this.bodies);
  for(const r of this.bodies.values()){const p=r.body.translation(),rot=r.body.rotation();if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z)||!Number.isFinite(rot.x)||!Number.isFinite(rot.y)||!Number.isFinite(rot.z)||!Number.isFinite(rot.w))throw Error('Physics stopped: non-finite body state');if(this.reference&&this.broken>0){const ox=r.instance.transform.position[0],oz=r.instance.transform.position[2],dx=p.x-ox,dz=p.z-oz,radXZ=Math.hypot(dx,dz);if((r.jointBroken&&radXZ>1.45)||radXZ>2.8){const nx=dx/radXZ,nz=dz/radXZ;p.x=ox+nx*1.45;p.z=oz+nz*1.45;r.body.setTranslation(p,false);const lv=r.body.linvel(),vr=lv.x*nx+lv.z*nz;if(vr>0)r.body.setLinvel({x:lv.x-vr*nx,y:lv.y,z:lv.z-vr*nz},false);}}_v1.set(p.x,p.y,p.z);_q1.set(rot.x,rot.y,rot.z,rot.w);if(r.field.scale===1)r.matrix.compose(_v1,_q1,r.scale);else r.matrix.compose(_v1,_q1,_v2.copy(r.scale).multiplyScalar(r.field.scale));}
  if(this.paintedHinges.drawnCandidates?.size||this.paintedHinges.rodWorld?.rods.size){
   const rods=this.paintedHinges.rodWorld??=new RodWorld();
   rods.rigidContacts??=new RodRigidContacts(this);
  }
  if(this.paintedHinges.parts.size||this.paintedHinges.rodWorld?.rods.size){
   if(!this.reference||dt>=1/75||!this._hingesStepped){
    this.paintedHinges.step(dt,this.wind,this.world.gravity.y,this.time,this.sandTerrain);
    this._hingesStepped=true;this._hingeAccum=0;
   }else{
    this._hingeAccum=(this._hingeAccum||0)+dt;
    if(this._hingeAccum>=1/60-1e-6){
     this.paintedHinges.step(this._hingeAccum,this.wind,this.world.gravity.y,this.time,this.sandTerrain);
     this._hingeAccum=0;
    }
   }
  }
  if(this.fabrics)this.advanceFabrics(dt);
  this.materialWorld?.step(this,dt);
  (this.sea??this.pondSea)?.advance(dt,this.collideDrop,this.soundContacts?.drop,activeAir);this.shore?.step(dt);this.lastStepMs=performance.now()-start;
 }
 advance(seconds){this.accumulator=Math.min(.1,this.accumulator+Math.max(0,seconds));let n=0;while(this.accumulator>=1/120&&n<12){this.step();this.accumulator-=1/120;n++;}return n/120;}
 dispose(){this.shore?.dispose();this.fabrics=null;this.islandClock?.decisions?.dispose();this.islandClock?.wildlife?.dispose();this.soundContacts?.dispose();this.soundContacts=null;this.stand?.dispose();this.stand=null;this.reedContacts?.events.free();this.reedContacts=null;this.world?.free();this.world=null;this.bodies.clear();this.structures.length=0;this.sections.length=0;this.internalLinks.length=0;this.joints.length=0;this.fractureMotion?.clear();this.matter.parts.clear();this.matter.beds.clear();}
 diagnostics(){return {windBackend:this.stand?.windRunner?.active?'CPU worker':'CPU local',windPendingSteps:this.stand?.windRunner?.queued??0,backend:'CPU · Rapier WASM',materialSamples:this.materialWorld?.nodes.length??0,airCells:this.materialWorld?.air.cells.size??0,airFlow:this.materialWorld?.air.currents?.diagnostics(),bodies:this.bodies.size,interactiveCrowns:this.stand?.active.size??0,joints:this.joints.length,broken:this.broken,brokenBonds:this.structures.reduce((n,s)=>n+s.brokenBonds,0),meltedKg:this.matter.meltedMass,fragments:this.structures.reduce((n,s)=>n+Math.max(0,s.bodies.size-1),0),colliders:this.colliderCount,steps:this.steps,seconds:this.time,looseParcels:this.matter.count,stepMs:this.lastStepMs,proxySpacing:this.maxProxySpacing,skipped:this.skipped,poses:[...this.bodies].map(([id,r])=>({id,position:r.body.translation(),rotation:r.body.rotation(),mass:r.body.mass()}))};}
}

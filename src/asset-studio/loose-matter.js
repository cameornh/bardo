import {depositVolume} from './sediment-hand.js';
import {kinematic,viscousImpulse} from './flow-stress.js';
import {gripAcceleration} from './physical-hand.js';
import {driftOffsetX,driftOffsetZ} from './coastal-drift.js';
import {CapillarySand} from './capillary-sand.js';
import {takeDeposit} from './deposit-heat.js';
import {MaterialBed,BED_CELL} from './material-bed.js';
import {Vector3} from 'three';
import {liquidity} from './physics-data.js';
import {entrainment,SAND_SIDE,SAND_METRES} from './wind-sand.js';

export const looseKind=m=>m.phase==='gas'?0:m.phase==='liquid'||liquidity(m)>=.999?2:m.phase==='granular'?1:0;
const volume=s=>s.volume??(s.type==='box'?8*s.half[0]*s.half[1]*s.half[2]:Math.PI*s.radius**2*(4*s.radius/3+2*(s.halfHeight||0)));
const stillWater={x:0,y:0,z:0};
const frac=x=>x-Math.floor(x);
// Stratified volume sampling of the carved collider. One authored part can
// contain several materials. Mass is apportioned by occupied volume.
export function seedMatter(shapes,matrix,material,count){
 const volumes=shapes.map(volume),total=volumes.reduce((a,b)=>a+b,0),out=[];
 const massVolume=total*Math.abs(matrix.determinant())/count;
 const radius=Math.cbrt(massVolume*.23873)*.87;
 let shape=0,edge=volumes[0];
 for(let i=0;i<count;i++){
  const target=(i+.5)*total/count;while(shape<shapes.length-1&&target>edge)edge+=volumes[++shape];
  const s=shapes[shape],c=new Vector3(...s.center),half=s.half||[s.radius,s.radius+(s.halfHeight||0),s.radius];
  let q;
  for(let j=0;j<120;j++){
   const n=i+1+j*count;
   q=[frac(n*.754877666),frac(n*.569840291),frac(n*.43857902)].map((v,k)=>(2*v-1)*half[k]);
   if(s.planes){
    if(s.planes.every(([x,y,z,d])=>x*(c.x+q[0])+y*(c.y+q[1])+z*(c.z+q[2])<=d+1e-8))break;
    if(j===119)q=s.vertices.slice(0,3);
    continue;
   }
   if(s.type==='box'||Math.hypot(q[0],Math.max(0,Math.abs(q[1])-(s.halfHeight||0)),q[2])<s.radius)break;
  }
  out.push({position:c.add(new Vector3(...q)).applyMatrix4(matrix),radius,volume:massVolume,material});
 }
 return out;
}
// The thermal skin and the grains' retained pore water are distinct.
// Use the same wetness for entrainment as for the moving sand surface.
function windShear(wind,g,p){
 const m=g.material,wet=(p.pores?p.shoreWet:null)??g.surfaceMoisture??m.moisture;
 return Math.max(0,wind.speed-entrainment(m)-32*(wet-m.moisture));
}
export class LooseMatter{
 constructor(){this.capillary=new CapillarySand();this.meltSerial=0;this.meltedMass=0;this.meltedParts=new Set();this.parts=new Map();this.beds=new Map();this.count=0;this.bedTime=0;}
 add(sim,key,shapes,matrix,material,budget){
  // Resolve finite liquid to the bed cell scale. Tiny drops previously cost
  // the same 64 rigid contacts as a bucketful, even inside a sponge.
  const litres=shapes.reduce((sum,s)=>sum+volume(s),0)*Math.abs(matrix.determinant())*1000;
  const count=looseKind(material)===2?Math.min(budget,Math.max(16,Math.ceil(litres/.60))):budget;
  return this.addPackets(sim,key,material,seedMatter(shapes,matrix,material,count));
 }
 // Reserve the active simulation budget for moving material. Resting
 // scoops retain their shape and can be grabbed again without resampling.
 get activeCount(){
  if(!this.capillary.islands.length)return this.count;
  let n=this.count;
  for(const g of this.parts.values())if(g.capillary&&!g.grip)for(const p of g.packets){
   if(p.resting&&!p.sphereHeld&&(!p.body||p.body.isSleeping()))n--;
  }
  return n;
 }
 addPackets(sim,key,material,packets,groundTool=false,id=key+'/'+material.id,capillary=material.phase==='granular'&&material.moisture>.001,reserved=false){
  if(!reserved&&this.activeCount+packets.length>768)throw Error('This physics preview exceeds the 768 loose parcel budget.');
  const kind=looseKind(material);
  if(sim.shore?.grainStrength&&material.phase==='granular'&&material.porosity>0)capillary=true;
  const group={key,material,kind,capillary,wet:material.moisture,packets,groundTool,age:0,radius:packets[0].radius};this.parts.set(id,group);
  for(const p of packets)this.createBody(sim,p,group,id);
  this.count+=packets.length;
  return group;
 }
 createBody(sim,p,{material,kind,capillary},id){
   const {world,R}=sim;
   const desc=R.RigidBodyDesc.dynamic().setTranslation(p.position.x,p.position.y,p.position.z)
    .setLinearDamping(kind===2?.8:.3).setAngularDamping(3).setCcdEnabled(true);
   if(!capillary||!sim.shore?.grainStrength)desc.lockRotations();
   const body=world.createRigidBody(desc);
   const shape=R.ColliderDesc.ball(p.radius).setMass(p.pores?p.mass:p.volume*material.density)
    .setRestitution(.015).setFriction(kind===2?.018:material.friction+.18*material.moisture);
   if(!capillary&&sim.sandTerrain&&material.id===sim.groundMaterial.id)shape.setCollisionGroups(0x0002fff9);
   if(material.phase==='gas'){shape.setSensor(true);body.setGravityScale(0,true);body.setLinearDamping(1.8);}
   const collider=world.createCollider(shape,body);collider.soundMaterial=material;collider.soundGroup=id;
   if(capillary){collider.sandPacket=p;sim.soundContacts?.watch(collider);}
   p.body=body;p.contactFriction=undefined;
 }
 // Only remove the physics representation. Keep the exact positions, bonds,
 // material states and surface identities for rendering and picking.
 pagePiles(sim,dt){
  const islands=this.capillary.islands;
  const canRest=i=>i.bounds&&i.support?.group.groundTool&&(i.cached||i.loaded===false);
  if(!islands.some(canRest))return;
  const probes=[];
  const probe=(body,r,pos)=>{
   const v=body.linvel();
   probes.push({pos:pos??body.translation(),r:r+.12+dt*2*Math.hypot(v.x,v.y,v.z)});
  };
  for(const r of sim.bodies.values())probe(r.body,r.probeRadius+r.probeCenter.length());
  for(const c of sim.chunks.values())probe(c.body,c.radius??1);
  if(sim.freeRodProps)for(const b of sim.freeRodProps)probe(b,1);
  // Capillary contacts have just read the live centres. Impulses can
  // change their velocities, but the world has not integrated them yet.
  for(const g of this.parts.values())for(const p of g.packets)if(!p.resting)
   probe(p.body,p.radius,g.capillary?p.position:null);
  for(const island of islands){
   const b=island.bounds;
   // A newly equilibrated wet pile can sleep before Rapier next
   // traverses its contacts. Waiting for a second quiet tick allows
   // unrelated heightfield changes to keep waking the entire pile.
   if(!canRest(island))continue;
   const near=probes.some(({pos,r})=>{
    const {x,y,z}=pos,d=r+island.radius;
    if(x<b.x0-d||x>b.x1+d||z<b.z0-d||z>b.z1+d||y<b.y0-d||y>b.y1+d)return false;
    // Keep the full two-step travel margin, but only rebuild colliders
    // when the swept probe can reach actual material inside this box.
    return !sim.shore?.grainStrength||island.packets.some(p=>p.position.distanceToSquared(pos)<=(r+p.radius)**2);
   });
   if(near||sim.shore?.grainStrength&&island.packets.some(p=>windShear(sim.wind,p.group,p)>0)){
    island.restore?.();continue;
   }
   if(island.restore||!island.packets.every(p=>p.group.groundTool&&p.body.isSleeping()))continue;
   for(const p of island.packets){
    sim.world.removeRigidBody(p.body);p.body=null;
   }
   island.restore=()=>{
    island.restore=null;
    for(const p of island.packets){
     this.createBody(sim,p,p.group,p.group.key+'/'+p.group.material.id);
     const c=p.body.collider(0);
     c.setFriction(p.group.material.friction+(p.pores?0:1.25*p.adhesion));
     c.soundMaterial=p.group.soundMaterial;
     p.body.sleep();
    }
    sim.dunes.next=0;
   };
  }
 }
 liquidColumn(sim,x,z){
  let depth=0,densityMass=0,largest=0,material,layer;
  for(const bed of this.beds.values())if(bed.liquid){
   const h=bed.sample(x,z);depth+=h;densityMass+=h*bed.material.density;
   if(h>largest){material=bed.material;largest=h;layer=bed;}
  }
  if(!sim.pondDensity&&depth<.001)return null;
  const bottom=this.groundHeight(sim,x,z);
  if(sim.pondDensity){
   const water=Math.max(0,(sim.pondSea?.height(x,z)??0)-bottom);
   depth+=water;densityMass+=water*sim.pondDensity;
   if(water>largest){material=sim.waterMaterial;layer=null;}
  }
  if(depth<.001)return null;
  const column={top:bottom+depth,bottom,density:densityMass/depth,material};
  if(sim.resolveCurrents&&layer){
   const c=layer.at(Math.round(x/BED_CELL),Math.round(z/BED_CELL));
   if(c?.h>.002&&(c.thermal?.melt??1)>0){
    column.current=c;column.currentMass=c.h*BED_CELL**2*material.density;
   }
  }
  return column;
 }
 substrateHeight(sim,x,z){return (sim.sandTerrain?.height(x,z)??sim.sand?.height(x,z)??0)+(sim.cuts?.offset(x,z)||0);}
 groundHeight(sim,x,z){
  let y=this.substrateHeight(sim,x,z);
  for(const bed of this.beds.values())if(!bed.liquid)y+=bed.sample(x,z);
  return y;
 }
 update(sim,dt){
  const {world,sea,wind}=sim;
  const countBefore=this.count;
  sim.shore?.strandBed?.settle(this.parts.values(),dt);
  // A contact, its load predictor and its immersion all see the same
  // substrate until another packet deposits. Positions can change during
  // the sleep check, so compare the coordinates as well as the packet.
  const cacheFloor=sim.shore?.grainStrength&&this.count;
  let revision=this.floorRevision??0;
  if(cacheFloor)this.floorRevision=++revision;
  const floorAt=(x,z,p)=>{
   if(!cacheFloor||!p)return this.groundHeight(sim,x,z);
   if(p.floorRevision===revision&&p.floorX===x&&p.floorZ===z)return p.floorY;
   p.floorRevision=revision;p.floorX=x;p.floorZ=z;
   return p.floorY=this.groundHeight(sim,x,z);
  };
  const support=(x,z,p)=>p?.strandSeat??floorAt(x,z,p);
  this.capillary.step(this.parts.values(),dt,support,sim.shore?.grainStrength);
  sim.shore?.support(dt,support);
  if(sim.pondSea&&(this.count>160||this.capillary.islands.some(i=>i.restore||
    sim.shore?.grainStrength&&i.bounds&&i.support?.group.groundTool)))this.pagePiles(sim,dt);
  // Static friction carries steady buoyancy on the bed. Check the foot
  // and rotate a second probe through the pile for passing waves.
  if(sim.pondSea&&!sim.shore?.grainStrength)for(const island of this.capillary.islands){
   const foot=island.support;
   if(!foot?.resting)continue;
   island.wash=false;
   // Spread wave probes across steps. Local contacts and grabs still wake immediately.
   const interval=Math.min(12,Math.ceil(this.capillary.islands.length/8));
   if((sim.steps+island.id)%interval)continue;
   for(const p of [foot,island.packets[Math.floor(sim.steps/interval)%island.packets.length]]){
    const {x,y,z}=p.position,level=sim.pondSea.height(x,z);
    if(level<=y-p.radius)continue;
    const flow=sim.pondSea.flow(x,z),speed=Math.hypot(flow.x,flow.y,flow.z);
    const fraction=Math.min(1,.5+(level-y)/(2*p.radius));
    const ratio=sim.pondDensity/island.material.density*fraction;
    const load=ratio*(2+.45*speed)*speed;
    const resistance=Math.max(0,1-ratio)*Math.abs(world.gravity.y)*(.35*island.material.friction+.35*p.adhesion);
    if(ratio>=1||load>resistance){island.wash=true;break;}
   }
  }
  const wx=Math.cos(wind.heading*Math.PI/180),wz=Math.sin(wind.heading*Math.PI/180);
  for(const [id,g] of this.parts){
   g.age+=dt;
   const m=g.material,liquid=g.kind===2;
   const packets=g.packets;
   const pressure=liquid&&!g.thermal?.residue?Math.min(8,3.5/(1+m.viscosity)):0;
   for(let i=packets.length-1;i>=0;i--){
    const p=packets[i],r=p.radius,shear=windShear(wind,g,p);
    if(p.resting&&!p.sphereHeld&&!g.grip&&!shear&&!sea&&!p.island.wash)continue;
    p.island?.restore?.();
    const pos=p.position.copy(p.body.translation()),v=p.body.linvel();
    if(p.leavingCut){
     const floor=floorAt(pos.x,pos.z,p)+r;
     if(!g.grip||pos.y>=floor+.01){
      if(pos.y<floor){pos.y=floor;p.body.setTranslation(pos,true);}
      p.body.collider(0).setCollisionGroups(0xffffffff);p.leavingCut=false;
     }
    }
    if(p.sphereHeld)continue;
    if(g.grip){
     if(sim.time<(g.grip.releaseAt??Infinity)){
      const impulse=g.grip.target.clone().add(p.gripOffset).sub(pos).multiplyScalar(420)
       .addScaledVector(v,-40).sub(world.gravity).clampLength(0,gripAcceleration(sim.sphereGrip)).multiplyScalar(dt*p.body.mass());
      p.body.applyImpulse(impulse,true);continue;
     }
     g.grip=null;sim.heldDeposit=null;
    }
    if(m.phase==='gas'){
     if(g.age>=2.4){world.removeRigidBody(p.body);packets.splice(i,1);this.count--;continue;}
     const drag=p.body.mass()*Math.min(.1,dt*2);
     const flow=sim.materialWorld?.air?.currents?.sample(pos.x,pos.y,pos.z);
     p.body.applyImpulse({x:((flow?.x??wx*wind.speed*.2)-v.x)*drag,y:((flow?.y??.45)-v.y)*drag,z:((flow?.z??wz*wind.speed*.2)-v.z)*drag},true);
     continue;
    }
    const level=(sea??sim.pondSea)?.height(pos.x,pos.z)??-Infinity;
    const surface=sim.pondSea&&floorAt(pos.x,pos.z,p)>=level?-Infinity:level;
    if(sim.shore&&pos.y<=surface+r&&v.y<-.14)sim.shore.touch(pos,-v.y,r*1.4);
    if(sim.soundContacts){
     const speed=Math.max(0,-v.y),arrival=Math.max(speed,p.fallSpeed??0);
     const inWater=pos.y<=surface+r*.15;
     if(inWater&&!p.wasInWater&&arrival>.12){
      sim.soundContacts.waterEntry({x:pos.x,y:surface,z:pos.z},m,sea?sim.groundMaterial:sim.waterMaterial,2*r,p.volume*m.density,arrival,p.body.handle,true);
     }
     p.wasInWater=inWater;p.arrival=arrival;p.fallSpeed=speed;
    }
    if(sim.pondDensity&&m.id==='water'&&pos.y<=surface+r*.15&&v.y<=0){
     if(sim.shore?.grainStrength){
      const pools=sim.shore.pools;
      pools.exchange+=p.volume;
      pools.distribute({x:pos.x,z:pos.z,r,vx:v.x,vy:v.y,vz:v.z},p.volume);
     }
     if(g.thermal?.boilK)takeDeposit(g.thermal,p.volume*m.density);
     world.removeRigidBody(p.body);packets.splice(i,1);this.count--;continue;
    }
    if(sea&&m.id===sim.groundMaterial.id&&pos.y<=surface+r*.15){
     if(!g.merged||sim.time-g.merged>.12)sea.splash(pos.x,pos.z,Math.min(1.2,.35+Math.abs(v.y)*.12));
     if(g.thermal?.boilK)takeDeposit(g.thermal,p.volume*m.density);
     g.merged=sim.time;sea.mergedVolume=(sea.mergedVolume||0)+p.volume;world.removeRigidBody(p.body);packets.splice(i,1);this.count--;continue;
    }
    const joinsGround=sim.sandTerrain&&m.id===sim.groundMaterial.id;
    let floorContact=false;
    if(!sea&&p.strandSeat==null&&v.y<(joinsGround?.04:.45)){
     const gap=pos.y-floorAt(pos.x,pos.z,p)-r;
     floorContact=gap<=r*.14;
     if(!floorContact&&!sim.flatFloor&&!joinsGround&&gap<.38&&Math.abs(v.y)<.2){
      world.contactPairsWith(p.body.collider(0),c=>{if(c.parent()?.handle===sim.ground.handle)floorContact=true;});
     }
    }
    // A load-bearing wet contact remains in the physical pile. Loose grains
    // return their entire volume to the terrain when their support is too weak.
    if(floorContact&&g.capillary&&p.contacts&&(p.pores?p.bondArea>0:p.yield*26000*(p.contacts/(2+p.contacts))>m.density*9.81*r))floorContact=false;
    if(floorContact&&sim.soundContacts&&!g.capillary&&p.arrival>.12){
     sim.soundContacts.motion({x:pos.x,y:floorAt(pos.x,pos.z,p)+.006,z:pos.z},m,sim.groundMaterial,2*r,p.volume*m.density,p.arrival,undefined,true);
    }
    if(floorContact&&joinsGround){
     if(p.pores)sim.shore.pools.bury(pos.x,pos.z,p.pores.water,p.pores.excessHeat);
     const rest=depositVolume(sim,pos.x,pos.z,p.volume);
     if(rest>0)sim.sandTerrain.deposit(pos.x,pos.z,rest);
     if(cacheFloor)this.floorRevision=++revision;
     world.removeRigidBody(p.body);packets.splice(i,1);this.count--;continue;
    }
    if(floorContact){
     let bed=this.beds.get(m.id);
     if(!bed){bed=new MaterialBed(m,liquid,sim);this.beds.set(m.id,bed);}
     if(bed.add(pos.x,pos.z,p.volume,p.owner??(g.groundTool?'ground:'+m.id:g.key),g.thermal,v)){
      if(cacheFloor)this.floorRevision=++revision;
      if(g.thermal){
       if(packets.length===1&&sim.materialWorld.probe===g.thermal)sim.materialWorld.probe=bed.thermalAt(pos.x,pos.z);
      }
      world.removeRigidBody(p.body);packets.splice(i,1);this.count--;continue;
     }
    }
    // A sinking grain and a submerged pocket of another fluid displace the
    // surrounding water. Only their exposed area receives direct wind load.
    const submerged=Math.max(0,Math.min(1,.5+(surface-pos.y)/(2*r)));
    if(p.pores){
     const displaced=p.volume*(sim.pondDensity??1000)*p.pores.immersion;
     if(displaced)p.body.applyImpulse({x:0,y:-dt*displaced*world.gravity.y,z:0},true);
    }else if(submerged>0){
     const flow=(sea??sim.pondSea)?.flow(pos.x,pos.z,pos.y)??stillWater,displaced=p.volume*(sim.pondDensity??sim.waterDensity)*submerged;
     const drag=Math.min(.4*p.body.mass(),dt*displaced*(2+.45*Math.hypot(flow.x-v.x,flow.y-v.y,flow.z-v.z)));
     p.body.applyImpulse({x:(flow.x-v.x)*drag,y:(flow.y-v.y)*drag-dt*displaced*world.gravity.y,z:(flow.z-v.z)*drag},true);
    }
    if(shear>0&&submerged<1){
     const load=Math.min(25,.00048*shear*shear/Math.max(.045,r))*(liquid?.4:1);
     const impulse=dt*p.body.mass()*load*(1-submerged);
     p.body.applyImpulse({x:wx*impulse,y:impulse*(liquid?.01:.065),z:wz*impulse},true);
    }
    // Short-range pressure spreads a compressed group of parcels.
    // Pair impulses are equal and opposite; frictional contacts carry granular loads.
    if(!liquid||!pressure)continue;
    for(let j=0;j<i;j++){
     const other=packets[j],q=other.position,dx=pos.x-q.x,dz=pos.z-q.z,dy=pos.y-q.y;
     const horizontal=dx*dx+dz*dz,d2=horizontal+dy*dy,reach=1.55*(r+other.radius);
     if(d2>=reach*reach||d2<1e-10)continue;
     if(sim.resolveCurrents){
      const d=Math.sqrt(d2),a=p.body,b=other.body;
      const va=a.linvel(),vb=b.linvel();
      const relative=((va.x-vb.x)*dx+(va.y-vb.y)*dy+(va.z-vb.z)*dz)/d;
      const inverse=1/a.mass()+1/b.mass(),weight=1-d/reach;
      const impulse=weight*(dt*pressure*2/inverse-viscousImpulse(kinematic(m),d,relative,inverse,dt))/d;
      a.applyImpulse({x:dx*impulse,y:dy*impulse,z:dz*impulse},true);
      b.applyImpulse({x:-dx*impulse,y:-dy*impulse,z:-dz*impulse},true);
      continue;
     }
     if(horizontal<1e-10)continue;
     const h=Math.sqrt(horizontal),d=Math.sqrt(d2);
     const amount=dt*p.body.mass()*pressure*(1-d/reach)/h;
     p.body.applyImpulse({x:dx*amount,y:0,z:dz*amount},true);
     other.body.applyImpulse({x:-dx*amount,y:0,z:-dz*amount},true);
    }
   }
   if((g.groundTool||g.fromMelt)&&!packets.length)this.parts.delete(id);
  }
  if(this.count!==countBefore){
   for(const island of this.capillary.islands){
    island.packets=island.packets.filter(p=>!p.body||p.body.isValid());
    if(island.population!==island.packets.length)island.cached=false;
   }
   for(const [key,{a,b}] of this.capillary.links)if(a.body&&!a.body.isValid()||b.body&&!b.body.isValid())this.capillary.links.delete(key);
   this.capillary.islands=this.capillary.islands.filter(i=>i.packets.length);
  }
  this.bedTime+=dt;
  if(this.bedTime+1e-8>=1/20){
   if(this.beds.size){
    const obstacles=[];
    for(const r of sim.bodies.values()){
     const center=r.probeCenter.clone().applyQuaternion(r.body.rotation()).add(r.body.translation());
     obstacles.push({center,radius:r.probeRadius,body:r.body});
    }
    for(const bed of this.beds.values()){
     const floor=(x,z)=>bed.liquid?this.groundHeight(sim,x,z):(sim.sandTerrain?.height(x,z)??sim.sand?.height(x,z)??0)+(sim.cuts?.offset(x,z)||0);
     const obstructed=(i,j)=>{
      const x=i*BED_CELL,z=j*BED_CELL,y=floor(x,z)+.025;
      let hit=false;
      for(const {center,radius,body} of obstacles){
       if(Math.abs(x-center.x)>radius||Math.abs(z-center.z)>radius||Math.abs(y-center.y)>radius)continue;
       for(let k=0;k<body.numColliders();k++)if(body.collider(k).containsPoint({x,y,z})){hit=true;break;}
       if(hit)break;
      }
      return hit;
     };
     bed.advance(this.bedTime,wind,floor,obstacles.length?obstructed:null,sim.soundContacts?.report,sim.groundMaterial);
    }
   }
   this.bedTime=0;
  }
 }
 nudge(key,point,force,dt,sound){
  for(const bed of this.beds.values())if(key==='ground:'+bed.material.id||bed.thermalAt(point.x,point.z)?.deposit.owner===key||[...this.parts.values()].some(g=>g.key===key&&g.material.id===bed.material.id)){
   const moved=bed.push(point,force,dt);
   if(sound&&moved>0)sound.toolMotion(bed,point,bed.material,BED_CELL,
    Math.hypot(force.x,force.z)*BED_CELL*Math.min(1,moved/BED_CELL**3),moved/(BED_CELL**2*dt));
  }
  let total=0;const picked=[];
  for(const group of this.parts.values())if(group.key===key)for(const p of group.packets){
   const w=Math.exp(-p.position.distanceToSquared(point)/(5*p.radius*p.radius));if(w>.01){picked.push([p,w,group]);total+=w;}
  }
  const work=sound?new Map():null;
  for(const [p,w,group] of picked){
   p.island?.restore?.();
   const scale=dt*w/total,impulse={x:force.x*scale,y:force.y*scale,z:force.z*scale};
   if(work){
    const v=p.body.linvel(),kinetic=(impulse.x**2+impulse.y**2+impulse.z**2)/(2*p.body.mass());
    work.set(group,(work.get(group)??0)+Math.abs(impulse.x*v.x+impulse.y*v.y+impulse.z*v.z+kinetic));
   }
   p.body.applyImpulse(impulse,true);
  }
  if(work)for(const [group,joules] of work){
   const size=2*group.radius,mass=group.material.density*size**3;
   sound.toolMotion(group,point,group.material,size,joules,Math.sqrt(2*joules/mass));
  }
 }
}
// Terrain collision tiles exist around physical bodies, independently
// of the camera. Reuse tiles until the sand bed changes by a measurable amount.
export class DuneContacts{
 constructor(){this.tiles=new Map();this.substrates=new Map();this.next=0;}
 update(sim){
  if(sim.time<this.next)return;this.next=sim.time+.16;
  const n=SAND_SIDE,L=SAND_METRES,needed=new Set(),awake=new Set(),mark=(p,r,active=true)=>{
   for(let x=Math.floor((p.x-r)/L);x<=Math.floor((p.x+r)/L);x++)
    for(let z=Math.floor((p.z-r)/L);z<=Math.floor((p.z+r)/L);z++){const k=x+','+z;needed.add(k);if(active)awake.add(k);}
  };
  for(const node of sim.cuts?.nodes.values()||[])mark(node,L/n+.01);
  for(const r of sim.bodies.values())mark(r.body.translation(),Math.min(L,1+r.probeRadius));
  if(sim.freeRodProps)for(const body of sim.freeRodProps)mark(body.translation(),1);
  for(const c of sim.chunks?.values()||[])mark(c.body.translation(),1);
  for(const g of sim.matter.parts.values())if(g.capillary||!sim.sandTerrain||g.material.id!==sim.groundMaterial.id)for(const p of g.packets)if(p.body)mark(p.position,p.radius+.5,!p.resting||!p.body.isSleeping());
  const sand=sim.sand,R=sim.R,scale={x:L,y:1,z:L};
  // Storm overwash changes the actual substrate without moving a grain
  // in the wind grid or editing the player's terrain. Survey all retained
  // tiles together, including sleeping supports. Unneeded tiles retire below.
  const land=sand?.landscape,fine=sand?.aeolian;
  const resurvey=this.sand!==sand||this.land!==land||this.barrierRevision!==land?.barrierRevision||
   this.fine!==fine||this.terrain!==sim.sandTerrain;
  if(resurvey){
   this.substrates.clear();
   this.sand=sand;this.land=land;this.barrierRevision=land?.barrierRevision;
   this.fine=fine;this.terrain=sim.sandTerrain;
  }
  const solids=[...sim.matter.beds.values()].filter(b=>!b.liquid);
  const version=(sim.cuts?.version||0)+(sand?.version||0)+solids.reduce((n,b)=>n+b.version,0);
  let base;
  for(const key of needed){
   const old=this.tiles.get(key);
   const [tx,tz]=key.split(',').map(Number);
   const revision=sim.sandTerrain?.revision(tx,tz)||0;
   // Sleeping piles still check their supporting bed in CapillarySand.
   // Changing a Rapier heightfield wakes every contact, even across a tile.
   if(old&&!resurvey){
    if(!awake.has(key))continue;
    // Only the tiles actually sampled have seen this wind or edit revision.
    if(old.bedVersion===version&&old.bedRevision===revision&&old.fineVersion===fine?.version)continue;
   }
   let heights;
   if(!solids.length&&!sim.cuts?.nodes.size){
    if(!sand?.landscape&&!base){
     base=new Float32Array((n+1)**2);
     if(sand)for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)base[i*(n+1)+j]=sand.driftHeight(i*L/n,j*L/n);
    }
    if(sand?.landscape){
     heights=new Float32Array((n+1)**2);
     let substrate=this.substrates.get(key);
     if(!substrate){
      substrate=new Float32Array(3*heights.length);
      const screens=sand.aeolian?.screens;
      if(screens)substrate.exposure=new Float32Array(heights.length);
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
       const k=3*(i*(n+1)+j),x=tx*L+i*L/n,z=tz*L+j*L/n,bedX=x+driftOffsetX(z);
       substrate[k]=sand.landscape.height(x,z);
       if(screens)substrate.exposure[k/3]=screens.exposure(x,z);
       substrate[k+1]=bedX%L;substrate[k+2]=(z+driftOffsetZ(bedX))%L;
      }
      this.substrates.set(key,substrate);
     }
     if(sand.aeolian&&substrate.fineVersion!==sand.aeolian.version){
      substrate.fine??=new Float32Array(heights.length);
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)
       substrate.fine[i*(n+1)+j]=sand.aeolian.sample(tx*L+i*L/n,tz*L+j*L/n);
      substrate.fineVersion=sand.aeolian.version;
     }
     for(let i=0;i<heights.length;i++)
      heights[i]=substrate[3*i]+(substrate.fine?.[i]??0)+(substrate.exposure?.[i]??1)*sand.transportHeight(substrate[3*i+1],substrate[3*i+2]);
    }else heights=revision?base.slice():base;
    if(revision)sim.sandTerrain.addTileHeights(heights,tx,tz);
   }else{
    heights=new Float32Array((n+1)**2);
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)heights[i*(n+1)+j]=sim.matter.groundHeight(sim,tx*L+i*L/n,tz*L+j*L/n);
   }
   if(old){
    // Adjacent active tiles must agree even for sub-millimetre drift.
    // Compare the exact Float32 samples Rapier receives. The wake threshold
    // below is separate from the precision of the surface.
    if(heights.every((h,i)=>h===old.bedSamples[i])){
     old.bedVersion=version;old.bedRevision=revision;old.fineVersion=fine?.version;
     continue;
    }
    // A sleeping object on an excavated support must resume falling.
    sim.world.contactPairsWith(old,other=>{
     // Replacing a whole heightfield must not reanimate every pile on it.
     const p=other.sandPacket;
     if(p?.resting&&old.bedSamples){
      const x=(p.position.x/L-tx)*n,z=(p.position.z/L-tz)*n,r=p.radius*n/L;
      for(let i=Math.max(0,Math.floor(x-r));i<=Math.min(n,Math.ceil(x+r));i++)
       for(let j=Math.max(0,Math.floor(z-r));j<=Math.min(n,Math.ceil(z+r));j++){
        const k=i*(n+1)+j;
        if(Math.abs(old.bedSamples[k]-heights[k])>.002)return p.body.wakeUp();
       }
      return;
     }
     other.parent()?.wakeUp();
    });
    old.setShape(new R.Heightfield(n,n,heights,scale));
   }
   else{const [x,z]=key.split(',').map(Number);
    this.tiles.set(key,sim.world.createCollider(R.ColliderDesc.heightfield(n,n,heights,scale).setTranslation((x+.5)*L,0,(z+.5)*L).setCollisionGroups(0x0004ffff)
     .setFriction(sim.groundMaterial.friction).setRestitution(sim.groundMaterial.restitution),sim.ground));}
   const tile=this.tiles.get(key);
   tile.bedSamples=heights;tile.bedVersion=version;tile.bedRevision=revision;tile.fineVersion=fine?.version;
  }
  for(const [key,tile] of this.tiles)if(!needed.has(key)){sim.world.removeCollider(tile,false);this.tiles.delete(key);this.substrates.delete(key);}
 }
}

// Moist grains in contact form yielding capillary bridges. Each bridge transfers
// equal and opposite impulses; it never anchors a grain to a point in space.
import {sandMaterial} from '../sand-lab/sand-material.js';

const MAX_CONTACTS=12;
export function capillaryStrength(wet,memory){
 const {adhesion,cohesion,shapeYield,residual}=sandMaterial(wet,memory);
 return {adhesion:adhesion+.55*cohesion,yield:shapeYield+.40*(shapeYield-residual)+.18*cohesion};
}
export class CapillarySand{
 constructor(){this.links=new Map();this.serial=0;this.islands=[];}
 step(groups,dt,groundHeight){
  const grains=[];
  let largest=0;
  for(const g of groups){
   if(!g.capillary)continue;
   const wet=g.surfaceMoisture??g.wet;
   g.memory=Math.max(g.memory??0,wet);
   const strength=capillaryStrength(wet,g.memory);
   if(g.soundMaterial?.moisture!==wet)g.soundMaterial={...g.material,moisture:wet};
   for(const p of g.packets){
    if(p.lastWet!==wet){
     const c=p.body.collider(0);
     c.setFriction(g.material.friction+1.25*strength.adhesion);
     c.soundMaterial=g.soundMaterial;p.lastWet=wet;
    }
    p.root=p;p.contacts=0;p.group=g;
    p.adhesion=strength.adhesion;p.yield=strength.yield;
    p.held=!!(p.sphereHeld||g.grip);
    p.position.copy(p.body.translation());p.motion=p.body.linvel();
    p.speed2=p.motion.x**2+p.motion.y**2+p.motion.z**2;
    p.mass??=p.body.mass();p.serial??=++this.serial;
    largest=Math.max(largest,p.radius);grains.push(p);
   }
  }
  if(!grains.length){this.links.clear();this.islands=[];return;}
  const buckets=new Map(),cell=largest*2.6,root=p=>{
   while(p.root!==p){p.root=p.root.root;p=p.root;}return p;
  };
  // Preserve existing bridges until rupture. Newly touching grains can weld
  // across scoop boundaries, including when one handful lands on another.
  const active=new Set(grains);
  for(const [key,link] of this.links){
   const {a,b}=link,dist=a.position.distanceTo(b.position),span=a.radius+b.radius;
   const adhesion=Math.min(a.adhesion,b.adhesion);
   if(!active.has(a)||!active.has(b)||a.held!==b.held||dist>link.rest+span*(.06+.53*adhesion)||adhesion<.001){
    this.links.delete(key);continue;
   }
   a.contacts++;b.contacts++;root(b).root=root(a);
   if(dist<1e-7)continue;
   const dx=(b.position.x-a.position.x)/dist,dy=(b.position.y-a.position.y)/dist,dz=(b.position.z-a.position.z)/dist;
   // Contacts resist compression. A bridge only pulls under tension.
   // Share shear velocity sequentially so a many-contact grain cannot
   // spend the same momentum on each neighbor in a single step.
   if(a.body.isSleeping()&&b.body.isSleeping())continue;
   const stretch=Math.max(0,dist-link.rest),limit=span*(.025+.13*Math.min(a.yield,b.yield));
   if(stretch>limit)link.rest+=(stretch-limit)*(-Math.expm1(-3*dt));
   // Grains have locked rotation. Keep a yielding tangential offset
   // as well as tension, otherwise every joint behaves like a hinge.
   const offset=link.offset;
   const shear=offset.x*dx+offset.y*dy+offset.z*dz;
   const sx=dx*shear-offset.x,sy=dy*shear-offset.y,sz=dz*shear-offset.z;
   if(Math.hypot(sx,sy,sz)>limit){
    offset.lerp(b.position.clone().sub(a.position),-Math.expm1(-12*dt));
   }
   const bias=Math.min(2,stretch*20),reduced=a.mass*b.mass/(a.mass+b.mass);
   const k=reduced*(-Math.expm1(-28*dt*adhesion));
   const impulse={x:k*(dx*bias+sx*13+b.motion.x-a.motion.x),y:k*(dy*bias+sy*13+b.motion.y-a.motion.y),z:k*(dz*bias+sz*13+b.motion.z-a.motion.z)};
   for(const axis of ['x','y','z']){
    a.motion[axis]+=impulse[axis]/a.mass;b.motion[axis]-=impulse[axis]/b.mass;
   }
   a.body.applyImpulse(impulse,true);b.body.applyImpulse({x:-impulse.x,y:-impulse.y,z:-impulse.z},true);
  }
  for(const a of grains){
   const x=Math.floor(a.position.x/cell),y=Math.floor(a.position.y/cell),z=Math.floor(a.position.z/cell);
   for(let i=x-1;i<=x+1&&a.contacts<MAX_CONTACTS;i++)for(let j=y-1;j<=y+1&&a.contacts<MAX_CONTACTS;j++)
    for(let k=z-1;k<=z+1&&a.contacts<MAX_CONTACTS;k++)for(const b of buckets.get(i+','+j+','+k)??[]){
     if(a.contacts>=MAX_CONTACTS||b.contacts>=MAX_CONTACTS||a.group.material.id!==b.group.material.id||a.held!==b.held)continue;
     const adhesion=Math.min(a.adhesion,b.adhesion),span=a.radius+b.radius;
     if(adhesion<.001||a.position.distanceToSquared(b.position)>span**2*(1+.28*adhesion)**2)continue;
     const key=a.serial>b.serial?a.serial+','+b.serial:b.serial+','+a.serial;
     if(this.links.has(key))continue;
     this.links.set(key,{a,b,rest:span,offset:b.position.clone().sub(a.position)});a.contacts++;b.contacts++;root(b).root=root(a);
    }
   const key=x+','+y+','+z;
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(a);
  }
  const islands=new Map();
  for(const p of grains){
   const parent=root(p);let island=islands.get(parent);
   if(!island){island={id:p.serial,packets:[],material:p.group.material,kind:1,radius:0};islands.set(parent,island);}
   island.id=Math.min(island.id,p.serial);island.radius=Math.max(island.radius,p.radius);island.wet=Math.max(island.wet??0,p.group.surfaceMoisture??p.group.wet);island.packets.push(p);p.island=island;
  }
  this.islands=[...islands.values()];
  // Let supported piles sleep together once residual contact corrections
  // dominate their motion. Recheck support even while asleep after digging.
  for(const {packets} of this.islands){
   let quiet=Infinity,supported=false,asleep=true;
   for(const p of packets){
    if(!supported&&groundHeight&&p.position.y-groundHeight(p.position.x,p.position.z)<=p.radius*1.08)supported=true;
    if(!p.body.isSleeping())asleep=false;
    quiet=Math.min(quiet,p.held||p.speed2>(.035+.12*p.adhesion)**2?0:(p.quiet??0)+dt);
   }
   if(!supported)quiet=0;
   for(const p of packets){
    p.quiet=quiet;
    if(!supported&&p.resting)p.body.wakeUp();
    p.resting=quiet>.32;
    if(p.resting&&!asleep)p.body.sleep();
   }
  }
 }
}

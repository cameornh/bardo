// Moist grains in contact form yielding capillary bridges. Each bridge transfers
// equal and opposite impulses; it never anchors a grain to a point in space.
import {sandMaterial} from '../sand-lab/sand-material.js';

const MAX_CONTACTS=12;
// Exact integer keys across the active beach. Keep the full signed tuple
// outside the 51-bit range so distant piles can never alias.
function bucketKey(i,j,k){
 if(i>=-65536&&i<65536&&j>=-65536&&j<65536&&k>=-65536&&k<65536)
  return i+131072*(j+131072*k);
 return i+','+j+','+k;
}
export function capillaryStrength(wet,memory){
 const {adhesion,cohesion,shapeYield,residual}=sandMaterial(wet,memory);
 return {adhesion:adhesion+.55*cohesion,yield:shapeYield+.40*(shapeYield-residual)+.18*cohesion};
}
export class CapillarySand{
 constructor(){this.links=new Map();this.serial=0;this.islands=[];}
 // Keep sleeping islands and their bridges intact. Include nearby sleepers
 // in the solve when another scoop approaches so contacts can weld across edits.
 restingIslands(groups,groundHeight){
  const candidates=new Set(),moving=[];
  for(const g of groups)if(g.capillary)for(const p of g.packets){
   const island=p.island;
   if(island&&!candidates.has(island)){
    candidates.add(island);island.present=0;island.cached=true;island.neighbourWake=false;
   }
   if(island)island.present++;
   const changed=p.pores&&Math.abs(p.lastBond-p.pores.suction)>Math.max(1,.02*p.lastBond);
   const wet=p.shoreWet??g.surfaceMoisture??g.wet;
   if(!island||!p.resting||g.grip||p.sphereHeld||p.held||p.scoured||changed||
      Math.abs(p.lastWet-wet)>(p.shoreWet==null?.001:.02)||p.body&&!p.body.isSleeping()){
    if(island)island.cached=false;
    else moving.push(p);
   }
  }
  for(const island of candidates){
   const p=island.support;
   const bed=p&&groundHeight?groundHeight(p.position.x,p.position.z,p):null;
   const lost=groundHeight&&island.feet?.some(q=>q.resting&&
    Math.abs(q.bedDatum-groundHeight(q.position.x,q.position.z,q))>q.radius*.08);
   if(lost||!island.cached||island.present!==island.population||!p||!groundHeight||
      p.position.y-bed>p.radius*1.08||bed>island.supportHeight+.008){
    island.restore?.();
    if(lost)for(const q of island.packets){q.quiet=0;q.resting=false;q.body.wakeUp();}
    if(island.cached&&p&&bed>island.supportHeight+.008){p.quiet=0;p.body.wakeUp();}
    island.cached=false;
    for(const grain of island.packets)moving.push(grain);
   }
  }
  // Restore contacts in advance of approaching grains. An island's box
  // includes empty space (e.g. under an arch). Don't keep it awake when a
  // moving particle misses every individual contact envelope.
  for(const p of moving)p.position.copy(p.body.translation());
  const resting=[];
  for(const island of candidates)if(island.cached){
   const b=island.bounds;
   for(const p of moving){
    const d=1.6*(island.radius+p.radius),{x,y,z}=p.position;
    if(x>=b.x0-d&&x<=b.x1+d&&y>=b.y0-d&&y<=b.y1+d&&z>=b.z0-d&&z<=b.z1+d){
     if(island.packets.some(q=>q.position.distanceToSquared(p.position)<=(1.6*(q.radius+p.radius))**2)){
      island.restore?.();island.cached=false;island.neighbourWake=true;break;
     }
    }
   }
   if(island.cached)resting.push(island);
  }
  return resting;
 }
 step(groups,dt,groundHeight,constitutive){
  groups=Array.from(groups);
  const resting=this.restingIslands(groups,groundHeight);
  const grains=[];
  let largest=0;
  for(const g of groups){
   if(!g.capillary)continue;
   const groupWet=g.surfaceMoisture??g.wet;
   g.memory=Math.max(g.memory??0,groupWet);
   const bulk=!constitutive&&capillaryStrength(groupWet,g.memory);
   if(g.soundMaterial?.moisture!==groupWet)g.soundMaterial={...g.material,moisture:groupWet};
   for(const p of g.packets){
    if(p.island?.cached)continue;
    const wet=p.shoreWet??groupWet;
    const strength=constitutive?constitutive(p,g):p.scoured?{adhesion:0,yield:0}:p.shoreWet==null?bulk:capillaryStrength(wet,g.memory);
    if(p.lastWet!==wet||constitutive&&p.adhesion!==strength.adhesion){
     const c=p.body.collider(0);
     // With pore forces the grain contact coefficient is intrinsic.
     // Drying changes the bridge impulses, not the collider material.
     const friction=g.material.friction+(constitutive?0:1.25*strength.adhesion);
     if(!constitutive||p.contactFriction!==friction){
      c.setFriction(friction);
      p.contactFriction=friction;
     }
     c.soundMaterial=g.soundMaterial;p.lastWet=wet;
    }
    p.root=p;p.contacts=0;p.group=g;
    p.adhesion=strength.adhesion;p.yield=strength.yield;
    p.held=!!(p.sphereHeld||g.grip);
    // restingIslands already read every active body's position except
    // sleepers that a neighbour just woke. Keep the packet list in its
    // original order for contact construction.
    if(p.island?.neighbourWake)p.position.copy(p.body.translation());
    p.motion=p.body.linvel();
    p.speed2=p.motion.x**2+p.motion.y**2+p.motion.z**2;
    p.mass??=p.body.mass();p.serial??=++this.serial;
    largest=Math.max(largest,p.radius);grains.push(p);
   }
  }
  if(!grains.length&&resting.length===this.islands.length)return;
  if(!grains.length&&!resting.length){this.links.clear();this.islands=[];return;}
  const buckets=new Map(),cell=largest*2.6,root=p=>{
   while(p.root!==p){p.root=p.root.root;p=p.root;}return p;
  };
  // Preserve existing bridges until rupture. Newly touching grains can weld
  // across scoop boundaries, including when one handful lands on another.
  const active=new Set(grains);
  for(const [key,link] of this.links){
   if(link.a.island?.cached&&link.b.island?.cached)continue;
   const {a,b}=link,dist=a.position.distanceTo(b.position),span=a.radius+b.radius;
   const adhesion=Math.min(a.adhesion,b.adhesion);
   if(!active.has(a)||!active.has(b)||adhesion<.001){this.links.delete(key);continue;}
   const reach=constitutive?span*Math.min(a.pores.reach,b.pores.reach):span*(.06+.53*adhesion);
   if((!constitutive&&a.held!==b.held)||dist>link.rest+reach){
    this.links.delete(key);continue;
   }
   a.contacts++;b.contacts++;root(b).root=root(a);
   if(constitutive||dist<1e-7)continue;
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
    for(let k=z-1;k<=z+1&&a.contacts<MAX_CONTACTS;k++){
     const bucket=buckets.get(bucketKey(i,j,k));
     if(!bucket)continue;
     for(const b of bucket){
      if(a.contacts>=MAX_CONTACTS||b.contacts>=MAX_CONTACTS||a.group.material.id!==b.group.material.id||a.held!==b.held)continue;
      const adhesion=Math.min(a.adhesion,b.adhesion),span=a.radius+b.radius;
      const capture=constitutive?Math.min(a.pores.reach,b.pores.reach):.28*adhesion;
      if(adhesion<.001||a.position.distanceToSquared(b.position)>span**2*(1+capture)**2)continue;
      const hi=Math.max(a.serial,b.serial),lo=Math.min(a.serial,b.serial);
      const key=hi<67108864?hi*67108864+lo:hi+','+lo;
      if(this.links.has(key))continue;
      this.links.set(key,{a,b,rest:constitutive?Math.max(span,a.position.distanceTo(b.position)):span,offset:constitutive?null:b.position.clone().sub(a.position)});
      a.contacts++;b.contacts++;root(b).root=root(a);
     }
    }
   const key=bucketKey(x,y,z);
   const bucket=buckets.get(key);
   if(bucket)bucket.push(a);
   else buckets.set(key,[a]);
  }
  const islands=new Map();
  for(const p of grains){
   const parent=root(p);let island=islands.get(parent);
   if(!island){island={id:p.serial,packets:[],material:p.group.material,kind:1,radius:0};islands.set(parent,island);}
   island.id=Math.min(island.id,p.serial);island.radius=Math.max(island.radius,p.radius);island.wet=Math.max(island.wet??0,p.shoreWet??p.group.surfaceMoisture??p.group.wet);island.packets.push(p);p.island=island;
  }
  this.islands=[...islands.values()];
  // Let supported piles sleep together once residual contact corrections
  // dominate their motion. Recheck support even while asleep after digging.
  for(const island of this.islands){
   const {packets}=island;
   island.population=packets.length;
   let quiet=Infinity,supported=false,asleep=true;
   for(const p of packets){
    if(!supported&&groundHeight&&p.position.y-groundHeight(p.position.x,p.position.z,p)<=p.radius*1.08){supported=true;island.support=p;island.supportHeight=groundHeight(p.position.x,p.position.z,p);}
    if(!p.body.isSleeping())asleep=false;
    quiet=Math.min(quiet,p.held||p.speed2>(.035+.12*p.adhesion)**2?0:(p.quiet??0)+dt);
   }
   if(!supported)quiet=0;
   if(quiet>.32){
    const b=island.bounds={x0:Infinity,y0:Infinity,z0:Infinity,x1:-Infinity,y1:-Infinity,z1:-Infinity};
    for(const {position:{x,y,z}} of packets){
     b.x0=Math.min(b.x0,x);b.y0=Math.min(b.y0,y);b.z0=Math.min(b.z0,z);
     b.x1=Math.max(b.x1,x);b.y1=Math.max(b.y1,y);b.z1=Math.max(b.z1,z);
    }
   }
   for(const p of packets){
    p.quiet=quiet;
    if(!supported&&p.resting)p.body.wakeUp();
    p.resting=quiet>.32;
    if(p.resting&&!asleep)p.body.sleep();
   }
  }
  this.islands.push(...resting);
 }
}

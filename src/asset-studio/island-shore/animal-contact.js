import {indexAt,solid,width} from '../sediment-volume.js';
import {patchAt} from '../sediment-work.js';
import {galleryProbe} from '../gallery-section.js';
import {dorsalRig} from '../lined-seahorse.js';
import {Vector3} from 'three';
import {holdSwimmer,wavePose} from '../raft-motion.js';
import {available,occupied,forEachAnimal} from '../wildlife-presence.js';
import {dimensions,animalMass,contactReach} from '../wildlife-anatomy.js';
import {shellBedOffset,stanceProjection} from '../fauna-contact.js';
import {poseLag} from '../wildlife-follow.js';
import {sampleBird} from '../shorebird-motion.js';
import {sampleStride} from '../ground-stride.js';
import {sampleSpine} from '../serpentine.js';
import {envelope,nearestPoint,rayDistance} from '../wildlife-envelope.js';
import {ShelterGeometry,shelterChanges} from '../shelter-geometry.js';
import {clear,clearBed} from '../shelter-clearance.js';
import {bindBarriers} from '../wildlife-barriers.js';
export {available,groups} from '../wildlife-presence.js';
export {bodyLength,animalMass} from '../wildlife-anatomy.js';

// The decision worker can be a tick behind the moving cover. Share its
// static tile format, never its last choice of shelter or a drawn tile.
const spaces=new WeakMap();
function space(sim,physics,land,p,distance){
 if(!land?.height)return;
 if(physics?.bodies||physics?.barriers!==undefined)bindBarriers(land,physics);
 let geo=spaces.get(sim);
 if(!geo){geo=new ShelterGeometry();spaces.set(sim,geo);}
 const near=(x,z)=>Math.abs(x-p.x)<distance+3&&Math.abs(z-p.z)<distance+3;
 const props=physics?.shore?.props;
 const edits=physics?.shelterEdits??(props?shelterChanges(props,land,physics.sandTerrain,near):sim._shelters?.changed);
 geo.bind(land,sim.swaleLevel,edits,sim.sectorRecords);
 geo.ecology=sim.ecology;
 // An in-process decision world already has the same immutable supports.
 const existing=sim._shelters;
 if(existing?.base===geo.base&&existing.revision===geo.revision)geo.tiles=existing.tiles;
 return geo;
}

// A canal constrains contact only while the body is inside its current
// volume. A remembered door can move, be removed or have a new occupant.
function containingMouth(parts,a){
 for(const o of parts){
  if(!o.interior)continue;
  const x=a.x-o.x,y=a.y-o.y,z=a.z-o.z,t=x*o.dx+y*o.dy+z*o.dz;
  if(t>0&&t<o.depth&&x*x+y*y+z*z-t*t<o.radius*o.radius)return o;
 }
}

function waterPath(sim,a,key,inspect,eye){
 const rec=sim.sectorRecords?.get(key);
 if(!rec?.galleries?.length&&!rec?.sediment?.length&&!rec?.earth?.length)return;
 const p=patchAt(rec,a.x,a.z);
 if(!p)return;
 const inspectCut=p.dig&&a.pumping!=null&&a===inspect&&eye&&galleryProbe(p,eye);
 const free=(x,y,z,h)=>{
  const i=indexAt(p,x,z);
  if(i>=0)return inspectCut?inspectCut(x,y,z,h):!solid(p,i,y-h);
  const next=patchAt(rec,x,z);
  return next?!solid(next,indexAt(next,x,z),y-h):y>=h;
 };
 free.spacing=.5*width(p);
 return free;
}

// A broad ground hit comes from the regional height field. Check
// the remaining ray through the resolved section before letting that
// coarser hit replace a closer view of a resident.
export function openToResident(fauna,ray,ground,hit){
 const {animal:a,point}=hit,{sim,groundContact:bed}=fauna;
 const passage=waterPath(sim,a,a.sectorKey,fauna.view.followAnimal?.subject,ray.origin);
 if(!passage)return false;
 const shift=bed?.land?shellBedOffset(a,sim.land,bed):0;
 const physical=v=>({x:v.x,y:v.y-shift,z:v.z});
 return clearBed(sim.land,physical(ground),physical(point),0,passage);
}

function query(sim,p,radius,physics,ray,limit,onContact,sample,sea,displayBed,inspect){
 let geo;
 const land=sim.land;
 forEachAnimal(sim,(a,key)=>{
  if(sim.habitatTravel&&sample&&sample!==a)return;
  const x=a.x-p.x,z=a.z-p.z;
  if(a.motor&&!ray&&x*x+z*z>(radius+2*a.width+2*a.len)**2)return;
  const current=a.motor?wavePose(a,sea):a;
  const displayed=displayBed?.land&&(ray||sample===a);
  const shift=displayed?shellBedOffset(a,land,displayBed):0;
  const y=current.y+shift-p.y;
  const t=ray?Math.max(0,Math.min(limit,x*ray.direction.x+y*ray.direction.y+z*ray.direction.z)):0;
  const dx=ray?x-ray.direction.x*t:x,dy=ray?y-ray.direction.y*t:y,dz=ray?z-ray.direction.z*t:z;
  // Reject distant slots before resolving local stock or touching scenery.
  const extent=contactReach(a);
  if(!(dx*dx+dy*dy+dz*dz<=(radius+extent)**2)||
     !(a.loose?!a.carried&&(a.emptyShell||occupied(a,sim.ecology)):available(a,sim.ecology)))return;
  const size=dimensions(a);
  if(!(size.l>0&&size.w>0&&size.h>0))return;
  // A central body can fit in a much smaller bound than the broad
  // locomotor span. Skip tile generation on empty reaches near that span.
  if(!a.kind&&!a.vault&&!a.shellBody&&!a.wingSpan&&a.baseId==null&&!a.walk&&!a.arrow&&!dorsalRig(a)&&!a.spine&&!a.stride&&!a.bell&&!a.mantle&&!a.motor&&!a.crabRig&&!a.bipedRig&&a!==sample&&
     dx*dx+dy*dy+dz*dz>(radius+.5*Math.max(size.l,size.w,size.h))**2)return;
  geo??=space(sim,physics,land,p,ray?limit:radius);
  // Sweep the entire approach, including intervening supports in a
  // neighbouring tile. A hand starts at its centre, a pointer at the eye.
  let parts=geo?.loose??[];
  if(geo&&sim.habitatTravel&&land.environment){
   const span=.5*Math.max(Math.abs(x),Math.abs(z));
   parts=geo.nearby(p.x+x*.5,p.z+z*.5,span+extent);
   // A valve shields its tenant, but cannot obstruct a grip on itself.
   if(a.baseId!=null)parts=parts.filter(part=>part.key!==a.id);
  }
  const mouth=containingMouth(parts,a);
  let hit,dist=ray?limit:radius+1e-9;
  const pose=a.spine?sampleSpine(a,sim.poseLag):a.stride?.feet?sampleStride(a,a.stride.biped?poseLag(a,sim.poseLag):sim.poseLag):a.bipedRig?.motion?sampleBird(a,poseLag(a,sim.poseLag)):current;
  const passage=waterPath(sim,a,key,inspect,ray?.origin);
  const frame=displayed&&a.browse?stanceProjection(pose,land,displayBed,shift):null;
  for(const e of envelope(pose,size,land,mouth)){
   if(shift)e.center.y+=shift;
   if(frame){
    frame.rotate(e.center);
    e.x.applyQuaternion(frame.rotation);
    e.y.applyQuaternion(frame.rotation);
    e.z.applyQuaternion(frame.rotation);
   }
   let q,d;
   if(ray){
    d=rayDistance(e,ray);
    if(!(d>=.001&&d<dist))continue;
    q=ray.at(d,new Vector3());
   }else{
    q=nearestPoint(e,p);
    d=q.distanceTo(p);
    if(!(d<dist))continue;
   }
   if(geo){
    const physical=v=>{
     if(frame)v=frame.undo(new Vector3().copy(v));
     return shift?{x:v.x,y:v.y-shift,z:v.z}:v;
    };
    if(!clear(geo,physical(p),physical(q),0,parts,mouth,passage))continue;
   }
   hit=q;dist=d;
   if(!ray)break;
  }
  // Pre-habitat callers can supply an observed surface point for an
  // unposed body. Live hands and fully posed bodies never use this hint.
  if(!hit&&sample===a&&a.yaw==null&&!sim.habitatTravel&&
     (!geo||clear(geo,p,a,0,parts,mouth)))hit=p;
  if(!hit)return;
  if(ray)limit=dist;
  onContact(a,key,size,hit,dist,current.y);
 });
}

export function pickAnimal(sim,ray,nearest,limit,physics,sea,displayBed,inspect){
 query(sim,ray.origin,0,physics,ray,Math.min(limit,nearest?.distance??Infinity),(animal,key,size,point,distance)=>{
  nearest={animal,point,distance};
 },null,sea,displayBed,inspect);
 return nearest;
}

export function collectHand(sim,point,radius,hand,sample,physics,sea,displayBed){
 query(sim,point,radius,physics,null,0,(a,sector,size,hit,dist,y)=>{
  if(a.motor)a.y=y;
  const offset=new Vector3(a.x-point.x,a.y-point.y,a.z-point.z);
  const body=a.spine?.body;
  if(body){
   // The hand constrains just the link it met, including a hit near the tail.
   // Identify it on the displayed curve, then use its current solver position.
   const s=sampleSpine(a,sim.poseLag).spine;
   let i=0,best=Infinity;
   for(let j=0;j<body.nodes.length;j++){
    const d=(s.joints[2*j]-hit.x)**2+(s.joints[2*j+1]-hit.z)**2+(s.elevations[j]-hit.y)**2;
    if(d<best){best=d;i=j;}
   }
   const {x,y,z}=body.nodes[i];
   body.pin={i,x,y,z};
   offset.set(x-point.x,y-point.y,z-point.z);
  }
  a.carried=true;
  // Planted tips are world-space contacts. A quick lift can finish
  // before the first resisted wingbeat has had a chance to free them.
  if(a.buzz?.feet)a.buzz.feet=[];
  if(a.pumping)a.pumping=0;
  delete a.recoil; // The hand now integrates the entire incoming velocity.
  if(a.motor)holdSwimmer(a,0);
  if(a.baseId!=null||a.hinge)a.alarm=1;
  hand.push({animal:a,offset,size,mass:animalMass(a,size),sector});
 },sample,sea,displayBed);
}

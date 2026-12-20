// Page an entire resting articulation together. World-space queries must
// also find fragments carried away from the original plant's tile.
import {Matrix4,Quaternion,Vector3} from 'three';
import {REED_TILE} from '../wetland.js';

const V=()=>new Vector3();
function tiles(point,radius,visit){
 for(let j=Math.floor((point.z-radius)/REED_TILE);j<=Math.floor((point.z+radius)/REED_TILE);j++)
  for(let i=Math.floor((point.x-radius)/REED_TILE);i<=Math.floor((point.x+radius)/REED_TILE);i++)visit(i+','+j);
}

function interacting(sim,r){
 const held=i=>i.record===r||i.body===r.body;
 return sim.drag?.key===r.key||sim.pulses.some(p=>p.key===r.key)||
  sim.sphereGrip?.items.some(held)||sim.beachHands?.parked?.sphereGrip?.items.some(held)||
  sim.paintedHinges.parts.get(r.key)?.some(h=>h.cursorForce);
}

function activeMaterial(site,ambient){
 // Below a tenth of the rise to ignition the fourth-power hot
 // strength correction is under 0.01%. Preserve that heat in the field.
 const base=Math.max(site.material.initialTemperature,ambient);
 const onset=Math.min(site.material.ignitionTemperature??Infinity,site.material.meltingPoint??Infinity);
 return site.burning>0||site.electrode!=null||Math.abs(site.volts)>.0001||
  site.t>base+.1*Math.max(0,onset-base)||site.core&&activeMaterial(site.core,ambient);
}

// Persistent wind and spring torques can wake a Rapier body on every
// substep. Also accept a supported assembly that stays within one 3 mm
// cut increment for a full second. Check rotation at the outer radius.
function still(state,sim){
 let asleep=true;
 const ambient=sim.materialWorld.air.temperature;
 for(const r of state.records){
  if(r.wetFraction>.001||r.field.sites.some(s=>activeMaterial(s,ambient))||
    sim.materialWorld?.heaters?.some(h=>h.instance===r.instance.id&&h.part===r.part.id)){state.rest=null;return false;}
  if(r.body.isSleeping()||r.body.isFixed())continue;
  asleep=false;
  const speed=V().copy(r.body.linvel()).length()+V().copy(r.body.angvel()).length()*(r.probeRadius+r.probeCenter.length());
  if(speed>.025){state.rest=null;return false;}
 }
 if(asleep)return true;
 const moved=r=>{
  const prior=state.rest?.poses.get(r.body.handle);
  return !prior||prior.p.distanceTo(r.body.translation())+
   prior.q.angleTo(new Quaternion().copy(r.body.rotation()).normalize())*(r.probeCenter.length()+r.probeRadius)>.003;
 };
 if(state.records.some(moved)){
  state.rest={time:sim.time,poses:new Map(state.records.map(r=>[r.body.handle,
   {p:V().copy(r.body.translation()),q:new Quaternion().copy(r.body.rotation()).normalize()}]))};
  return false;
 }
 return sim.time-state.rest.time>=1;
}

export function canPark(sim,state){
 if(state.records.some(r=>interacting(sim,r)))return false;
 if(!state.cut)return !state.fieldActive;
 // External joints must remain in the live solver.
 const owns=r=>r?.instance?.id===state.site.id;
 if(sim.internalLinks.some(l=>owns(l.parent)||owns(l.child))||
    sim.joints.some(l=>owns(l.parent)&&!owns(l.child)||owns(l.child)&&l.parent&&!owns(l.parent)))return false;
 return still(state,sim);
}

// Keep the *actual* skin/core reservoirs, including char, water, lost mass
// and severed marks. A cold body can have an irreversible thermal history.
// The field moves into the journal without keeping a live physics record.
function storeRecord(sim,r,site){
 const {asset,instance,part,key,field,scale,body,jointBroken,scorch,burnedFraction,notches,offcut,kerf,regions}=r;
 const p=V().copy(body.translation()),q=new Quaternion().copy(body.rotation());
 const hinges=sim.paintedHinges.parts.get(key)??[];
 const saved={asset,instance,part,key,field,scale,jointBroken,scorch,burnedFraction,notches,kerf,regions,offcut,
  sawn:!!r.sawn,site,p,q,velocity:V().copy(body.linvel()),spin:V().copy(body.angvel()),
  matrix:new Matrix4().compose(p,q,scale.clone().multiplyScalar(field.scale)),
  center:r.probeCenter.clone().applyQuaternion(q).add(p),radius:r.probeRadius,
  contactGroup:sim.reedContacts.owners.get(body.handle),
  masses:r.colliders.map(c=>c.mass()),groups:r.colliders.map(c=>c.collisionGroups()),
  hinges:hinges.map(h=>({mark:h.mark,angle:h.angle,velocity:h.velocity,severed:h.severed,kerf:h.kerf,
   kerfAt:h.kerfAt,owner:h.owner.key}))};
 for(const s of field.sites)delete s.record;
 return saved;
}

export function storeFragments(stand,state){
 const {sim}=stand,{site}=state;
 const records=new Map(),saved=new Map(),batches=[];
 for(const r of state.records){
  const snapshot=storeRecord(sim,r,site);
  records.set(r.key,snapshot);
  if(!r.sawn||r.sawn.root===r)saved.set(r.part.id,snapshot);
 }
 for(const r of state.records)if(r.sawn?.root===r){
  const {serial,bodies}=r.sawn;
  batches.push({sawn:true,root:records.get(r.key),serial,bodies:new Set([...bodies].map(b=>records.get(b.key)))});
  sim.sawnParts.delete(r.sawn);
 }
 const links=state.links.filter(l=>sim.joints.includes(l)).map(l=>({
  parent:l.parent?.key,child:l.child.key,anchorParent:l.anchorParent,anchorChild:l.anchorChild,
  rest:l.rest,support:l.support,kerf:l.kerf,kerfAt:l.kerfAt
 }));
 const journal={site,saved,batches,records,links};
 stand.parked.set(site.id,journal);
 for(const r of records.values())tiles(r.center,r.radius,k=>{
  if(!stand.fragmentTiles.has(k))stand.fragmentTiles.set(k,new Set());
  stand.fragmentTiles.get(k).add(r);
 });
}

// Query the index without making camera movement a physics input.
export function nearbyFragments(stand,point,radius){
 const sites=new Set();
 if(!stand?.fragmentTiles?.size)return sites;
 tiles(point,radius,k=>{
  for(const r of stand.fragmentTiles.get(k)??[]){
   const v=r.center;
   const d=(v.x-point.x)**2+(v.z-point.z)**2+(point.y==null?0:(v.y-point.y)**2);
   if(d<=(r.radius+radius)**2)sites.add(r.site);
  }
 });
 return sites;
}

export function bindHull(r,shapes=r.regions){
 const o=r.obstacle;
 if(!o)return;
 o.matrix=()=>r.matrix;o.fragments=shapes;o.local.makeEmpty();
 for(const shape of shapes){
  const p=V().fromArray(shape.center),h=V().fromArray(shape.half);
  o.local.expandByPoint(p.clone().sub(h));o.local.expandByPoint(p.add(h));
 }
}

export function restoreFragments(stand,state,journal){
 const {sim}=stand;
 function restore(r,s){
  const {field,scorch,jointBroken,offcut,burnedFraction,kerf,notches,p,q,velocity,spin}=s;
  Object.assign(r,{field,scorch,jointBroken,offcut,burnedFraction,kerf,notches});
  for(const site of field.sites)site.record=r;
  r.body.setTranslation(p,true);r.body.setRotation(q,true);
  r.matrix.copy(s.matrix);
  sim.reedContacts.owners.set(r.body.handle,s.contactGroup);
  // Reapply thermal dilation from the immutable rest geometry.
  field.scale=1;
  sim.materialWorld.mechanics(r);
  r.colliders.forEach((c,i)=>{c.setMass(s.masses[i]);c.setCollisionGroups(s.groups[i]);});
  r.body.recomputeMassPropertiesFromColliders();
  r.mass=r.body.mass();
  r.body.setLinvel(velocity,true);r.body.setAngvel(spin,true);
  sim.materialWorld.positionBody(r);
  tiles(s.center,s.radius,k=>{
   const list=stand.fragmentTiles.get(k);
   list.delete(s);if(!list.size)stand.fragmentTiles.delete(k);
  });
 }
 for(const r of state.records)restore(r,journal.records.get(r.key));
 for(const batch of journal.batches){
  const root=stand.records.get(batch.root.key);
  const sawn={sawn:true,root,serial:batch.serial,makeBody:root.cutFactory,bodies:new Set()};
  for(const s of batch.bodies){
   const r=s===batch.root?root:root.cutFactory(s.regions,s.key,false,root.part.stamps,1,s.p,s.q);
   if(r!==root){
    restore(r,s);
    state.records.push(r);stand.records.set(r.key,r);
   }
   Object.assign(r,{sawn,regions:s.regions,regionMass:r.mass,forceSamples:[],weakSections:r.notches?.filter(k=>k.depth)});
   sawn.bodies.add(r);
   bindHull(r);
  }
  (sim.sawnParts??=new Set()).add(sawn);
 }
 for(const s of journal.saved.values()){
  const hinges=sim.paintedHinges.parts.get(s.key)??[];
  for(const [i,h] of hinges.entries()){
   const {angle,velocity,severed,kerf,kerfAt,owner}=s.hinges[i];
   Object.assign(h,{angle,velocity,severed,hidden:severed,kerf,kerfAt,owner:stand.records.get(owner)});
  }
 }
 // Instanced stems use spherical joints with a flexure torque. Restore
 // their original local anchors and spring rest frames, never a bent pose.
 for(const saved of journal.links){
  const parent=stand.records.get(saved.parent),child=stand.records.get(saved.child);
  const link={...saved,parent,child,j:child.part.joint,restInv:saved.rest.clone().invert(),
   data:sim.R.JointData.spherical(saved.anchorParent,saved.anchorChild)};
  sim.rebindJoint(link);
  sim.joints.push(link);state.links.push(link);
 }
 sim._flexDegLen=-1;
 state.cut=true;
}

// Clip the picking ray in material coordinates. A probe must neither wake
// the world nor hit a reconstructed capsule spanning an empty saw cut.
export function restingHit(r,ray,limit){
 if(ray.distanceSqToPoint(r.center)>r.radius*r.radius)return;
 const inv=r.q.clone().invert();
 const origin=ray.origin.clone().sub(r.p).applyQuaternion(inv).divide(r.scale).divideScalar(r.field.scale);
 const dir=ray.direction.clone().applyQuaternion(inv).divide(r.scale).divideScalar(r.field.scale);
 let hit;
 for(const shape of r.regions){
  let near=0,far=limit,face;
  for(const f of shape.faces){
   const d=f.normal.dot(f.points[0])-f.normal.dot(origin),s=f.normal.dot(dir);
   if(Math.abs(s)<1e-12){if(d<0){far=-1;break;}}
   else if(s>0)far=Math.min(far,d/s);
   else if(d/s>near){near=d/s;face=f;}
   if(far<near)break;
  }
  if(far<near||near>=limit)continue;
  limit=near;
  hit={distance:near,point:ray.at(near,V()),reedSite:r.site,bodyKey:r.key,instanceId:r.instance.id,
   normal:face?face.normal.clone().divide(r.scale).applyQuaternion(r.q).normalize():ray.direction.clone().negate(),
   partId:r.part.id,assetId:r.asset.id,materialId:shape.materialId};
 }
 return hit;
}

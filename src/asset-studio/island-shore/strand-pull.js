import {sliceSkin} from './timber-weather.js';
import {divideRings} from './timber-sections.js';
import {Vector3} from 'three';
import {noteColony} from './reef-feeding.js';
import {weakestSection} from './timber-load.js';
import {fixedReaction,gripReaction,finishReaction,releaseReaction,integratePoint,reaction} from './grip-reaction.js';
import {assess,composite,ellipse,soundFraction} from './residual-section.js';
import {attachPoint,detachPoint,orientation} from './held-pose.js';
import {pinchCord} from './stock-contact.js';
import {admitStock,splitStock,nearestFuel} from './stock-heat.js';
import {contactArea,shearCapacity,fibreShear} from '../surface-film.js';
import {filmShare} from './contact-film.js';
import {tether,drapeWrack} from './wrack-drape.js';
import {bindBedload} from '../shore-bedload.js';

const length=(e,k)=>Math.hypot(e[k+'x'],e[k+'y'],e[k+'z']);
const mid=e=>new Vector3(e.cx,e.cy,e.cz);
const axis=e=>new Vector3(e.ax,e.ay,e.az);
const volume=e=>length(e,'a')*length(e,'b')*length(e,'n');
const isWrack=g=>g.wrackSector&&g.grain;
// A single free blade carries its own material points. A shared
// wrack sector does not connect it to the strands of a windrow.
const windrow=g=>isWrack(g)&&!g.detachedAlgae;

// Worker-safe subset. Never retain the full render tile or its pose methods.
export function grainSample({id,x,z,grain,baseH,mass,wrackSector,wrackRank,stoneId,origin,originRank}){
 return {id,x,z,grain,baseH,mass,wrackSector,wrackRank,stoneId,origin,originRank};
}

// Couple the nearest overlapping clumps in each unhandled windrow. Store
// references to the same two rest poses so sampling order cannot move them.
export function pairWrack(groups){
 const mats=groups.filter(g=>windrow(g)&&g.indices.length&&!g.manual);
 for(let i=0;i<mats.length;i++){
  const a=mats[i];if(a.tangle)continue;
  let mate,best=1;
  for(let j=i+1;j<mats.length;j++){
   const b=mats[j];if(b.tangle||a.wrackSector!==b.wrackSector)continue;
   const d=(a.x-b.x)**2+(a.z-b.z)**2+(a.baseH-b.baseH)**2;
   const ratio=d/(.89*(a.r+b.r)+.025)**2;
   if(ratio<best){best=ratio;mate=b;}
  }
  if(mate){mate.tangle=a;a.tangle=mate;}
 }
}

// An estimate of passive sand pressure on the covered part of each segment.
// Exclude the hand volume: that material is being excavated with the grip.
export function woodAnchor(st,sim,point,radius){
 let retention=0,nearest=Infinity,rim,spread=0;
 const anchor=new Vector3();
 // Excavation belongs to the union of the held volumes. Reversing
 // which hand arrives first must leave the same bearing footprint.
 const holes=st.handles?.size?[...st.handles].map(h=>({p:h.grip.carrier?.position??point,r:h.radius})):[{p:point,r:radius}];
 function clearance(p){
  let d=Infinity;
  for(const hole of holes)d=Math.min(d,p.distanceTo(hole.p)-hole.r);
  return d;
 }
 function sample(p,force,lever){
  if(!(force>0))return;
  retention+=force;anchor.addScaledVector(p,force);
  spread+=force*p.distanceToSquared(point);
  if(lever<nearest){nearest=lever;rim=p;}
 }
 const {matter}=sim;
 for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i],r=length(e,'b'),l=length(e,'a');
  const count=Math.max(3,Math.ceil(2*l/.08));
  for(let j=0;j<count;j++){
   const p=mid(e).addScaledVector(axis(e),2*(j+.5)/count-1);
   const lever=clearance(p);
   if(lever<.025)continue;
   const cover=Math.max(0,matter.groundHeight(sim,p.x,p.z)-p.y-.2*r);
   const force=58000*cover*2*r*(2*l/count);
   sample(p,force,lever);
  }
 }
 // Include individual resting parcels, even a narrow ridge that hasn't
 // been merged into the terrain or included in a cached island yet.
 for(const group of matter.parts?.values()??[]){
  if(group.kind!==1||group.grip)continue;
  for(const p of group.packets){
   if((!p.resting&&p.strandSeat==null)||p.sphereHeld||p.held)continue;
   // A load supported exclusively by the wood moves with it. Only
   // surrounding fill can brace a section against a bending load.
   if(p.strandId===st.key&&(!p.island?.support||p.island.support.strandId===st.key))continue;
   const q=p.position,lever=clearance(q);
   if(lever<p.radius)continue;
   for(const i of st.g.indices){
    const e=st.tile.ellipsoids[i],a=axis(e),b=mid(e),r=length(e,'b');
    const u=Math.max(-1,Math.min(1,q.clone().sub(b).dot(a)/(a.lengthSq()||1)));
    b.addScaledVector(a,u);
    if(Math.hypot(q.x-b.x,q.z-b.z)>r+p.radius||q.y<b.y||q.y-b.y>r+.48)continue;
    const force=p.volume*group.material.density*9.81*1.6;
    sample(b,force,lever);
    break;
   }
  }
 }
 if(retention<3)return;
 anchor.divideScalar(retention);
 const radiusOfGyration=Math.sqrt(Math.max(0,spread/retention-anchor.distanceToSquared(point)));
 return {anchor,retention,rim,buried:true,lever:Math.max(.04,radiusOfGyration),age:0};
}

function clip(e,lo,hi){
 const t=(lo+hi)/2,s=(hi-lo)/2;
 const c={...e,cx:e.cx+t*e.ax,cy:e.cy+t*e.ay,cz:e.cz+t*e.az,ax:e.ax*s,ay:e.ay*s,az:e.az*s};
 c.boundR=length(c,'a')+length(c,'b')+length(c,'n');
 if(e.patina)c.patina=sliceSkin(e,lo,hi);
 if(c.dryKg)c.dryKg*=s;
 if(c.deposit)c.deposit=[s*c.deposit[0],...c.deposit.slice(1)];
 return c;
}

// Keep every original lobe on exactly one side, cutting long continuous
// strokes where they cross the section. Store the cut in world coordinates
// so a returned tile can replay the split without retaining a renderer.
function partition(st,point,anchor,plane){
 const {tile,g}=st,dir=point.clone().sub(anchor).normalize();
 const origin=plane?.origin??point.clone().lerp(anchor,st.wood?.61:.44);
 if(plane)dir.copy(plane.dir);
 const sides=[[],[]],wash=st.swashHeld;
 for(const index of g.indices){
  const e={...tile.ellipsoids[index]};
  delete e.anchor;delete e.movingPart;
  e.cx+=wash?.dx??0;e.cy+=wash?.dy??0;e.cz+=wash?.dz??0;
  const d=mid(e).sub(origin).dot(dir),a=axis(e).dot(dir);
  const b=new Vector3(e.bx,e.by,e.bz),n=new Vector3(e.nx,e.ny,e.nz);
  const r=Math.hypot(b.dot(dir),n.dot(dir));
  if(plane?.rip&&r>.003&&Math.abs(d)<.85*r&&Math.abs(a)<.55*r){
   // Cleave parallel to this stroke's grain, preserving both lengths.
   const u=b.clone().multiplyScalar(b.dot(dir)).addScaledVector(n,n.dot(dir)).divideScalar(r);
   const half=b.clone().multiplyScalar(-n.dot(dir)/r).addScaledVector(n,b.dot(dir)/r);
   for(const sign of [-1,1]){
    const width=.5*(1+sign*d/r),c=mid(e).addScaledVector(u,sign*(1-width));
    const patina=e.patina&&sliceSkin(e,-1,1,width,Math.atan2(n.dot(dir),b.dot(dir))*2/Math.PI);
    sides[sign>0?1:0].push({...e,patina,dryKg:e.dryKg&&e.dryKg*width,cx:c.x,cy:c.y,cz:c.z,bx:u.x*width,by:u.y*width,bz:u.z*width,nx:half.x,ny:half.y,nz:half.z});
   }
  }else if(Math.abs(a)>(plane ? .007 : .028)&&Math.abs(d)<(plane ? .93 : .77)*Math.abs(a)){
   sides[a>0?0:1].push(clip(e,-1,-d/a));
   sides[a>0?1:0].push(clip(e,-d/a,1));
  }else sides[d>0?1:0].push(e);
 }
 const weights=sides.map(rows=>rows.reduce((n,e)=>n+volume(e),0)),total=weights[0]+weights[1];
 if(!total||Math.min(...weights)<.018*total)return;
 return {id:g.id,sides,share:weights[1]/total,remaining:g.fuel,coal:g.charFuel};
}

export function applyCut(tile,cut){
 const g=tile.groups[cut.id],oldItem=tile.items[g.itemIndices[0]],slots=g.indices.slice();
 if(g.tangle){delete g.tangle.tangle;delete g.tangle;}
 const child={...g,id:tile.groups.length,itemIndices:[tile.items.length]};
 if(g.film){
  child.film=filmShare(g.film,cut.share);
  g.film=filmShare(g.film,1-cut.share);
 }
 tile.groups.push(child);tile.items.push({...oldItem,anchor:child});
 const mass=cut.remaining==null?g.mass:(g.dryMass??g.mass)*cut.remaining;
 for(const [k,part] of [g,child].entries()){
  part.indices=[];delete part.manual;delete part.load;delete part.sampleStamp;
  part.mass=mass*(k?cut.share:1-cut.share);
  if(g.rings){
   part.dryMass=cut.sides[k].reduce((s,e)=>s+e.dryKg,0);
   part.mass=cut.sides[k].reduce((s,e)=>s+e.dryKg*(e.left??1),0);
   part.fuel=part.mass/part.dryMass;
  }else if(cut.remaining!=null){
   part.fuel=cut.remaining;part.charFuel=cut.coal;part.dryMass=part.mass/cut.remaining;
  }
  if(k&&part.timber)Object.defineProperty(part,'woodSupport',{value:{g:part,tile}});
  const center=new Vector3();let sum=0,bottom=Infinity;
  for(const row of cut.sides[k]){
   const index=slots.shift()??tile.ellipsoids.length;
   const e=tile.ellipsoids[index]={...row,anchor:part};
   part.indices.push(index);
   center.addScaledVector(mid(e),volume(e));sum+=volume(e);
   bottom=Math.min(bottom,e.cy-Math.hypot(e.ay,e.by,e.ny));
  }
  center.multiplyScalar(1/sum);part.x=center.x;part.z=center.z;part.baseH=bottom;part.shift=0;part.seat=0;
  part.r=Math.max(...cut.sides[k].map(e=>mid(e).distanceTo(center)+length(e,'a')));
  const item=tile.items[part.itemIndices[0]];
  Object.assign(item,{x:center.x,y:center.y,z:center.z,r:part.r});
  if(isWrack(part)){
   part.grain={...part.grain,length:2*part.r};
   bindBedload(tile,part);
  }
 }
 return child;
}

function separateFibres(props,st,cut){
 const {tile,g}=st,key=st.key.split(':')[0],sim=props.view.activePhysics;
 const child=applyCut(tile,cut);
 if(g.rings)divideRings(sim,key,tile,[g,child]);
 else sim.materialWorld?.liquids?.splitWrack(sim,key,g,child,cut.share);
 sim.shore?.strandBed?.remove(st.key);
 sim.shore?.timber?.logs.delete(st.key);
 props.timberWeather?.replace(key,tile,g);
 props.timberWeather?.replace(key,tile,child);
 let edits=props.cuts.get(key);
 if(!edits)props.cuts.set(key,edits=[]);
 edits.push(cut);props.sensoryGrains?.delete(key);
 if(isWrack(g)){
  const fragments=props.strandFragments??=new Map();
  const rows=fragments.get(key)??new Map();
  rows.set(g.id,grainSample(g));rows.set(child.id,grainSample(child));
  fragments.set(key,rows);
 }
 props.dynamicGroups.delete(st.key);props.settledEdits.delete(st.key);
 const left=props._activateGroup(key,tile,g),right=props._activateGroup(key,tile,child);
 if(g.film){
  const coated=sim.shore?.stones?.motion?.gels?.coated;
  coated?.delete(st);coated?.add(left);coated?.add(right);
 }
 if(st.parcel){
  left.parcel={...st.parcel,amount:st.parcel.amount*(1-cut.share)};
  right.parcel={...st.parcel,amount:st.parcel.amount*cut.share};
 }
 props.signature=undefined;
 return [left,right];
}

// Each centre inherits the velocity at its old material point. Offsetting
// both around their shared centre keeps the total linear momentum intact.
function inheritSpin(parts,omega){
 const center=new Vector3(),centers=[];
 let total=0;
 for(const {tile,g} of parts){
  const p=new Vector3();
  for(const i of g.indices){
   const e=tile.ellipsoids[i];
   p.addScaledVector(mid(e),e.dryKg*(e.left??1));
  }
  center.add(p);total+=g.mass;
  centers.push(p.divideScalar(g.mass||1));
 }
 center.divideScalar(total||1);
 for(const [i,part] of parts.entries()){
  const dv=centers[i].sub(center).cross(omega).negate();
  part.vx+=dv.x;part.vy+=dv.y;part.vz+=dv.z;
  part.stockSpin=omega.clone();
 }
}

export function sliceFibres(props,st,origin,dir,rip){
 const cut=partition(st,origin,origin,{origin,dir,rip});
 if(!cut)return false;
 releaseReaction(st.span);
 for(const h of st.handles??[])releaseReaction(h);
 const mass=st.g.mass,parts=separateFibres(props,st,cut);
 for(const part of parts){
  for(const k of ['vx','vy','vz','vPitch','vRoll'])part[k]=st[k];
 }
 if(st.g.rings&&st.bodyState)inheritSpin(parts,st.bodyState.omega);
 for(const part of parts)props._savePose(part);
 if(st.locked&&st.support){
  const {anchor}=st.support;
  const fixed=parts[anchor.clone().sub(origin).dot(dir)>0?1:0];
  fixed.support=st.support;fixed.sleeping=fixed.embedded=true;
  props.view.activePhysics.shore?.strandBed?.index(fixed.key,fixed.tile,fixed.g);
  props._savePose(fixed);
 }
 for(const item of st.handles??[]){
  const p=item.grip.carrier.position;
  item.st=parts[p.clone().sub(origin).dot(dir)>0?1:0];
  item.st.held=true;item.st.locked=!!item.st.support;
  if(item.st.wood&&!item.st.locked)props.view.activePhysics.shore?.strandBed?.follow?.(item.st);
  item.grip.mass=Math.max(.001,item.grip.mass-mass+item.st.g.mass);
  attachPoint(item,item.grip,p,item.radius);
 }
 if(st.drape){
  for(const part of parts)inheritDrape(part,st.drape);
  for(const node of st.drape.nodes)node.successor=parts[node.p.clone().sub(origin).dot(dir)>0?1:0];
 }
 return true;
}

// Remeshing must not stop the moving end and immediately pull it a
// second time. Transfer the old material velocity to each new sample.
function inheritDrape(part,old){
 if(!part.drape)return;
 for(const node of part.drape.nodes){
  let best=Infinity;
  for(const {part:row} of old.pieces)for(let i=1;i<row.length;i++){
   const a=row[i-1],b=row[i],axis=b.p.clone().sub(a.p);
   const t=Math.min(1,Math.max(0,node.p.clone().sub(a.p).dot(axis)/(axis.lengthSq()||1)));
   const p=a.p.clone().lerp(b.p,t),dist=node.p.distanceToSquared(p);
   if(dist>=best)continue;
   best=dist;
   node.last.copy(a.last).lerp(b.last,t).sub(p).add(node.p);
  }
 }
}

// Only the stretch links carry tension across a blade. The apparent
// section includes water and gaps between fibres. The film and a drying
// crack change the connected fraction of that same area.
function tearLoadedLink(props,sim,st){
 const {g,tile}=st,film=g.treatment;
 const material=sim.materialWorld?.palette?.get(tile.items[g.itemIndices[0]].materialId);
 const cohesion=(material?.cohesion??12000)*.125*(film?1-.55*film.flake+.55*film.bond:1);
 let worst=1,link;
 for(const l of st.drape.links){
  if(l.bend||!(l.tension>0))continue;
  const ratio=l.tension/(cohesion*Math.min(l.a.area,l.b.area));
  if(ratio>worst){worst=ratio;link=l;}
 }
 if(!link)return;
 const {a,b}=link;
 // Map a stretched edge back to its portion of the current stroke.
 // If the contact joins two strokes, cut between the two endpoints.
 const same=a.e===b.e;
 const dir=same?axis(a.e):b.p.clone().sub(a.p);
 const origin=same?mid(a.e).addScaledVector(dir,.5*(a.t+b.t)):a.p.clone().lerp(b.p,.5);
 if(same&&st.swashHeld)origin.add(new Vector3(st.swashHeld.dx,st.swashHeld.dy,st.swashHeld.dz));
 if(dir.lengthSq()>1e-10)sliceFibres(props,st,origin,dir.normalize(),false);
}
function nearby(props,point,radius,sizeOf){
 const links=[];
 for(const [key,tile] of props.tiles)for(const g of tile.groups){
  if(!windrow(g)||g.manual?.held||!g.indices.length)continue;
  const x=g.x+(g.manual?.dx??0),z=g.z+(g.manual?.dz??0);
  if(Math.hypot(point.x-x,point.z-z)>radius+g.r+7)continue;
  const p=props.grainPose(g,tile,props.land,props.sand),size=sizeOf(g,props.ecology);
  if(!size)continue;
  const home=new Vector3(x+p.dx,g.baseH+(g.manual?.dy??0)+p.dy,z+p.dz);
  if(home.distanceTo(point)>radius+.6+g.r)continue;
  for(const {st} of props.hand){
   if(!windrow(st.g))continue;
   const center=new Vector3(st.g.x+st.dx+(st.swashHeld?.dx??0),st.g.baseH+st.dy+(st.swashHeld?.dy??0),st.g.z+st.dz+(st.swashHeld?.dz??0));
   if(home.distanceTo(center)>.87*(st.g.r+size*g.r)+.055)continue;
   const other=props._activateGroup(key,tile,g);
   other.swashHeld={...p};other.held=true;other.sleeping=false;
   links.push({other,size,leader:st,...tether(st,other),dx:other.dx,dy:other.dy,dz:other.dz,travel:new Vector3(),v:new Vector3()});
   break;
  }
 }
 return links;
}
function letGo(props,link){
 const st=link.other;
 st.drape=null;st.held=false;st.sleeping=false;st.vx=link.v.x;st.vy=link.v.y;st.vz=link.v.z;
 props._placeWrack(st,props.land,link.size);
 props._savePose(st);
}
export function releaseLinks(props){
 for(const link of props.links??[])if(!link.other.handles?.size)letGo(props,link);
 props.links=null;
}

// Follow load from the pinch toward the anchor. A wider grasp braces
// everything inside it. A second grip supplies the reaction on loose stock.
function breakCrown(props,item,sim,peer){
 const carrier=item.grip.carrier;
 const {st,grip,radius}=item,{tile,g}=st,sections=g.sections;
 const byId=new Map(sections.map(k=>[k.id,k]));
 const held=sections.find(k=>k.index===item.section);
 if(!held||!item.reaction?.f.lengthSq())return false;
 const peerPath=new Set();
 for(let p=peer&&sections.find(k=>k.index===peer.section);p;p=byId.get(p.parent))peerPath.add(p);
 let root=held;
 const local=item.local.clone().add(new Vector3(g.x,g.baseH,g.z));
 // Test the base of each short contiguous span in material coordinates.
 while(root.parent>=0&&!peerPath.has(byId.get(root.parent))&&
  local.distanceTo(new Vector3(...root.origin))<radius)root=byId.get(root.parent);
 // The second hand may be lower on the same branch. Split on the
 // distal side and transfer the correct grip regardless of grab order.
 if(peerPath.has(root)){
  if(peer.section===item.section||!peer.grip.carrier)return false;
  return breakCrown(props,peer,sim,item);
 }
 const e=tile.ellipsoids[root.lobes[0]];
 const material=sim.materialWorld?.palette?.get(tile.items[root.index].materialId)??{tensileStrength:1.65e6};
 const o=new Vector3(...root.origin).sub(new Vector3(g.x,g.baseH,g.z)).applyQuaternion(orientation(st))
  .add(new Vector3(g.x+st.dx,g.baseH+st.dy,g.z+st.dz));
 const b=new Vector3(e.bx,e.by,e.bz),n=new Vector3(e.nx,e.ny,e.nz);
 const key=st.key.split(':')[0];
 const site=sim.materialWorld?.lightning?.sites.get('stock/'+key+'/'+root.index);
 const section=ellipse(o,b,n,material,1,()=>soundFraction(material,site??root,root.fuel??1));
 const face=composite([section],axis(e).normalize());
 if(!face)return false;
 const moment=item.reaction.p.clone().sub(o).cross(item.reaction.f);
 const result=assess(face,item.reaction.f,moment);
 sim.onSectionLoad?.(st,face,item.reaction.f,moment,result);
 if(!(result.ratio>1))return false;
 const piece=root.parent<0?g:splitStock(tile,{group:g.id,joint:root.id,cut:true},props,key);
 if(!piece)return false;
 if(piece!==g){
  detachPoint(item);
  st.held=!!st.handles.size;st.locked=st.held&&g.fixed;st.sleeping=g.fixed;
  if(g.fixed)noteColony(props,g);
  grip.mass=Math.max(.001,grip.mass-g.mass);
 }else{
  noteColony(props,g,[]);
  g.fixed=g.coral.attached=false;
  detachPoint(item);
 }
 const part=item.st=piece.manual;
 part.locked=part.sleeping=false;part.held=true;
 attachPoint(item,grip,carrier.position,radius);
 props._savePose(part);
 admitStock(sim,key,tile,piece);
 props.signature=undefined;
 return true;
}

// A boundary is a point with a finite force budget or a fixed bearing.
// Use the very same reactions for support release and section loading.
function releaseBoundary(sim,st){
 st.locked=st.embedded=false;st.support=null;
 for(const h of st.handles){
  releaseReaction(h);
  h.bearing=h.reaction=null;
 }
 sim.shore.strandBed?.follow?.(st);
}

function testStock(props,sim,st,handles,blocked){
 const {support}=st,loads=[];
 for(const h of handles){
  // This pass evaluates only the blocked modes. Weight and bearing
  // forces are resolved with the other contacts in the stock solve.
  if(blocked)loads.push({p:h.reaction.p,f:h===st.span.a?blocked.clone().negate():blocked});
  else if(h.reaction)loads.push(h.reaction);
  if(h.bearing)loads.push(h.bearing);
 }
 if(!loads.length)return false;
 if(support){
  const demand=new Vector3(),moment=new Vector3();
  for(const h of handles)if(h.bearing){
   demand.add(h.bearing.f);moment.add(h.bearing.torque);
  }
  if(Math.hypot(demand.length(),moment.length()/(support.lever??Infinity))>support.retention){
   releaseBoundary(sim,st);
   return true;
  }
 }
 if(st.g.coral){
  const [a,b]=handles;
  return breakCrown(props,b??a,sim,b?a:null);
 }
 if(!st.wood)return false;
 const fail=weakestSection(sim,st,{loads,rim:support?.rim});
 return !!fail&&sliceFibres(props,st,fail.point,fail.dir,false);
}

function solveHolds(props,sim,item,dt){
 const {st}=item,span=st.span;
 if(span&&span.b!==item)return;
 if(st.locked){
  const handles=[...st.handles];
  // Re-sample the covered footprint while held. Removing the fill
  // releases the original material point without needing to re-grab.
  if(st.support.buried&&(st.support.age+=dt)>=.1){
   const h=handles[0];
   st.support=woodAnchor(st,sim,h.grip.carrier.position,h.radius);
   if(!st.support){releaseBoundary(sim,st);return;}
  }
  const books=handles.map(h=>fixedReaction(h,st.support,dt));
  const broken=testStock(props,sim,st,handles);
  for(const [i,h] of handles.entries())finishReaction(sim.shore,books[i],h,broken);
 }else if(span){
  const {a,b}=span;
  const axis=b.grip.carrier.position.clone().sub(a.grip.carrier.position).normalize();
  const book=gripReaction(span,axis,dt);
  const broken=testStock(props,sim,st,[a,b],book.force);
  finishReaction(sim.shore,book,span,broken);
 }
}

export function strandGrip(props,sim,point,radius,sizeOf){
 const grip=sim?.sphereGrip,hand=props.hand;
 if(!hand.length)return;
 if(!grip?.bounded){
  // The direct drag supplies a kinematic handle. The same material
  // constraints decide whether a rooted strand pulls free.
  for(const item of hand)if(item.st.g.frond||item.st.g.detachedAlgae||item.st.g.cord?.bend){
   attachPoint(item,{direct:true,carrier:{position:point.clone()}},point,radius);
   if(item.st.g.cord)pinchCord(item,point,radius);
  }
  return;
 }
 grip.slot=sim.beachHands?.index??0;
 grip.points=hand;
 let wrack=false;
 for(const item of hand){
  const {st}=item;
  attachPoint(item,grip,point,radius);
  if(st.g.cord)pinchCord(item,point,radius);
  if(st.g.coral){
   item.section=nearestFuel(st.tile,st.g,point);
   st.locked=st.g.coral.attached;
   st.support=st.locked?{anchor:new Vector3(st.g.x+st.dx,st.g.baseH+st.dy,st.g.z+st.dz),retention:Infinity}:null;
  }else if(st.wood){
   st.support=woodAnchor(st,sim,point,radius);
   st.locked=!!st.support;
   st.embedded=false;
   if(!st.locked)sim.shore.strandBed?.follow?.(st);
  }else if(windrow(st.g)){
   wrack=true;
  }
 }
 const links=props.links=wrack?nearby(props,point,radius,sizeOf):[];
 const spring=new Vector3();
 grip.strandForce=(force,c,dt)=>{
  grip.dt=dt;
  let locked=false;
  for(const item of hand){
   const {st}=item;
   if(st.g.cord)continue;
   if(c.mobile&&!st.locked&&!st.drape){
    (item.drive??=new Vector3()).copy(force).multiplyScalar(st.g.mass);
    if(st.wood||st.g.shaft){
     if(!item.driveTime)(item.start??=new Vector3()).copy(c.position);
     item.driveTime+=dt;
    }
   }
   if(st.drape){
    if(windrow(st.g)&&(!st.span||st.span.b===item))tearLoadedLink(props,sim,st);
   }else if(st.locked||st.span){
    // Rolling contacts integrate their blocked mode on the swash clock.
    if(!st.g.grain?.stone&&(!st.span||st.span.b===item)){
     const batch=sim.beachHands?.batch;
     if(batch&&st.span)batch.constraints.push(()=>solveHolds(props,sim,item,dt));
     else solveHolds(props,sim,item,dt);
    }
   }else{
    reaction(item,c.position,item.drive??force.clone().multiplyScalar(st.g.mass));
    integratePoint(item,dt);
   }
   if(item.st.locked)locked=true;
  }
  scheduleSwings(hand,grip,dt);
  for(let j=links.length-1;j>=0;j--){
   const link=links[j],{other:s,v,travel}=link;
   if(s.handles?.size){links.splice(j,1);continue;}
   // A cut replaced the nodes. Follow the original material point
   // only while its side remains carried, never a stale drape.
   if(link.leader.g.manual!==link.leader){
    const piece=link.source.successor;
    if(!piece?.drape||!hand.some(h=>h.st===piece)){letGo(props,link);links.splice(j,1);continue;}
    link.source=piece.drape.nodes.reduce((a,b)=>a.p.distanceToSquared(link.source.p)<b.p.distanceToSquared(link.source.p)?a:b);
    link.leader=piece;
   }
   spring.copy(link.source.p).sub(link.origin).sub(travel);
   // A small crossing carries less than a broad one. Only the shared
   // patches transmit coating stress, in parallel with the dry tangle.
   const a=link.source,b=link.handle.pins[0].n;
   // Estimate compressible relief from the two strand radii.
   const area=Math.min(a.area,b.area,contactArea(a.r,.025*Math.min(a.r,b.r),b.r));
   const adhesiveN=shearCapacity(area,fibreShear(link.leader.g.treatment),fibreShear(s.g.treatment));
   const limit=210*.19+adhesiveN/s.g.mass;
   const stiffness=limit/.19;
   // Viscous resistance is relative to the material point, so common
   // motion cannot load or unload the connection between blades.
   const relative=(link.relative??=new Vector3()).subVectors(link.source.p,link.source.last).divideScalar(dt).sub(v);
   spring.multiplyScalar(stiffness).addScaledVector(relative,15*Math.sqrt(stiffness/210));
   if(spring.length()>limit){
    letGo(props,link);links.splice(j,1);continue;
   }
   (link.source.load??=new Vector3()).addScaledVector(spring,-s.g.mass);
   if(link.source.fixed)force.addScaledVector(spring,-s.g.mass/Math.max(.001,grip.mass));
   v.addScaledVector(spring,dt).addScaledVector(sim.world.gravity,dt);
   travel.addScaledVector(v,dt);
   if(travel.y<0){travel.y=0;v.y=0;}
   s.dx=link.dx+travel.x;s.dy=link.dy+travel.y;s.dz=link.dz+travel.z;
   link.handle.grip.carrier.position.copy(link.origin).add(travel);
   drapeWrack(s,sim,dt,[link.handle]);props.signature=undefined;
  }
  if(locked){force.copy(sim.world.gravity).negate();c.velocity.set(0,0,0);}
 };
}

function scheduleSwings(hand,grip,dt){
 for(const {swing,st} of hand??[]){
  if(!swing||st.span||st.locked)continue;
  if(grip.rotation&&grip.appliedTilt!==0)swing.speed=0;
  else swing.dt=dt;
 }
}

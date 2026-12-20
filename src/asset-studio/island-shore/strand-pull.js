import {divideRings} from './timber-sections.js';
import {Vector3} from 'three';
import {noteColony} from './reef-feeding.js';
import {attachPoint,detachPoint,opposed,fibreToughness} from './held-pose.js';
import {pinchCord} from './stock-contact.js';
import {admitStock,splitStock,nearestFuel} from './stock-heat.js';
import {tether,drapeWrack} from './wrack-drape.js';
import {bindBedload} from '../shore-bedload.js';

const length=(e,k)=>Math.hypot(e[k+'x'],e[k+'y'],e[k+'z']);
const mid=e=>new Vector3(e.cx,e.cy,e.cz);
const axis=e=>new Vector3(e.ax,e.ay,e.az);
const volume=e=>length(e,'a')*length(e,'b')*length(e,'n');
const isWrack=g=>g.wrackSector&&g.grain;

// Worker-safe subset. Never retain the full render tile or its pose methods.
export function grainSample({id,x,z,grain,baseH,mass,wrackSector,wrackRank,stoneId,origin,originRank}){
 return {id,x,z,grain,baseH,mass,wrackSector,wrackRank,stoneId,origin,originRank};
}

// Couple the nearest overlapping clumps in each unhandled windrow. Store
// references to the same two rest poses so sampling order cannot move them.
export function pairWrack(groups){
 const mats=groups.filter(g=>isWrack(g)&&g.indices.length&&!g.manual);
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
 let retention=0,best=0,anchor;
 const {matter}=sim;
 for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i],r=length(e,'b'),l=length(e,'a');
  const count=Math.max(3,Math.ceil(2*l/.08));
  for(let j=0;j<count;j++){
   const p=mid(e).addScaledVector(axis(e),2*(j+.5)/count-1);
   const lever=p.distanceTo(point);
   if(lever<radius+.025)continue;
   const cover=Math.max(0,matter.groundHeight(sim,p.x,p.z)-p.y-.2*r);
   const force=58000*cover*2*r*(2*l/count);
   retention+=force;
   if(force*lever>best){best=force*lever;anchor=p;}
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
   const q=p.position,lever=point.distanceTo(q);
   if(lever<radius+p.radius)continue;
   for(const i of st.g.indices){
    const e=st.tile.ellipsoids[i],a=axis(e),b=mid(e),r=length(e,'b');
    const u=Math.max(-1,Math.min(1,q.clone().sub(b).dot(a)/(a.lengthSq()||1)));
    b.addScaledVector(a,u);
    if(Math.hypot(q.x-b.x,q.z-b.z)>r+p.radius||q.y<b.y||q.y-b.y>r+.48)continue;
    const force=p.volume*group.material.density*9.81*1.6;
    retention+=force;
    if(force*lever>best){best=force*lever;anchor=b;}
    break;
   }
  }
 }
 if(!anchor||retention<3)return;
 const arm=point.distanceTo(anchor);
 const section=point.clone().lerp(anchor,.61);
 let closest=Infinity,r=.05;
 for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i],a=axis(e),q=section.clone().sub(mid(e));
  q.addScaledVector(a,-Math.max(-1,Math.min(1,q.dot(a)/(a.lengthSq()||1))));
  const dist=q.length()-length(e,'b');
  if(dist<closest){closest=dist;r=length(e,'b');}
 }
 // Effective flaw-limited bending stress for weathered deadwood. A
 // short lever or pulling along the fibres makes extraction more likely.
 const moment=Math.max(2.4,3.8e5*Math.PI*r**3/4);
 return {anchor,retention,moment,arm,damage:0};
}

function clip(e,lo,hi){
 const t=(lo+hi)/2,s=(hi-lo)/2;
 const c={...e,cx:e.cx+t*e.ax,cy:e.cy+t*e.ay,cz:e.cz+t*e.az,ax:e.ax*s,ay:e.ay*s,az:e.az*s};
 c.boundR=length(c,'a')+length(c,'b')+length(c,'n');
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
    sides[sign>0?1:0].push({...e,dryKg:e.dryKg&&e.dryKg*width,cx:c.x,cy:c.y,cz:c.z,bx:u.x*width,by:u.y*width,bz:u.z*width,nx:half.x,ny:half.y,nz:half.z});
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

function tear(props,item,grip,c,anchor){
 const {st}=item,{tile,g}=st,key=st.key.split(':')[0];
 const point=c.position;
 const cut=partition(st,point,anchor);
 if(!cut)return false;
 const peer=st.span&&(st.span.a===item?st.span.b:st.span.a);
 const [left,right]=separateFibres(props,st,cut),child=right.g;
 left.sleeping=left.embedded=!!st.wood&&!peer;right.held=true;
 if(peer){
  peer.st=left;left.held=true;peer.pin=peer.end=null;
  peer.grip.mass=Math.max(.001,peer.grip.mass-child.mass);
  attachPoint(peer,peer.grip,peer.grip.carrier.position,peer.radius);
 }else if(st.wood)props.view.activePhysics.shore.strandBed?.index(left.key,tile,g);
 props._savePose(left);
 item.st=right;item.pin=item.end=null;
 attachPoint(item,grip,point,item.radius);
 grip.mass=Math.max(.001,grip.mass-g.mass);
 return true;
}

function separateFibres(props,st,cut){
 const {tile,g}=st,key=st.key.split(':')[0],sim=props.view.activePhysics;
 const child=applyCut(tile,cut);
 if(g.rings)divideRings(sim,key,tile,[g,child]);
 else sim.materialWorld?.liquids?.splitWrack(sim,key,g,child,cut.share);
 sim.shore?.strandBed?.remove(st.key);
 sim.shore?.timber?.logs.delete(st.key);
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
 const mass=st.g.mass,parts=separateFibres(props,st,cut);
 for(const part of parts){
  for(const k of ['vx','vy','vz','vPitch','vRoll'])part[k]=st[k];
 }
 if(st.g.rings&&st.bodyState)inheritSpin(parts,st.bodyState.omega);
 for(const part of parts)props._savePose(part);
 for(const item of st.handles??[]){
  const p=item.grip.carrier.position;
  item.st=parts[p.clone().sub(origin).dot(dir)>0?1:0];
  item.st.held=true;item.pin=item.end=null;
  item.grip.mass=Math.max(.001,item.grip.mass-mass+item.st.g.mass);
  attachPoint(item,item.grip,p,item.radius);
 }
 return true;
}

// A small hand can pinch a branch of the mat. Its free end resists rapid
// acceleration. Nearby strands are connected by finite, damped tethers.
function farEnd(st,point,radius){
 let arm=radius+.085,anchor;
 for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i];
  for(const k of [-1,1]){
   const p=mid(e).addScaledVector(axis(e),k);
   p.x+=st.swashHeld?.dx??0;p.z+=st.swashHeld?.dz??0;p.y+=st.swashHeld?.dy??0;
   const d=p.distanceTo(point);
   if(d>arm){arm=d;anchor=p;}
  }
 }
 return anchor;
}
function nearby(props,point,radius,sizeOf){
 const links=[];
 for(const [key,tile] of props.tiles)for(const g of tile.groups){
  if(!isWrack(g)||g.manual?.held||!g.indices.length)continue;
  const x=g.x+(g.manual?.dx??0),z=g.z+(g.manual?.dz??0);
  if(Math.hypot(point.x-x,point.z-z)>radius+g.r+7)continue;
  const p=props.grainPose(g,tile,props.land,props.sand),size=sizeOf(g,props.ecology);
  if(!size)continue;
  const home=new Vector3(x+p.dx,g.baseH+(g.manual?.dy??0)+p.dy,z+p.dz);
  if(home.distanceTo(point)>radius+.6+g.r)continue;
  for(const {st} of props.hand){
   if(!isWrack(st.g))continue;
   const center=new Vector3(st.g.x+st.dx+(st.swashHeld?.dx??0),st.g.baseH+st.dy+(st.swashHeld?.dy??0),st.g.z+st.dz+(st.swashHeld?.dz??0));
   if(home.distanceTo(center)>.87*(st.g.r+size*g.r)+.055)continue;
   const other=props._activateGroup(key,tile,g);
   other.swashHeld={...p};other.held=true;other.sleeping=false;
   links.push({other,size,sourceGroup:st.g,...tether(st,other),dx:other.dx,dy:other.dy,dz:other.dz,travel:new Vector3(),v:new Vector3()});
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
function breakCrown(props,item,sim,carrier,pull,peer){
 const {st,grip,radius}=item,{tile,g}=st,sections=g.sections;
 const byId=new Map(sections.map(k=>[k.id,k]));
 const held=sections.find(k=>k.index===item.section);
 if(!held||!(pull>0))return false;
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
  return breakCrown(props,peer,sim,peer.grip.carrier,pull,item);
 }
 const e=tile.ellipsoids[root.lobes[0]];
 const depth=Math.hypot(e.nx,e.ny,e.nz),width=Math.hypot(e.bx,e.by,e.bz);
 const lever=Math.max(depth,local.distanceTo(new Vector3(...root.origin)));
 // Approximate elliptical section modulus about the weaker axis.
 const failure=1.65e6*Math.PI*.25*width*depth*depth;
 if(pull*lever<failure)return false;
 const key=st.key.split(':')[0];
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

export function strandGrip(props,sim,point,radius,sizeOf){
 const grip=sim?.sphereGrip;
 if(!grip?.bounded||!props.hand.length)return;
 grip.slot=sim.beachHands?.index??0;
 let wrack=false,wood=false;
 for(const item of props.hand){
  const {st}=item;
  attachPoint(item,grip,point,radius);
  if(st.g.cord)pinchCord(item,point,radius);
  if(st.g.coral){
   item.section=nearestFuel(st.tile,st.g,point);
   st.locked=st.g.coral.attached;
   wood=true;
  }else if(st.wood){
   if(st.span){wood=true;continue;}
   item.pin=woodAnchor(st,sim,point,radius);
   st.locked=!!item.pin;wood=true;
   if(!st.locked)sim.shore.strandBed?.follow?.(st);
  }else if(isWrack(st.g)){
   wrack=true;
   item.end=farEnd(st,point,radius);
  }
 }
 if(!wrack&&!wood){
  grip.strandForce=(_force,_carrier,dt)=>scheduleSwings(props.hand,grip,dt);
  return;
 }
 const links=props.links=wrack?nearby(props,point,radius,sizeOf):[];
 const start=point.clone(),delta=new Vector3(),bend=new Vector3(),spring=new Vector3();
 grip.strandForce=(force,c,dt)=>{
  grip.dt=dt;
  let locked=false;
  delta.copy(c.position).sub(start);
  for(const item of props.hand??[]){
   const {st,pin}=item;
   if(st.g.coral){
    const rooted=st.g.coral.attached;
    const span=st.span;
    if(span){
     // Resolve a two-handed pull once. Both claims must stay on the
     // right pieces if a parent is pulled away from a held tip.
     if(span.b===item){
      const extra=grip.target.distanceTo(span.a.grip.target)-span.length;
      const pull=Math.min(grip.forceLimit,span.a.grip.forceLimit,extra*1580);
      if(pull>0)breakCrown(props,item,sim,c,pull,span.a);
     }
     if(item.st.g.fixed)locked=true;
    }else if(rooted){
     const pull=Math.min(grip.forceLimit,grip.target.distanceTo(c.position)*155*st.g.mass);
     if(!breakCrown(props,item,sim,c,pull,null))locked=true;
    }
    continue;
   }
   if(!st.wood&&!isWrack(st.g))continue;
   if(st.span&&!st.locked){
    if(st.span.b===item&&opposed(st,dt)){
     const peer=st.span.a.grip.carrier;
     if(tear(props,item,grip,c,peer.position)&&st.wood){
      sim.shore.strandBed?.follow?.(st.span.a.st);
      sim.shore.strandBed?.follow?.(item.st);
     }
    }
   }else if(pin&&st.locked){
    const axis=bend.copy(start).sub(pin.anchor).normalize();
    // Static support already carries gravity. Only the requested pull
    // should accumulate damage while the hand is stationary.
    const load=spring.copy(grip.target).sub(c.position);
    const effort=Math.min(grip.forceLimit,load.length()*155*st.g.mass/(1+23*dt+155*dt*dt));
    const transverse=Math.sqrt(Math.max(0,1-(axis.dot(load)/(load.length()||1))**2));
    const strength=pin.moment/(pin.arm*(.16+.84*transverse));
    const limit=Math.min(pin.retention,strength);
    pin.damage+=dt*Math.max(0,effort/limit-1)*6;
    if(pin.damage<1){locked=true;continue;}
    st.locked=false;
    if(strength<pin.retention)tear(props,item,grip,c,pin.anchor);
    sim.shore.strandBed?.follow?.(item.st);
   }else if(item.end){
    const tension=Math.max(.02,st.g.mass)*bend.copy(force).add(sim.world.gravity).length();
    if(tension>(.9+st.g.mass*5)*fibreToughness(st.g)&&delta.length()>.036&&grip.target.distanceTo(c.position)>.39&&
       tear(props,item,grip,c,farEnd(st,c.position,item.radius)??item.end))item.end=null;
   }
  }
  scheduleSwings(props.hand,grip,dt);
  for(let j=links.length-1;j>=0;j--){
   const link=links[j],{other:s,v,travel}=link;
   if(s.handles?.size){links.splice(j,1);continue;}
   spring.copy(link.source.p).sub(link.origin).sub(travel);
   const bond=Math.sqrt((link.sourceGroup.treatment?.bond??0)*(s.g.treatment?.bond??0));
   const gain=1+3*bond,stretch=1+.4*bond;
   if(spring.length()>.19*stretch||delta.length()>.10*stretch&&grip.target.distanceTo(c.position)>.39*stretch){
    letGo(props,link);links.splice(j,1);continue;
   }
   spring.multiplyScalar(210*gain).addScaledVector(v,-15*Math.sqrt(gain));
   force.addScaledVector(spring,-s.g.mass/(grip.mass+s.g.mass));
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

import {Quaternion,Vector3} from 'three';
import {bindBedload,looseGrain} from '../shore-bedload.js';
import {bindWound,wound} from './leaf-renewal.js';
import {drapeWrack,makeDrape,advanceBlades} from './wrack-drape.js';
import {ledgeFringe} from './shell-bed.js';

const down=new Vector3(0,-1,0),force=new Vector3(),rot=new Quaternion(),v=new Vector3();
const label='Intertidal algal turf',materialId='algal-crust';

// Free blades balance submerged weight and flexure against cross-flow
// drag. Each blade turns about its own holdfast. The collision query,
// rendering and first dynamic prediction use the same material points.
export function poseFrond(g,sea){
 if(g.manual||!sea?.height||!sea.flow||g.poseTime!=null&&g.poseTime===sea.time&&g.sea===sea)return;
 g.poseTime=sea.time;g.sea=sea;
 const {x,z,baseH:y,carrier,rows}=g;
 // A holdfast can be on a dry rock cell while its tips trail in the
 // breaking wave immediately outside it. Measure immersed length there.
 if(!g.sample){
  const tip=rows.reduce((a,e)=>e.cy+e.ay<a.cy+a.ay?e:a);
  g.sample={x:tip.cx+tip.ax/1.18,y:tip.cy+tip.ay/1.18,z:tip.cz+tip.az/1.18};
 }
 const s=g.sample;
 const wet=Math.max(0,Math.min(1,(sea.height(s.x,s.z)-s.y)/Math.max(.01,y-s.y)));
 if(!wet&&!g.rest)return;
 g.rest??=rows.map(e=>({...e}));
 const flow=wet?sea.flow(s.x,s.z):null;
 const dx=x-carrier.cx,dz=z-carrier.cz;
 force.set(flow?.x??0,0,flow?.z??0);
 const inward=Math.min(0,dx*force.x+dz*force.z)/Math.max(1e-6,dx*dx+dz*dz);
 force.x-=dx*inward;force.z-=dz*inward;
 force.multiplyScalar(wet*force.length());
 force.y=-.28*(1.25-wet)-.014/g.r;
 rot.setFromUnitVectors(down,force.normalize());
 for(let i=0;i<rows.length;i++){
  const e=rows[i],r=g.rest[i],p=r.benthic;
  v.fromArray(p).applyQuaternion(rot);
  e.cx=r.cx-p[0]+v.x;e.cy=r.cy-p[1]+v.y;e.cz=r.cz-p[2]+v.z;
  // Direct fields keep the three axes on the same numeric path as
  // the centre, without constructing 18 property names per stroke.
  v.set(r.ax,r.ay,r.az).applyQuaternion(rot);e.ax=v.x;e.ay=v.y;e.az=v.z;
  v.set(r.bx,r.by,r.bz).applyQuaternion(rot);e.bx=v.x;e.by=v.y;e.bz=v.z;
  v.set(r.nx,r.ny,r.nz).applyQuaternion(rot);e.nx=v.x;e.ny=v.y;e.nz=v.z;
 }
}

export function washFronds(geometry,rows,first,sea,full){
 if(!rows?.length)return;
 const {propCenter:c,propAxisA:a,propAxisB:b,propAxisC:n}=geometry.attributes;
 let i=first,last;
 for(const e of rows){
  // All strokes of a blade share one flow sample and transform.
  if(e.anchor!==last){last=e.anchor;poseFrond(last,sea);}
  c.setXYZ(i,e.cx,e.cy,e.cz);a.setXYZ(i,e.ax,e.ay,e.az);
  b.setXYZ(i,e.bx,e.by,e.bz);n.setXYZ(i++,e.nx,e.ny,e.nz);
 }
 for(const attr of [c,a,b,n]){
  if(!full)attr.addUpdateRange(first*attr.itemSize,rows.length*attr.itemSize);
  attr.needsUpdate=true;
 }
}

function* nearby(tile,ray,sea,point,radius=0){
 for(const bank of tile.groups)if(bank.outcrop)for(const i of bank.indices){
  const e=tile.ellipsoids[i];
  if(!e.bedding||e.anchor?.stela)continue;
  v.set(e.cx,e.cy,e.cz);
  if((ray?ray.distanceSqToPoint(v):point.distanceToSquared(v))>(e.boundR+1+radius)**2)continue;
  for(const r of ledgeFringe(e,tile)){
   const g=r.anchor;
   if(r!==g.rows[0]||bank.plucked?.has(g.frond))continue;
   poseFrond(g,sea);
   yield g;
  }
 }
}
export function* selectable(tile,ray,sea){
 yield* tile.groups;
 if(tile.canopy)yield* tile.canopy;
 yield* nearby(tile,ray,sea);
}

export function gripFronds(props,point,radius,overlaps,target){
 for(const [key,tile] of props.tiles)for(const g of nearby(tile,null,props.view.sea,point,radius)){
  if(target&&g!==target)continue;
  if(!g.rows.some(e=>overlaps(e,point,radius)))continue;
  holdFrond(props,key,tile,g,point,label);
 }
}

export function holdFrond(props,key,tile,g,point,name){
  g.mass??=g.rows.reduce((m,e)=>m+4*Math.PI/3*925*Math.hypot(e.ax,e.ay,e.az)*
   Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz),0);
  g.rest??=g.rows.map(e=>({...e}));
  const st=g.manual??={g,owner:tile,tileKey:key,key:key+':frond/'+g.frond,
   tile:{ellipsoids:g.rows,items:[{materialId:g.materialId??materialId,label:name}]},dx:0,dy:0,dz:0,vx:0,vy:0,vz:0,
   pitch:0,roll:0,held:true};
  (props.heldFronds??=new Set()).add(st);
  props.hand.push({st,offset:new Vector3(g.x,g.baseH,g.z).sub(point),size:1});
  props.signature=undefined;
}

// The cut journal holds values only. Its copy of the fallen material
// keeps the same identity and mass across tile eviction and re-entry.
export function appendFrond(tile,cut){
 const bank=cut.leaf?tile:tile.groups[cut.bank];
 if(!bank||bank.plucked?.has(cut.id)&&!cut.wound)return;
 (bank.plucked??=new Set()).add(cut.id);
 bindWound(tile,cut);
 let x=0,z=0,y=Infinity,r=0;
 for(const e of cut.rows){x+=e.cx;z+=e.cz;y=Math.min(y,e.cy-Math.hypot(e.ay,e.by,e.ny));}
 x/=cut.rows.length;z/=cut.rows.length;
 for(const e of cut.rows)r=Math.max(r,Math.hypot(e.cx-x,e.cy-y,e.cz-z)+e.boundR);
 const g={id:tile.groups.length,indices:[],itemIndices:[tile.items.length],x,z,baseH:y,r,mass:cut.mass,
  detachedAlgae:true,leaf:cut.leaf,fringe:cut,shift:0,wrackSector:cut.sector,wrackRank:0,grain:looseGrain(2*r,.009,1.05,{nx:0,ny:1,nz:0},false)};
 g.grain.roll=0;
 for(const e of cut.rows){
  g.indices.push(tile.ellipsoids.length);
  tile.ellipsoids.push({...e,anchor:g});
 }
 tile.items.push({anchor:g,x,y,z,r,materialId:cut.materialId??materialId,label:cut.label??label});
 tile.groups.push(g);
 bindBedload(tile,g);
 return g;
}
export function releaseFrond(props,st,sector,drape){
 const {g,tileKey:key,owner}=st;
 props.heldFronds.delete(st);props.signature=undefined;
 g.manual=null;g.poseTime=null;
 if(g.leaf)owner.plucked.delete(g.frond);
 if(!st.torn){
  for(let i=0;i<g.rows.length;i++)Object.assign(g.rows[i],g.rest[i]);
  return;
 }
 const fringe={bank:g.carrier?.anchor.id,id:g.frond,leaf:g.leaf,materialId:g.materialId,label:st.tile.items[0].label,mass:g.mass,sector,
  rows:g.rows.map(({anchor,benthic,holdfastHeight,...e})=>({...e,maxRange:Math.max(8,e.maxRange)}))};
 if(g.leaf&&!st.uprooted)fringe.wound=wound(owner,g,props.ecology);
 const loose=appendFrond(owner,fringe);
 if(!loose)return;
 if(!props.cuts.has(key))props.cuts.set(key,[]);
 props.cuts.get(key).push({fringe});
 const body=props._activateGroup(key,owner,loose);
 fallFree(body,drape);
 props._savePose(body);
}

// Continue the same material points after the last hand opens. No new
// shape or launch velocity is prescribed at the transition to bedload.
export function fallFree(st,drape){
 for(const [i,piece] of drape.pieces.entries())piece.e=st.tile.ellipsoids[st.g.indices[i]];
 st.drape=drape;st.falling=true;st.sleeping=false;
 st.swashHeld={dx:0,dy:0,dz:0,travel:0};
 st.dx=st.dy=st.dz=st.pitch=st.roll=0;
 st.g.shift=0;
 recordFlight(st);
}

function recordFlight({g,drape}){
 const flight=g.fringe.flight??={};
 flight.dt=drape.dt;
 flight.nodes=drape.nodes.map(n=>[...n.p.toArray(),...n.last.toArray()]);
 flight.lengths=drape.links.map(l=>l.length);
 for(const [i,{e}] of drape.pieces.entries()){
  const row=g.fringe.rows[i];
  for(const k in row)row[k]=e[k];
 }
}
export function resumeFlight(st){
 const f=st.g.fringe?.flight;
 if(!f)return;
 const drape=makeDrape(st);
 drape.dt=f.dt;
 drape.nodes.forEach((n,i)=>{n.p.fromArray(f.nodes[i]);n.last.fromArray(f.nodes[i],3);});
 drape.links.forEach((l,i)=>l.length=f.lengths[i]);
 fallFree(st,drape);
}

export function settleBlades(props,falling,dt){
 const sim=props.view.activePhysics;
 const blades=falling.filter(st=>st.g.leaf);
 for(const {g} of blades)sim.shore?.trackShore?.(g.x,g.z,g.r+1);
 const count=Math.max(1,Math.ceil(dt*90));
 const roots=blades.length?props.rootedContacts?.(blades,dt):null;
 // A single orbital sweep spans the entire shore tick.
 const targets=roots?.map(row=>row.p.map((p,j)=>({end:p.clone(),start:row.prev[j].clone()})));
 for(let i=0;i<count;i++){
  for(const [k,row] of roots?.entries()??[]){
   for(let j=0;j<2;j++){
    const {start,end}=targets[k][j];
    row.prev[j].lerpVectors(start,end,i/count);
    row.p[j].lerpVectors(start,end,(i+1)/count);
   }
  }
  if(blades.length)advanceBlades(blades,sim,dt/count,[],roots);
  for(const st of falling)if(!st.g.leaf)drapeWrack(st,sim,dt/count,[]);
 }
 for(const st of falling)recordSettlement(props,st,dt,count);
}
function recordSettlement(props,st,dt,count){
 const sim=props.view.activePhysics,{drape,g}=st;
 let x=0,z=0,y=Infinity,grounded=0,speed2=0;
 for(const n of drape.nodes){
  x+=n.p.x;z+=n.p.z;y=Math.min(y,n.p.y-n.r);
  if(n.p.y<=n.floor+n.r)grounded++;
  speed2+=n.p.distanceToSquared(n.last);
 }
 x/=drape.nodes.length;z/=drape.nodes.length;
 Object.assign(g,{x,z,baseH:y});
 const it=st.tile.items[g.itemIndices[0]];
 Object.assign(it,{x,y,z});
 // Once supported and quiet, the ordinary swash model can transport
 // the collapsed clump as one unit. Record that pose in the cut journal.
 if(grounded>0&&(!g.leaf||sim.pondSea?.height(x,z)<=y+.002)&&speed2<drape.nodes.length*(.10*dt/count)**2){
  let r=0;
  for(const [i,{e}] of drape.pieces.entries()){
   const vals=st.origEllipsoids[i].vals;
   for(const k in vals)vals[k]=e[k];
   for(const k in g.fringe.rows[i])g.fringe.rows[i][k]=e[k];
   r=Math.max(r,Math.hypot(e.cx-x,e.cy-y,e.cz-z)+e.boundR);
  }
  Object.assign(st.origItems[0],{x,y,z});
  it.r=g.r=r;g.grain.length=2*r;
  st.drape=null;st.falling=false;st.sleeping=true;
  st.vx=st.vy=st.vz=0;
  delete st.swashReleaseTime;delete g.fringe.flight;
 }else recordFlight(st);
 props._savePose(st);
}

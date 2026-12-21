// Cache the actual Gaussian envelopes under loose sand. This index follows
// deposits and object edits, independent of which tiles the camera streams.
import {Vector3} from 'three';
import {rockTop} from './rock-shape.js';
import {orientation} from './held-pose.js';
import {REED_TILE} from '../wetland.js';
import {SHELF_REACH} from './shell-bed.js';
import {shelfRandom} from '../coastal-props.js';

const center=st=>new Vector3(st.g.x+st.dx,st.g.baseH+st.dy,st.g.z+st.dz);
const cell=(i,j)=>i+j*1048576;
export class StrandBed{
 constructor(sim,props,surface){
  this.sim=sim;this.props=props;this.surface=surface;
  this.tiles=new Set();this.bins=new Map();this.records=new Map();this.motion=new Map();
 }
 remove(id,moving=false){
  if(!moving)this.motion.delete(id);
  const refs=this.records.get(id);
  if(!refs)return;
  for(const [key,s] of refs){
   const bin=this.bins.get(key);bin.delete(s);if(!bin.size)this.bins.delete(key);
  }
  this.records.delete(id);
 }
 index(id,tile,g,moving=false){
  this.remove(id,moving);
  const refs=[];
  for(const i of g.indices){
   const e=tile.ellipsoids[i],s=e.planes?rockTop(e):this.surface(e);
   if(!s)continue;
   s.id=id;
   const x=1.32*Math.hypot(e.ax,e.bx,e.nx),z=1.32*Math.hypot(e.az,e.bz,e.nz);
   for(let u=Math.floor(e.cx-x);u<=Math.floor(e.cx+x);u++)
    for(let v=Math.floor(e.cz-z);v<=Math.floor(e.cz+z);v++){
     const key=cell(u,v);
     if(!this.bins.has(key))this.bins.set(key,new Set());
     this.bins.get(key).add(s);refs.push([key,s]);
    }
  }
  this.records.set(id,refs);
 }
 // Retain the previous material frame, including rotation about an
 // off-centre grab. Rebuild only moved envelopes while sand is present.
 follow(st){
  if(this.motion.get(st.key)?.st===st)return;
  this.motion.set(st.key,{st,origin:center(st),q:orientation(st)});
 }
 transport(dt){
  if(!this.motion.size)return;
  for(const [id,m] of this.motion){
   const {st,origin,q}=m,pos=center(st),next=orientation(st);
   m.changed=pos.distanceToSquared(origin)>1e-14||1-Math.abs(next.dot(q))>1e-10;
   if(!m.changed&&!m.sliding)continue;
   m.turn=next.clone().multiply(q.clone().invert());m.pos=pos;m.next=next;
   if(m.changed)this.index(id,st.tile,st.g,true);
   m.changed=true;m.sliding=false;
  }
  const carried=new Set();
  for(const group of this.sim.matter.parts.values()){
   if(group.kind!==1||group.grip)continue;
   for(const p of group.packets){
    const m=this.motion.get(p.strandId);
    if(!m?.changed||p.sphereHeld||p.held)continue;
    const pile=p.island;
    if(pile&&carried.has(pile))continue;
    if(pile)carried.add(pile);
    // Allow a grounded mass to stay behind when the support is withdrawn.
    if(pile?.support&&!pile.support.strandId&&pile.support!==p)continue;
    pile?.restore?.();
    const old=new Vector3().copy(p.body.translation());
    const dest=old.clone().sub(m.origin).applyQuaternion(m.turn).add(m.pos);
    const moved=dest.clone().sub(old),vel=moved.clone().multiplyScalar(1/dt);
    const tilt=new Vector3(0,1,0).applyQuaternion(m.next);
    const h=Math.hypot(tilt.x,tilt.z),mu=.44+.43*(p.shoreWet??group.wet??0);
    const over=Math.max(0,h-mu*Math.max(0,tilt.y));
    const speed=p.slideSpeed=Math.max(0,(p.slideSpeed??0)+dt*9.81*(over||-.32));
    if(speed>0&&h>0){
     m.sliding=true;
     // The downslope tangent also has a vertical component. Carry
     // that velocity across the edge instead of re-seating every tick.
     const slide=new Vector3(tilt.x/h*tilt.y,-h,tilt.z/h*tilt.y);
     dest.addScaledVector(slide,speed*dt);
     vel.addScaledVector(slide,speed);
    }
    let top=-Infinity;
    for(const face of this.bins.get(cell(Math.floor(dest.x),Math.floor(dest.z)))??[]){
     if(face.id===p.strandId)top=Math.max(top,face.height(dest.x,dest.z));
    }
    // Once the contact runs off the edge it is ballistic, including
    // the last tangential velocity of the supporting timber.
    const free=!Number.isFinite(top)||tilt.y<.29||Math.abs(dest.y-p.radius-top)>.8*p.radius+.015;
    if(!free)dest.y=top+p.radius;
    for(const grain of pile?.packets??[p]){
     if(grain.held||grain.sphereHeld||!grain.body)continue;
     const at=grain.position.copy(grain.body.translation());
     at.sub(old).applyQuaternion(m.turn).add(dest);
     grain.body.setTranslation(at,true);
     grain.body.setLinvel(free?vel.clampLength(0,8):{x:0,y:0,z:0},true);
     grain.resting=false;grain.quiet=0;
     if(free){grain.slideSpeed=0;grain.strandId=undefined;grain.strandSeat=grain.strandFace=undefined;}
    }
   }
  }
  for(const m of this.motion.values())if(m.changed){m.origin=m.pos;m.q=m.next;}
 }
 ensure(x,z){
  const {props,sim}=this;
  for(let j=Math.floor((z-SHELF_REACH)/REED_TILE);j<=Math.floor((z+SHELF_REACH)/REED_TILE);j++)
   for(let i=Math.floor((x-SHELF_REACH)/REED_TILE);i<=Math.floor((x+SHELF_REACH)/REED_TILE);i++){
    if(Math.max(Math.abs(x-(i+.5)*REED_TILE),Math.abs(z-(j+.5)*REED_TILE))>3+REED_TILE*.5&&
       !shelfRandom(sim.sandTerrain.base.landscape,i,j))continue;
    const k=cell(i,j);
    if(this.tiles.has(k))continue;
    this.tiles.add(k);
    const id=i+','+j,tile=props._loadTile(id,sim.sandTerrain.base.landscape,sim.sandTerrain);
    for(const g of tile.groups){
     if(!g.timber&&!g.outcrop)continue;
     if(g.manual&&!g.manual.sleeping){
      if(g.timber){
       this.follow(g.manual);
       this.index(g.manual.key,tile,g,true);
      }
     }else this.index(id+':'+g.id,tile,g);
    }
   }
 }
 // Project only a downward crossing or an existing contact. Sand travelling
 // under a high branch must stay below it. Steep sides shed grains.
 settle(parts,dt){
  this.transport(dt);
  for(const group of parts){
   if(group.kind!==1)continue;
   for(const p of group.packets){
    if(group.grip||p.sphereHeld||p.held){p.strandFace=p.strandSeat=p.strandId=undefined;continue;}
    if(p.resting&&p.strandSeat==null)continue;
    const pos=p.body?.translation()??p.position,r=p.radius;
    const {x,y,z}=pos;
    const previous=p.strandSeat;
    p.strandFace=p.strandSeat=p.strandId=undefined;
    if(!p.resting)this.ensure(x,z);
    const bin=this.bins.get(cell(Math.floor(x),Math.floor(z)));
    if(!bin)continue;
    const v=p.body?.linvel();
    if(v?.y>.15)continue;
    const bottom=y-r,max=bottom+Math.max(.35*r,-(v?.y??0)*dt+.003);
    let top=-Infinity,face;
    for(const s of bin){
     const h=s.height(x,z);
     if(h>top&&h<=max&&h>=bottom-.08*r){top=h;face=s;}
    }
    if(!face)continue;
    p.strandSeat=top;p.strandId=face.id;p.strandFace=face;
    if(!p.body||p.resting&&p.body.isSleeping()&&previous===top||bottom>top+.0001)continue;
    const d=Math.min(.006,r*.18);
    const slope=(a,b)=>Math.max(-3,Math.min(3,((isFinite(a)?a:top-d*3)-(isFinite(b)?b:top-d*3))/(2*d)));
    const sx=slope(face.height(x+d,z),face.height(x-d,z)),sz=slope(face.height(x,z+d),face.height(x,z-d));
    const n=Math.hypot(sx,sz),mu=.54+.63*(p.shoreWet??group.wet??0);
    const slip=9.81*dt*Math.max(0,n-mu)/((n||1)*Math.sqrt(1+n*n));
    const drag=Math.max(0,1-9.81*dt*mu/Math.max(.001,Math.hypot(v.x,v.z)));
    p.body.setTranslation({x,y:top+r,z},true);
    p.body.setLinvel({x:v.x*drag-sx*slip,y:0,z:v.z*drag-sz*slip},true);
   }
  }
 }
}

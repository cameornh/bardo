// Cache the actual Gaussian envelopes under loose sand. This index follows
// deposits and object edits, independent of which tiles the camera streams.
import {REED_TILE} from '../wetland.js';

const cell=(i,j)=>i+j*1048576;
export class StrandBed{
 constructor(sim,props,surface){
  this.sim=sim;this.props=props;this.surface=surface;
  this.tiles=new Set();this.bins=new Map();this.records=new Map();
 }
 remove(id){
  const refs=this.records.get(id);
  if(!refs)return;
  for(const [key,s] of refs){
   const bin=this.bins.get(key);bin.delete(s);if(!bin.size)this.bins.delete(key);
  }
  this.records.delete(id);
 }
 index(id,tile,g){
  this.remove(id);
  const refs=[];
  for(const i of g.indices){
   const e=tile.ellipsoids[i],s=this.surface(e);
   if(!s)continue;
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
 ensure(x,z){
  const {props,sim}=this;
  for(let j=Math.floor((z-3)/REED_TILE);j<=Math.floor((z+3)/REED_TILE);j++)
   for(let i=Math.floor((x-3)/REED_TILE);i<=Math.floor((x+3)/REED_TILE);i++){
    const k=cell(i,j);
    if(this.tiles.has(k))continue;
    this.tiles.add(k);
    const id=i+','+j,tile=props._loadTile(id,sim.sandTerrain.base.landscape,sim.sandTerrain);
    for(const g of tile.groups){
     if(!g.timber&&!g.outcrop||g.manual&&!g.manual.sleeping)continue;
     this.index(id+':'+g.id,tile,g);
    }
   }
 }
 // Project only a downward crossing or an existing contact. Sand travelling
 // under a high branch must stay below it. Steep sides shed grains.
 settle(parts,dt){
  for(const group of parts){
   if(group.kind!==1)continue;
   for(const p of group.packets){
    if(group.grip||p.sphereHeld||p.held){p.strandSeat=undefined;continue;}
    if(p.resting&&p.strandSeat==null)continue;
    const pos=p.body?.translation()??p.position,r=p.radius;
    const {x,y,z}=pos;
    const previous=p.strandSeat;
    p.strandSeat=undefined;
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
    p.strandSeat=top;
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

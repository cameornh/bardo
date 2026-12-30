import {bindWalls,bindHandled} from './case-contact.js';
import {bearingHeight} from './loose-impact.js';
import {GelLayers} from './gel-layers.js';
import {boundaryFilm} from './gels.js';
import {faceNormal} from './water-entry.js';
import {INLAND_DIR_X as ix,INLAND_DIR_Z as iz} from '../coastal-climate.js';
import {makeBody,rollingResponse,SwashBodies} from './rigid-swash.js';
import {grainRoll,MAX_SWASH_TRAVEL} from '../shore-bedload.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const levels=49,depthStep=.05,minimum=-1.2;
const sizes=[.012,.035,.075,.16,.32];
const stoneId=g=>g.stoneId??=g.x+','+g.z;

// Rolling about a transverse axis. Drag is proportional to the
// submerged projected area, gravity to the buoyancy-reduced weight.
// Static friction holds the last contact position once motion dies away.
export function rollStone(s,dt,depth,current,slope){
 const h=s.thickness,density=s.relativeDensity;
 const wet=clamp(depth/h,0,1);
 const gravity=9.81*(1-wet/density)/Math.hypot(1,slope);
 const drag=.84*wet/(density*h);
 const resistance=gravity*(.14+.043*clamp(s.length/h-1,0,2)+.16*(1-wet));
 // Implicit quadratic drag for small pebbles, including rotational inertia.
 const step=dt/1.4;
 const dv=s.speed-step*gravity*slope-current;
 const friction=step*resistance;
 const trial=step*drag*Math.abs(current)*current+s.speed-step*gravity*slope;
 if(Math.abs(trial)<=friction)s.speed=0;
 else{
  const slip=dv-Math.sign(trial)*friction;
  const v=current+2*slip/(1+Math.sqrt(1+4*drag*step*Math.abs(slip)));
  const next=s.travel+dt*v;
  s.travel=clamp(next,-MAX_SWASH_TRAVEL,MAX_SWASH_TRAVEL);
  s.speed=s.travel===next?v:0;
 }
 const before=s.rollingSpeed??0;
 const speed=before+(s.speed-before)*rollingResponse(dt,wet);
 s.rollingSpeed=Math.abs(grainRoll(s,speed))<.015?0:speed;
 s.rolled=(s.rolled??0)+dt*s.rollingSpeed;
}

function bore(velocity,level,datum,depth){
 // Shallow-water run-up from the incident head. Inside the finite solve
 // the face flux already contains that acceleration.
 return velocity+clamp(level-datum,-.4,.4)*Math.sqrt(9.81/Math.max(.09,depth));
}

export class RollingStones{
 constructor(sea,bed,x,z){
  this.sea=sea;this.bed=bed;this.x=x;this.z=z;
  this.local=new Map();this.gelBodies=new Set();this.layers=new GelLayers();this.motion=new SwashBodies();
  // The unbounded coast shares integrated states by bed elevation and
  // submerged weight. Interacted stones have their own local current,
  // slope, position and velocity, independent of prop streaming.
  this.profiles=sizes.flatMap(h=>Array.from({length:levels},(_,i)=>({
   height:minimum+i*depthStep,thickness:h,length:h*1.5,relativeDensity:2.6,travel:0,speed:0,rolled:0,rollingSpeed:0
  })));
 }
 background(g,field){
  // An explicit deposition has its own pose and momentum. It has not
  // travelled in the intertidal shingle represented by these profiles.
  if(g.release)return 0;
  const h=g.grain.thickness*(g.grain.relativeDensity-1)/1.6;
  const f=clamp((g.baseH-minimum)/depthStep,0,levels-1);
  const j=Math.floor(f),u=f-j;
  let k=1;while(k<sizes.length-1&&sizes[k]<h)k++;
  const t=clamp((h-sizes[k-1])/(sizes[k]-sizes[k-1]),0,1);
  const at=i=>{
   const a=this.profiles[i*levels+j],b=this.profiles[i*levels+Math.min(j+1,levels-1)];
   return a[field]+u*(b[field]-a[field]);
  };
  return (1-t)*at(k-1)+t*at(k);
 }
 body(g){return g.grain&&this.local.get(stoneId(g));}
 distance(g){return this.body(g)?.travel??this.background(g,'travel');}
 rollingDistance(g){return this.background(g,this.profiles[0].rolled===undefined?'travel':'rolled');}
 track(g,tile,stock=this.motion.props?.ecology?.gelStock){
  const id=stoneId(g);
  let s=this.local.get(id);
  if(!s){
   const background=g.grain.stone&&!g.grain.generation;
   s=background?makeBody(g,this.background(g,'travel'),this.background(g,'speed'),tile,
    this.rollingDistance(g),this.background(g,'rollingSpeed')):makeBody(g,0,0,tile);
   if(this.motion.rocks&&g.grain.stone&&g.mass>0)s.invMass=1/g.mass;
   if(g.walls)bindWalls(s,g);
   s.groupId=g.id;s.id=id;
   this.local.set(id,s);
   if(s.gel){
    this.gelBodies.add(s);
    if(g.deposit)this.layers.bind(s,g.deposit,stock);
   }
   if(s.matKey)this.motion.mats.register(s,g.baseH);
  }else if(tile)s.tile=tile;
  return s;
 }
 carry(g,st){
  if(!g.grain||g.wrackSector)return;
  const s=this.track(g,st.key?.split(':')[0]);
  if(s.matKey){
   // A hand may reach an untracked tile. Materialize the rest of this
   // deposit before moving any section, independent of the draw list.
   if(!s.mat.active)for(const other of st.tile.groups){
    if(other.grain?.matKey===s.matKey)this.track(other,s.tile);
   }
   s.mat.active=true;
  }
  if(s.gel||s.bulkWater!=null||s.film)g.mass=1/s.invMass;
  if(!s.held&&(this.motion.rocks||s.matKey)){
   const pose=st.swashHeld;
   s.px=g.x+st.dx+(pose?.dx??0);s.pz=g.z+st.dz+(pose?.dz??0);
   s.floor=g.baseH+st.dy+(g.seat??0)+(pose?.bedRise??0)+(pose?.lift??0);
   if(s.mat)s.pickupBed=this.bed(s.px,s.pz);
   s.lift=s.wx=s.wy=s.wz=0;
  }
  if(s.matKey&&!s.peeled){
   s.peeled=true;
   if(boundaryFilm(s)){s.peeling=true;s.peelFloor=s.floor;}
  }
  if(this.motion.props?.view?.islandShore)bindHandled(s,st);
  s.carrier=st;s.held=true;s.speed=0;this.cues=null;
  const p=st.swashHeld;
  if(p){
   s.travel=p.travel;s.dx=p.dx;s.dz=p.dz;
   if(!p.rotation&&p.angle)s.rotation.setFromAxisAngle({x:s.uz,y:0,z:-s.ux},p.angle);
  }
 }
 settle(g,st){
  if(!g.grain||g.wrackSector)return;
  const s=this.track(g,st.key?.split(':')[0]),p=st.swashHeld;
  if(this.motion.props?.view?.islandShore)bindHandled(s,st);
  s.x=g.x+st.dx;s.z=g.z+st.dz;s.travel=p?.travel??0;
  s.dx=p?.dx??0;s.dz=p?.dz??0;s.px=s.x+s.dx;s.pz=s.z+s.dz;
  s.carrier=null;s.held=false;s.speed=s.vx=s.vy=s.vz=s.wx=s.wy=s.wz=s.lift=0;
  s.i=undefined;s.revision++;this.cues=null;
  return s;
 }
 release(st){
  const s=this.settle(st.g,st);
  if(!s)return;
  const y=st.g.baseH+st.dy+(st.g.seat??0)+(st.swashHeld?.bedRise??0)+(st.swashHeld?.lift??0);
  s.top=this.bed(s.px,s.pz);
  s.embed=s.embed?Math.max(0,s.top-y):0;s.sinkSpeed=0;
  s.floor=s.top-s.embed;
  s.lift=Math.max(0,y-s.floor);
  s.wet=0;s.dropped=true;
  s.bearingHeight=bearingHeight(st);
  faceNormal(s,st.tile.ellipsoids?.[st.g.indices?.[0]],st.g.load?.parts);
  s.material=st.tile.items[st.g.itemIndices[0]]?.materialId??s.stone;
  s.vx=st.vx;s.vy=st.vy;s.vz=st.vz;s.speed=Math.hypot(s.vx,s.vz);
  s.wx=st.vPitch;s.wz=st.vRoll;
  st.vx=st.vy=st.vz=st.vPitch=st.vRoll=0;
  st.dy=s.floor-st.g.baseH-(st.g.seat??0);
  st.sleeping=true;st.onSand=false;
  delete st.swashHeld;
 }
 // Find the original tile even after the piece has crossed several others.
 includeSources(keys,x,z,reach){
  for(const s of this.local.values())if(s.tile&&!s.held&&(Math.abs(s.px-s.birthX)>4||Math.abs(s.pz-s.birthZ)>4)&&
   Math.abs(s.px-x)<reach&&Math.abs(s.pz-z)<reach)keys.add(s.tile);
 }
 advance(dt,changed){
  const {sea,x,z}=this,flow=sea.flow(x,z),level=sea.height(x,z);
  const velocity=flow.x*ix+flow.z*iz;
  for(const s of this.profiles){
   const depth=level-s.height-.06*s.travel;
   rollStone(s,dt,depth,bore(velocity,level,sea.seaLevel,depth),.06);
  }
  this.motion.advance(this.local,sea,this.bed,dt,changed);
  this.cues=null;
 }
 // Wildlife needs current position and speed, never the full collision state.
 nearest(a,range){
  if(!this.cues){
   this.cues=new Map();
   for(const s of this.local.values()){
    if(s.held||s.speed<=.025||s.wet<.5||s.lift>.03)continue;
    const id=Math.floor(s.px/2)+1048576*Math.floor(s.pz/2);
    let list=this.cues.get(id);
    if(!list)this.cues.set(id,list=[]);
    list.push({x:s.px,y:s.floor,z:s.pz,speed:s.speed});
   }
  }
  let d=range*range,hit=null;
  for(let i=Math.floor((a.x-range)/2);i<=Math.floor((a.x+range)/2);i++)
   for(let j=Math.floor((a.z-range)/2);j<=Math.floor((a.z+range)/2);j++){
    const list=this.cues.get(i+1048576*j);
    if(list)for(const p of list){
     const r=(p.x-a.x)**2+(p.y-a.y)**2+(p.z-a.z)**2;
     if(r<d){d=r;hit=p;}
    }
   }
  return hit;
 }
 snapshot(){
  const local=new Map();
  for(const [id,s] of this.local)local.set(id,{travel:s.travel,px:s.px,pz:s.pz,floor:s.floor,
   wet:s.wet,speed:s.speed,lift:s.lift,held:s.held,skipper:s.skipper,invMass:s.invMass,
   radius:s.radius,thickness:s.thickness,bearingHeight:s.bearingHeight});
  return {profiles:this.profiles.map(s=>({travel:s.travel,rolled:s.rolled})),local};
 }
 static fromSnapshot(data){return Object.assign(Object.create(RollingStones.prototype),data);}
}

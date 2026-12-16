import {INLAND_DIR_X as ix,INLAND_DIR_Z as iz} from '../coastal-climate.js';
import {MAX_SWASH_TRAVEL} from '../shore-bedload.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const levels=49,depthStep=.05,minimum=-1.2;
const sizes=[.012,.035,.075,.16,.32];
const stoneId=g=>g.stoneId??=g.x+','+g.z;

// No-slip rolling about a transverse axis. Drag is proportional to the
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
 if(Math.abs(trial)<=friction){s.speed=0;return;}
 const slip=dv-Math.sign(trial)*friction;
 const v=current+2*slip/(1+Math.sqrt(1+4*drag*step*Math.abs(slip)));
 const next=s.travel+dt*v;
 s.travel=clamp(next,-MAX_SWASH_TRAVEL,MAX_SWASH_TRAVEL);
 s.speed=s.travel===next?v:0;
}

function bore(velocity,level,datum,depth){
 // Shallow-water run-up from the incident head. Inside the finite solve
 // the face flux already contains that acceleration.
 return velocity+clamp(level-datum,-.4,.4)*Math.sqrt(9.81/Math.max(.09,depth));
}

export class RollingStones{
 constructor(sea,bed,x,z){
  this.sea=sea;this.bed=bed;this.x=x;this.z=z;
  this.local=new Map();
  // The unbounded coast shares integrated states by bed elevation and
  // submerged weight. Interacted stones have their own local current,
  // slope, position and velocity, independent of prop streaming.
  this.profiles=sizes.flatMap(h=>Array.from({length:levels},(_,i)=>({
   height:minimum+i*depthStep,thickness:h,length:h*1.5,relativeDensity:2.6,travel:0,speed:0
  })));
 }
 background(g,field){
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
 distance(g){return this.local.get(stoneId(g))?.travel??this.background(g,'travel');}
 track(g){
  const id=stoneId(g);
  if(!this.local.has(id))this.local.set(id,{...g.grain,x:g.x,z:g.z,
   travel:this.background(g,'travel'),speed:this.background(g,'speed')});
  return this.local.get(id);
 }
 carry(g,st){
  if(!g.grain?.stone)return;
  const s=this.track(g);
  s.held=true;s.speed=0;s.travel=st.swashHeld?.travel??0;
 }
 settle(g,st){
  if(!g.grain?.stone)return;
  const s=this.track(g);
  s.x=g.x+st.dx;s.z=g.z+st.dz;s.travel=st.swashHeld?.travel??0;
  s.held=false;s.speed=0;s.sample=undefined;
 }
 advance(dt,changed){
  const {sea,x,z}=this,flow=sea.flow(x,z),level=sea.height(x,z);
  const velocity=flow.x*ix+flow.z*iz;
  for(const s of this.profiles){
   const depth=level-s.height-.06*s.travel;
   rollStone(s,dt,depth,bore(velocity,level,sea.seaLevel,depth),.06);
  }
  for(const s of this.local.values()){
   if(s.held)continue;
   const x=s.x+s.travel*s.ux,z=s.z+s.travel*s.uz;
   if(changed||s.sample===undefined||Math.abs(s.travel-s.sample)>.025){
    s.sample=s.travel;s.floor=this.bed(x,z);
    const r=Math.max(.065,.38*s.length);
    s.slope=(this.bed(x+r*s.ux,z+r*s.uz)-this.bed(x-r*s.ux,z-r*s.uz))/(2*r);
   }
   const level=sea.height(x,z),depth=level-s.floor;
   if(depth<=0&&s.speed===0&&Math.abs(s.slope)<.3)continue;
   const v=sea.flow(x,z),local=sea.pools?.get(x,z);
   const speed=v.x*s.ux+v.z*s.uz;
   const current=local?.finite?speed:bore(speed,level,sea.seaLevel,depth);
   rollStone(s,dt,depth,current,s.slope);
  }
 }
 snapshot(){
  return {profiles:this.profiles.map(s=>({travel:s.travel})),local:new Map([...this.local].map(([k,s])=>[k,{travel:s.travel}]))};
 }
 static fromSnapshot(data){return Object.assign(Object.create(RollingStones.prototype),data);}
}

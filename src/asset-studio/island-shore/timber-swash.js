import {retainedWater} from './timber-weather.js';
import {solveSurface} from './swash-surface.js';
import {drawCord} from './stock-contact.js';
import {key} from './pools.js';

// Sparse CPU contact alongside swash. Keep only source ids and bounds
// for dormant stock. Rehydrate the actual strokes on physical approach.
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
export class TimberSwash{
 constructor(shore){
  this.shore=shore;this.logs=new Map();this.pairs=[];this.impacts=new Map();
 }
 track(tile,g){
  const id=tile+':'+g.id;
  if(this.logs.has(id))return;
  this.weather?.track(tile,g);
  this.logs.set(id,{id,tile,index:g.id,buoyant:g.timber,toe:g.toe??0,x:g.x,z:g.z,y:g.baseH,r:g.r});
 }
 wake(log){
  const {props,land,sim,strandBed}=this.shore;
  let st=props.dynamicGroups.get(log.id);
  if(!st){
   const tile=props._loadTile(log.tile,land,sim.sandTerrain);
   const g=tile.groups[log.index];
   if(!g||!(g.timber||g.shaft||g.cord)||!g.indices.length)return;
   st=props._activateGroup(log.tile,tile,g);
   props._applyGroupTransform(st);st.sleeping=true;
  }
  if(st.g.spent)return;
  if(!st.embedded&&!st.locked&&strandBed?.records?.has(st.key))strandBed.follow(st);
  return st;
 }
 prepare(dt){
  const {props,sea}=this.shore;
  for(const st of props.dynamicGroups.values()){
   if((st.wood||st.g.shaft||st.g.cord)&&!st.g.spent)this.track(st.key.split(':')[0],st.g);
   if(st.held&&(st.wood||st.g.grain?.stone||st.g.grain?.gel)){
    // A grab can start well beyond the initial surf patch.
    const x=st.g.x+st.dx+(st.swashHeld?.dx??0),z=st.g.z+st.dz+(st.swashHeld?.dz??0);
    if(st.nearX==null||Math.abs(x-st.nearX)+Math.abs(z-st.nearZ)>1){
     this.shore.trackShore?.(x,z,2+st.g.r);st.nearX=x;st.nearZ=z;
    }
   }
  }
  this.weather?.step(dt);
  for(const log of this.logs.values()){
   const current=props.dynamicGroups.get(log.id);
   if(!log.buoyant||current?.g.spent||current?.held||current?.embedded||current?.locked)continue;
   if(sea.height(log.x,log.z)<log.y+log.toe-.04&&!current?.floating&&!current?.spin)continue;
   const st=current??this.wake(log);
   if(!st||st.embedded)continue;
   // Probe volume along the trunk. Different currents at its two ends
   // contribute opposite torques. Use implicit drag for a thin stick.
   let area=0,wet=0,fx=0,fz=0,spin=0,water=0;
   for(const i of st.g.indices){
    const e=st.tile.ellipsoids[i];
    if(e.patina)water+=retainedWater(e.patina);
    const r=Math.max(.006,Math.hypot(e.by,e.ny)),length=Math.hypot(e.ax,e.ay,e.az);
    // Frustum quadrature uses displaced volume, including near-vertical
    // roots whose transverse axes have almost no vertical component.
    const a=st.g.dryDensity?length*Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz):length*r;
    if(a<(st.g.dryDensity?.000001:.0002))continue;
    for(const t of [-.72,0,.72]){
     const x=e.cx+t*e.ax,z=e.cz+t*e.az,y=e.cy+t*e.ay;
     area+=a;
     // Pore fluid already supports the buried part of a log. Only
     // exposed timber sees the external wave and its displaced volume.
     const seaY=sea.height(x,z),bottom=y-r;
     if(seaY<=bottom)continue;
     const base=this.shore.soil&&st.bodyState?.inSediment?
      Math.max(bottom,this.shore.sim.sandTerrain.height(x,z)):bottom;
     const w=a*clamp((Math.min(y+r,seaY)-base)/(2*r),0,1);
     if(!w)continue;
     const flow=sea.flow(x,z,.5*(base+Math.min(y+r,seaY)));
     wet+=w;fx+=w*flow.x;fz+=w*flow.z;
     spin+=w*((z-log.z)*flow.x-(x-log.x)*flow.z);
    }
   }
   st.floating=wet>0;
   if(!wet){
    if(st.sleeping||Math.abs(st.spin??0)<.008)st.spin=0;
    else{st.yaw=(st.yaw??0)+dt*st.spin;st.spin*=Math.exp(-9*dt);}
    continue;
   }
   const fraction=wet/area,k=dt*4.8*fraction;
   // Absorbed water rides in existing pores. Displaced volume and
   // combustible dry mass are unchanged.
   const load=st.g.mass>0?1+water/st.g.mass:1;
   const neutral=load*(st.g.dryDensity?st.g.dryDensity/(this.shore.sim.pondDensity||1000):.68);
   if(st.sleeping&&fraction<.45&&Math.hypot(fx,fz)/area<.09)continue;
   if(st.sleeping)this.wake(log);
   st.sleeping=false;
   st.vx=(st.vx+k*fx/wet)/(1+k);st.vz=(st.vz+k*fz/wet)/(1+k);
   st.vy=9.81*dt+(st.vy+dt*9.81*(fraction/neutral-1))/(1+7*k/4);
   st.spin=clamp(((st.spin??0)+k*spin/wet/Math.max(.035,log.r**2/3))/(1+k),-3,3);
   st.yaw=(st.yaw??0)+dt*st.spin;
  }
 }
 // Use the same swept intervals as stone/stone impacts. A dormant stone
 // is still a candidate when the wood is the moving body.
 candidates(bodies,dt,bins,bucket,maxSweep){
  const {props}=this.shore,pairs=this.pairs;
  pairs.length=0;this.impacts.clear();
  let steps=1;
  const scan=(log,st,x,y,z,travel)=>{
   // Reuse the existing stone bins. Long throws use one bounded
   // scan instead of visiting empty cells across the entire trajectory.
   let nearby=bodies;
   const range=1.45*log.r+.08+travel+maxSweep;
   if((2*range/bucket+2)**2<bodies.length){
    nearby=this.nearby??=[];nearby.length=0;
    for(let i=Math.floor((x-range)/bucket);i<=Math.floor((x+range)/bucket);i++)
     for(let j=Math.floor((z-range)/bucket);j<=Math.floor((z+range)/bucket);j++)
      for(let s=bins.get(key(i,j));s;s=s.next)nearby.push(s);
   }
   for(const s of nearby){
    if(!s.awake&&!travel&&!st?.held&&!log.moving)continue;
    const reach=log.r*1.45+s.sweep+travel+.08;
    if(Math.abs(s.px-x)>reach||Math.abs(s.pz-z)>reach||Math.abs(s.floor+s.lift-y)>reach+Math.abs(s.vy)*dt+(s.bearingHeight??s.thickness))continue;
    st??=this.wake(log);
    if(!st||st.g?.spent)continue;
    if(st.g?.cord&&!st.line)drawCord(st);
    s.paired=true;
    pairs.push(log,st,s);
    steps=Math.max(steps,Math.min(48,Math.ceil((travel+dt*(s.speed+Math.abs(s.vy)))/(s.radius+.018))));
   }
  };
  for(const log of this.logs.values()){
   const st=props.dynamicGroups.get(log.id);
   const x=st?st.g.x+st.dx:log.x,z=st?st.g.z+st.dz:log.z,y=st?st.g.baseH+st.dy:log.y;
   log.sx=x-log.x;log.sy=y-log.y;log.sz=z-log.z;
   log.x=x;log.y=y;log.z=z;
   if(st)log.r=st.g.r;
   scan(log,st,x,y,z,Math.hypot(log.sx,log.sy,log.sz));
  }
  for(const b of this.shore.rigidSurfaces??[]){
   b.r=b.reach;
   scan(b,b.native,b.end.x,b.end.y,b.end.z,b.travel);
  }
  return steps;
 }
 solve(t,dt,trace){
  const {pairs}=this;
  for(let j=0;j<pairs.length;j+=3)solveSurface(this,pairs[j],pairs[j+1],pairs[j+2],t,dt,trace);
 }
}

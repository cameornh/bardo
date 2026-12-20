import {Vector3} from 'three';
import {balance,impact} from './work-balance.js';
import {gels} from './gels.js';
import {key} from './pools.js';

// Sparse CPU contact alongside the existing swash rigid bodies. Keep only
// source ids for dry driftwood. Rehydrate its real strokes on contact.
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
export class TimberSwash{
 constructor(shore){
  this.shore=shore;this.logs=new Map();this.pairs=[];this.impacts=new Map();
 }
 track(tile,g){
  const id=tile+':'+g.id;
  if(!this.logs.has(id))this.logs.set(id,{id,tile,index:g.id,x:g.x,z:g.z,y:g.baseH,r:g.r});
 }
 wake(log){
  const {props,land,sim,strandBed}=this.shore;
  let st=props.dynamicGroups.get(log.id);
  if(!st){
   const tile=props._loadTile(log.tile,land,sim.sandTerrain);
   const g=tile.groups[log.index];
   if(!g?.timber||!g.indices.length)return;
   st=props._activateGroup(log.tile,tile,g);
   props._applyGroupTransform(st);st.sleeping=true;
  }
  if(!st.wood||st.g.spent)return;
  if(!st.embedded&&!st.locked&&strandBed?.records.has(st.key))strandBed.follow(st);
  return st;
 }
 prepare(dt){
  const {props,sea}=this.shore;
  for(const st of props.dynamicGroups.values()){
   if(st.wood&&!st.g.spent)this.track(st.key.split(':')[0],st.g);
   if(st.held&&(st.wood||st.g.grain?.stone||st.g.grain?.gel)){
    // A grab can start well beyond the initial surf patch.
    const x=st.g.x+st.dx+(st.swashHeld?.dx??0),z=st.g.z+st.dz+(st.swashHeld?.dz??0);
    if(st.nearX==null||Math.abs(x-st.nearX)+Math.abs(z-st.nearZ)>1){
     this.shore.trackShore?.(x,z,2+st.g.r);st.nearX=x;st.nearZ=z;
    }
   }
  }
  for(const log of this.logs.values()){
   const current=props.dynamicGroups.get(log.id);
   if(current?.g.spent||current?.held||current?.embedded||current?.locked)continue;
   if(sea.height(log.x,log.z)<log.y-.04&&!current?.floating&&!current?.spin)continue;
   const st=current??this.wake(log);
   if(!st||st.embedded)continue;
   // Probe volume along the trunk. Different currents at its two ends
   // contribute opposite torques. Use implicit drag for a thin stick.
   let area=0,wet=0,fx=0,fz=0,spin=0;
   for(const i of st.g.indices){
    const e=st.tile.ellipsoids[i];
    const r=Math.max(.006,Math.hypot(e.by,e.ny)),a=Math.hypot(e.ax,e.ay,e.az)*r;
    if(a<.0002)continue;
    for(const t of [-.72,0,.72]){
     const x=e.cx+t*e.ax,z=e.cz+t*e.az,y=e.cy+t*e.ay;
     area+=a;
     const w=a*clamp((sea.height(x,z)-y+r)/(2*r),0,1);
     if(!w)continue;
     const flow=sea.flow(x,z);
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
   if(st.sleeping&&fraction<.45&&Math.hypot(fx,fz)/area<.09)continue;
   if(st.sleeping)this.wake(log);
   st.sleeping=false;
   st.vx=(st.vx+k*fx/wet)/(1+k);st.vz=(st.vz+k*fz/wet)/(1+k);
   st.vy=9.81*dt+(st.vy+dt*9.81*(fraction/.68-1))/(1+7*k/4);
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
  for(const log of this.logs.values()){
   let st=props.dynamicGroups.get(log.id);
   const x=st?st.g.x+st.dx:log.x,z=st?st.g.z+st.dz:log.z,y=st?st.g.baseH+st.dy:log.y;
   log.sx=x-log.x;log.sy=y-log.y;log.sz=z-log.z;
   log.x=x;log.y=y;log.z=z;
   if(st)log.r=st.g.r;
   const travel=Math.hypot(log.sx,log.sy,log.sz);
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
    if(!s.awake&&!travel&&!st?.held)continue;
    const reach=log.r*1.45+s.sweep+travel+.08;
    if(Math.abs(s.px-x)>reach||Math.abs(s.pz-z)>reach)continue;
    st??=this.wake(log);
    if(!st)continue;
    s.paired=true;
    pairs.push(log,st,s);
    steps=Math.max(steps,Math.min(48,Math.ceil((travel+dt*(s.speed+Math.abs(s.vy)))/(s.radius+.018))));
   }
  }
  return steps;
 }
 solve(t,dt){
  const {pairs}=this;
  for(let j=0;j<pairs.length;j+=3){
   const log=pairs[j],st=pairs[j+1],s=pairs[j+2];
   const x=s.px+log.sx*(1-t),z=s.pz+log.sz*(1-t),y=s.floor+s.lift+.5*s.thickness+log.sy*(1-t);
   let hit=0,nx,ny,nz;
   // Closest point on the spine of each tapered branch. Resolve the
   // deepest stroke only, so decorative fibres cannot multiply impulses.
   for(const i of st.g.indices){
    const e=st.tile.ellipsoids[i],a=e.ax**2+e.ay**2+e.az**2;
    const u=clamp(((x-e.cx)*e.ax+(y-e.cy)*e.ay+(z-e.cz)*e.az)/(a||1),-1,1);
    const r=Math.sqrt(Math.max(.08,1-u*u)*Math.max(e.bx**2+e.by**2+e.bz**2,e.nx**2+e.ny**2+e.nz**2));
    const dx=x-e.cx-u*e.ax,dy=y-e.cy-u*e.ay,dz=z-e.cz-u*e.az;
    const R=r+s.radius,H=r+.5*s.thickness;
    const gap=1-(dx*dx+dz*dz)/(R*R)-dy*dy/(H*H);
    if(gap<=0)continue;
    const up=(s.lift>.002||!st.supported&&!st.sleeping||Math.abs(dy)>.78*H)?dy*(R/H)**2:0;
    const n=Math.hypot(dx,up,dz);
    const d=gap*R*R/(n+Math.sqrt(n*n+gap*R*R*(1+(up/(n||1))**2*((R/H)**2-1))));
    if(d<=hit)continue;
    hit=d;nx=n?dx/n:1;ny=n?up/n:0;nz=n?dz/n:0;
   }
   if(!hit)continue;
   const w=st.held||st.locked||st.embedded?0:1/Math.max(.03,st.g.mass);
   const b=s.held?0:s.invMass,wy=ny<0||!st.supported?w:0,by=ny>0||s.lift?b:0;
   const inv=(w+b)*(nx*nx+nz*nz)+(wy+by)*ny*ny;
   if(inv<.02*(w+b)||!inv){
    if(s.gel)this.shore.stones.motion.gels.touch(s,st);
    continue;
   }
   const correction=Math.min(.12,hit)/inv;
   const lever=(z-log.z)*nx-(x-log.x)*nz,inertia=3*w/Math.max(.03,log.r**2);
   const approach=nx*((st.held?log.sx/dt:st.vx)-s.vx)+nz*((st.held?log.sz/dt:st.vz)-s.vz)
    +ny*((st.held?log.sy/dt:st.vy)-s.vy)+lever*(st.spin??0);
   const k=inv+lever*lever*inertia;
   const jn=(1+(gels[s.gel]?.rebound??.1))*clamp(approach,0,12)/k;
   if(s.faceted){
    let contacts=this.impacts.get(s);
    if(!contacts)this.impacts.set(s,contacts=new Map());
    let pool=contacts.get(st);
    if(!pool)contacts.set(st,pool=balance('swash',st,s,new Vector3(x-s.radius*nx,y-.5*s.thickness*ny,z-s.radius*nz)));
    impact(pool,approach,jn,k);
   }
   if(b){
    s.px+=correction*nx*b;s.pz+=correction*nz*b;s.lift=Math.max(0,s.lift+correction*ny*by);
    s.vx+=jn*nx*b;s.vz+=jn*nz*b;s.vy+=jn*ny*by;s.awake=true;
   }
   if(w){
    if(st.sleeping)this.wake(log);
    st.sleeping=false;st.dx-=correction*nx*w;st.dz-=correction*nz*w;st.dy-=correction*ny*wy;
    st.vx-=jn*nx*w;st.vz-=jn*nz*w;st.vy-=jn*ny*wy;
    st.spin=clamp((st.spin??0)-jn*lever*inertia,-5,5);
    this.shore.props._applyGroupTransform(st);
    this.shore.props.signature=undefined;
    log.x=st.g.x+st.dx;log.z=st.g.z+st.dz;log.y=st.g.baseH+st.dy;
   }
   if(s.gel)this.shore.stones.motion.gels.touch(s,st);
  }
 }
}

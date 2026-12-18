import {Vector3} from 'three';

// A running length of counterlaid plant fibre. Quantities are kg, m, s and N.
// The effective linear density includes short fibres lost to the overlaps.
const stock={
 'palmetto-frond':{yield:.77,density:.028,friction:.37},
 'reed-husk':{yield:.58,density:.021,friction:.34},
 'seagrass-wrack':{yield:.66,density:.019,friction:.32}
};
export const fibreStock=id=>Object.hasOwn(stock,id);
const TAU=2*Math.PI,N=32;
const vec=()=>new Vector3();
const arm=vec(),delta=vec(),vel=vec(),axis=vec(),side=vec(),up=vec(),closest=vec(),rayPoint=vec();
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const axisOf=(e,v)=>v.set(e.ax,e.ay,e.az);
const center=(e,v)=>v.set(e.cx,e.cy,e.cz);
function radius(e){
 return Math.max(Math.hypot(e.bx,e.by,e.bz),Math.hypot(e.nx,e.ny,e.nz));
}
export function wrapLimit(mu,turns,tail){
 return tail*Math.exp(mu*TAU*turns);
}
function span(c){
 return c.length-(c.wrap[0]?.length??0)-(c.wrap[1]?.length??0);
}
function hold(c,index,p,radius,both=false){
 return {target:p.clone(),items:[],soft:[],packets:[],bounded:true,mass:c.mass,radius,
  cord:{c,index,both}};
}

// Two tips are presented together after twisting. The bight is free to sag.
function makeCord(items,p){
 let mass=0,metres=0,friction=0;
 const sources=[];
 for(const {st,size} of items){
  const id=st.tile.items[st.g.itemIndices[0]].materialId,f=stock[id];
  const m=st.g.mass*size**3*f.yield;
  sources.push({id,mass:m});
  mass+=m;metres+=m/f.density;friction+=m*f.friction;
 }
 // Beyond an armful, lay excess fibre alongside the first plies. This
 // increases section and grip instead of generating an unbounded strand.
 const length=Math.min(metres,5.8),r=Math.sqrt(mass/(length*Math.PI*280));
 const points=Array.from({length:N+1},(_,i)=>{
  const a=TAU*i/N;
  return p.clone().add(new Vector3(Math.sin(a),0,1-Math.cos(a)).multiplyScalar(length/TAU));
 });
 return {mass,length,sources,r,mu:friction/mass,
  p:points,old:points.map(v=>v.clone()),floor:new Float64Array(N+1),pins:new Map(),
  wrap:[null,null],tension:0,revision:0};
}

// Parameterize the actual stroke in the prop's moving frame. No object IDs
// are paired. Each turn takes length out of the standing part of the cord.
function windPath(w,c){
 const e=w.tile.ellipsoids[w.i];
 axisOf(e,axis).normalize();
 side.set(e.bx,e.by,e.bz).normalize();
 up.crossVectors(axis,side).normalize();
 const base=center(e,closest).addScaledVector(axis,w.s);
 const pitch=2.18*c.r,turn=Math.hypot(TAU*w.radius,pitch);
 w.turns=w.length/turn;
 const count=Math.ceil(w.turns*16);
 for(let i=0;i<=count;i++){
  const t=w.turns*(i/count),a=w.phase+TAU*t;
  (w.path[i]??=vec()).copy(base).addScaledVector(axis,pitch*(t-.5*w.turns))
   .addScaledVector(side,w.radius*Math.cos(a)).addScaledVector(up,w.radius*Math.sin(a));
 }
 w.path.length=count+1;
 return w.path[count];
}
function unwind(c,end){
 const w=c.wrap[end];
 if(!w)return;
 w.st.windings--;c.wrap[end]=null;c.revision++;
}
function turnAt(props,p,c,bed){
 let best=.125,result;
 for(const [key,tile] of props.tiles)for(const g of tile.groups){
  if(!g.timber||g.harvested)continue;
  const st=g.manual;
  if(Math.hypot(g.x+(st?.dx??0)-p.x,g.z+(st?.dz??0)-p.z)>g.r+best+.2)continue;
  for(const i of g.indices){
   const e=tile.ellipsoids[i],r=radius(e),l=axisOf(e,axis).length();
   if(r<.009||l<Math.max(.033,r*1.5)||e.maxRange<0)continue;
   axis.divideScalar(l);
   const s=clamp(delta.copy(p).sub(center(e,closest)).dot(axis),-.7*l,.7*l);
   closest.addScaledVector(axis,s);
   const R=r*Math.sqrt(1-(s/l)**2);
   const gap=Math.abs(closest.distanceTo(p)-R);
   if(gap>=best||bed(closest.x,closest.z)>closest.y+.24*R)continue;
   side.set(e.bx,e.by,e.bz).normalize();up.crossVectors(axis,side).normalize();
   const phase=Math.atan2(delta.dot(up),delta.dot(side));
   best=gap;result={key,tile,g,i,s,phase,radius:R+c.r,path:[]};
  }
 }
 return result;
}

function lever(w){
 const {st}=w;
 return arm.copy(w.path.at(-1)).sub(closest.set(st.g.x+st.dx,st.g.baseH+st.dy,st.g.z+st.dz));
}
function velocity(w,v){
 const {st}=w;
 const hand=st.handles?.values().next().value?.grip?.carrier;
 if(hand)return v.copy(hand.velocity);
 return v.set(st.vPitch,0,st.vRoll).cross(lever(w)).add(closest.set(st.vx,st.vy,st.vz));
}
const mobile=st=>!st.held&&!st.locked&&!st.embedded;
const inertia=st=>Math.max(.025,st.g.r**2/3);
function pull(w,dir,force,dt,shore){
 const st=w.st;
 if(st.held){
  const hand=st.handles?.values().next().value?.grip;
  if(hand?.carrier){
   const loads=shore.cordage.reactions;
   if(!loads.has(hand))loads.set(hand,vec());
   loads.get(hand).addScaledVector(dir,force);
  }
 }else if(mobile(st)){
  if(st.sleeping)shore.strandBed?.follow(st);
  st.sleeping=false;
  const dv=force*dt/st.g.mass;
  st.lifting=Math.max(st.lifting??0,dv*dir.y/(9.81*dt));
  st.vx+=dir.x*dv;st.vy+=dir.y*dv;st.vz+=dir.z*dv;
  // Moments about the same pivot and pitch/roll axes used by loose timber.
  lever(w).cross(dir).multiplyScalar(dv/inertia(st));
  st.vPitch=clamp(st.vPitch+arm.x,-4,4);st.vRoll=clamp(st.vRoll+arm.z,-4,4);
 }
}

// Reduce the taut part between two contacts to one unilateral compliant
// constraint. Advance on the timber clock so a light stick cannot accumulate
// several impulses while waiting for its next position update.
function tension(c,a,b,dt,shore){
 const len=span(c)*(b.index-a.index)/N;
 const dir=delta.subVectors(b.p,a.p),distance=dir.length();
 if(distance<=len||a.w&&a.w.st===b.w?.st)return;
 dir.divideScalar(distance);
 const speed=k=>k.w?velocity(k.w,vel).dot(dir):0;
 const inv=k=>{
  if(!k.w)return 0;
  const {st}=k.w;
  if(st.held)return 1/Math.max(.05,st.handles?.values().next().value?.grip?.mass??st.g.mass);
  if(!mobile(st))return 0;
  lever(k.w).cross(dir);
  return (1+(arm.x**2+arm.z**2)/inertia(st))/st.g.mass;
 };
 const separation=speed(b)-speed(a),extension=distance-len;
 const rate=1800/Math.max(.22,len),damper=66+rate*dt;
 let force=Math.max(0,(extension*rate+separation*damper)/(1+dt*damper*(inv(a)+inv(b))));
 let limit=Infinity,weak;
 for(const k of [a,b]){
  if(!k.w)continue;
  const wet=k.p.y<(shore.sea?.height?.(k.p.x,k.p.z)??-Infinity);
  // The tucked tail supplies a small preload. Above the fibre's shear
  // capacity the turns strip out even with a large contact angle.
  const grip=Math.min(320,wrapLimit(c.mu*(wet?.86:1),k.w.turns,3.5))*(c.r/.005)**2;
  if(grip<limit){limit=grip;weak=k;}
 }
 if(force>limit){
  const w=weak.w;
  w.length-=dt*Math.min(1.6,(force-limit)*.006);
  if(w.length<.45*TAU*w.radius)unwind(c,weak.index===0?0:1);
  force=limit;
 }
 c.tension=Math.max(c.tension,force);
 if(force<.01)return;
 if(a.w)pull(a.w,dir,force,dt,shore);
 if(b.w)pull(b.w,dir,-force,dt,shore);
}

// Project loose spans out of the actual ellipsoid strokes of both tied
// branches. Use the closest radial slice, including the taper at the tips.
function branchContact(c){
 for(const w of c.wrap){
  if(!w)continue;
  for(const j of w.st.g.indices){
   const e=w.tile.ellipsoids[j],l=axisOf(e,axis).length(),r=radius(e);
   if(l<=.001||r<=.001)continue;
   axis.divideScalar(l);center(e,closest);
   const bound=(l+r+c.r)**2;
   for(let i=0;i<=N;i++){
    const q=c.p[i];
    if(c.pins.has(i)||delta.subVectors(q,closest).lengthSq()>bound)continue;
    const s=delta.dot(axis);
    if(Math.abs(s)>l)continue;
    const d=delta.addScaledVector(axis,-s).length(),R=r*Math.sqrt(1-(s/l)**2)+c.r;
    if(d<R&&d>1e-7)q.addScaledVector(delta,(R-d)/d);
   }
  }
 }
}

function constrain(c,dt,bed){
 const {p,old,pins,floor}=c;
 const len=span(c)/N;
 for(let i=0;i<=N;i++){
  const q=p[i],pin=pins.get(i);
  if(pin){old[i].copy(q.copy(pin.p));continue;}
  vel.subVectors(q,old[i]).multiplyScalar(Math.exp(-2.9*dt)).clampLength(0,dt*6);
  old[i].copy(q);q.add(vel);q.y-=9.81*dt*dt;
  floor[i]=bed(q.x,q.z)+c.r;
 }
 // Alternate sweep direction. Forward-only projection makes one end sag
 // under load even when the other end is held at the same height.
 for(let pass=0;pass<12;pass++){
  for(let j=0;j<N;j++){
   const i=pass%2?N-1-j:j;
   const a=p[i],b=p[i+1],d=delta.subVectors(b,a).length();
   if(d<1e-8)continue;
   const ma=+!pins.has(i),mb=+!pins.has(i+1);
   if(!(ma+mb))continue;
   delta.multiplyScalar((d-len)/(d*(ma+mb)));
   if(ma)a.add(delta);
   if(mb)b.sub(delta);
  }
  if(pass%4===3)branchContact(c);
  for(let i=0;i<=N;i++)if(!pins.has(i)&&p[i].y<floor[i])p[i].y=floor[i];
 }
 for(let i=0;i<=N;i++)if(!pins.has(i)&&p[i].y<=floor[i]+.0001)old[i].lerp(p[i],.86);
}

export class BeachCordage{
 constructor(shore){
  this.shore=shore;this.cords=[];this.elapsed=0;this.reactions=new Map();
  this.bed=(x,z)=>shore.sim.sandTerrain?.height(x,z)??shore.land.height(x,z);
 }
 stock(){
  return this.shore.props?.hand?.filter(({st})=>!st.g.harvested&&
   fibreStock(st.tile.items[st.g.itemIndices[0]]?.materialId))??[];
 }
 twist(release){
  const items=this.stock(),{props,sim}=this.shore;
  if(!items.length)return 'Hold a fallen fan frond, loose dune grass or stranded seagrass first.';
  if(items.some(({st})=>st.handles?.size>1))return 'Release these leaves with your other hand first.';
  const {target,radius,carrier}=sim.sphereGrip;
  const p=carrier?.position??target;
  if(p.distanceTo(target)>.35)return 'Bring the hand back to the fibres.';
  const c=makeCord(items,p);
  if(c.r>.015)return 'Too much fibre to twist in one hand. Try a smaller grip.';
  if(c.length<.26)return 'Too little usable fibre. Try a fuller frond.';
  release();
  for(const {st,size} of items)props.consumeFibre(st,size);
  this.cords.push(c);
  sim.sphereGrip=hold(c,0,target,radius,true);
  return c.length.toFixed(2)+' m cord · Both tips in hand · R near a branch winds one end';
 }
 wind(){
  const {props,sim}=this.shore,grip=sim.sphereGrip,h=grip?.cord;
  if(!h||(h.index!==0&&h.index!==N))return 'Pinch a coloured cord tip to wind it.';
  const {c,index}=h,end=index/N;
  const bound=c.wrap[end];
  if(bound){
   const turn=Math.hypot(TAU*bound.radius,2.18*c.r);
   const free=span(c),other=c.wrap[1-end];
   if(grip.target.distanceTo(bound.path.at(-1))>.16+2*bound.radius)
    return 'Bring your hand back to the wrap.';
   const room=axisOf(bound.tile.ellipsoids[bound.i],axis).length()-Math.abs(bound.s);
   if((bound.turns+1)*1.09*c.r>room)return 'No room for another turn on this limb.';
   if(free-turn<Math.max(.12,other?other.path.at(-1).distanceTo(bound.path.at(-1)):0))
    return 'Too little slack to wind another turn.';
   bound.length+=turn;
   windPath(bound,c);c.revision++;
   return span(c).toFixed(2)+' m free · R takes in another turn · U frees the end';
  }
  const w=turnAt(props,c.p[index],c,this.bed);
  if(!w)return 'Bring the tip within 12 cm of an exposed branch.';
  const opposite=c.wrap[1-end],turn=Math.hypot(TAU*w.radius,2.18*c.r);
  if(opposite?.st.g===w.g&&opposite.i===w.i&&Math.abs(opposite.s-w.s)<5*c.r)
   return 'Move the other end clear of the first turns.';
  if(2.18*c.r>axisOf(w.tile.ellipsoids[w.i],axis).length()-Math.abs(w.s))return 'Move the tip towards the middle of the limb.';
  if(c.r*2.2>w.radius)return 'Choose a thicker limb for this cord.';
  // Test the exit point of the proposed winding before spending any length.
  w.length=2*turn;
  const exit=windPath(w,c);
  const available=span(c)-Math.max(.12,opposite?opposite.path.at(-1).distanceTo(exit):0);
  if(available<2*turn)return 'Not enough slack for two turns. Move closer or use a thinner branch.';
  w.st=props._activateGroup(w.key,w.tile,w.g);
  w.st.windings=(w.st.windings??0)+1;
  c.wrap[end]=w;c.revision++;
  if(h.both){h.both=false;h.index=N;}
  else h.release=true;
  return span(c).toFixed(2)+' m free · '+(!h.release?'Carry the other tip to another branch and press R':'Lift the wood to tension the cord · Pinch a wrap and press U to undo');
 }
 undo(){
  const h=this.shore.sim.sphereGrip?.cord;
  if(!h||(h.index!==0&&h.index!==N)||!h.c.wrap[h.index/N])return 'Pinch the turns on a branch first.';
  const w=h.c.wrap[h.index/N];
  if(this.shore.sim.sphereGrip.target.distanceTo(w.path.at(-1))>.16+2*w.radius)
   return 'Bring your hand back to the wrap.';
  unwind(h.c,h.index/N);
  return 'End free · R to wind again';
 }
 depth(ray,limit,angle){
  for(const c of this.cords)for(const path of [c.p,...c.wrap.map(w=>w?.path)])if(path){
   for(let i=1;i<path.length;i++){
    const d=ray.distanceSqToSegment(path[i-1],path[i],rayPoint,closest);
    const s=rayPoint.distanceTo(ray.origin);
    if(d<(c.r+Math.min(.026,s*angle))**2)limit=Math.min(limit,s);
   }
  }
  return limit;
 }
 pinch(p,radius){
  let best=Math.min(radius,.032)**2,result;
  for(const c of this.cords){
   const consider=(q,index)=>{
    const d=q.distanceToSquared(p);
    if(d<best){best=d;result={c,index};}
   };
   for(const [i,w] of c.wrap.entries())if(w)for(const q of w.path)consider(q,i*N);
   for(let i=0;i<N;i++){
    const a=c.p[i],v=delta.subVectors(c.p[i+1],a);
    const t=clamp(closest.subVectors(p,a).dot(v)/(v.lengthSq()||1),0,1);
    consider(closest.copy(a).addScaledVector(v,t),i+Math.round(t));
   }
  }
  if(!result)return false;
  const other=this.shore.sim.beachHands?.parked.sphereGrip?.cord;
  if(other?.c===result.c&&(other.index===result.index||other.both&&result.index===N))return false;
  const {c,index}=result;
  this.shore.sim.sphereGrip=hold(c,index,p,radius);
  return true;
 }
 step(dt){
  if(!this.cords.length)return;
  this.elapsed+=dt;
  if(this.elapsed<1/60-1e-8)return;
  dt=this.elapsed;this.elapsed=0;
  const {sim,props}=this.shore;
  for(const c of this.cords){
   const {pins}=c;
   pins.clear();
   for(const g of [sim.sphereGrip,sim.beachHands?.parked.sphereGrip]){
    const h=g?.cord;if(h?.c!==c||h.release)continue;
    pins.set(h.index,{index:h.index,p:g.target});
    if(h.both)pins.set(N,{index:N,p:g.target});
   }
   for(const [end,w] of c.wrap.entries())if(w){
    if(props.dynamicGroups.get(w.st.key)!==w.st||!w.st.g.indices.includes(w.i)){
     unwind(c,end);continue;
    }
    pins.set(end*N,{index:end*N,p:windPath(w,c),w});
   }
   const bedVersion=sim.sandTerrain?.version??0;
   if(!pins.size&&c.quiet>=20&&bedVersion===c.version)continue;
   c.version=bedVersion;
   constrain(c,dt,this.bed);c.revision++;
   c.quiet=!pins.size&&c.p.every((q,i)=>q.distanceToSquared(c.old[i])<1e-8)?(c.quiet??0)+1:0;
  }
 }
 loads(dt){
  this.reactions.clear();
  for(const c of this.cords){
   c.tension=0;
   const ordered=[...c.pins.values()].sort((a,b)=>a.index-b.index);
   for(let i=1;i<ordered.length;i++)tension(c,ordered[i-1],ordered[i],dt,this.shore);
  }
 }
}

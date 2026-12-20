import {pointLimit,reaction} from './grip-reaction.js';
import {Vector3,Quaternion} from 'three';

// A small chain follows the long axis of each Gaussian stroke. Connect
// strokes at the closest pair of material points, leaving free ends free.
const axis=new Vector3(),v=new Vector3(),q=new Quaternion();
function makeDrape(st){
 const nodes=[],links=[],pieces=[];
 const addLink=(a,b,k,bend=false)=>links.push({a,b,k,bend,length:a.p.distanceTo(b.p)});
 const wash=st.swashHeld;
 for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i],u=new Vector3(e.ax,e.ay,e.az);
  const center=new Vector3(e.cx+(wash?.dx??0),e.cy+(wash?.dy??0),e.cz+(wash?.dz??0));
  const area=Math.PI*Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz);
  const part=[];
  let best=Infinity,join;
  for(let j=0;j<=4;j++){
   const p=center.clone().addScaledVector(u,j*.5-1);
   const n={p,e,area,index:i,t:j*.5-1,last:p.clone(),r:Math.max(.004,Math.hypot(e.nx,e.ny,e.nz))};
   for(const other of nodes){
    const d=p.distanceToSquared(other.p);
    if(d<best){best=d;join=[n,other];}
   }
   if(j)addLink(part[j-1],n,.93);
   if(j>=2)addLink(part[j-2],n,.13*(1-.6*(st.g.treatment?.flake??0)),true);
   part.push(n);
  }
  if(join)addLink(...join,.78);
  nodes.push(...part);
  pieces.push({e,part,u:u.normalize(),b:new Vector3(e.bx,e.by,e.bz),n:new Vector3(e.nx,e.ny,e.nz)});
 }
 return {nodes,links,pieces};
}

export function pinch(st,item,point,radius){
 const drape=st.drape??=makeDrape(st);
 let best=Infinity,nearest;
 item.pins=[];
 for(const n of drape.nodes){
  const d=n.p.distanceTo(point);
  if(d<best){best=d;nearest=n;}
  if(d<=radius)item.pins.push({n,offset:n.p.clone().sub(point)});
 }
 if(!item.pins.length&&nearest)item.pins.push({n:nearest,offset:nearest.p.clone().sub(point)});
}
// A neighbouring tangle hangs from the closest strand, not from the
// cursor. Its internal nodes still respond to gravity and bed contact.
export function tether(leader,other){
 const drape=other.drape=makeDrape(other);
 let best=Infinity,pin,source;
 const pinch=leader.handles.values().next().value.pins[0].n.p;
 for(const n of drape.nodes)for(const a of leader.drape.nodes){
  const d=n.p.distanceToSquared(a.p)+.28*a.p.distanceToSquared(pinch);
  if(d<best){best=d;pin=n;source=a;}
 }
 const origin=source.p.clone();
 const handle={pins:[{n:pin,offset:pin.p.clone().sub(origin)}],grip:{carrier:{position:origin.clone()}}};
 return {origin,source,handle};
}
export function drapeWrack(st,sim,dt,handles=st.handles){
 const {nodes,links,pieces}=st.drape;
 const scale=st.g.mass/(nodes.length*dt*dt);
 for(const n of nodes)n.fixed=false;
 // Loose blades buckle under compression. Use a tension-only XPBD
 // constraint over the clear length, with a softer chord for folds.
 const material=sim.materialWorld?.palette?.get(st.tile.items[st.g.itemIndices[0]].materialId);
 const modulus=(material?.cohesion??12000)*8;
 for(const link of links){
  link.tension??=0;
  const area=Math.min(link.a.area,link.b.area);
  link.alpha=scale*Math.max(.001,link.length)/(link.k*modulus*Math.max(1e-9,area));
 }
 for(const h of handles){
  if(!h.grip.carrier)continue;
  for(const pin of h.pins){
   pin.n.fixed=true;
   (pin.correction??=new Vector3()).setScalar(0);
  }
 }
 const drag=Math.exp(-dt*3.8);
 for(const n of nodes){
  v.subVectors(n.p,n.last).multiplyScalar(drag);
  n.last.copy(n.p);n.p.add(v).addScaledVector(sim.world.gravity,dt*dt);
  if(n.load){
   n.p.addScaledVector(n.load,1/scale);
   n.load.setScalar(0);
  }
  n.floor=sim.matter.groundHeight(sim,n.p.x,n.p.z)+n.r;
  const level=sim.pondSea?.height(n.p.x,n.p.z);
  if(level>n.p.y){
   const flow=sim.pondSea.flow(n.p.x,n.p.z);
   n.p.addScaledVector(v,-Math.min(.82,dt*16));
   n.p.y-=sim.world.gravity.y*.89*dt*dt;
   n.p.x+=flow.x*dt*dt*9;n.p.z+=flow.z*dt*dt*9;
  }
 }
 // Warm start in newtons. Apply the previous multipliers to this
 // prediction exactly once, including the cancelling pin reactions.
 for(let pass=-1;pass<7;pass++){
  for(const link of links){
   const {a,b,alpha,length}=link;
   const d=v.subVectors(b.p,a.p).length();
   if(d<1e-8){link.tension=0;continue;}
   // A warm start cannot pull the two predictions past each other.
   // Short remeshed spans can have very little mass or no preload.
   if(pass<0)link.tension=Math.min(link.tension,.25*scale*d);
   const df=pass<0?link.tension:Math.max(-link.tension,(scale*(d-length)-alpha*link.tension)/(2+alpha));
   if(pass>=0)link.tension+=df;
   v.multiplyScalar(df/(scale*d));
   a.p.add(v);b.p.sub(v);
  }
  // A pin is a point constraint with a bounded multiplier. Even a
  // short strand held at both adjacent nodes can transmit a load.
  for(const h of handles){
   if(!h.grip.carrier)continue;
   const limit=h.st?pointLimit(h)/h.pins.length:Infinity;
   for(const {n,offset,correction} of h.pins){
    v.copy(h.grip.carrier.position).add(offset).sub(n.p).add(correction).clampLength(0,limit/scale);
    n.p.sub(correction).add(v);
    correction.copy(v);
   }
  }
  for(const n of nodes)if(!n.fixed&&n.p.y<n.floor){
   n.p.y=n.floor;n.last.y=n.floor;
   if(pass===6)n.last.lerp(n.p,.65);
  }
 }
 for(const h of handles){
  if(!h.grip.carrier)continue;
  const f=v.setScalar(0);
  for(const pin of h.pins)f.addScaledVector(pin.correction,scale);
  reaction(h,h.grip.carrier.position,f);
 }
 const wash=st.swashHeld;
 for(const {e,part,u,b,n} of pieces){
  const a=part[0].p,c=part[4].p;
  axis.subVectors(c,a).multiplyScalar(.5);
  if(axis.lengthSq()<1e-10)continue;
  q.setFromUnitVectors(u,v.copy(axis).normalize());
  v.addVectors(a,c).multiplyScalar(.5).lerp(part[2].p,.38);
  e.cx=v.x-(wash?.dx??0);e.cy=v.y-(wash?.dy??0);e.cz=v.z-(wash?.dz??0);
  e.ax=axis.x;e.ay=axis.y;e.az=axis.z;
  v.copy(b).applyQuaternion(q);e.bx=v.x;e.by=v.y;e.bz=v.z;
  v.copy(n).applyQuaternion(q);e.nx=v.x;e.ny=v.y;e.nz=v.z;
 }
}

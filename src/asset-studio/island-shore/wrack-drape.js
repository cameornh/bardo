import {contactsFor,projectLeaf} from './leaf-contact.js';
import {pointLimit,reaction} from './grip-reaction.js';
import {Vector3,Quaternion} from 'three';

import {bladeWater,exchangeBlade,leafDensity} from './blade-water.js';
import {bladeContacts,heldEdges} from './blade-contact.js';
export {leafDensity};
const axialStiffness=.93;

// A small chain follows the long axis of each Gaussian stroke. Connect
// strokes at the closest pair of material points, leaving free ends free.
const axis=new Vector3(),v=new Vector3(),q=new Quaternion();
export function makeDrape(st){
 const nodes=[],links=[],pieces=[];
 const addLink=(a,b,k,bend=false)=>links.push({a,b,k,bend,length:a.p.distanceTo(b.p)});
 const wash=st.swashHeld;
 const blades=st.g.frond||st.g.detachedAlgae;
 let joint;
 for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i],u=new Vector3(e.ax,e.ay,e.az);
  const center=new Vector3(e.cx+(wash?.dx??0),e.cy+(wash?.dy??0),e.cz+(wash?.dz??0));
  const area=Math.PI*Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz);
  const part=[];
  if(e.junction>0)joint=pieces[e.junction-1].part[4];
  else if(e.fork)joint=pieces.at(-2).part[4];
  let best=Infinity,join;
  for(let j=0;j<=4;j++){
   // A stroke extends past the two material points for a continuous
   // silhouette. Adjacent strokes on a blade share their material node.
   if(!j&&blades&&joint&&!e.rootStroke){part.push(joint);continue;}
   const p=center.clone().addScaledVector(u,(j*.5-1)/(blades&&!e.blade?1.18:1));
   const n={p,e,area,index:i,t:j*.5-1,last:p.clone(),r:Math.max(e.junction!=null?.0001:.004,Math.hypot(e.nx,e.ny,e.nz))};
   if(!blades||e.rootStroke&&j===0)for(const other of nodes){
    if(blades&&(!other.e.rootStroke||other.t!==-1))continue;
    const d=p.distanceToSquared(other.p);
    if(d<best){best=d;join=[n,other];}
   }
   if(j){
    addLink(part[j-1],n,axialStiffness);
    if(blades)n.arc=(part[j-1].arc??0)+links.at(-1).length;
   }
   if(j>=2)addLink(part[j-2],n,.13*(1-.6*(st.g.treatment?.flake??0)),true);
   part.push(n);
  }
  if(join)addLink(...join,.78);
  if(joint&&part[0]===joint)nodes.push(...part.slice(1));else nodes.push(...part);
  joint=part[4];
  pieces.push({e,part,u:u.normalize(),b:new Vector3(e.bx,e.by,e.bz),n:new Vector3(e.nx,e.ny,e.nz)});
  // Adjacent rays of a fused disc also share tissue along the margin.
  // Keep those material distances under load, with no extra mass.
  if(e.rim)for(let j=0;j<e.rim;j++){
   const a=pieces.at(j-e.rim).part,b=pieces.at((j+1)%e.rim-e.rim).part;
   addLink(a[4],b[4],.76);
   addLink(a[2],b[2],.53);
  }
 }
 return {nodes,links,pieces};
}

export function pinch(st,item,point,radius){
 const drape=st.drape??=makeDrape(st);
 if(st.g.frond&&!st.torn&&!st.holdfast){
  const position=new Vector3(st.g.x,st.g.baseH,st.g.z);
  const pins=[];
  for(const {part,e} of drape.pieces)if(e.rootStroke){
   const n=part[0];pins.push({n,offset:n.p.clone().sub(position)});
  }
  st.holdfast={pins,grip:{carrier:{position}}};
 }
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
function predict(st,sim,dt,handles,water){
 const {nodes,links}=st.drape;
 const leaf=st.g.leaf,grid=leaf&&contactsFor(sim.shore?.props,sim.shore);

 if(st.holdfast)handles=[...handles,st.holdfast];
 const scale=st.g.mass/(nodes.length*dt*dt);
 for(const n of nodes)n.fixed=false;
 // Continuous leaves resist axial compression over a short material
 // interval. Longer chords and tangled wrack can buckle without limit.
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
 const step=dt/(st.drape.dt||dt),drag=Math.exp(-dt*3.8)*step;
 const velocity={};
 st.drape.dt=dt;
 for(const n of nodes){
  if(leaf)(n.start??=new Vector3()).copy(n.p);
  v.subVectors(n.p,n.last).multiplyScalar(leaf?step:drag);
  n.last.copy(n.p);n.p.add(v).addScaledVector(sim.world.gravity,dt*dt);
  if(n.load){
   n.p.addScaledVector(n.load,1/scale);
   n.load.setScalar(0);
  }
  n.floor=sim.matter.groundHeight(sim,n.p.x,n.p.z)+n.r;
  if(st.g.detachedAlgae||st.g.frond){
   const top=sim.shore?.pools?.get(n.p.x,n.p.z)?.rock;
   if(top!=null&&top<=n.last.y+n.r)n.floor=Math.max(n.floor,top+n.r);
  }
  const level=sim.pondSea?.height(n.p.x,n.p.z);
  if(leaf&&!(level>n.p.y-n.r))n.p.addScaledVector(v,drag/step-1);
  if(leaf&&level>n.p.y-n.r){
   const wet=Math.min(1,.5+(level-n.p.y)/(2*n.r));
   velocity.vx=v.x/dt;velocity.vy=v.y/dt;velocity.vz=v.z/dt;
   exchangeBlade(water,n.p,velocity,st.g.mass/nodes.length,n.floor-n.r,level,wet,-sim.world.gravity.y);
   n.p.x+=velocity.vx*dt-v.x;n.p.y+=velocity.vy*dt-v.y;n.p.z+=velocity.vz*dt-v.z;
  }else if(level>n.p.y){
   const flow=sim.pondSea.flow(n.p.x,n.p.z,n.p.y);
   n.p.addScaledVector(v,-Math.min(.82,dt*16));
   n.p.y-=sim.world.gravity.y*.89*dt*dt;
   n.p.x+=flow.x*dt*dt*9;n.p.z+=flow.z*dt*dt*9;
  }
 }
 return {st,handles,grid,scale,modulus,leaf};
}

function project({st,handles,grid,scale,leaf},pass){
 const {nodes,links}=st.drape;
 // Warm start in newtons. Apply the previous multipliers to this
 // prediction exactly once, including the cancelling pin reactions.
  for(const link of links){
   const {a,b,alpha,length}=link;
   const d=v.subVectors(b.p,a.p).length();
   if(d<1e-8){link.tension=0;continue;}
   // A warm start cannot pull the two predictions past each other.
   // Short remeshed spans can have very little mass or no preload.
   if(pass<0)link.tension=Math.max(-.25*scale*d,Math.min(link.tension,.25*scale*d));
   const df=pass<0?link.tension:Math.max(leaf&&!link.bend?-Infinity:-link.tension,(scale*(d-length)-alpha*link.tension)/(2+alpha));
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
  if(grid)for(const n of nodes)if(projectLeaf(grid,n.p,n.r)&&pass===6)n.last.lerp(n.p,.48);
  for(const n of nodes)if(!n.fixed&&n.p.y<n.floor){
   n.p.y=n.floor;n.last.y=n.floor;
   if(pass===6)n.last.lerp(n.p,.65);
  }
}

function finish({st,handles,scale,modulus}){
 for(const h of handles){
  if(!h.grip.carrier)continue;
  const f=v.setScalar(0);
  for(const pin of h.pins)f.addScaledVector(pin.correction,scale);
  reaction(h,h.grip.carrier.position,f);
  if(h===st.holdfast){
   // Peeling starts at the most loaded edge of the common disc.
   // Averaging over the mat would hide opposing shear from two hands.
   const stress=modulus*.052;
   // A fast pull can travel farther than a short strand in one step.
   // Stress propagation through a finite number of solver passes can
   // lag. Even a perfectly straightened strand must bear this strain.
   const root=h.pins.length===1&&h.pins[0].n;
   const taut=root&&handles.some(hand=>hand!==h&&hand.grip.carrier&&hand.pins.some(({n})=>
    n.arc>0&&axialStiffness*modulus*(root.p.distanceTo(n.p)/n.arc-1)>stress&&
    pointLimit(hand)>=root.area*stress));
   if(taut||h.pins.some(p=>p.correction.length()*scale>p.n.area*stress)){
    st.torn=true;st.holdfast=null;
   }
  }
 }
 const wash=st.swashHeld;
 for(const {e,part,u,b,n} of st.drape.pieces){
  const a=part[0].p,c=part[4].p;
  axis.subVectors(c,a).multiplyScalar(.5);
  if(axis.lengthSq()<1e-10)continue;
  q.setFromUnitVectors(u,v.copy(axis).normalize());
  v.addVectors(a,c).multiplyScalar(.5);
  if(st.g.detachedAlgae||st.g.frond){if(!e.blade)axis.multiplyScalar(1.18);}
  else v.lerp(part[2].p,.38);
  e.cx=v.x-(wash?.dx??0);e.cy=v.y-(wash?.dy??0);e.cz=v.z-(wash?.dz??0);
  e.ax=axis.x;e.ay=axis.y;e.az=axis.z;
  v.copy(b).applyQuaternion(q);e.bx=v.x;e.by=v.y;e.bz=v.z;
  v.copy(n).applyQuaternion(q);e.nx=v.x;e.ny=v.y;e.nz=v.z;
 }
}

// A held leaf is driven at hand rate. Free leaves share each physics
// substep so the relative sweep has one time interval and one water mass.
export function advanceBlades(states,sim,dt,handles=[],roots=[],held){
 const water=bladeWater(sim,dt);
 const fits=states.map(st=>predict(st,sim,dt,handles,water));
 const boundaries=heldEdges(sim.shore?.props,held);
 const projectContacts=bladeContacts(states,roots.concat(boundaries));
 for(let pass=-1;pass<7;pass++){
  if(pass>=0)projectContacts();
  for(const f of fits)project(f,pass);
 }
 for(const f of fits)finish(f);
 water?.finish();
}
export function drapeWrack(st,sim,dt,handles=st.handles){
 if(st.g.leaf){
  const props=sim.shore?.props;
  const roots=props?.rootedContacts?.([st],dt)??[];
  return advanceBlades([st],sim,dt,handles,roots,st);
 }
 const f=predict(st,sim,dt,handles);
 for(let pass=-1;pass<7;pass++)project(f,pass);
 finish(f);
}

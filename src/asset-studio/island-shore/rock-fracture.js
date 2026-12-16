// Detached mineral pieces stay in the original tile's edit journal. The
// collision solver, both hands and the renderer all see the same new ids.
import {Vector3} from 'three';
import {bindBedload,looseGrain} from '../shore-bedload.js';
import {attachPoint} from './held-pose.js';
import {grainSample} from './strand-pull.js';

const vec=(e,k)=>new Vector3(e[k+'x'],e[k+'y'],e[k+'z']);
const put=(e,k,v)=>{e[k+'x']=v.x;e[k+'y']=v.y;e[k+'z']=v.z;};

// Cut across the long axis. A thinner crosswise lobe exposes the fresh
// interior, with an off-centre lip on alternating sides of the break.
function shard(e,side,fraction,x,y,z,rotation){
 const a=vec(e,'a').applyQuaternion(rotation),b=vec(e,'b').applyQuaternion(rotation);
 const n=vec(e,'n').applyQuaternion(rotation),center=new Vector3(x,y,z);
 function row(offset,u,v,w,tint){
  const p={r:e.r*tint,g:e.g*tint,b:e.b*tint,rough:.89,maxRange:e.maxRange,
   shoreStone:true,boundR:u.length()+v.length()+w.length(),
   deposit:[u.y,v.y,w.y,-2.38]};
  put(p,'c',center.clone().add(offset));put(p,'a',u);put(p,'b',v);put(p,'n',w);
  return p;
 }
 const along=a.clone().multiplyScalar(fraction);
 const face=along.clone().multiplyScalar(-side*.71);
 const scale=(v,f)=>v.clone().multiplyScalar(f);
 const turn=(v,angle)=>v.clone().applyAxisAngle(n.clone().normalize(),angle);
 const rows=[
  row(new Vector3(),scale(along,.93),scale(b,.81),scale(n,.88),1),
  row(face,turn(scale(b,.79),.14),scale(n,.76),turn(scale(along,.25),.14),1.46),
  row(scale(b,.43*side).addScaledVector(n,.17),turn(scale(along,.82),-.26),turn(scale(b,.5),-.26),scale(n,.63),.87),
  row(scale(b,-.39*side).addScaledVector(n,-.14),turn(scale(along,.81),.33),turn(scale(b,.47),.33),scale(n,.7),1.08)
 ];
 // Small facets interrupt the rim without changing the collision shape.
 for(let i=0;i<9;i++){
  const t=i*2.4+fraction*17,r=.39+.19*Math.sin(i*3.8+side);
  const offset=scale(face,.97+.29*Math.sin(t)).addScaledVector(b,.78*Math.cos(t)).addScaledVector(n,.77*Math.sin(t));
  rows.push(row(offset,turn(scale(b,r*.69),t),turn(scale(along,.24),t),scale(n,r*.55),1.2+.39*Math.cos(3*t)));
 }
 return rows;
}

function record(props,key,cut){
 let edits=props.cuts.get(key);
 if(!edits)props.cuts.set(key,edits=[]);
 edits.push(cut);props.sensoryGrains?.delete(key);props.signature=undefined;
 const samples=props.strandFragments??=new Map();
 if(!samples.has(key))samples.set(key,new Map());
 return samples.get(key);
}

export function replayFracture(tile,cut){
 const parent=tile.groups[cut.id],slots=parent.indices.slice();
 if(cut.flake){
  // Transfer the actual struck lobe. Never leave a duplicate on the shelf.
  const i=cut.index,e=tile.ellipsoids[i];
  const part={...cut.flake,grain:{...cut.flake.grain},id:tile.groups.length,indices:[i],itemIndices:[tile.items.length]};
  parent.indices.splice(parent.indices.indexOf(i),1);parent.mass-=part.mass;
  e.anchor=part;e.shoreStone=true;delete e.scratch;
  tile.groups.push(part);
  tile.items.push({x:e.cx,y:e.cy,z:e.cz,r:part.r,anchor:part,materialId:'coquina-rock',label:'Coquina flake'});
  bindBedload(tile,part);
  return [part];
 }
 const pieces=[];
 for(const [k,part] of cut.parts.entries()){
  const g=k?{id:tile.groups.length,itemIndices:[]}:parent;
  if(k)tile.groups.push(g);
  delete g.manual;delete g.load;delete g.sampleStamp;
  Object.assign(g,part.group,{indices:[],grain:{...part.group.grain}});
  for(const e of part.rows){
   const i=slots.shift()??tile.ellipsoids.length;
   tile.ellipsoids[i]={...e,anchor:g};g.indices.push(i);
  }
  if(!g.itemIndices.length)g.itemIndices.push(tile.items.length);
  tile.items[g.itemIndices[0]]={x:g.x,y:part.rows[0].cy,z:g.z,r:g.r,anchor:g,
   materialId:g.grain.stone,label:g.grain.stone==='coquina-rock'?'Fractured coquina':'Stone fragment'};
  bindBedload(tile,g);
  pieces.push(g);
 }
 return pieces;
}

export function splitStone(shore,s,normal,energy){
 const {props,stones,land,sim}=shore,key=s.tile;
 const tile=props._loadTile(key,land,sim.sandTerrain),g=tile.groups[s.groupId];
 if(!g?.grain?.stone||stones.body(g)!==s)return;
 const old=s.carrier,handles=[...old?.handles??[]],mass=g.mass;
 const e=tile.ellipsoids[g.indices[0]],axis=vec(e,'a').applyQuaternion(s.rotation).normalize();
 // The smaller piece detaches on the struck side. Preserve both the
 // mass-weighted centre and linear momentum in the separation impulse.
 if(axis.dot(normal)<0)axis.negate();
 const ratio=.32+.14*Math.abs(axis.dot(normal));
 const separation=.52*s.length,gen=(s.generation??0)+1;
 const cut={rock:true,id:g.id,parts:[]};
 const mid=new Vector3(s.px,s.floor+s.lift+.5*s.thickness,s.pz);
 const sign=vec(e,'a').applyQuaternion(s.rotation).dot(axis)>0?1:-1;
 for(const k of [0,1]){
  const f=k?ratio:1-ratio,scale=Math.cbrt(f),c=mid.clone().addScaledVector(axis,separation*(k-ratio));
  const grain={...g.grain,length:s.length*scale,thickness:s.thickness*scale,generation:gen};
  const group={x:c.x,z:c.z,baseH:c.y-grain.thickness*.5,r:g.r*scale,mass:mass*f,
   grain,seat:0,shift:0,stoneId:k?s.id+'/'+gen:s.id};
  cut.parts.push({group,rows:shard(e,(k?1:-1)*sign,f,c.x,c.y,c.z,s.rotation)});
 }
 const pieces=replayFracture(tile,cut);
 const sample=record(props,key,cut);
 props.dynamicGroups.delete(key+':'+g.id);props.settledEdits.delete(key+':'+g.id);
 stones.local.delete(s.id);
 // Limit the release energy to a small share of the dissipated work.
 const speed=Math.min(1.25,Math.sqrt(.08*energy*s.invMass/(ratio*(1-ratio))));
 const bodies=pieces.map((part,k)=>{
  sample.set(part.id,grainSample(part));
  const b=stones.track(part,key);
  b.floor=stones.bed(b.x,b.z);b.lift=Math.max(0,part.baseH-b.floor);
  b.invMass=s.invMass/(k?ratio:1-ratio);
  b.vx=s.vx+axis.x*speed*(k-ratio);b.vy=s.vy+axis.y*speed*(k-ratio);b.vz=s.vz+axis.z*speed*(k-ratio);
  b.wx=s.wx;b.wy=s.wy;b.wz=s.wz;b.speed=Math.hypot(b.vx,b.vz);
  b.dropped=true;b.material=b.stone;b.wet=s.wet;
  b.birthX=s.birthX;b.birthZ=s.birthZ;
  return b;
 });
 // Relatch the remaining piece in its own material frame. If two hands
 // were bracing opposite ends, each hand keeps its respective fragment.
 if(handles.length===2&&handles[0].grip.carrier.position.dot(axis)>handles[1].grip.carrier.position.dot(axis))handles.reverse();
 handles.forEach((item,k)=>{
  const part=pieces[k],st=props._activateGroup(key,tile,part),b=bodies[k];
  st.held=true;st.vx=b.vx;st.vy=b.vy;st.vz=b.vz;
  st.swashHeld={travel:0,dx:0,dy:0,dz:0,bedRise:0,lift:0,rotation:b.rotation};
  item.st=st;item.grip.mass=Math.max(.001,item.grip.mass-mass+part.mass);
  stones.carry(part,st);
  attachPoint(item,item.grip,item.grip.carrier.position,item.radius);
 });
 stones.motion.revision++;
}

// Cemented bedrock stays rooted. An impact can detach a raised inclusion
// without moving the bed, leaving a hole in the support and contact sets.
export function chipShelf(shore,shelf,lobe,energy,normal){
 const {key,id}=shelf,{props,land,sim,stones,strandBed}=shore;
 const tile=props._loadTile(key,land,sim.sandTerrain),g=tile.groups[id],i=lobe.i;
 if(!g?.outcrop||!g.indices.includes(i)||!shelf.lobes.includes(lobe))return;
 const e=tile.ellipsoids[i],length=2*vec(e,'a').length(),thickness=2*vec(e,'n').length();
 const grain=looseGrain(length,thickness,2.2,{nx:0,ny:1,nz:0},false);
 grain.stone='coquina-rock';grain.generation=1;
 const mass=2200*Math.PI/6*length*thickness*2*vec(e,'b').length();
 if(mass>=g.mass)return;
 const flake={x:e.cx,z:e.cz,baseH:e.cy-thickness/2,seat:0,shift:0,grain,mass,r:length*.62,stoneId:key+':flake:'+i};
 const cut={rock:true,flake,index:i,id};
 const [part]=replayFracture(tile,cut);
 shelf.lobes.splice(shelf.lobes.indexOf(lobe),1);
 record(props,key,cut).set(part.id,grainSample(part));
 if(strandBed?.records.has(key+':'+id))strandBed.index(key+':'+id,tile,g);
 const s=stones.track(part,key);
 const v=normal.clone().add(new Vector3(0,.35,0)).normalize().multiplyScalar(Math.min(2.3,Math.sqrt(.05*energy/mass)));
 s.invMass=1/mass;s.floor=stones.bed(s.x,s.z);s.lift=Math.max(0,part.baseH-s.floor);
 s.vx=v.x;s.vy=v.y;s.vz=v.z;s.speed=Math.hypot(v.x,v.z);
 s.dropped=true;s.material=s.stone;stones.motion.revision++;
}

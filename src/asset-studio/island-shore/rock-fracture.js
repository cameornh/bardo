// Detached mineral pieces stay in the original tile's edit journal. The
// collision solver, both hands and the renderer all see the same new ids.
import {filmShare} from './contact-film.js';
import {debris} from './work-balance.js';
import {Vector3} from 'three';
import {facePlanes,axes,cutCell,determinant,piece,solidVolume,MIN_VOLUME} from './rock-shape.js';
import {separationEnergy} from './section-mechanics.js';
import {bindBedload,looseGrain} from '../shore-bedload.js';
import {attachPoint} from './held-pose.js';
import {trackRoof} from '../shelter-geometry.js';
import {grainSample} from './strand-pull.js';

const vec=(e,k)=>new Vector3(e[k+'x'],e[k+'y'],e[k+'z']);

const offset=(frame,p)=>new Vector3().addScaledVector(frame[0],p.x).addScaledVector(frame[1],p.y).addScaledVector(frame[2],p.z);
function dimensions(row,volume){
 const [a,b,c]=axes(row).map(v=>2*v.length());
 // A refitted oblique cell can have a large bounding box despite little
 // volume. Keep the swash footprint proportional to material actually left.
 const length=Math.min(Math.max(a,b,c),1.44*Math.cbrt(volume));
 const thickness=Math.min(c,Math.sqrt(volume/length)*1.18);
 return {length,thickness,volume,faceted:!!row.planes};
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
  parent.erosion=(parent.erosion??0)+1;
  let i=cut.index;
  if(cut.remainder){
   tile.ellipsoids[i].planes=cut.remainder;
   i=tile.ellipsoids.push({...cut.row})-1;
  }else parent.indices.splice(parent.indices.indexOf(i),1);
  const e=tile.ellipsoids[i];
  const part={...cut.flake,grain:{...cut.flake.grain},id:tile.groups.length,indices:[i],itemIndices:[tile.items.length]};
  parent.mass-=part.mass;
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

export function splitStone(shore,s,normal,energy,glance,partition,book,cost){
 const {props,stones,land,sim}=shore,key=s.tile;
 const tile=props._loadTile(key,land,sim.sandTerrain),g=tile.groups[s.groupId];
 if(!g?.grain?.stone||stones.body(g)!==s)return;
 const old=s.carrier,handles=[...old?.handles??[]],mass=g.mass;
 const e=tile.ellipsoids[g.indices[0]],frame=axes(e).map(v=>v.applyQuaternion(s.rotation));
 // In a convex body the smaller cap volume cannot exceed the cut
 // area times the diameter. Cull low-energy impacts before clipping.
 const toughness=separationEnergy(sim.materialWorld?.palette?.get(s.stone)??{cutEnergy:300});
 if(!partition&&energy*4*frame.reduce((l,v)=>l+v.length(),0)<MIN_VOLUME*toughness)return;
 const direction=new Vector3(...frame.map(v=>normal.dot(v))).normalize();
 const bevel=glance&&new Vector3(...frame.map(v=>glance.dot(v))).normalize();
 const cells=partition??cutCell(e,direction,null,Infinity,bevel);
 if(!cells){s.tooSmall=true;return;}
 if(!partition){
  cost=cells.area*toughness;
  energy-=cost;
  if(energy<=0)return;
 }
 const {a,b,ratio,whole}=cells,gen=(s.generation??0)+1;
 const axis=offset(frame,b.center.clone().sub(a.center)).normalize();
 const cut={rock:true,id:g.id,parts:[]};
 const mid=new Vector3(s.px,s.floor+s.lift+.5*s.thickness,s.pz);
 for(const [k,cell] of [a,b].entries()){
  const c=mid.clone().add(offset(frame,cell.center.clone().sub(whole.center)));
  const row=piece(e,cell,frame,c);
  const grain={...g.grain,...dimensions(row,cell.volume*determinant(frame)),generation:gen};
  const group={x:c.x,z:c.z,baseH:c.y-grain.thickness*.5,r:row.boundR,mass:mass*(k?ratio:1-ratio),
   grain,seat:0,shift:0,stoneId:k?s.id+'/'+gen:s.id};
  cut.parts.push({group,rows:[row]});
 }
 const pieces=replayFracture(tile,cut);
 const sample=record(props,key,cut);
 props.dynamicGroups.delete(key+':'+g.id);props.settledEdits.delete(key+':'+g.id);
 stones.local.delete(s.id);
 // Limit the release energy to a small share of the dissipated work.
 const speed=Math.min(1.25,Math.sqrt(.08*energy*s.invMass/(ratio*(1-ratio))));
 if(book?.elasticAfter){
  book.remaining+=book.elasticAfter+book.kineticAfter;
  book.elasticAfter=book.kineticAfter=0;
 }
 debris(book,cost,.5*speed**2*ratio*(1-ratio)/s.invMass,mass*Math.min(ratio,1-ratio));
 const bodies=pieces.map((part,k)=>{
  sample.set(part.id,grainSample(part));
  const b=stones.track(part,key);
  if(props.view?.sketchWildlife)trackRoof(b,tile,part);
  b.floor=stones.bed(b.x,b.z);b.lift=Math.max(0,part.baseH-b.floor);
  b.invMass=s.invMass/(k?ratio:1-ratio);
  if(s.film){
   b.film=filmShare(s.film,k?ratio:1-ratio);
   stones.motion?.gels?.coated.add(b);
  }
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
  const host=partition?Number(handles[k].grip.carrier.position.clone().sub(mid).dot(normal)>normal.dot(partition.points[0])):k,part=pieces[host],st=part.manual??props._activateGroup(key,tile,part),b=bodies[host];
  st.held=true;st.vx=b.vx;st.vy=b.vy;st.vz=b.vz;
  st.swashHeld={travel:0,dx:0,dy:0,dz:0,bedRise:0,lift:0,rotation:b.rotation};
  item.st=st;item.grip.mass=Math.max(.001,item.grip.mass-mass+part.mass);
  stones.carry(part,st);
  attachPoint(item,item.grip,item.grip.carrier.position,item.radius);
 });
 stones.motion.revision++;
 return bodies;
}

// Compare the original attachment point with the surviving physical
// half-spaces. A chip elsewhere on the same block leaves the root intact.
export function checkFootings(props,key,tile,parent,i){
 for(const colony of tile.groups){
  if(!colony.fixed||colony.footing?.group!==parent.id||colony.footing.index!==i)continue;
  const e=tile.ellipsoids[i],p=colony.coral.colony;
  const local=new Vector3(p.x-e.cx,p.y-e.cy,p.z-e.cz);
  if(!parent.indices.includes(i)||facePlanes(e).some(f=>f.n.dot(local)>f.d+.0001))
   props.releaseColony(key,tile,colony);
 }
}

// Debit the struck block, then update collision, support and replay from
// the same remaining solid. A second strike can only cut what is left.
export const spallWorkPerVolume=250000;
export function chipShelf(shore,shelf,lobe,energy,normal,local,book){
 const available=energy;
 const {key,id}=shelf,{props,land,sim,stones,strandBed}=shore;
 const tile=props._loadTile(key,land,sim.sandTerrain),g=tile.groups[id],i=lobe.i;
 if(!g?.outcrop||!g.indices.includes(i)||!shelf.lobes.includes(lobe))return;
 const e=tile.ellipsoids[i],frame=axes(e);
 let cut;
 if(e.planes){
  const direction=new Vector3(...frame.map(v=>normal.dot(v))).normalize();
  // Effective spalling work per volume for this weathered bed (J/m³).
  const cells=cutCell(e,direction,local,energy/spallWorkPerVolume);
  if(!cells)return;
  const {a,b}=cells,volume=b.volume*determinant(frame);
  shelf.volume??=g.indices.reduce((v,j)=>v+solidVolume(tile.ellipsoids[j]),0);
  energy-=volume*spallWorkPerVolume;
  const mass=g.mass*(volume/shelf.volume);
  if(!(mass>0&&mass<g.mass))return;
  const c=vec(e,'c').add(offset(frame,b.center)),row=piece(e,b,frame,c);
  const dims=dimensions(row,volume);
  const grain={...looseGrain(dims.length,dims.thickness,2.2,{nx:0,ny:1,nz:0},false),
   ...dims,stone:'coquina-rock',generation:1};
  const flake={x:c.x,z:c.z,baseH:c.y-grain.thickness/2,seat:0,shift:0,grain,mass,r:row.boundR,
   stoneId:key+':flake:'+i+':'+tile.groups.length};
  cut={rock:true,flake,index:i,id,joint:e.joint,row,remainder:a.planes};
  shelf.volume-=volume;
 }else{
  // A separate inclusion in a legacy tile already has its own envelope.
  const length=2*frame[0].length(),thickness=2*frame[2].length();
  const grain=looseGrain(length,thickness,2.2,{nx:0,ny:1,nz:0},false);
  grain.stone='coquina-rock';grain.generation=1;
  const mass=2200*Math.PI/6*length*thickness*2*frame[1].length();
  const toughness=separationEnergy(sim.materialWorld?.palette?.get(grain.stone)??{cutEnergy:300});
  energy-=Math.PI*.25*length*thickness*toughness;
  if(energy<=0||mass>=g.mass)return;
  const flake={x:e.cx,z:e.cz,baseH:e.cy-thickness/2,seat:0,shift:0,grain,mass,r:length*.62,stoneId:key+':flake:'+i};
  cut={rock:true,flake,index:i,id};
 }
 const [part]=replayFracture(tile,cut),mass=part.mass;
 checkFootings(props,key,tile,g,i);
 shore.seat?.(key,tile,g,true);
 if(cut.remainder)stones.motion.rocks.refit(lobe,e);
 else shelf.lobes.splice(shelf.lobes.indexOf(lobe),1);
 cut.formation=g.formation;
 record(props,key,cut).set(part.id,grainSample(part));
 if(strandBed?.records.has(key+':'+id))strandBed.index(key+':'+id,tile,g);
 const s=stones.track(part,key);
 const v=normal.clone().add(new Vector3(0,.35,0)).normalize().multiplyScalar(Math.min(2.3,Math.sqrt(.05*Math.max(0,energy)/mass)));
 debris(book,available-energy,.5*mass*v.lengthSq(),mass);
 s.invMass=1/mass;s.floor=stones.bed(s.x,s.z);s.lift=Math.max(0,part.baseH-s.floor);
 s.vx=v.x;s.vy=v.y;s.vz=v.z;s.speed=Math.hypot(v.x,v.z);
 s.dropped=true;s.material=s.stone;stones.motion.revision++;
}

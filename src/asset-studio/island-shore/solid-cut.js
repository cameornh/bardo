import {Box3,Vector3,Quaternion} from 'three';
import {cellBounds,solidFaces,clipSolid,excavate,grainAxis} from './hull-section.js';
export {solidFaces,clipSolid} from './hull-section.js';
import {area,frontAt,openFront,partition,pieceAt} from './crack-topology.js';
import {separatePlane} from '../fracture.js';
import {releaseWork,rigidEndpoint} from './contact-work.js';
import {resolveBite} from './work-balance.js';
import {spend} from './cutting.js';
import {condition} from './residual-section.js';
import {separationEnergy} from './section-mechanics.js';

const V=(...args)=>new Vector3(...args);

// A knapped flake can have several facets in contact in a single swing.
// Let each find a nearby compatible notch instead of erasing the preceding
// facet's progress. Keep the plane in material coordinates while it moves.
function notchAt(r,n,d,p,front,a,b,travel){
 const list=r.notches??=[];
 const index=list.findIndex(k=>{
  const metres=Math.abs(k.n.dot(p)-k.d)/k.n.clone().divide(r.scale).length();
  if(Math.abs(k.n.dot(n))<=.91||metres>=.004+Math.min(.006,(k.depth??0)*(k.taper??0)))return false;
  if(!k.travel)return true;
  // Collinear cuts from opposite faces or at disjoint positions along
  // the blade must not excavate each other's grooves.
  const x=k.line.dot(a),y=k.line.dot(b);
  const along=front.patches.flatMap(f=>f.points.map(q=>k.travel.dot(q)));
  if(Math.min(...along)>k.start+k.depth+.004||Math.max(...along)<k.start-.004)return false;
  return k.travel.dot(travel)>0&&Math.max(x,y)>k.lo&&Math.min(x,y)<k.hi;
 });
 if(index>=0){
  const [entry]=list.splice(index,1);list.unshift(entry);
  return entry;
 }
 return {n,d,kerf:0,point:p.clone().multiply(r.scale)};
}

// Intersect both finite triangles of the swept ridge with a convex solid.
// A near miss at a corner or a pass beyond an end spends no work.
function overlap(faces,tri){
 let polygon=tri;
 for(const {points,normal} of faces){
  let a=polygon.at(-1),d=normal.dot(points[0]),da=normal.dot(a)-d;
  const next=[];
  for(const b of polygon){
   const db=normal.dot(b)-d;
   if((da>0)!==(db>0))next.push(a.clone().lerp(b,da/(da-db)));
   if(db<=0)next.push(b);
   a=b;da=db;
  }
  if(next.length<3)return;
  polygon=next;
 }
 if(area(polygon)>1e-12)return polygon;
}

export function cutSolid(sim,r,sweeps){
 const shapes=r.field.shapes,rot=new Quaternion().copy(r.body.rotation()),inv=rot.clone().invert();
 const local=p=>p.clone().sub(r.body.translation()).applyQuaternion(inv).divide(r.scale);
 // Test the working edge before a low-work glancing facet of the same flake.
 for(const sweep of sweeps.length>1?sweeps.slice().sort((a,b)=>b.work-a.work):sweeps){
  if(!sweep.work||sweep.budget?.left===0)continue;
  const {old,e,stroke}=sweep;
  const edge=e.b.clone().sub(e.a);
  const normal=edge.clone().cross(stroke);
  if(normal.lengthSq()<1e-16)normal.crossVectors(edge,e.normal);
  if(normal.lengthSq()<1e-16)continue;
  const points=[old.a,old.b,e.b,e.a].map(local),[a,b,c,f]=points;
  // Both swept triangles lie in this box, including the original edge.
  // Keep traversal order and let clipping decide every possible hit.
  const bounds=new Box3().setFromPoints(points).expandByScalar(1e-8);
  for(const shape of shapes){
   const faces=solidFaces(shape);
   if(!faces.length||!bounds.intersectsBox(cellBounds(faces)))continue;
   const polygon=overlap(faces,[a,b,c])??overlap(faces,[a,c,f]);
   if(!polygon)continue;
   const point=polygon.reduce((p,x)=>p.add(x),V()).divideScalar(polygon.length);
   const n=normal.clone().applyQuaternion(inv).multiply(r.scale).normalize();
   const d=n.dot(point);

   const initial=clipSolid(shapes,n,d,r.scale);
   if(!initial)continue;
   const hit=point.clone().multiply(r.scale),front=frontAt(initial,hit);
   const motion=stroke.clone().applyQuaternion(inv).normalize();
   if(!front)continue;
   const mark=notchAt(r,n,d,point,front,f.clone().multiply(r.scale),c.clone().multiply(r.scale),motion);
   const section=mark.n===n?initial:clipSolid(shapes,mark.n,mark.d,r.scale);
   if(!section)continue;
   const cut=section===initial?front:frontAt(section,hit,.012);
   if(!cut)continue;
   const price=({patches})=>patches.reduce((sum,{shape,size})=>{
    const material=sim.materialWorld.palette.get(shape.materialId);
    const left=condition(r,shape,mark.point)();
    return sum+size*separationEnergy(material,motion.getComponent(grainAxis(shape)))*Math.max(.05,left);
   },0);
   const required=price(cut),contact=point.clone().multiply(r.scale).applyQuaternion(rot).add(r.body.translation());
   const work=spend(sweep,required-mark.kerf,contact);
   if(!work&&mark.kerf<required)continue;
   const stand=r.isPlant&&sim.stand?.active.get(r.instance.id);
   if(stand)stand.cut=true;
   if(r.notches[0]!==mark)r.notches.unshift(mark);
   const prior=mark.kerf;
   mark.kerf+=work;
   r.kerf=Math.max(r.kerf??0,mark.kerf/required);
   if(mark.kerf>=required-1e-8){
    const {geometry,side}=openFront(r,section,cut.patches);
    r.notches.splice(r.notches.indexOf(mark),1);
    resolveBite(sweep,-prior);
    separatePlane(sim,r,geometry,side);
    return true;
   }
   const removed=bite(r,mark,sweep,inv,local,cut,price);
   let chipMass=0;
   if(removed){
    const {geometry,hosts,side}=partition(r,...removed.halves);
    const slots=r.notches;
    const pieces=separatePlane(sim,r,geometry,side);
    // The stored work is at the root of the groove, not in the chip.
    const hostGroups=geometry.slice(0,hosts);
    for(const [i,rec] of pieces.entries()){
     rec.notches=slots.filter(k=>pieceAt(hostGroups,k.point,r.scale)===i);
     rec.weakSections=rec.notches.filter(m=>m.depth);
     if(rec.notches.includes(mark))rec.kerf=mark.kerf/required;
     if(i>=hosts){rec.offcut=true;chipMass+=rec.mass;}
    }
    const outward=mark.travel.clone().applyQuaternion(rot).negate();
    for(const chip of pieces.slice(hosts)){
     const pos=chip.body.worldCom();
     const host=pieces[pieceAt(hostGroups,sim.localPoint(r,V().copy(pos)),r.scale)];
     releaseWork(rigidEndpoint(chip.body,pos,outward),rigidEndpoint(host.body,pos,outward),removed.release*chip.mass/chipMass);
    }
   }
   resolveBite(sweep,mark.kerf-prior,removed?.release,chipMass);
   return false;
  }
 }
 return false;
}

// A finite wedge advancing from the exposed edge. Use material metres
// throughout, including under nonuniform scale. Leave work below chip
// resolution in the local crack instead of creating tiny rigid bodies.
function bite(r,mark,sweep,inv,local,cut,price){
 const scale=r.scale,shapes=r.field.shapes;
 const normal=mark.n.clone().divide(scale).normalize();
 if(!mark.travel){
  const a=local(sweep.e.a).multiply(scale),b=local(sweep.e.b).multiply(scale);
  const line=b.clone().sub(a).projectOnPlane(normal).normalize();
  const travel=line.clone().cross(normal);
  if(travel.dot(sweep.stroke.clone().applyQuaternion(inv))<0)travel.negate();
  if(travel.lengthSq()<.99)return;
  const across=cut.patches.flatMap(f=>f.points.map(p=>p.dot(travel)));
  Object.assign(mark,{line,travel,start:Math.min(...across),depth:0,lo:line.dot(a),hi:line.dot(b),
   taper:Math.min(.6,Math.tan((sweep.e.angle??.34)/2))});
 }
 const {line,travel,start,lo,hi,taper}=mark;
 const limit=Math.max(...cut.patches.flatMap(p=>p.points.map(x=>x.dot(travel))));
 const reach=Math.min(limit,Math.max(...[sweep.e.a,sweep.e.b].map(p=>local(p).multiply(scale).dot(travel))))-start;
 const step=.003;
 if(reach-mark.depth<step||shapes.length>48)return;
 function plane(axis,d){
  const n=axis.multiply(scale),length=n.length();
  return {n:n.divideScalar(length),d:d/length};
 }
 const offset=mark.d/mark.n.clone().divide(scale).length();
 const planes=[plane(line.clone(),hi),plane(line.clone().negate(),-lo),plane(travel.clone().negate(),-start)];
 let best,low=mark.depth,high=reach;
 for(let i=0;i<9&&high-low>=step;i++){
  const depth=low+Math.max(1,Math.floor((high-low)/step*.5))*step;
  const walls=[-1,1].map(sign=>plane(normal.clone().multiplyScalar(sign).addScaledVector(travel,taper),
   sign*offset+taper*(start+depth)));
  const trial=excavate(shapes,[...planes,...walls],scale,cut.patches);
  if(!trial){low=depth;continue;}
  const cost=price(trial),release=Math.min(.025*cost,.5*trial.volume*500);
  if(cost+release>mark.kerf){high=depth-.5*step;continue;}
  best={...trial,cost,release,depth};low=depth;
 }
 if(!best||best.volume<1e-7)return;
 mark.depth=best.depth;
 mark.kerf-=best.cost+best.release;
 return best;
}

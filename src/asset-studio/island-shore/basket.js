import {Vector3 as V,Quaternion,Matrix4} from 'three';
import {posedLobe,overlapsLobe} from './prop-contact.js';
import {attachPoint,detachPoint} from './held-pose.js';
import {pinchCord} from './stock-contact.js';
import {wear} from './stock-heat.js';
import {patchLoads} from '../particle-heat.js';
import {bindWalls} from './case-contact.js';

const up=new V(0,1,0),tau=Math.PI*2;
function triad(e){
 const a=new V(e.ax,e.ay,e.az).normalize(),b=new V(e.bx,e.by,e.bz).normalize();
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a,b,a.clone().cross(b)));
}

// Map a square plait to a circular foot. Equal distances along the
// boundary give equal angular spacing of the stakes. Each stake is the
// end of a reed that crosses the entire floor and rises on the far side.
function polar(u,v){
 return Math.abs(u)>Math.abs(v)?(u<0?Math.PI:0)+Math.PI/4*v/u:
  v===0?0:(v<0?-1:1)*Math.PI/2-Math.PI/4*u/v;
}

export function weaveBasket(g,{r,h,angle},emit,rand){
 const n=5,count=4*n,pitch=tau/count,foot=.76*r;
 const gauge=Math.min(.038*r,.048*h),rows=Math.floor((h-3.5*gauge)/(2.04*gauge));
 const low=3.5*gauge,step=(h-low)/rows;
 const radial=(a,y,offset=0)=>{
  const d=foot+(r-foot)*Math.max(0,y-2*gauge)/(h-2*gauge)+offset;
  return new V(d*Math.cos(a+angle),y,d*Math.sin(a+angle));
 };
 const strands=g.weave=[];
 let length=0;
 function reed(path,tone,center=-1){
  const strand={slots:[],points:path.map(p=>p.toArray()),gauge,length:0};
  strands.push(strand);
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],d=b.clone().sub(a),p=a.clone().lerp(b,.5);
   const width=new V().crossVectors(Math.abs(d.y)>.96*d.length()?new V(1,0,0):up,d).setLength(gauge);
   const normal=d.clone().cross(width).setLength(gauge);
   strand.length+=a.distanceTo(b);
   emit(p.x,p.y,p.z,[...d.setLength(.5*d.length()+.68*gauge).toArray(),...width.toArray(),...normal.toArray()],tone);
   strand.slots.push(g.indices.at(-1));
   // Use the horizontal span through the centre as the moving pivot.
   if(i===center)g.indices.unshift(g.indices.pop());
  }
  length+=strand.length;
 }
 const coord=i=>(2*i+1)/n-1;
 for(let axis=0;axis<2;axis++)for(let j=0;j<n;j++){
  const path=[];
  const at=t=>axis?polar(coord(j),t):polar(t,coord(j));
  function stake(hand){
   const a=at(hand);
   const p=[radial(a,2.25*gauge)];
   const spans=Math.ceil(h/(6*gauge));
   for(let k=1;k<spans;k++)p.push(radial(a,low+(h-low)*k/spans));
   p.push(radial(a,h+gauge*(.4+rand())));
   path.push(...(hand<0?p.reverse():p));
  }
  stake(-1);
  let center;
  for(let i=0;i<n;i++){
   const y=gauge*(2.32+((i+j+axis)%2?-1:1)*1.32);
   for(const t of i===2&&j===2?[-.10,.10]:[coord(i)]){
    const a=at(t)+angle,d=foot*Math.max(Math.abs(t),Math.abs(coord(j)));
    if(!axis&&i===2&&j===2&&t>0)center=path.length;
    path.push(new V(d*Math.cos(a),y,d*Math.sin(a)));
   }
  }
  stake(1);
  reed(path,.60+.32*rand(),center);
 }
 // Open courses with staggered seams. Alternate which side of each
 // stake bears against the crossing, then reverse on the next course.
 for(let k=0;k<rows;k++){
  const y=low+step*(k+.5),start=(k*7)%count,path=[];
  for(let j=0;j<count;j++){
   const i=(start+j)%count;
   const offset=(i+k)%2?-2.44*gauge:3.18*gauge;
   if(!j)path.push(radial((i-.42)*pitch,y,offset));
   path.push(radial(i*pitch,y,offset));
   if(j===count-1)path.push(radial((i+.42)*pitch,y,offset));
  }
  reed(path,(k===1||k===rows-2?.55:1)*(.85+.28*rand()));
 }
 return {volume:length*Math.PI*gauge*gauge,area:tau*gauge*length};
}

// The undisturbed basket can sleep as one compound of the actual spans.
// On a finger grab resolve its individual rods in the current rigid pose.
// The journal stores a change of resolution, never a cut at a crossing.
export function resolveWeave(tile,{group,origin,frame}){
 const g=tile.groups[group],q=new Quaternion().fromArray(frame),base=new V().fromArray(origin);
 const reeds=[];
 for(const {points,slots,gauge,length} of g.weave){
  const id=tile.groups.length,index=tile.items.length;
  const mass=270*Math.PI*gauge*gauge*length;
  const part={x:base.x,z:base.z,baseH:base.y,r:g.r,id,mass,weaveSource:group,indices:slots.slice(),itemIndices:[index],
   cord:{points:points.map(p=>new V(...p).applyQuaternion(q).add(base).toArray()),radius:gauge,bend:4,twist:8},
   sections:[{id:0,parent:-1,index,mass,area:tau*gauge*length,lobes:slots.slice()}]};
  for(const i of slots){
   const e=tile.ellipsoids[i];
   e.anchor=part;e.movingPart=undefined;
  }
  tile.groups.push(part);
  tile.items.push({x:base.x,y:base.y,z:base.z,r:g.r,anchor:part,materialId:'reed-husk',label:'Basket reed'});
  reeds.push(part);
 }
 g.spent=true;g.mass=0;g.indices=[];g.sections=[];g.walls.length=0;
 delete g.load;delete g.grain;
 return reeds;
}

// A second hand can pick out a weft while the first braces the side.
// Keep just the strands intersecting the original palm, in the same grip.
function transferPalm(handle,reeds,mass){
 const {grip,radius}=handle,p=grip.carrier.position;
 const held=[];
 for(const part of reeds){
  const st=part.manual;
  if(!part.indices.some(i=>overlapsLobe(st.tile.ellipsoids[i],p,radius)))continue;
  const item={st,size:1,offset:new V()};
  st.held=true;
  attachPoint(item,grip,p,radius);
  pinchCord(item,p,radius);
  held.push(item);
 }
 detachPoint(handle);
 grip.points.splice(grip.points.indexOf(handle),1,...held);
 grip.mass=Math.max(.001,grip.mass-mass+held.reduce((m,h)=>m+h.st.g.mass,0));
}

export function pinchWeave(props,target,slot,point){
 const stones=props.view.sea?.stones,sim=props.view.activePhysics;
 for(const [key,tile] of props.tiles){
  if(tile.groups[target.id]!==target||target.spent)continue;
  const handles=[...target.manual?.handles??[]],mass=target.mass;
  if(target.manual?.held&&!handles.length)continue;
  props.grainPose(target,tile,props.land,props.sand);
  const pivot=target.walls[0],world=posedLobe(pivot,0,{});
  const local=target.manual?.origEllipsoids[0].vals??pivot;
  const q=triad(world).multiply(triad(local).invert());
  const base=new V(world.cx,world.cy,world.cz).sub(new V(local.cx-target.x,local.cy-target.baseH,local.cz-target.z).applyQuaternion(q));
  const weave={group:target.id,origin:base.toArray(),frame:q.toArray()};
  const body=stones?.body(target),fuel=target.sections[0];
  const journal=props.cuts.get(key)??[];
  journal.push({weave});props.cuts.set(key,journal);
  const id=key+':'+target.id;
  props.dynamicGroups.delete(id);props.settledEdits.delete(id);
  const reeds=resolveWeave(tile,weave);
  if(body){
   bindWalls(body,target);
   body.carrier=null;body.held=false;
  }
  const heat=sim.materialWorld?.lightning?.sites;
  const old=heat?.get('stock/'+key+'/'+fuel.index);
  if(old)heat.delete(old.key);
  let closest=Infinity,selected;
  for(const part of reeds){
   const section=part.sections[0];
   if(fuel.fuel!=null)wear(tile,part,section,fuel.fuel,fuel.charFuel,false,fuel.moisture);
   const st=props._activateGroup(key,tile,part);
   props._applyGroupTransform(st);
   if(body){
    const spin=new V(body.wx,body.wy,body.wz);
    st.line.rod.vel.forEach((v,i)=>v.subVectors(st.line.rod.p[i],base).crossVectors(spin,v).add(new V(body.vx,body.vy,body.vz)));
    for(const e of st.line.rod.edges)e.omega.copy(spin);
   }
   if(old){
    const s=sim.materialWorld.target(sim,{propGroup:part,point});
    if(s){
     s.h=old.h;s.t=old.t;
     for(const field of ['water','bulkWater',...patchLoads])if(old[field]!=null)
      s[field]=old[field]*section.mass/fuel.mass;
    }
   }
   props._savePose(st);
   for(const i of part.indices){
    const e=tile.ellipsoids[i];
    const gap=i===slot?-1:Math.hypot(point.x-e.cx,point.y-e.cy,point.z-e.cz);
    if(gap<closest){closest=gap;selected=part;}
   }
  }
  for(const handle of handles)transferPalm(handle,reeds,mass);
  delete target.manual;
  props.signature=undefined;
  return selected;
 }
}

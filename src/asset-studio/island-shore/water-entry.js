// Approximate the broad face of a freely moving oblate body by an ellipse.
// The short axis belongs to the source geometry (including wrist tilt).
// The running swash quaternion rotates that frame into world coordinates.
import {Vector3} from 'three';
import {fluidImpulse,pressure} from '../animal-water.js';
const normal=new Vector3();

export function faceNormal(s,e,parts){
 // Compound shells and clusters can have thin walls and a deep profile.
 // Project all their lobes onto the candidate short axis once per release.
 const n=s.face??=new Vector3();
 if(e&&Math.hypot(e.nx,e.ny,e.nz)>1e-8)n.set(e.nx,e.ny,e.nz);
 else n.set(-s.slopeX||0,1,-s.slopeZ||0);
 n.normalize();
 s.hullDepth=s.thickness;
 if(!parts||parts.length<2)return;
 let low=Infinity,high=-Infinity;
 for(const {source:p} of parts){
  const dot=k=>n.x*p[k+'x']+n.y*p[k+'y']+n.z*p[k+'z'];
  const c=dot('c'),r=Math.hypot(dot('a'),dot('b'),dot('n'));
  low=Math.min(low,c-r);high=Math.max(high,c+r);
 }
 s.hullDepth=Math.max(s.thickness,high-low);
}

function displaced(f){return f*f*(3-2*f);} // fraction of an ellipsoid
const edgeDrag=ratio=>.035+1.05*ratio;
const faceDrag=(ratio,k=1)=>k*1.85*(1-ratio*ratio);

// Fully immersed, broad face horizontal. Balance the submerged weight
// with the continuous limit of the same two pressure terms used below.
export function broadsideSpeed(length,thickness,mass,relativeDensity){
 const ratio=Math.min(1,thickness/length),area=Math.PI*.75*length*length/4;
 const weight=mass*9.81*(1-1/relativeDensity);
 return Math.sign(weight)*Math.sqrt(Math.abs(weight)/(.5*1025*area*(edgeDrag(ratio)+faceDrag(ratio))));
}

export function waterPressure(s,depth,flow,dt,cell){
 if(!s.face)faceNormal(s);
 const n=normal.copy(s.face);
 if(s.rotation)n.applyQuaternion(s.rotation);
 const h=s.hullDepth,L=s.length;
 // The waterline cuts a circular segment in normalized face coordinates.
 const span=s.verticalSpan??Math.hypot(h*n.y,L*Math.hypot(n.x,n.z));
 const f=Math.min(1,Math.max(0,depth/span));
 const t=1-2*f;
 const area=f===1?1:(Math.acos(t)-t*Math.sqrt(1-t*t))/Math.PI;
 const x=s.vx-flow.x,y=s.vy-(flow.y||0),z=s.vz-flow.z;
 const vn=n.x*x+n.y*y+n.z*z;
 const speed=Math.hypot(x,y,z);
 // Dynamic pressure times wetted area, with normal coefficient proportional
 // to the sine of incidence. Integrate normal and edge resistance implicitly
 // in the fluid frame so neither can add energy or reverse slip.
 const ratio=Math.min(1,h/L);
 const k=.5*1025*dt*speed*area*s.invMass*(Math.PI*.75*L*L/4);
 const edge=1/(1+k*edgeDrag(ratio));
 const face=1/(1+faceDrag(ratio,k));
 const loss=vn*(1-face);
 const vx=flow.x+edge*(x-n.x*loss);
 const vy=(flow.y||0)+edge*(y-n.y*loss);
 const vz=flow.z+edge*(z-n.z*loss);
 if(cell)fluidImpulse(s,1/s.invMass,cell,vx-s.vx,vy-s.vy,vz-s.vz,1-edge*face);
 else {s.vx=vx;s.vy=vy;s.vz=vz;}
 return displaced(f);
}

// Loose objects outside the rolling solver use the same pressure law.
// Each lobe presents an equal-area face normal to its thinnest axis.
// Divide displaced volume by lobe volume, so adding detail to a compound
// shape does not multiply its weight or its Archimedes force.
function facets(st){
 const parts=[];
 let volume=0;
 for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i];
  if(!e||e.spent||e.severed)continue;
  const a=Math.hypot(e.ax,e.ay,e.az),b=Math.hypot(e.bx,e.by,e.bz),c=Math.hypot(e.nx,e.ny,e.nz);
  const h=Math.min(a,b,c);
  if(!(h>0))continue;
  const v=4*Math.PI/3*a*b*c;
  parts.push({e,v,axis:h===a?'a':h===b?'b':'n',length:2*Math.sqrt(a*b*c/(.75*h)),hullDepth:2*h});
  volume+=v;
 }
 return {parts,volume,face:new Vector3()};
}

export function immerseLoose(st,water,bed,dt,gravity,density){
 const {g}=st,sea=water.ctx.sea;
 if(!(g.mass>0))return;
 const s=st.immersion??=facets(st);
 const rho=g.grain?.relativeDensity*1000||density||g.mass/s.volume;
 const ox=st.swashHeld?.dx??0,oy=st.swashHeld?.dy??0,oz=st.swashHeld?.dz??0;
 s.invMass=1/g.mass;
 // Sum support across the whole object before applying any drag.
 for(const part of s.parts){
  const {e,v}=part;
  part.cell=null;
  const x=e.cx+ox,y=e.cy+oy,z=e.cz+oz,level=sea.height(x,z);
  const radius=Math.hypot(e.ay,e.by,e.ny);
  if(!(level>y-radius))continue;
  const bottom=bed(x,z);
  if(level<=bottom)continue;
  const flow=sea.flow?.(x,z,Math.min(y,level));
  const cell=water.at(x,z,level,bottom,flow);
  if(!cell)continue;
  part.cell=cell;part.depth=level-y+radius;part.span=2*radius;
  const wet=displaced(Math.min(1,part.depth/part.span));
  const rise=gravity*dt*wet*(1000/rho)*(v/s.volume);
  pressure(cell,g.mass*rise);
  st.vy+=rise;
 }
 for(const part of s.parts){
  const {cell,e,axis}=part;
  if(!cell)continue;
  s.face.set(e[axis+'x'],e[axis+'y'],e[axis+'z']).normalize();
  s.length=part.length;s.hullDepth=part.hullDepth;s.verticalSpan=part.span;
  s.vx=st.vx;s.vy=st.vy;s.vz=st.vz;
  waterPressure(s,part.depth,{x:cell.u,y:cell.v,z:cell.w},dt,cell);
  st.vx=s.vx;st.vy=s.vy;st.vz=s.vz;
 }
}

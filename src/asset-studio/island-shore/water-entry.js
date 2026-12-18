// Approximate the broad face of a freely moving oblate body by an ellipse.
// The short axis belongs to the source geometry (including wrist tilt).
// The running swash quaternion rotates that frame into world coordinates.
import {Vector3} from 'three';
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

export function waterPressure(s,depth,flow,dt){
 if(!s.face)faceNormal(s);
 const n=normal.copy(s.face).applyQuaternion(s.rotation);
 const h=s.hullDepth,L=s.length;
 // The waterline cuts a circular segment in normalized face coordinates.
 const span=Math.hypot(h*n.y,L*Math.hypot(n.x,n.z));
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
 const edge=1/(1+k*(.035+1.05*ratio));
 const face=1/(1+k*1.85*(1-ratio*ratio));
 const loss=vn*(1-face);
 s.vx=flow.x+edge*(x-n.x*loss);
 s.vy=(flow.y||0)+edge*(y-n.y*loss);
 s.vz=flow.z+edge*(z-n.z*loss);
 return f*f*(3-2*f); // displaced volume fraction of an ellipsoid
}

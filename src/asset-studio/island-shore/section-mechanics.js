// Common cross section for transverse loading, in metres. Integrate on
// the remaining polygons, including disconnected ligaments around a hole.
import {Vector3} from 'three';

export function section(polygons,normal){
 const origin=new Vector3(),triangles=[];
 let area=0;
 for(const points of polygons){
  const a=points[0];
  for(let i=2;i<points.length;i++){
   const b=points[i-1],c=points[i];
   const da=.5*b.clone().sub(a).cross(c.clone().sub(a)).length();
   if(!da)continue;
   area+=da;triangles.push({points:[a,b,c],da});
   for(const p of [a,b,c])origin.addScaledVector(p,da/3);
  }
 }
 if(area<1e-10)return;
 origin.divideScalar(area);
 const u=new Vector3(Math.abs(normal.x)<.8?1:0,Math.abs(normal.x)<.8?0:1,0).cross(normal).normalize();
 const v=normal.clone().cross(u),corners=[];
 let xx=0,xy=0,yy=0;
 for(const {points,da} of triangles){
  let sx=0,sy=0;
  for(const p of points){
   const d=p.clone().sub(origin),x=d.dot(u),y=d.dot(v);
   sx+=x;sy+=y;corners.push([x,y]);
   xx+=da*x*x/12;xy+=da*x*y/12;yy+=da*y*y/12;
  }
  xx+=da*sx*sx/12;xy+=da*sx*sy/12;yy+=da*sy*sy/12;
 }
 const det=xx*yy-xy*xy;
 if(!(det>0))return;
 // Linear elastic normal stress whose first moments reproduce both
 // bending components. Compression alone cannot open a tensile crack.
 function tension(force,moment){
  const axial=force.dot(normal)/area;
  const a=-moment.dot(v),b=moment.dot(u);
  const dx=(yy*a-xy*b)/det,dy=(xx*b-xy*a)/det;
  let peak=0;
  for(const [x,y] of corners)peak=Math.max(peak,axial+x*dx+y*dy);
  return peak;
 }
 return {area,origin,normal,tension,u,v,xx,xy,yy,corners};
}

// Effective energy per projected area (both new surfaces). Materials
// can supply a measured work of separation or an opening displacement.
export function separationEnergy(material,alignment=0){
 const split=Math.max(0,Math.min(1,material?.fractureGrain??.52));
 const across=material?.cutEnergy??(material?.tensileStrength??5e6)*(material?.crackOpening??.00038);
 return Math.max(.1,across)*Math.max(.14,1-.87*split*alignment*alignment);
}

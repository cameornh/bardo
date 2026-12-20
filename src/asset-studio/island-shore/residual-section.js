// Local section coordinates are metres. Each patch contributes its actual
// centroid and central second moments. Adjacent materials share axial strain
// and curvature, not stress. Keep geometry separate from the live heat field.
import {Vector3} from 'three';
import {section,separationEnergy} from './section-mechanics.js';
import {grainAxis} from './hull-section.js';

const V=(...p)=>new Vector3(...p);
const unit=x=>Math.max(0,Math.min(1,x));

// n=2 Hankinson interpolation. Reuse the transverse/parallel contrast of
// the bond grid. A negative grain parameter describes a weak layer normal.
export function normalStrength(material,cosine){
 const grain=material.fractureGrain??0;
 const weak=grain<0?cosine*cosine:1-cosine*cosine;
 const transverse=1-.72*Math.abs(grain);
 return material.tensileStrength/(1+(1/transverse-1)*unit(weak));
}

function retention(material,s,remaining){
 if(!s)return 1;
 const fuel=s.fuel??1;
 // Fuel includes char. A ring already shrank with mass loss, whereas a
 // collider still occupies its original volume. Never remove that area twice.
 const sound=unit((fuel-(s.charFuel??0))/Math.max(1e-12,remaining));
 const lost=(1-unit(s.lost??0))*(1-unit(s.melt??0));
 const combustible=material.fuelEnergy>0;
 const base=material.initialTemperature??293.15;
 const rise=combustible?Math.max(0,(s.t??base)-base)/Math.max(1,(material.ignitionTemperature??600)-base):0;
 // Smooth estimate for a bulk thermal sample. Strength halves at the
 // onset of pyrolysis. A resolved colder core has its own temperature.
 const thermal=1/(1+rise**4);
 const bound=unit((s.strength??1)/Math.max(1e-12,remaining));
 return Math.min(lost*(combustible?sound:1),bound)*thermal;
}

export function soundFraction(material,site,remaining=1){
 if(!site)return 1;
 const skin=retention(material,site,remaining);
 if(!site.core)return skin;
 const core=site.core;
 return (skin*site.mass+retention(material,core,1)*core.mass)/(core.mass+site.mass);
}

// The two material samples bound a linear field along a connected solid.
// Never use heat from another, disconnected piece of the same material.
export function condition(record,source,p){
 const field=record.field,sites=field?.mapping?.[field.shapes.indexOf(source)];
 if(!sites?.length)return ()=>record.materialStrength??1;
 const [a,b]=sites;
 const d=b&&b.local.clone().sub(a.local);
 const t=d?unit(p.clone().sub(a.local).dot(d)/(d.lengthSq()||1)):0;
 return ()=>soundFraction(a.material,a)*(1-t)+(t?soundFraction(b.material,b)*t:0);
}

export function hullSection(record,palette,patches,normal){
 const parts=[];
 for(const {shape,points} of patches){
  const region=section([points],normal);
  if(!region)continue;
  const material=palette.get(shape.materialId);
  const grain=material.fractureGrain<0?1:grainAxis(shape);
  parts.push({...region,material,cosine:normal.getComponent(grain),condition:condition(record,shape,region.origin)});
 }
 return composite(parts,normal);
}

// An ellipse in the section plane specified by two radius vectors.
// The affine disk formula also handles skew axes and oblique slices.
export function ellipse(origin,a,b,material,cosine=1,condition=()=>1){
 return {area:Math.PI*a.clone().cross(b).length(),origin,a,b,material,cosine,condition};
}

export function composite(patches,normal){
 const origin=V();
 let area=0;
 for(const p of patches){
  if(!(p.area>0))continue;
  origin.addScaledVector(p.origin,p.area);area+=p.area;
 }
 if(area<1e-12)return;
 origin.divideScalar(area);
 const u=V(Math.abs(normal.x)<.8?1:0,Math.abs(normal.x)<.8?0:1,0).cross(normal).normalize();
 const v=normal.clone().cross(u);
 const pieces=patches.map(p=>{
  const r=p.origin.clone().sub(origin),x=r.dot(u),y=r.dot(v);
  const {material:m,cosine:c}=p;
  const strength=Math.max(1e-6,normalStrength(m,c)),modulus=m.youngModulus||strength;
  let {xx,yy,xy}=p,ax,ay,bx,by;
  if(p.a){
   ax=p.a.dot(u);ay=p.a.dot(v);bx=p.b.dot(u);by=p.b.dot(v);
   xx=p.area*(ax*ax+bx*bx)/4;yy=p.area*(ay*ay+by*by)/4;
   xy=p.area*(ax*ay+bx*by)/4;
  }
  return {x,y,xx,yy,xy,ax,ay,bx,by,area:p.area,corners:p.corners,condition:p.condition,
   strength,modulus,price:p.area*separationEnergy(m,Math.sqrt(unit(1-c*c)))};
 });
 return {origin,area,normal,u,v,pieces};
}

// Balance the positive half of a section. Reversing both the half and
// the wrench preserves the sign of tension. A moment is about face.origin.
export function assess(face,force,moment){
 const {u,v,normal,pieces}=face;
 let weight=0,cx=0,cy=0,price=0;
 for(const p of pieces){
  const sound=unit(p.condition());
  p.ratio=0;p.cost=sound*p.price;
  p.e=p.modulus*sound;
  const w=p.e*p.area;
  weight+=w;cx+=w*p.x;cy+=w*p.y;price+=p.cost;
 }
 if(!weight)return {ratio:Infinity,price:0};
 cx/=weight;cy/=weight;
 let xx=0,xy=0,yy=0;
 for(const p of pieces){
  const x=p.x-cx,y=p.y-cy;
  xx+=p.e*(p.xx+p.area*x*x);
  xy+=p.e*(p.xy+p.area*x*y);
  yy+=p.e*(p.yy+p.area*y*y);
 }
 const det=xx*yy-xy*xy;
 const axial=force.dot(normal),sx=-moment.dot(v)-cx*axial,sy=moment.dot(u)-cy*axial;
 const dx=(yy*sx-xy*sy)/det,dy=(xx*sy-xy*sx)/det;
 const shear=Math.hypot(force.dot(u),force.dot(v))/weight;
 let ratio=0;
 for(const p of pieces){
  if(!p.e)continue;
  let peak=0;
  if(p.corners){
   for(const [x,y] of p.corners)peak=Math.max(peak,x*dx+y*dy);
  }else peak=Math.hypot(p.ax*dx+p.ay*dy,p.bx*dx+p.by*dy);
  const strain=axial/weight+(p.x-cx)*dx+(p.y-cy)*dy+peak;
  // Maximum tensile principal stress with mean transverse shear.
  const tension=.5*strain+Math.hypot(.5*strain,shear);
  p.ratio=tension*p.modulus/p.strength;
  ratio=Math.max(ratio,p.ratio);
 }
 return {ratio,price};
}

// The force of the negative half on the positive half is the negative of
// this sum. Evaluate about the section centroid (even for eccentric cuts).
export function wrench(face,loads,reverse=false){
 const force=V(),moment=V(),arm=V();
 for(const {p,f,torque} of loads){
  arm.subVectors(p,face.origin);
  if((arm.dot(face.normal)>1e-10)===reverse)continue;
  force.add(f);moment.add(arm.cross(f));
  if(torque)moment.add(torque);
 }
 if(reverse){force.negate();moment.negate();}
 return {force,moment};
}

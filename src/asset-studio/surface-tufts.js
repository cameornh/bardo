// Short, swept Gaussian strokes rooted in an authored part's surface. The
// deterministic samples live in part space and travel with its pose.
import {Vector3} from 'three';
import {randomSequence} from './family.js';

export function surfaceTufts(part,surface,materials){
 const rows=[],s=part.stamps[0];
 if(!s)return rows;
 const strength=m=>m?.phase==='solid'&&m.opacity>=.98&&!m.fiberLength
  ? (m.fleckAmount??0)*m.roughness*(1-m.metallic):0;
 if(!part.stamps.some(s=>strength(materials.get(s.materialId))>.08))return rows;
 const analytic=part.stamps.length===1&&s.mode==='add'&&(s.shape==='box'||s.shape==='sphere');
 if(!analytic&&!surface?.materials?.length)return rows;
 const size=analytic?Math.min(...s.size):surface.spacing*4;
 const seed=Array.from(part.id).reduce((h,c)=>Math.imul(31,h)+c.charCodeAt(0)|0,17);
 const random=randomSequence(seed),p=new Vector3(),n=new Vector3(),dir=new Vector3(),across=new Vector3();
 const budget=analytic?300:Math.min(420,surface.materials.length);
 for(let i=0;i<budget;i++){
  let material=s.materialId,pigment=s.pigment;
  if(analytic){
   if(s.shape==='sphere'){
    const y=1-2*(i+.5)/budget,phi=i*2.39996323+.09*random(),r=Math.sqrt(1-y*y);
    n.set(r*Math.cos(phi),y,r*Math.sin(phi));p.copy(n);
    n.set(n.x/s.size[0],n.y/s.size[1],n.z/s.size[2]).normalize();
   }else{
    const face=i%6,axis=face>>1,sign=face%2?1:-1;
    n.set(0,0,0).setComponent(axis,sign);p.copy(n);
    let a=random()*2-1;
    if((i%4)<2)a=Math.sign(a)*(1-Math.abs(a)*.055);
    p.setComponent((axis+1)%3,a).setComponent((axis+2)%3,random()*2-1);
   }
   p.set(p.x*s.size[0]+s.position[0],p.y*s.size[1]+s.position[1],p.z*s.size[2]+s.position[2]);
  }else{
   const k=Math.floor((i+random())*surface.materials.length/budget);
   p.fromArray(surface.positions,3*k);n.fromArray(surface.normals,3*k);material=surface.materials[k];
   pigment=surface.pigments?.[k];
  }
  const amount=strength(materials.get(material));
  if(amount<=.08||random()>amount)continue;
  // Comb along the surface. A small outward cant frees the tip at silhouettes.
  dir.set(.81,.22,-.48).addScaledVector(n,-(.81*n.x+.22*n.y-.48*n.z));
  if(dir.lengthSq()<.001)dir.set(-n.z,0,n.x);
  across.crossVectors(n,dir).normalize();
  dir.normalize().addScaledVector(across,.6*(random()-.5)).addScaledVector(n,.36+random()*.62).normalize();
  const length=size*amount*(.055+.12*random());
  p.addScaledVector(n,-length*.14);
  const up=n.clone().addScaledVector(dir,-n.dot(dir)).normalize();
  rows.push({mark:{kind:'dab',materialId:material,...(pigment?{pigment}:{}),root:p.toArray(),axis:dir.toArray(),up:up.toArray(),
   length,width:.13+.10*random(),curl:0}});
 }
 return rows;
}

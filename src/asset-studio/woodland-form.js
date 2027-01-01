import {Vector3,Color} from 'three';

const {sin,cos,PI}=Math;
const radial=a=>new Vector3(cos(a),0,sin(a));
const bark=new Color('#776957');

// The joint centres and wood radii belong to the wind and contact model.
// Subdivide each span inside that envelope. Keep both ends at the joint,
// letting separate longitudinal ridges follow the grain through the bend.
export function flutedWood(part,length,radius,lod,lobe){
 const root=part.joint.parentId==='ground';
 const phase=length*3.1+part.transform.position[0];
 const n=lod?5:root?8:9;
 const grain=lod?0:root?36:radius>.19?15:7;
 const point=t=>{
  const bend=sin(t*PI)*radius;
  return new Vector3(.56*bend*sin(phase+8*t),length*t,.82*bend*cos(phase+9*t));
 };
 const girth=t=>radius*(1.09-.4*t+(root?.32*(1-t)**4:0));
 const ridge=(t,a)=>{
  const r=a+.21*sin(phase+4*t+a)+.33*t;
  return point(t).addScaledVector(radial(r),girth(t)*(.78+.055*sin(a*5+7*t)));
 };
 for(let k=0;k<n;k++){
  const t=(k+.5)/n;
  lobe(point((k-.24)/n),point((k+1.24)/n),(lod?.69:.56)*girth(t),radial(phase),bark,null,0,.98);
  for(let i=0;i<grain;i++){
   const a=phase+2*PI*i/grain;
   const tint=bark.clone().multiplyScalar(.68+.54*(.5+.5*cos(i*13.5+phase+.56*sin(k*4))));
   const w=root?.084:.121;
   lobe(ridge((k-.12)/n,a),ridge((k+1.12)/n,a),girth(t)*w*(1+.27*cos(a*7+phase)),
    radial(a+PI/2),tint,null,0,.86,root?0:.92);
  }
 }
}

// A flexible shoot is one wind hinge. Each lobe in the outer fan
// represents a few adjacent leaves, with a finer terminal flush.
export function branchingSpray(hinge,axis,normal,side,tint,leafLength,lod,lobe){
 const {mark,origin}=hinge,{length:L,width,curl}=mark;
 const at=t=>origin.clone().addScaledVector(axis,t*L).addScaledVector(normal,.48*L*curl*t*t);
 const phase=hinge.index*2.4+origin.y;
 if(mark.id.startsWith('flare-')){
  const n=lod?3:6;
  for(let k=0;k<n;k++){
   const t=(k+.5)/n;
   lobe(at((k-.28)/n),at((k+1.28)/n),L*width*(1-.86*t),side,bark,hinge,0,.9);
  }
  return true;
 }
 if(mark.materialId==='spanish-moss'){
  // A branching hank with a common saddle and ragged, tapering ends.
  // Break up the edge with a few short lateral wisps.
  const n=lod?3:6;
  for(let j=0;j<(lod?1:3);j++){
   const end=j?(.67+.22*cos(phase+j*4)):1;
   const strand=t=>at(t*end).addScaledVector(side,L*(.067*t*(j-1)+.04*sin(t*PI)*cos(phase+j*3+16*t)))
    .addScaledVector(normal,.023*L*t*sin(phase+9*t+j));
   const tone=tint.clone().multiplyScalar(1.2+.3*cos(phase+4*j));
   for(let k=0;k<n;k++){
    const t=(k+.5)/n;
    const w=width*L*(1-.83*t)*(lod?.5:.237);
    const p=strand((k-.18)/n);
    lobe(p,strand((k+1.17)/n),w,side,tone,hinge,.29,.87,j?.65:0,1.28);
    if(!lod&&j!==1){
     const end=p.clone().addScaledVector(axis,.15*L).addScaledVector(side,.075*L*sin(k*7+phase+j*2.4));
     lobe(p,end,w*.32,side,tone,hinge,.36,.76,.69);
    }
   }
  }
  return true;
 }
 if(!mark.id.startsWith('leaf-'))return false;
 // Split the distal shoot into short fans. The end of each fan turns
 // back across the twig so the edge of a crown breaks into leaflets.
 const wood=lod?2:3;
 const atWood=t=>at(t).addScaledVector(side,.064*L*sin(phase+t*8)*sin(t*PI))
  .addScaledVector(normal,-.057*L*sin(2*PI*t))
  .addScaledVector(new Vector3(origin.x,0,origin.z),-.72*Math.max(0,1-t*4));
 for(let i=0;i<wood;i++){
  // The Gaussian extends past its axis endpoints. Inset the basal
  // span so that its support ends inside the fork, even on long shoots.
  const p=atWood(.91*i/wood),q=atWood(.91*(i+1)/wood);
  const start=i?p:p.clone().lerp(q,.23);
  const end=i===0||i===wood-1?q.clone().lerp(p,.16):q;
  lobe(start,end,L*.0059*(1-.65*i/wood),side,bark,hinge,0,.91,0,1.24);
 }
 const fans=lod?3:4;
 for(let j=0;j<fans;j++){
  const t=.45+.46*j/(fans-1);
  const a=phase+j*2.39996;
  const across=side.clone().multiplyScalar(cos(a)).addScaledVector(normal,sin(a));
  const run=axis.clone().addScaledVector(normal,curl*t).normalize();
  const edge=across.clone().cross(run).normalize();
  const span=leafLength+L*width*(.44+.103*cos(j*7.3+phase));
  const base=atWood(t);
  const fan=run.multiplyScalar(.47+t*.42).addScaledVector(across,1.43-t*.96);
  const end=base.clone().addScaledVector(fan,span);
  const leaf=tint.clone().multiplyScalar(.91+.19*sin(j*18.1+phase));
  lobe(base,end,span*(lod?.325:.226),edge,leaf,hinge,.36,.58,0,1.19);
  const node=base.lerp(end,.69);
  for(let k=0;k<(lod?1:3);k++){
   const angle=a+k*2.4;
   const tip=node.clone().addScaledVector(fan,span*.48).addScaledVector(edge,span*.81*cos(angle))
    .addScaledVector(across,span*.64*sin(angle)).addScaledVector(normal,-span*.38);
   const blade=tip.clone().sub(node).cross(normal).normalize();
   const color=tint.clone().multiplyScalar(1+.18*sin(phase+7*j+3*k));
   lobe(node,tip,span*(lod?.277:.181),blade,color,hinge,.32,.49,k===2?.8:0,1.16);
  }
 }
 return true;
}

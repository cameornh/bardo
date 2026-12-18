import {Quaternion,Vector3} from 'three';

// A helical lay attached to the material frames. It gives a visible cue
// for twist and sliding at the crossing without adding collision strands.
const vec=()=>new Vector3();
const center=vec(),radial=vec(),binormal=vec(),tangent=vec(),normal=vec(),across=vec();
const frame=new Quaternion(),start=new Quaternion(),end=new Quaternion();
const straw=[.63,.39,.18],blue=[.054,.32,.38],red=[.66,.14,.047];
export function cordSurface(display,r,byLength=false){
  // A long beach line and its tightly wound turns can differ 30x in
  // segment length. Reserve one sample per edge and distribute the rest
  // by arc length. The original bench keeps its fixed sampling.
  const rings=byLength?9:18;
  const room=Math.floor((display.budget-2)/rings)-r.edges.length;
  const spacing=Math.max(.004,r.arc.at(-1)/Math.max(1,room));
  const [position,cov0,cov1,n,t,color]=display.arrays;
  let count=0;
  function splat(p,axis,face,length,width,depth,rgb,light){
    across.crossVectors(axis,face);
    const o=4*count++,a=length**2,b=width**2,c=depth**2;
    function cov(i,j){return a*axis[i]*axis[j]+b*across[i]*across[j]+c*face[i]*face[j];}
    p.toArray(position,o);position[o+3]=4;
    cov0[o]=cov('x','x');cov0[o+1]=cov('x','y');cov0[o+2]=cov('x','z');cov0[o+3]=.7;
    cov1[o]=cov('y','y');cov1[o+1]=cov('y','z');cov1[o+2]=cov('z','z');
    face.toArray(n,o);axis.toArray(t,o);
    for(let j=0;j<3;j++)color[o+j]=rgb[j]*light;
  }
  if(room<(byLength?1:5*r.edges.length))throw Error('Cord exceeds display budget');
  for(const [i,e] of r.edges.entries()){
    const a=r.p[i],b=r.p[i+1],length=a.distanceTo(b);
    const steps=byLength?Math.max(1,Math.ceil(length/spacing)):6;
    start.copy(e.frame).slerp(r.edges[i-1]?.frame??e.frame,.5);
    end.copy(e.frame).slerp(r.edges[i+1]?.frame??e.frame,.5);
    for(let k=0;k<steps;k++){
      const u=(k+.5)/steps,s=r.arc[i]+u*e.len;
      frame.copy(start).slerp(end,u);
      const tint=s<.055?blue:s>r.arc.at(-1)-.055?red:straw;
      for(let j=0;j<rings;j++){
        const angle=2*Math.PI*(j/rings+s/.095);
        radial.set(Math.cos(angle),Math.sin(angle),0).applyQuaternion(frame);
        binormal.set(-Math.sin(angle),Math.cos(angle),0).applyQuaternion(frame);
        const strand=j*6*Math.PI/rings,crest=.5+.5*Math.cos(strand);
        tangent.set(0,0,1).applyQuaternion(frame).addScaledVector(binormal,byLength?.28:.64).normalize();
        normal.crossVectors(tangent,radial).multiplyScalar(.19*Math.sin(strand)).add(radial).normalize();
        center.lerpVectors(a,b,u).addScaledVector(radial,e.r*(.88+.1*crest));
        splat(center,tangent,normal,length/steps*.59,(byLength?.34:.18)*e.r,(byLength?.12:.07)*e.r,tint,.65+.35*crest);
      }
    }
  }
  for(const i of [0,r.edges.length-1]){
    const edge=r.edges[i];
    normal.set(0,0,i?1:-1).applyQuaternion(edge.frame);
    tangent.set(1,0,0).applyQuaternion(edge.frame);
    splat(i?r.p.at(-1):r.p[0],tangent,normal,.37*edge.r,.37*edge.r,.1*edge.r,i?red:blue,.8);
  }
  display.geometry.instanceCount=display.count=count;
  for(const attr of Object.values(display.geometry.attributes))if(attr.isInstancedBufferAttribute){
    attr.clearUpdateRanges();attr.addUpdateRange(0,count*attr.itemSize);attr.needsUpdate=true;
  }
}

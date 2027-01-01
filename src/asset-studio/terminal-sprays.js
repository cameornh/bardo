import {Color,Vector3} from 'three';
import {leafBase,leafTip,wholeLeaf} from './leaf-faces.js';

const {cos,sin,PI}=Math;
const bark=new Color('#776954'),twig=new Color('#60472f'),petiole=new Color('#976132');
const gold=new Color('#e0aa43'),pollen=new Color('#f2ce72'),green=new Color('#9aad51');
const seed=new Color('#c5331d'),rim=new Color('#ab5b47');
const spiral=2.39996323;

// Smooth, tapering wood. Keep the taper inside the physical section
// and widen the first span of the leader into the root collar.
export function taperedWood(part,length,radius,lod,lobe){
 const leader=part.joint.parentId==='ground';
 const count=leader?13:lod?4:7,phase=length*8;
 const at=t=>new Vector3(radius*.35*sin(PI*t)*sin(phase+t*10),length*t,0);
 const r=t=>radius*(1-.67*t+(leader?.49*(1-t)**14:0));
 for(let k=0;k<count;k++){
  const t=(k+.5)/count;
  lobe(at((k-.24)/count),at((k+1.24)/count),r(t)*.72,new Vector3(1,0,0),bark,null,0,.98);
 }
}

// A terminal shoot is one articulated ribbon in the wind model. Leaves
// alternate along its axis and get closer together near the resting bud.
export function terminalSpray(hinge,axis,normal,side,tint,leafLength,lod,lobe,frame){
 const {mark,origin}=hinge,{length:L,curl}=mark;
 const phase=hinge.index*spiral+origin.y*6;
 const at=t=>origin.clone().addScaledVector(axis,L*t).addScaledVector(normal,.48*L*curl*t*t)
  .addScaledVector(side,.018*L*sin(PI*t)*sin(phase+t*7));
 const tip=at(1);
 const tangent=axis.clone().addScaledVector(normal,.96*curl).normalize();
 const up=side.clone().cross(tangent).normalize();
 const radial=a=>side.clone().multiplyScalar(cos(a)).addScaledVector(up,sin(a));
 const bloom=mark.id.startsWith('bloom-'),fruit=mark.id.startsWith('fruit-');
 if(bloom||fruit){
  hinge.emergence=tip.clone().applyMatrix4(frame);
  const gravity=new Vector3(0,-1,0).transformDirection(frame.clone().invert());
  // Lift the terminal bud out of the rosette. A heavy fruit bends
  // towards the shoot axis as it matures.
  const pole=tangent.clone().addScaledVector(gravity,fruit?.57:-.92).normalize();
  const face=side.clone().cross(pole).normalize();
  const spoke=a=>side.clone().multiplyScalar(cos(a)).addScaledVector(face,sin(a));
  const size=1.06+.1*sin(phase*7);
  const along=h=>tip.clone().addScaledVector(pole,h*size);
  if(bloom){
   const bud=mark.id.startsWith('bloom-bud-');
   if(bud){
    for(let i=0;i<4;i++){
     const angle=phase+i*PI/2;
     const seam=spoke(angle).multiplyScalar(.018*size);
     const edge=spoke(angle+PI/2);
     const p=along(.046).add(seam);
     lobe(along(.008),p,.018*size,edge,i===1?green:tint,hinge,.26,.52);
     lobe(p,along(.093),.016*size,edge,tint,hinge,.25,.46);
    }
    return;
   }
   // Three ranks of fleshy tepals. The older outer rank spreads into a
   // saucer while the inner petals curl up around the cone of stamens.
   const opening=.5+.5*cos(phase*1.8);
   for(let i=0;i<9;i++){
    const rank=Math.floor(i/3),a=phase+2*PI*i/3+rank*1.09+.14*cos(phase+i);
    const reach=size*(.146-.035*rank)*(.79+.28*opening+.08*sin(phase+4*i));
    const rise=size*(.048+.035*rank+.026*(1-opening)+.012*sin(i*5+phase));
    const out=spoke(a),edge=spoke(a+PI/2);
    const p=t=>along(.026+.003*rank).addScaledVector(out,reach*(1.25*t-.25*t*t))
     .addScaledVector(pole,rise*t*t+.02*size*sin(PI*t));
    const count=lod?2:4;
    for(let j=0;j<count;j++){
     const t=(j+.5)/count;
     const width=size*(.015+.032*sin(t*2.69))*(1-.115*rank);
     const ivory=tint.clone().lerp(gold,.29*(1-t)**2);
     lobe(p((j-.16)/count),p((j+1.16)/count),width,edge,ivory,hinge,.56,.24);
    }
   }
   lobe(tip,along(.031),.014*size,side,green,hinge,.14,.95);
   lobe(along(.03),along(.118),.014*size,side,gold,hinge,.18,.95);
   if(!lod)for(let i=0;i<13;i++){
    const ray=spoke(i*spiral+phase),h=.073+.009*cos(i*5);
    lobe(along(.038),along(h).addScaledVector(ray,.023),.0048,ray,pollen,hinge,.25,.86,.74);
   }
   return;
  }
  // Overlapping follicles open along the aggregate. Seeds remain close
  // to their scales on short, fine threads as the fruit ripens.
  const ripe=mark.id.startsWith('fruit-ripe-');
  lobe(along(.014),along(.125),.024*size,side,tint,hinge,.14,.92);
  const n=lod?8:28;
  for(let i=0;i<n;i++){
   const t=(i+.5)/n,a=phase+spiral*i;
   const out=spoke(a),edge=spoke(a+PI/2);
   const h=.019+.127*t,r=(.014+.015*sin(PI*t))*size;
   const top=along(h+.016).addScaledVector(out,r);
   const color=tint.clone().multiplyScalar(1+.24*cos(phase+i*3.2));
   lobe(along(h-.013).addScaledVector(out,r*.61),top,lod?.019:.0107,edge,color,hinge,.16,.79);
   if(ripe&&i%4===2){
    const lip=top.clone().addScaledVector(out,.003);
    const end=lip.clone().addScaledVector(out,.009).addScaledVector(gravity,.016+.009*cos(a));
    if(!lod)lobe(lip,end,.0018,edge,rim,hinge,.28,.86,.74);
    lobe(end,end.clone().addScaledVector(gravity,.012),lod?.008:.005,edge,seed,hinge,.13,.89);
   }
  }
  return;
 }
 const spans=lod?2:4;
 for(let j=0;j<spans;j++){
  const a=at(j/spans),b=at((j+1)/spans);
  // A shoot starts inside its supporting branch even at the thin end.
  if(!j)a.set(0,origin.y,0);
  lobe(a.clone().lerp(b,-.13),b.clone().lerp(a,-.14),
   (.0038+.004*L)*(1-.61*j/spans),side,twig,hinge,0,.86);
 }
 const count=9;
 for(let j=0;j<count;j++){
  const t=(j+.5)/count,a=phase+spiral*j;
  const offset=radial(a);
  const mount=at(1-Math.min(.68,.32/L)*(1-t)**1.45-.011/L);
  // Old blades splay out and dip. The young leaves stand more upright,
  // their adaxial surface facing in toward the bud.
  const tilt=-.72+1.77*t+.21*cos(phase+7*j);
  const run=offset.clone().addScaledVector(tangent,tilt).normalize();
  const upper=tangent.clone().addScaledVector(offset,-tilt).normalize();
  upper.applyAxisAngle(run,.32*sin(phase+4*j));
  const edge=run.clone().cross(upper);
  const len=leafLength*(1.31+.17*cos(j*3.8+phase))*(1-.27*t**5);
  const blade=u=>mount.clone().addScaledVector(run,len*u)
   .addScaledVector(upper,len*(.13*sin(PI*u)-.12*(1-t)*u*u));
  const dye=tint.clone().lerp(green,.68*t**5).multiplyScalar(1+.15*sin(a*3));
  const w=len*(.17+.017*cos(phase+j));
  const face=([base,end,width],part)=>lobe(blade(base),blade(end),w*width,edge,
   dye,hinge,.29,lod?.24:.16,0,lod?1.25:1.14,part);
  if(lod)face(wholeLeaf,1);
  else{
   face(leafBase,1);
   face(leafTip,2);
   lobe(mount,blade(.108),len*.009,edge,petiole,hinge,.16,.88,.87);
  }
 }
}

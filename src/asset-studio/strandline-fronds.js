import {randomSequence} from './family.js';

// A stranded mat rides the wash as one load. Only nearby lobes need individual
// branching thalli. Keep them out of the tile's contact and pickup lists.
const cache=new WeakMap();
export const FROND_RANGE=13;

export function wrackFronds(e){
 const load=e.movingPart.load;
 const old=cache.get(e);
 if(old && old.load===load && old.x===e.cx && old.y===e.cy && old.z===e.cz && old.ax===e.ax && old.az===e.az)return old.parts;
 const parts=[];
 const a=Math.hypot(e.ax,e.ay,e.az),b=Math.hypot(e.bx,e.by,e.bz),h=Math.hypot(e.nx,e.ny,e.nz);
 if(b<.045 || h<.018)return parts;
 const rng=randomSequence(Math.floor(e.r*0x100000000)^Math.floor(e.g*1e8));
 const count=Math.min(22,Math.ceil(a*b*190)+2);
 const scale=Math.min(1,.48+3*b);
 // Coordinates in the sloping bed frame, in metres.
 const at=(u,v,w)=>[
  e.cx+u*e.ax/a+v*e.bx/b+w*e.nx/h,
  e.cy+u*e.ay/a+v*e.by/b+w*e.ny/h,
  e.cz+u*e.az/a+v*e.bz/b+w*e.nz/h
 ];
 function stroke(p,q,width,depth,shade,maxRange){
  const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
  const span=Math.hypot(x,y,z),flat=Math.hypot(x,z);
  if(flat<1e-6)return;
  const cx=p[0]+x*.5,cy=p[1]+y*.5,cz=p[2]+z*.5;
  const source={cx,cy,cz,ax:x*.51,ay:y*.51,az:z*.51,
   bx:-z*width/flat,by:0,bz:x*width/flat,
   nx:-x*y*depth/(flat*span),ny:flat*depth/span,nz:-z*y*depth/(flat*span),
   r:e.r*shade,g:e.g*shade,b:e.b*shade,rough:.91,maxRange,ecoKind:1.375,anchor:e.anchor,matStem:e,
   // Reuse the root-offset attribute so seasonal thinning preserves connections.
   benthic:[cx-e.cx,cy-e.cy+h*.45,cz-e.cz,0]};
  parts.push({source,load,frond:true});
 }
 for(let i=0;i<count;i++){
  const phi=6.283185*rng(),radius=.79*Math.sqrt(rng());
  let u=a*radius*Math.cos(phi),v=b*radius*Math.sin(phi),w=h*(.27-.57*radius);
  let angle=phi+(rng()-.5)*4.5,p=at(u,v,w);
  const curl=(rng()-.5)*1.65,step=scale*(.032+.043*rng()),shade=.72+1.18*rng();
  const range=5+(FROND_RANGE-5)*rng(),lift=scale*(.024+.046*rng());
  const joints=3+Math.floor(2*rng()),start=w;
  for(let j=1;j<=joints;j++){
   angle+=curl+.68*(rng()-.5);
   u+=step*Math.cos(angle);v+=step*Math.sin(angle);
   w=start*(1-j/joints)+lift*Math.sin(Math.PI*j/(joints+.18))-.31*h*j/joints+.012*(rng()-.5);
   const q=at(u,v,w);
   stroke(p,q,(.0058-.002*j/joints)*scale,.0037*scale,shade,range);
   const side=angle+(j%2?1:-1)*(.56+.93*rng()),l=scale*(.032+.046*rng());
   const leaf=at(u+l*Math.cos(side),v+l*Math.sin(side),w+l*(rng()-.34));
   stroke(q,leaf,scale*(.006+.005*rng()),.003*scale,shade*(.74+.62*rng()),range);
   if(rng()<.63){
    const tip=side+(rng()-.5)*2.2;
    const fork=at(u+l*(.54*Math.cos(side)+.55*Math.cos(tip)),
     v+l*(.54*Math.sin(side)+.55*Math.sin(tip)),w+l*(rng()-.3));
    stroke([(q[0]+leaf[0])*.5,(q[1]+leaf[1])*.5,(q[2]+leaf[2])*.5],
     fork,.006*scale,.0028*scale,shade*1.16,range);
   }
   if(rng()<.46){
    const r=scale*(.005+.004*rng());
    stroke(q,at(u+r*Math.cos(side),v+r*Math.sin(side),w+1.8*r),r,r,shade*1.42,range);
   }
   p=q;
  }
 }
 cache.set(e,{parts,load,x:e.cx,y:e.cy,z:e.cz,ax:e.ax,az:e.az});
 return parts;
}

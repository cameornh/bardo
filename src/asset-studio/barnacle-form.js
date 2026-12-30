import {drawResident} from './reef-form.js';
import {porcelainId,drawPorcelain} from './porcelain-form.js';
import {displayBedOffset} from './fauna-contact.js';
import {Vector3 as V} from 'three';

const {sin,cos,min,max}=Math;
// Wall height is measured along the settlement normal. Individuals
// growing in a crowded patch retain a wider, more cylindrical summit.
export function shellFrame(a){
 const n=new V(a.nx,a.ny,a.nz).normalize();
 const u=new V(cos(a.yaw),0,sin(a.yaw));
 u.addScaledVector(n,-n.dot(u));
 if(u.lengthSq()<1e-10)u.set(0,1,0).addScaledVector(n,-n.y);
 u.normalize();
 const v=new V().crossVectors(n,u);
 const r=a.len*.5,h=a.height;
 const lean=.16*a.rank-.05;
 const slender=min(1,max(0,(h/a.len-.57)/.26));
 const shoulder=.557+.133*slender+.2*(a.crowding??0);
 const pos=(x,y,z)=>new V(a.x,a.y,a.z).addScaledVector(u,x*r).addScaledVector(n,(y-.5)*h).addScaledVector(v,z*r);
 return {n,u,v,r,h,pos,lean,shoulder};
}

const links=8;
export const cirrusRadius=(frame,f)=>frame.r*(.041-.029*f);

// Three pairs of rami emerge along the slit. Integrate the tangent down
// each shaft so bending with the stroke doesn't stretch the exposed reach.
// The same paths supply contact, even when the drawing drops fine setae.
export function cirri(a,frame){
 const {pos,lean,h}=frame,out=[];
 if(!(a.plume>0))return out;
 const spread=a.plume,stroke=Math.tanh(a.sweep);
 for(const side of [-1,1])for(let i=-1;i<=1;i++){
  const emergence=min(1,spread*2.65);
  const x=.142*i+.72*lean,z=side*.039*emergence;
  const path=[pos(x,.49,z),pos(x,.49+.32*emergence,z)];
  const step=spread*h*(1.15-.115*i*i+.06*i)/links;
  for(let j=0;j<links;j++){
   const f=(j+.5)/links;
   const bend=f*(1.18*stroke+.48*i+.96*f-.19);
   const flare=side*f*(.84-.27*f+.045*i);
   path.push(path.at(-1).clone()
    .addScaledVector(frame.n,step*cos(bend)*cos(flare))
    .addScaledVector(frame.u,step*sin(bend)*cos(flare))
    .addScaledVector(frame.v,step*sin(flare)));
  }
  out.push(path);
 }
 return out;
}

function drawFan(a,frame,width,out,span){
 const {r,v}=frame,detail=width*a.plume;
 const stride=detail>44?1:detail>15?2:4;
 const hairs=detail>100?3:detail>44?2:0;
 function line(p,q,radius,color,density,soft){
  const before=out.length;
  span(out,p.x,p.y,p.z,q.x,q.y,q.z,radius,...color,density,soft,a.wet,1,.42,0,.08,0);
  if(out.length>before)out[before].micro=true;
 }
 for(const path of cirri(a,frame)){
  for(let j=0;j<=links;j+=stride){
   const p=path[j?j+1-stride:0],q=path[j+1],f=j/links;
   line(p,q,cirrusRadius(frame,f),[.19+.29*f,.092+.225*f,.044+.122*f],.98,.13);
   if(!hairs||j<2)continue;
   const tangent=q.clone().sub(p).normalize();
   const across=tangent.clone().cross(v).normalize();
   for(let k=0;k<hairs;k++){
    const fraction=(k+.3)/hairs;
    const start=p.clone().lerp(q,fraction);
    const reach=a.plume*r*(.037+.129*sin(3.02*(j-1+fraction)/links))*(.94+.076*sin(14.1*j+4.4*k+a.rank*9));
    for(const side of [-1,1]){
     const end=start.clone().addScaledVector(across,side*reach).addScaledVector(tangent,reach*(.43+.58*f));
     line(start,end,r*.0065,[.61,.443,.236],.76,.23);
    }
   }
  }
 }
}

export function drawEncrusters(list,camera,limit,out,oval,span,record,pixels,outside,drawOyster,drawDrill,physical,bed){
 for(const a of list){
  if(!a.alive)continue;
  const distance=camera?Math.hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
  if(distance>limit||distance>14||outside?.(a))continue;
  const width=pixels&&distance?pixels*a.len/distance:100;
  if(width<.48)continue;
  if(a.reefMobile||a.speciesId==='dwarf-sea-hare'||a.speciesId===porcelainId){
   const first=out.length;
   if(a.speciesId!==porcelainId)drawResident(a,width,out,oval);
   else drawPorcelain(a,width,out,oval);
   record?.(a,first,out.length);
   continue;
  }
  if(a.speciesId==='atlantic-oyster-drill'){
   const first=out.length;
   drawDrill(a,width,out,oval,span);
   record?.(a,first,out.length);
   continue;
  }
  if(a.speciesId==='eastern-oyster'||a.crested||a.byssus){
   const first=out.length;
   drawOyster(a,width,out,oval);
   // On soft sediment the displayed triangle can be several centimetres
   // away from the physical footing. Keep both valves together at the
   // plant base, preserving any actual burial and release height.
   if(a.byssus&&!a.hostShell&&!a.carried&&physical&&bed&&physical!==bed){
    const y=physical.height(a.x,a.z);
    const dy=displayBedOffset(bed.height(a.x,a.z),y,a.y-y,.5*a.len);
    for(let i=first;i<out.length;i++)out[i].cy+=dy;
   }
   record?.(a,first,out.length);
   continue;
  }
  const first=out.length,frame=shellFrame(a),{u,v,r,h,shoulder}=frame;
  const shell=oval(out,a.x,a.y,a.z,u.x*r,u.y*r,u.z*r,v.x*r,v.y*r,v.z*r,h/(2*r),
   .82,.759,.62,1,.07,a.wet,.56,0,0,0);
  if(!shell)break;
  shell.micro=true;
  if(width>=3)shell.barnacle=[a.rank,a.openness,shoulder,-11];
  if(width>6&&a.plume>0)drawFan(a,frame,width,out,span);
  record?.(a,first,out.length);
 }
}

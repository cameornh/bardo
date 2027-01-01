import {Vector3 as V} from 'three';
import {sandFilters,ventHeight,hingeHeight,valveAngle} from './burrowing-valves.js';
import {whelkHead,valveEdge,shellPoint,canalTip} from './whelk-forage.js';

const {sin,cos,abs}=Math;
const up=new V(0,1,0),chalk='shell-calc',hide='animal-hide';
const sand=[.72,.59,.41],foot=[.072,.057,.046],mantle=[.31,.154,.069];

// Principal axes and radii are in the same order for contact and display.
// The second in-plane axis of each valve points toward the hinge.
export function sandShellParts(a,detail=true){
 const parts=[],L=a.len,origin=new V().copy(a),c=cos(a.yaw),s=sin(a.yaw);
 const f=new V(c,0,s),side=new V(-s,0,c);
 const at=(u,v,w=0)=>origin.clone().addScaledVector(f,u*L).addScaledVector(up,v*L).addScaledVector(side,w*L);
 function oval(center,l,h,w,color,materialId=chalk,x=f,y=up){
  const part={center,l:l*L,h:h*L,w:w*L,color,materialId,x,y,z:x.clone().cross(y)};
  parts.push(part);
  return part;
 }
 function link(p,q,r,color,material=hide){
  const axis=q.clone().sub(p),l=axis.length()/L;
  if(l<.0001)return;
  axis.normalize();
  const y=axis.clone().cross(abs(axis.y)>.95?side:up).normalize();
  oval(p.clone().lerp(q,.5),.5*l+.38*r,r,r,color,material,axis,y);
 }
 const seed=6.283*a.rank;
 if(a.infauna){
  const {tilt,span,offset,foot:extension,anchor}=a.infauna;
  const {profile}=sandFilters.get(a.speciesId);
  const axis=f.clone().multiplyScalar(cos(tilt)).addScaledVector(up,sin(tilt));
  const dorsal=side.clone().cross(axis);
  const hinge=origin.clone().addScaledVector(dorsal,hingeHeight(a));
  const thick=a.width/L,H=span/L;
  const coat=profile===2?[.76,.568,.303]:[.39,.246,.116];
  for(const k of [-1,1]){
   const angle=-k*valveAngle(a);
   const pivot=v=>v.applyAxisAngle(axis,angle);
   const p=pivot(at(0,0,k*.238*thick).sub(hinge)).add(hinge);
   const shell=oval(p,.53,.53*H,.259*thick,coat,chalk,axis,pivot(dorsal.clone()));
   shell.valve=[-profile-.1-.75*a.rank,seed,k,-11.5];
  }
  if(a.emptyShell)return parts;
  const lip=[.527,.315,.177];
  oval(origin,.418,.326*H,.075*thick,lip,hide,axis,dorsal);
  const edge=new V().copy(valveEdge(a)),port=ventHeight(a);
  for(const k of [-1,1]){
   const r=thick*(k<0?.096:.08);
   const start=edge.clone().addScaledVector(f,k*.104*a.width).addScaledVector(up,-1.7*r*L);
   const end=start.clone().addScaledVector(f,k*.024*a.width*a.extend);
   end.y=port;
   const stem=end.clone().sub(start),l=stem.length()/L;
   const neck=oval(start.clone().lerp(end,.5),.5*l,r,r,lip,hide,stem.normalize(),side);
   if(detail&&a.extend>.04)neck.relief=[k,seed,4,-11.25];
  }
  if(extension>.0001){
   const start=at(-offset/L,-.5*a.height/L+.095*H);
   const end=at(-offset/L,-(.5*a.height+extension)/L);
   const r=sandFilters.get(a.speciesId).radius;
   link(start,end,r*.58,lip);
   oval(end,r*(.58+.5*anchor),r*(.91-.3*anchor),r*(.58+.5*anchor),lip,hide);
  }
  return parts;
 }
 if(a.siphons){
  const hinge=at(-.24,.32),axis=f.clone().multiplyScalar(.8).addScaledVector(up,.6);
  for(const k of [-1,1]){
   const angle=-k*a.openness*(a.emptyShell?.31:.068);
   const rotate=v=>v.clone().applyAxisAngle(axis,angle);
   const p=rotate(at(0,0,k*.148).sub(hinge)).add(hinge);
   const piece=oval(p,.51,.427,.161,[.72,.618,.478],chalk,rotate(f),rotate(up));
   piece.valve=[-1-a.rank,seed,k,-11.5];
  }
  if(!a.emptyShell){
   oval(at(0,-.015),.376,.31,.044,mantle,hide);
   const edge=new V().copy(valveEdge(a)).addScaledVector(up,-.065*L);
   for(const k of [-1,1]){
    const root=edge.clone().addScaledVector(f,k*.041*L);
    const r=k<0?.043:.034;
    const end=root.clone().addScaledVector(up,(.012+.31*a.extend)*L).addScaledVector(f,k*.009*a.extend*L);
    const tube=end.clone().sub(root);
    const length=tube.length()/L;
    const stem=oval(root.clone().lerp(end,.5),.5*length+.014,r,r,[.312,.15,.069],hide,tube.normalize(),side);
    if(detail&&a.extend>.08)stem.relief=[k,seed,4,-11.25];
   }
  }
  return parts;
 }

 // The spire leans back over the broad foot. All earlier whorls share
 // its axis. One full revolution contracts the growing shoulder.
 const axial=d=>new V().copy(shellPoint(a,d));
 const axis=axial(1).sub(axial(0)).normalize();
 const top=axis.clone().cross(side).normalize();
 for(let i=0;i<(detail?5:3);i++){
  const r=.68**i;
  const p=axial(i?.227+.213*(1-.68**(i-1)):0);
  const shell=oval(p,(i?.171:.335)*r,.257*r,.267*r,sand,chalk,axis,top);
  shell.relief=[10+Math.floor(4*a.rank),seed+i*.67,i?1:2,-11.25];
 }
 // Long siphonal canal, flared outer lip and aperture.
 const canal=oval(axial(canalTip+.23),.254,.072,.08,sand,chalk,axis,top);
 canal.relief=[9,seed,1,-11.25];
 // Left of the axis viewed into the aperture with the spire up.
 const lip=axial(-.113).addScaledVector(top,-.113*L).addScaledVector(side,-.081*L);
 const flare=oval(lip,.215,.096,.139,[.792,.552,.302],chalk,axis,top);
 flare.relief=[10,seed,3,-11.25];
 if(a.emptyShell)return parts;
 const reach=a.extend;
 oval(at(.055,-.233),.262+.137*reach,.093,.172,foot,hide);
 if(reach<.02)return parts;
 const head=new V().copy(whelkHead(a));
 link(at(.135,-.17),head,.098,foot);
 oval(head,.084,.056,.093,[.107,.079,.056],hide);
 if(detail){
  const u=a.yaw+a.neck,forward=new V(cos(u),0,sin(u)),right=forward.clone().cross(up);
  for(const k of [-1,1]){
   const root=head.clone().addScaledVector(right,k*.047*L);
   const tip=root.clone().addScaledVector(forward,.135*reach*L)
    .addScaledVector(right,(.078*k+.025*sin(a.phase+k))*reach*L).addScaledVector(up,.073*reach*L);
   link(root,tip,.013,[.138,.087,.052]);
   oval(root.clone().lerp(tip,.43),.015,.016,.015,[.009,.006,.004],'fauna-eye-gloss');
  }
 }
 if(!a.carried&&!a.falling&&a.attention&&(a.state==='prying'||a.state==='feeding'))link(head,new V().copy(a.attention),.028,mantle);
 return parts;
}

export function drawSandShell(a,pixels,out,oval){
 for(const {center:p,x,y,l,h,w,color,materialId,valve,relief} of sandShellParts(a,pixels>13)){
  const e=oval(out,p.x,p.y,p.z,x.x*l,x.y*l,x.z*l,y.x*h,y.y*h,y.z*h,w/h,
   ...color,1,.055,a.wet,materialId===chalk?.43:.31,0,0,0);
  if(!e)break;
  e.materialId=materialId;e.micro=true;e.bedAligned=true;
  if(pixels>4&&valve)e.valve=valve;
  if(pixels>4&&relief)e.relief=relief;
 }
}

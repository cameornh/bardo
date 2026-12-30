import {seahorseFrame,seahorseSpine,eyeSite,dorsalAxis} from './lined-seahorse.js';
import {finOffset} from './gulf-pipefish.js';

const {sin,cos,hypot,tan,PI}=Math;
export const horseForm={trunk:-21,head:-22,tail:-23,eye:-24};
const web=[.59,.527,.309];

// The tail's bending plane is fixed to the body. Cut each end halfway
// between neighbouring directions so adjacent plate edges stay coincident.
export function drawSeahorse(a,pixels,out,oval,visibility){
 const pose=seahorseFrame(a),{body,head,L,dip}=pose,r=a.seahorse;
 const phase=2*PI*(((a.id??0)*.61803398875)%1),wet=a.ashore?0:1;
 function volume(p,q,yaw,width,height,kind,frame,aux){
  const eye=kind===horseForm.eye;
  const e=oval(out,(p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2,
   (q.x-p.x)/2,(q.y-p.y)/2,(q.z-p.z)/2,-sin(yaw)*width*L,0,cos(yaw)*width*L,
   height/width,1,1,1,visibility,.054,wet,eye?.10:.32,0,0,0);
  if(e){
   e.materialId=eye?'fauna-eye-gloss':'smooth-hide';
   e.seaForm={tag:[L,phase,L,kind],frame,aux};
  }
 }
 // Local windows on one surface keep the bounds tight under the jaw.
 // Coordinates in the field are forward, lateral, up in standing heights.
 function section(map,yaw,x,y,z,l,w,h,kind,aux){
  volume(map(x-l,y,z),map(x+l,y,z),yaw,w,h,kind,[x,z,y,0],aux);
 }
 const yaw=a.yaw+r.neck;
 section(body,a.yaw,.002,-.012,0,.11,.066,.155,horseForm.trunk);
 section(body,a.yaw,-.087,.192,0,.087,.051,.128,horseForm.trunk);
 section(body,a.yaw,-.082,.337,0,.09,.052,.085,horseForm.trunk);
 section(head,yaw,.103,.017,0,.159,.072,.097,horseForm.head);
 const nodes=seahorseSpine(a,pose),n=r.tail.length;
 for(let i=0;i<n;i++){
  const p=nodes[n-i],q=nodes[n-i-1];
  const rad=p.r,half=.5*hypot(q.x-p.x,q.y-p.y,q.z-p.z)/L;
  const s=tan(r.tail[i].angle*.5),t=tan((r.tail[i+1]?.angle??0)*.5);
  const margin=Math.max(Math.abs(s)*rad,Math.abs(t)*q.r,i===n-1?q.r:0);
  const k=(margin+.003)/(2*half);
  const extend=(p,q)=>({x:p.x+(p.x-q.x)*k,y:p.y+(p.y-q.y)*k,z:p.z+(p.z-q.z)*k});
  volume(extend(p,q),extend(q,p),a.yaw,rad,rad,horseForm.tail,
   [half,rad,q.r,i/n],[s,t,1/n,i===n-1?1:0]);
 }
 if(pixels<=18)return;
 for(const sign of [-1,1]){
  const {pan,tilt}=r.eyes[(sign+1)/2];
  const [x,y,z]=eyeSite;
  // Pan and elevation in watchBlades are measured against the horizon.
  // Undo the head's dip before projecting the iris onto its globe.
  const along=sin(pan)*cos(tilt),up=sin(tilt);
  section(head,yaw,x,y,z*sign,.021,.021,.021,horseForm.eye,
   [along*cos(dip)-up*sin(dip),sign*cos(pan)*cos(tilt),along*sin(dip)+up*cos(dip),0]);
 }
 // Overlapping thin strips of the same membrane. Interpolate the display
 // between moving fin rays without changing the thrust panel count.
 function strip(p,q,yaw,width,opacity,start=0,end=1){
  const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z;
  const c=cos(yaw),s=sin(yaw),along=x*c+z*s;
  const m=width*L/hypot(along,y);
  if(!Number.isFinite(m))return;
  const t=.5*(start+end),k=.49*(end-start);
  const e=oval(out,p.x+x*t,p.y+y*t,p.z+z*t,
   k*x,k*y,k*z,-y*m*c,along*m,-y*m*s,.0013/width,
   ...web,visibility*opacity,.46,wet,.29,0,.76,0);
  if(e)e.materialId='fin-web';
 }
 const count=pixels>125?19:10;
 for(let i=0;i<count;i++){
  const t=(i+.5)/count;
  const x=-.09-.22*t*dorsalAxis.forward*(.53-.65*t),y=.088-.22*t*dorsalAxis.up;
  const reach=.042+.063*sin(PI*t)**.68;
  const root=body(x+.021,y),tip=body(x-reach,y+reach*(.69-.81*t),finOffset(r,t));
  // Resolve the outer band separately to keep the scalloped edge clear.
  strip(root,tip,a.yaw,.192/count,.32,0,.8);
  strip(root,tip,a.yaw,.214/count,.27,.67,1);
  if(pixels>125)strip(root,tip,a.yaw,.00155,.29);
 }
 for(const s of [-1,1]){
  const sweep=.062+.014*r.amplitude*sin(r.wave+s*1.17);
  for(let j=0;j<6;j++){
   const t=(j+.5)/6;
   strip(head(.025,-.001-.027*t,.047*s),head(-.031-.028*sin(PI*t),.013-.087*t,(sweep+.026)*s),yaw,.012,.26);
  }
 }
}

import {Vector3 as V} from 'three';

const {sin,cos}=Math;

// Origin at foot level. The neck pivots relative to the sole. Its
// contraction pulls both the oral lobes and sensory tubes towards the
// mantle. Eye spots sit at the tube bases and have no movable eyeballs.
function frame(a){
 const L=a.len,n=new V(a.nx,a.ny,a.nz);
 const f=new V(cos(a.yaw),0,sin(a.yaw));
 f.addScaledVector(n,-f.dot(n)).normalize();
 const z=f.clone().cross(n);
 const tip=f.clone().multiplyScalar(cos(a.neck)).addScaledVector(z,sin(a.neck));
 const side=tip.clone().cross(n);
 const base=new V().copy(a).addScaledVector(n,-.5*a.height);
 const body=(x,y,w=0)=>base.clone().addScaledVector(f,x*L).addScaledVector(n,y*L).addScaledVector(z,w*L);
 const root=body(.136,0);
 const head=(x,y,w=0)=>root.clone().addScaledVector(tip,x*L).addScaledVector(n,y*L).addScaledVector(side,w*L);
 const d=.047+.197*a.reach;
 const lip=head(d+.068,.096-.078*a.reach);
 return {n,f,z,tip,side,body,head,d,lip};
}

export const hareMouth=a=>frame(a).lip;

// One projected volume, in body lengths. The axes are forward, across
// and down. Include the lateral sweep of the lip at full extension.
const hareRadii=[.525,.348,.24];
export const hareTag=-20;
const pigment=[.74,.28,.112];
const materialId='smooth-hide';
const stroke=a=>.015*sin(a.phase)*a.pace;

export function drawHare(a,out,oval){
 const {f,z}=frame(a),L=a.len;
 const [l,w,h]=hareRadii;
 const e=oval(out,a.x,a.y,a.z,f.x*l*L,f.y*l*L,f.z*l*L,z.x*w*L,z.y*w*L,z.z*w*L,
  h/w,...pigment,1,.5,a.wet,.32,0,0,0);
 if(!e)return;
 e.micro=true;
 e.materialId=materialId;
 // Optical depth is measured through the union, including gaps between
 // folds. Frame Y is extinction in inverse metres, not a per-lobe alpha.
 e.seaForm={tag:[L,a.neck,L,hareTag],frame:[a.reach,1260,a.rank,stroke(a)],optics:[1.435,.965,.24,.41]};
}

// Sampling the same fold centres and tentacle axes for the mobile
// collision envelope keeps the number of contact primitives bounded.
// Neither pigment bands nor the eye spots add any collision volume.
function foldSection(x,k,rank){
 const ripple=sin(24*x+k*1.3+rank*4);
 const arc=Math.sqrt(Math.max(0,1-((x+.094)/.268)**2));
 const height=.218+(.169+.016*ripple)*arc;
 return [height,.071+.017*sin(17*x+k+rank*5)];
}

export function tentacles(reach,k,rank){
 return [
  [-.035,.057,.162,-.075*reach,.097+.02*reach*sin(6*rank+.6*k),.223+.116*reach],
  [.045,.055,.081,.086+.072*reach,.087+.059*reach,.093+.031*reach]
 ];
}

export function hareParts(a,detail=false){
 const {f,z,tip,side,body,head,d,lip}=frame(a);
 const L=a.len,parts=[];
 function oval(center,l,h,w,x=f,b=z){
  parts.push({center,x,y:b.clone().cross(x),z:b,l:l*L,h:h*L,w:w*L,color:pigment,materialId});
 }
 function span(p,q,h,w,b=side){
  const axis=q.clone().sub(p),l=axis.length()/L;
  if(l<1e-7)return;
  axis.normalize();
  const lateral=b.clone().addScaledVector(axis,-b.dot(axis)).normalize();
  oval(p.clone().lerp(q,.5),l*.5+.75*Math.min(w,h),h,w,axis,lateral);
 }
 oval(body(-.082,.051),.398+stroke(a),.051,.157);
 oval(body(-.35,.032),.166,.032,.08);
 oval(body(-.076,.146),.296,.14,.188);
 span(body(.046,.13),head(d,.103),.101,.107);
 oval(head(d,.102),.112,.097,.115,tip,side);
 span(head(d,.079),lip,.026,.053);
 for(const k of [-1,1]){
  oval(body(-.094,.215,k*.121),.268,.127,.087);
  const count=detail?14:7;
  let last;
  for(let j=0;j<=count;j++){
   const x=-.094-.263*cos(Math.PI*j/count);
   const [height,lip]=foldSection(x,k,a.rank);
   const h=height-.034;
   const w=.121+(lip-.121)*smooth(clamp((h-.17)/.222));
   const ridge=body(x,h,k*w);
   if(last)span(last,ridge,.037,.038,z);
   last=ridge;
  }
  for(const [x,y,h,u,v,b] of tentacles(a.reach,k,a.rank)){
   const p=head(d+x,h,k*y),q=head(d+u,b,k*v);
   span(p,p.clone().lerp(q,.51),.036,.036);
   span(p.clone().lerp(q,.51),q,.025,.026);
  }
 }
 return parts;
}

// CPU counterpart of hareField for the pointer. The covariance includes
// empty water. Measure from its centre with Z positive above the sole.
const {abs,min,max,hypot}=Math;
const clamp=x=>min(1,max(0,x));
const smooth=x=>x*x*(3-2*x);
const meld=(a,b,k)=>min(a,b)-.25*max(0,k-abs(a-b))**2/k;
function ellipsoid(x,y,z,l,w,h){
 const d=hypot(x/l,y/w,z/h);
 return d*(d-1)/max(.0001,hypot(x/l/l,y/w/w,z/h/h));
}
function sweep(x,y,z,a,b,c,u,v,w,r,t){
 x-=a;y-=b;z-=c;
 u-=a;v-=b;w-=c;
 const f=clamp((x*u+y*v+z*w)/(u*u+v*v+w*w));
 return hypot(x-u*f,y-v*f,z-w*f)-r-(t-r)*smooth(f);
}
export function hareDistance({tag,frame},x,y,z){
 const [reach,,rank,wave]=frame;
 z+=.19;
 const curl=smooth(clamp((z-.17)/.222));
 function fold(k){
  const ripple=sin(24*x+k*1.3+rank*4);
  const w=.071+.017*sin(17*x+k+rank*5);
  return ellipsoid(x+.094,y*k-.121-(w-.121)*curl,z-.218,.268,.089-.034*curl,.169+.016*ripple);
 }
 const mound=ellipsoid(x+.076,y,z-.146,.296,.188,.14);
 const sole=ellipsoid(x+.082,y,z-.051,.398+wave,.157,.051);
 const tail=ellipsoid(x+.35,y,z-.032,.166,.08,.032);
 const back=meld(meld(mound,meld(fold(-1),fold(1),.018),.063),meld(sole,tail,.022),.043);
 if(x<-.16)return back;
 const c=cos(tag[1]),s=sin(tag[1]),d=.047+.197*reach;
 const u=(x-.136)*c+y*s-d,side=y*c-(x-.136)*s,v=abs(side);
 const [upper,lower]=tentacles(reach,Math.sign(side),rank);
 const [a,,b,m,n,h]=upper;
 const rim=u-m-(m-a)*min(0,max(-.6,(z-h)/(h-b)));
 const slot=hypot(rim-.014,v-n+.005,.61*min(0,z-h+.029))-.013;
 const ear=-meld(-sweep(u,v,z,...upper,.041,.024),slot,.01);
 lower[2]*=1.28;lower[5]*=1.28;
 const oral=sweep(u,v,z*1.28,...lower,.045,.021);
 const lip=sweep(u,v,z,0,0,.079,.068,0,.096-.078*reach,.05,.021);
 const face=meld(meld(meld(ellipsoid(u,v,z-.102,.112,.115,.097),lip,.026),ear,.043),oral,.038);
 const throat=sweep(x,y,z,.046,0,.13,.136+c*d,s*d,.103,.106,.098);
 return meld(back,meld(throat,face,.044),.069);
}

export function hareDepth(form,o,ray){
 const [a,b,c]=hareRadii;
 const front=Math.sqrt(2.58-o.lengthSq());
 const scale=1/hypot(ray.x*a,ray.y*b,ray.z*c),tol=.00029;
 let depth=front,last=front,previous=0;
 for(let i=0;i<72&&depth>=-front;i++){
  const d=hareDistance(form,a*(o.x+depth*ray.x),b*(o.y+depth*ray.y),-c*(o.z+depth*ray.z));
  if(d<tol)return d<0&&previous>0?depth+(last-depth)*(.35*tol-d)/(previous-d):depth;
  previous=d;last=depth;
  depth-=scale*max(.004,.55*d);
 }
 return -Infinity;
}

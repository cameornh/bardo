import {fishingBill} from './fishing-bill.js';

const ink=[.012,.013,.017],white=[.893,.898,.877],quill=[.072,.085,.106];
const xyz=q=>[q.x,q.y,q.z];
const between=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));

// Folded and open vanes use the same wrist and the tail's moving shafts.
// All pattern colours are reflectances. The eyes use the shared eye material.
export function drawFisher(a,p,L,point,wing,out,tools,density,full,mid,detail,materials){
 const {ellipsoid,span,segment,foot}=tools,rig=a.bipedRig;
 const long=p.lower>p.bill,spread=rig.spread??(a.airborne?1:0),c=Math.cos(a.yaw),s=Math.sin(a.yaw);
 const {at,fx,fz,hinge,tip,upper}=fishingBill(a);
 const back=a.color,bill=a.accent,legs=long?[.63,.072,.023]:[.82,.413,.041];
 const cover=(start,id)=>{
  if(id)for(let i=start;i<out.length;i++)out[i].materialId=id;
 };
 const side=w=>[-s*w*L,0,c*w*L],along=w=>[c*w*L,0,s*w*L];
 const link=(u,v,axis,ratio,col,rough=.49)=>span(out,...u,...v,...axis,ratio,...col,density,.062,0,rough);
 const face=(x,y,z,r,h,w,col,rough=.49)=>ellipsoid(out,...xyz(at(x,y,z)),fx*r*L,0,fz*r*L,
  -fz*w*L,0,fx*w*L,h/w,...col,density,.056,0,rough);
 const torso=out.length,R=p.head;
 const body=(x,y,r,w,h,col)=>ellipsoid(out,...point(x,y,0),...along(r),...side(w),h/w,...col,density,.063,0,.49);
 body(.025,-.018,.196,p.width,p.keel*.82,white);
 body(-.105,.009,.176,p.width*.86,p.keel*.73,white);
 body(-.032,.057,.227,p.width*.98,p.keel*.58,back);
 link(point(.099,.012,0),xyz(at(-.027,-.018)),side(.85*R),.97,white);
 if(long)link(point(.047,.071,0),xyz(at(-.008,.048)),side(.985*R),.77,back);
 face(0,-.102*R,0,1.14*R,.90*R,.91*R,white);
 face(-.10*R,.423*R,0,1.156*R,.73*R,.965*R,ink);
 for(const k of [-1,1]){
  face(-.075*R,.208*R,k*R*.77,.896*R,.235*R,.19*R,ink);
 }
 if(!long)face(.67*R,.535*R,0,.585*R,.478*R,.75*R,white);
 cover(torso,materials?.feather);
 const jaws=out.length;
 for(const q of [upper,tip]){
  const u=xyz(hinge),v=xyz(q),split=long?.418:.817;
  const blade=(start,end,w,h,col)=>link(between(u,v,start),between(u,v,end),[-fz*w*L,0,fx*w*L],h/w,col,.31);
  blade(-.05,split,long?.014:.011,long?.023:.014,bill);
  blade(split-.104,1,long?.007:.004,long?.014:.006,ink);
 }
 cover(jaws,materials?.bill);
 if(full){
  const eyes=out.length;
  for(const k of [-1,1])face(.245*R,.113*R,k*.94*R,.147*R,.145*R,.087*R,[.003,.0028,.0026],.12);
  cover(eyes,materials?.eye);
 }
 const plumage=out.length;
 const nodes=rig.motion?.tail?.nodes;
 const shaft=[point(-.20,.045,0),...(nodes?nodes.map(xyz):[point(-p.tailLength,.047,0)])];
 for(const k of [-1,1]){
  const fans=mid?5:2;
  for(let i=0;i<fans;i++){
   const f=(i+.5)/fans,extent=1-(long?.19:.49)*(1-f);
   const width=k*f*(p.fan[0]+spread*(p.fan[1]-p.fan[0]));
   const r=side(width);
   let prev=point(-.146,.035,k*.021);
   for(let j=1;j<=4;j++){
    const t=j/4,u=t*extent*(shaft.length-1),b=Math.floor(u);
    const q=between(shaft[b],shaft[b+1],u-b).map((v,d)=>v+t*r[d]);
    link(prev,q,side(.105/fans),.038*fans,long&&i<fans-1?back:white);
    prev=q;
   }
  }
  if(spread<.025){
   link(point(.125,.041,k*.065),point(-.218,.044,k*.088),[0,.072*L,0],.61,back);
   link(point(-.095,.036,k*.112),point(-p.tailLength,.032,k*.041),[0,.046*L,0],.51,long?ink:quill);
   continue;
  }
  const joint=wing(k),[arm,wrist,tip]=[joint.sh,joint.wrist,joint.tip].map(v=>point(...v));
  const atSpan=(f)=>f<p.wrist?between(arm,wrist,f/p.wrist):between(wrist,tip,(f-p.wrist)/(1-p.wrist));
  const chord=p.chord;
  link(arm,wrist,along(chord),.20,back);
  link(wrist,atSpan(.875),along(.74*chord),.20,back);
  link(atSpan(.74),tip,along(.33*chord),.23,long?back:quill);
  // The short secondaries overlap toward the elbow. The outer hand
  // feathers sweep aft and taper together to form a point.
  const n=detail>.002?17:8;
  for(let i=0;i<n;i++){
   const f=(i+.45)/n,t=Math.max(0,(f-p.wrist)/(1-p.wrist));
   const root=atSpan(f*(1-.22*t));
   const sweep=along(chord*(1.55+.13*Math.sin(f*6)-1.45*t*t));
   const end=atSpan(f).map((v,j)=>v-sweep[j]);
   const inner=atSpan(Math.max(0,f-.04));
   const across=atSpan(Math.min(.999,f+.04)).map((v,j)=>v-inner[j]);
   const width=across.map(v=>v*(1.06/n)/.08);
   const dark=long?back:t>.66?quill:[.489,.531,.593];
   if(long&&t<.91)link(between(root,end,.73),end,width,.075,white);
   link(root,long?between(root,end,.922):end,width,.112,dark);
  }
 }
 cover(plumage,materials?.feather);
 if(!mid)return;
 const feet=out.length;
 for(const leg of rig.legs){
  const knee=[leg.kneeX,leg.kneeY,leg.kneeZ];
  segment(out,leg.hipX,leg.hipY,leg.hipZ,...knee,L*.009,...legs,density,.065,0,.9,.36);
  segment(out,...knee,leg.footX,leg.footY,leg.footZ,L*.0074,...legs,density,.065,0,.9,.36);
  if(full)foot(out,leg,Math.cos(leg.footYaw??a.yaw),Math.sin(leg.footYaw??a.yaw),L*p.toe,legs,density,true);
 }
 cover(feet,materials?.leg);
}

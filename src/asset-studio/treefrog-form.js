import {frogPose} from './treefrog-body.js';

const {min,max,hypot,sin,cos}=Math;
const blend=(a,b,t)=>a.map((c,i)=>c+(b[i]-c)*t);

// Bounds and drawing use the same shoulder, heel and toe locations.
// The side stripe and iris are pigment. Gloss comes from the surface.
export function frogShape(a,out,segment,ellipse,alpha=1,detail=true,fine=true){
 const {body,head,L,legs}=frogPose(a);
 const green=blend([.216,.43,.046],[.081,.23,.09],a.tint);
 const belly=[.73,.76,.41],chin=[.83,.82,.53],stripe=[.82,.79,.43];
 const flank=blend(green,belly,.26),limb=blend(green,[.41,.52,.07],.24);
 const dark=[.033,.049,.012],iris=[.54,.334,.051],ink=[.005,.007,.004];
 function oval(f,p,l,w,h,c,eye=false){
  const axis=f.dir.clone().multiplyScalar(l*L),side=f.across.clone().multiplyScalar(w*L);
  const row=ellipse(out,...p.toArray(),...axis.toArray(),...side.toArray(),h/w,...c,alpha,.031,0,eye?.105:.29,0,0,.002);
  if(eye&&row)row.materialId='fauna-eye-gloss';
 }
 function span(p,q,r,c,extra=.19){
  const from=p.clone().lerp(q,-extra),to=q.clone().lerp(p,-extra);
  segment(out,...from.toArray(),...to.toArray(),r*L,...c,alpha,.032,0,1,.32,0,0,.002);
 }
 const B=body.at,H=head.at;
 oval(body,B(-.091,.003),.389,.195,.165,green);
 oval(head,H(.133,.003),.244,.202,.136,green);
 oval(body,B(-.081,-.064),.355,.181,.108,belly);
 oval(head,H(.141,-.064),.212,.182,.078,chin);
 oval(head,H(.247,.006),.13,.144,.085,green);
 for(const {s,hind,hip,joint,palm,pad,foot} of legs){
  span(hip,joint,hind?.084:.048,hind?limb:flank,.105);
  span(joint,palm,hind?.058:.037,limb,.115);
  const r=hind?.058:.037;
  oval(body,joint,r,r,r,limb);
  if(!detail)continue;
  span(palm,pad,hind?.037:.029,flank,.28);
  const count=hind?5:4;
  for(let j=0;j<count;j++){
   const spread=2*j/(count-1)-1;
   const reach=(hind?-1:1)*L*(foot?.075:.097)*(1-spread*spread*.4);
   const digit=pad.clone();
   if(foot?.stem){
    const {radius:r,side}=foot,angle=side+spread*min(.67,.089*L/r);
    digit.x+=r*(cos(angle)-cos(side));
    digit.z+=r*(sin(angle)-sin(side));
    digit.y+=reach;
   }else{
    digit.addScaledVector(body.dir,reach).addScaledVector(body.across,L*s*spread*.093);
    if(foot)digit.y=foot.y;
   }
   span(palm,digit,.0097,flank);
   oval(body,digit,.019,.018,.011,blend(flank,belly,.33));
  }
 }
 if(!detail)return;
 for(const s of [-1,1]){
  const eye=H(.157,.089,.166*s);
  oval(head,H(.122,.09,.138*s),.099,.073,.082,green);
  oval(head,eye,.079,.069,.073,dark,true);
  // A flattened iris, with its long pupil tangent to the cornea.
  const face=.35+max(-.14,min(.14,(a.gazeYaw||0)*-.14*s));
  const axis=head.dir.clone().multiplyScalar(cos(face)).addScaledVector(head.across,-s*sin(face));
  const side=head.across.clone().multiplyScalar(cos(face)).addScaledVector(head.dir,s*sin(face));
  const pupil={dir:axis,across:side};
  const at=d=>eye.clone().addScaledVector(side,s*d*L);
  oval(pupil,at(.051),.065,.029,.058,iris,true);
  oval(pupil,at(.071),.046,.014,.023,ink,true);
  if(!fine)continue;
  oval(head,H(.338,.061,.078*s),.013,.009,.008,dark);
  const rim=[[.375,.006],[.36,.074],[.321,.127],[.271,.166],[.213,.193],[.14,.201],[.064,.194]];
  for(let i=1;i<rim.length;i++){
   const [u,w]=rim[i-1],[f,z]=rim[i];
   span(H(u,-.019,s*w),H(f,-.019,s*z),.006,dark,.12);
   if(a.stripe>.12)span(H(u-.004,-.038,s*(w-.006)),H(f-.004,-.038,s*(z-.006)),.014,stripe,.2);
  }
  if(a.stripe>.12){
   const r=.011+.01*a.stripe;
   const line=[H(.06,-.038,.188*s),B(.131,.004,.174*s),B(.034,.014,.191*s),
    B(-.08,.015,.195*s),B(-.22,.011,.186*s),B(-.311,-.002,.164*s),B(-.38,-.015,.127*s)];
   for(let i=1;i<(a.stripe<.36?4:line.length);i++)span(line[i-1],line[i],r*(i>4?.62:.91),stripe,.14);
  }
 }
}

export function drawTreefrogs(sites,camera,limit,out,segment,ellipse,record,outside,focal){
 for(const a of sites){
  if(!a.present||a.alive===false||!a.frog||outside?.(a))continue;
  const d=camera?hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0,range=min(limit,23);
  if(d>=range)continue;
  const first=out.length,px=focal&&d?focal*a.len*(a.sizeScale??1)/d:Infinity;
  frogShape(a,out,segment,ellipse,min(1,5*(1-d/range)),px>9,px>54);
  for(let i=first;i<out.length;i++){
   out[i].materialId??='smooth-hide';
   out[i].micro=true;
  }
  record?.(a,first,out.length);
 }
}

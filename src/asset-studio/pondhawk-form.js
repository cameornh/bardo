import {bodySize,pondhawkPose} from './pondhawk-body.js';

const ink=[.014,.019,.016],vein=[.09,.07,.047],stigma=[.11,.064,.025];
const green=[.159,.39,.053],leaf=[.242,.51,.088],blue=[.138,.306,.472],slate=[.07,.151,.23];
const eye=[.018,.073,.052],pale=[.71,.704,.57];
const {hypot}=Math;

// Distance from the hinge, trailing and leading edges. The hindwing
// broadens at its root. The forewing has a narrower, straighter base.
const fore=[[0,-.024,.028],[.14,-.057,.066],[.4,-.05,.106],[.66,-.023,.13],[.777,.047,.12],[.82,.088,.09]];
const hind=[[0,-.04,.035],[.14,-.161,.031],[.4,-.183,-.01],[.66,-.153,-.023],[.754,-.099,-.028],[.79,-.06,-.058]];

export function drawPondhawks(sites,camera,limit,out,ellipse,span,record,outside,focalPixels){
 for(const a of sites){
  if(!a.present||a.alive===false||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>Math.min(20,limit))continue;
  const start=out.length,L=bodySize(a),px=(focalPixels||700)*L/Math.max(.0001,d);
  const {point:p,head:h,tail,wing,legs}=pondhawkPose(a);
  const paint=a.male?blue:green,marked=px>9,fine=px>44;
  function line(u,v,r,c,flat=1,rough=.46){
   const e=span(out,...u,...v,L*r,...c,1,.011,0,flat,rough);
   if(e){e.micro=true;e.materialId=c===eye?'fauna-eye-gloss':'insect-chitin';}
  }
  // A stocky thorax narrows abruptly into ten articulated-looking rings.
  line(p(-.108,0),p(.104,.014),.084,paint,1.04);
  line(h(-.017,-.015),h(.102,-.016),.079,leaf,.79);
  line(tail(.008),tail(.21),.048,paint);
  line(tail(.105),tail(.681),.033,a.male?blue:ink);
  if(marked){
   for(let j=0;j<9;j++){
    const s=.053+.071*j,r=.03+.017*Math.exp(-j*.51)+.007*Math.max(0,j-6);
    line(tail(s),tail(s+.079),r,paint,.96);
    line(tail(s+.05,.006),tail(s+.07,.006),r*.93,a.male?slate:ink);
    if(!a.male)line(tail(s+.01,r*.8),tail(s+.06,r*.8),r*.62,ink,.5);
   }
   line(tail(.669),tail(.71),.023,ink);
  }
  for(const side of [-1,1]){
   const v=side*.051;
   line(h(.013,.027,v),h(.088,.031,v*.91),.055,eye,1.12,.14);
   if(marked){
    line(h(.073,-.008,v),h(.107,-.024,v*.36),.023,leaf);
    line(tail(.706,0,v*.28),tail(.749,.003,v*.21),.011,pale);
    line(p(-.057,-.016,.075*side),p(.045,.046,.067*side),.009,a.male?slate:ink);
    line(p(.01,.002,.081*side),p(.071,.034,.049*side),.012,a.male?blue:leaf);
   }
   for(const rear of [false,true]){
    const w=(x,z)=>wing(side,rear,x,z),shape=rear?hind:fore;
    const at=(r,f)=>{
     let j=1;
     while(j<shape.length-1&&shape[j][0]<r)j++;
     const left=shape[j-1],right=shape[j],t=(r-left[0])/(right[0]-left[0]);
     const edge=k=>left[k]+(right[k]-left[k])*t;
     return w(edge(1)*(1-f)+edge(2)*f,r);
    };
    const n=fine?12:marked?6:3,end=shape.at(-1)[0],dr=end/n;
    for(let j=0;j<n;j++){
     const r=dr*(j+.5),q=at(r,.5),u=at(r,1),v=w(0,r+dr*1.29),o=w(0,r);
     const e=ellipse(out,...q,...u.map((x,i)=>x-q[i]),...v.map((x,i)=>x-o[i]),.002/dr,
      .25,.263,.203,.119,.46,0,.21,0,.19);
     if(e){e.materialId='insect-wing';e.micro=true;}
    }
    if(!marked)continue;
    for(const f of fine?[0,.43,.77,1]:[1]){
     let last=at(0,f);
     for(const [r] of shape.slice(1)){
      const next=at(r,f);
      line(last,next,f===1?.0042:.0027,vein,.66);last=next;
     }
    }
    line(at(.8*end,.924),at(.88*end,.924),.007,stigma,.48);
    if(!fine)continue;
    for(let j=1;j<17;j++){
     const r=j*end/18;
     line(at(r,0),at(r+.014,.43),.00185,vein,.61);
     line(at(r+.014,.43),at(r-.005,1),.00185,vein,.61);
    }
   }
  }
  if(marked)for(const {root,knee,foot} of legs){
   line(root,knee,.0095,ink);line(knee,foot,.0068,ink);
   if(fine)for(let j=1;j<=3;j++){
    const v=knee.map((x,i)=>x+(foot[i]-x)*j/4);
    line(v,v.map((x,i)=>x+.16*(root[i]-knee[i])),.0025,ink);
   }
  }
  record?.(a,start,out.length);
 }
}

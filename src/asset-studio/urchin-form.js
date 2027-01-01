import {bedById} from './coastal-bed-stocks.js';
import {segmentPoint} from './meadow-frame.js';
import {feedingPoint} from './urchins.js';
import {jointExtent} from './wildlife-anatomy.js';

const {cos,sin,sqrt,PI,max,abs}=Math;
const plum=[.052,.021,.058],violet=[.143,.049,.151],ink=[.025,.012,.034],
 ochre=[.391,.208,.113],buff=[.677,.457,.274],nut=[.229,.112,.069],cream=[.805,.594,.411];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const fleck=i=>.5+.5*sin(i*13.421+4.67*sin(i*1.352));
const along=(a,b,t)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:a.z+t*(b.z-a.z)});

// Axial half lengths in the same coordinates as the contact spans.
// Line segments extend into their joints, so include that extension
// when finding the outer surface under the short spines.
const lobes=[[-.13,-.018,0,.282,.31,.83],
 [.061,0,.135,.337,.294,.958],[.061,0,-.135,.337,.294,.958]];
const shells=lobes.map(([x,y,z,h,w,f])=>({
 x,y,z,i:(h*jointExtent(h,w))**-2,j:(w*f)**-2,k:w**-2
}));
function surface(x,y,z){
 let r=0;
 for(const q of shells){
  const A=q.i*x*x+q.j*y*y+q.k*z*z;
  const B=q.i*x*q.x+q.j*y*q.y+q.k*z*q.z;
  const C=q.i*q.x*q.x+q.j*q.y*q.y+q.k*q.z*q.z-1;
  r=max(r,(B+sqrt(B*B-A*C))/A);
 }
 return [x*r,y*r,z*r];
}

// The core, primary spines and feet also supply the contact envelope.
// Additional rows of fine spines follow the same test at close range.
export function urchinShape(a,out,span,dy=0,detail=1,vis=1){
 const t=bedById.get(a.speciesId).urchin,L=a.len*a.sizeScale;
 const heart=t.oral>0,depth=a.height/a.len,spread=a.width/a.len;
 const p=(x,y,z)=>segmentPoint(a,L*x,L*y,L*z);
 function line(u,v,r,c,flat=1,soft=false){
  const e=span(out,u.x,u.y+dy,u.z,v.x,v.y+dy,v.z,r*L,...c,vis,
   soft?.046:.017,a.ashore?0:1,flat,soft?.51:.39,0,soft?.21:.025);
  if(e){
   e.micro=e.bedAligned=true;
   e.materialId=soft?'smooth-hide':'shell-calc';
  }
 }
 // Two shoulders separated by an anterior groove and a narrower heel.
 if(heart){
  for(const [x,y,z,h,w,f] of lobes)line(p(x-h,y,z),p(x+h,y,z),w,nut,f);
 }else line(p(-.388,0,0),p(.388,0,0),.5*spread,plum,depth/spread);
 if(!detail)return;
 for(const f of a.stride.feet){
  const hip={x:f.hx,y:f.hy,z:f.hz},bend={x:f.kx,y:f.ky,z:f.kz};
  line(hip,bend,.009,heart?buff:violet,1,true);
  line(bend,f,.007,heart?cream:buff,1,true);
  line(f,along(f,bend,.084),.012,cream,.74,true);
 }
 if(heart){
  const mouth=feedingPoint(a);
  for(let j=-2;j<=2;j++){
   const s=.47+.03*cos(a.gait+.71*j);
   line(mouth,p(s,-.255,.027*j),.009,buff,1,true);
  }
  velvet(p,line,detail,t.spine);
 }else quills(p,line,detail,t.spine);
}

function quills(p,line,detail,span){
 // Five paired files of large tubercles. Shorter accessory spines fill
 // the gaps. A spine near the lower rim sweeps outward along the bed.
 const files=detail>=3?10:detail>=2?6:2;
 const offsets=[.28,-.28,.48,-.48,.096,-.096,.62,-.16,.16,-.58];
 for(let k=0;k<5;k++)for(let j=0;j<files;j++){
  const large=j<2;
  for(let i=0;i<7;i++){
   const id=(10*k+j)*7+i;
   const theta=2*PI*k/5+offsets[j]+.073*(fleck(id)-.5);
   const v=-.52+.316*i+.17*(fleck(id+115)-.5);
   const u=cos(theta),w=sin(theta),y=sin(v);
   const root=p(.487*u*cos(v),.294*y,.477*w*cos(v));
   const tilt=v+.15+.125*(fleck(id+387)-.5);
   const sweep=theta+.18*(fleck(id+927)-.5);
   const length=span*(large?.74+.28*fleck(id+785):.19+.35*fleck(id+801))*(1+.62*Math.min(0,y));
   const tip=p(.487*u*cos(v)+length*cos(sweep)*cos(tilt),
    max(-.329,.294*y+length*sin(tilt)),.477*w*cos(v)+length*sin(sweep)*cos(tilt));
   const col=mix(ink,violet,.12+.7*fleck(id+31));
   const r=large?.015:.007;
   if(large&&detail>1){
    line(root,along(root,tip,.14),r*1.54,plum);
    line(root,along(root,tip,.76),r,col);
    line(along(root,tip,.50),tip,r*.63,mix(col,violet,.38));
   }else line(root,tip,r,col);
  }
 }
 // Small tubercles between the primary files continue over the crown.
 if(detail>1)for(let i=0;i<(detail>2?390:135);i++){
  const y=1-1.24*fleck(i+273),r=sqrt(1-y*y),theta=i*2.39996;
  const x=r*cos(theta),z=r*sin(theta),tip=.045+.103*fleck(i+44);
  line(p(.484*x,.296*y,.476*z),p((.5+tip)*x,(.306+tip)*y,(.49+tip)*z),.008,mix(plum,violet,fleck(i+113)));
 }
}

// Paired petal grooves radiate from the crown. Leave a broad one open
// towards the front. The fine spines lean back along the direction of
// sediment transport and shorten on the edges of each petal.
function velvet(p,line,detail,span){
 const bands=detail>=3?34:detail===2?13:6;
 for(let i=0;i<bands;i++){
  const latitude=-.58+2.13*i/bands;
  const n=Math.ceil(cos(latitude)*(detail>=3?116:detail===2?39:13));
  for(let j=0;j<n;j++){
   const id=i*119+j,theta=(j+.5*(i%2)+.52*fleck(id))*2*PI/n;
   const v=latitude+.053*(fleck(id+830)-.5),r=cos(v),up=sin(v);
   const u=r*cos(theta),w=r*sin(theta);
   const [x,y,z]=surface(.49*u,.284*up,.417*w);
   const rib=abs(sin(2.5*theta));
   const petal=up>.12&&r<(.78+.18*max(0,cos(theta))**6);
   const edge=petal?.145+.32*sin(r*3.69):0;
   const furrow=petal&&rib<edge;
   const hair=span*(.62+.38*fleck(id+64))*(furrow?.29:.92);
   // Sweep tangentially towards the heel. A constant backward
   // offset would bury the leading spines in the anterior lobes.
   const tilt=.52+.34*fleck(id+387);
   const root=p(.98*x,.98*y,.98*z);
   const tip=p(x+hair*(u-tilt*(1-u*u)),y+hair*(up*(1+tilt*u)+.12),
    z+hair*(w*(1+tilt*u)+.17*sin(id)));
   const c=furrow?mix(nut,ochre,fleck(id+92)):mix(ochre,buff,.13+.87*fleck(id+65));
   line(root,tip,detail===3?.009:.018,c,.84);
  }
 }
 if(detail<2)return;
 for(let i=0;i<5;i++){
  const theta=i*2*PI/5;
  for(const side of [-1,1])for(let j=0;j<15;j++){
   const u=(j+.5)/15,r=.08+(i===0?.88:.70)*u;
   const v=theta+side*(.054+.114*sin(PI*u));
   const [x,y,z]=surface(.49*r*cos(v),.284*sqrt(1-r*r),.417*r*sin(v));
   line(p(x,y-.009,z),p(x-.008,y+.035,z),.011,j%3?buff:cream,.8,true);
  }
 }
}

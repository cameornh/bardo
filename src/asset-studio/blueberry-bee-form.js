import {bodySize,pondhawkPose} from './pondhawk-body.js';
import {beeMouth} from './blueberry-bee.js';
import {pairedWings} from './paired-wings.js';

const {hypot,min,max,sin,cos,sqrt,PI}=Math;
const chitin=[.035,.028,.024],eye=[.008,.009,.011],shell=[.043,.035,.03],leg=[.065,.038,.018];
const buff=[.448,.282,.101],honey=[.29,.151,.042],straw=[.72,.495,.215],pollen=[.93,.57,.09];

// The dark female has a single broad mantle of yellow hairs. Distribute
// short tapered bundles over the thorax in its own moving frame.
export function drawBlueberryBees(sites,camera,limit,out,ellipse,span,record,outside,focalPixels){
 for(const a of sites){
  if(!a.present||a.alive===false||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>min(15,limit))continue;
  const start=out.length,L=bodySize(a),px=(focalPixels||700)*L/max(.0001,d);
  const {point:p,head:h,tail,wing,legs}=pondhawkPose(a),marked=px>8,fine=px>38;
  function line(u,v,r,c,flat=1,rough=.46){
   const e=span(out,...u,...v,L*r,...c,1,.011,0,flat,rough);
   if(e){e.micro=true;e.materialId=c===eye?'fauna-eye-gloss':'insect-chitin';}
  }
  const detail=min(1,max(0,(px-36)/225));
  function hair(u,v,r,c){
   const e=span(out,...u,...v,L*r,...c,.49,.46,0,1,.77,0,.26);
   if(e){e.micro=true;e.materialId='insect-chitin';}
  }
  line(p(-.158,.016),p(.13,.024),.155,buff,.97,.78);
  line(p(-.111,-.058),p(.103,-.05),.124,honey,.83,.8);
  // Sweep the hairs back along the curved surface, with longer hairs
  // around the collar. The layout stays attached as the animal turns.
  for(let j=0;j<776*detail;j++){
   const f=2*((.75487767*j)%1)-1,r=sqrt(1-f*f),angle=2*PI*((.56984029*j)%1)+a.phase;
   const y=r*sin(angle),z=r*cos(angle);
   if(y<-.7||f>.81)continue;
   const length=.027+.012*cos(138.61*j);
   const tip=p(-.014+(.194+length)*f-.032*r,.02+(.15+length)*y-.008*f,(.155+length)*z);
   hair(p(-.014+.176*f,.02+.139*y,.143*z),tip,.0021,j%5===0?honey:j%3===0?straw:buff);
  }
  line(h(-.064,.01),h(.124,-.024),.156,chitin,.94,.43);
  line(h(.119,-.083),beeMouth(a),.017,leg);
  line(tail(.015),tail(.51),.157,chitin,.9,.33);
  if(marked){
   for(let j=0;j<5;j++){
    const f=(j-1.4)*.37,r=.156*sqrt(1-f*f);
    line(tail(.082+j*.091),tail(.21+j*.089),r,j%2?chitin:shell,.93,.38);
   }
  }
  for(const s of [-1,1]){
   line(h(.086,-.094,.116*s),h(.01,.103,.114*s),.077,eye,.89,.165);
   if(marked){
    line(h(.086,-.071,.061*s),h(.138,-.12,.013*s),.029,leg);
    const elbow=h(.19,.102,.076*s),bend=h(.276,.092,.144*s);
    line(h(.096,.035,.054*s),elbow,.014,chitin);
    line(elbow,bend,.012,shell);
    line(bend,h(.316,.047,.163*s),.011,chitin);
   }
   pairedWings(s,wing,ellipse,out,line,marked,fine);
  }
  if(marked)for(const [i,{root,knee,foot}] of legs.entries()){
   line(root,knee,.022,chitin);
   const hind=i%3===2;
   const along=t=>knee.map((x,k)=>x+t*(foot[k]-x));
   line(knee,along(.85),hind?.026:.016,leg);
   line(along(.74),foot,.012,chitin);
   if(hind){
    line(along(.16),along(.8),.034,honey,.84,.8);
    for(let k=0;k<66*detail;k++){
     const t=.43+.33*sin(k*61.87);
     const start=along(t),end=along(t+.19);
     const phi=k*2.399963+a.yaw;
     end[0]+=.057*L*cos(phi);end[2]+=.057*L*sin(phi);
     hair(start,end,.0023,k%3?honey:buff);
    }
    if(a.provision)line(along(.1),along(.89),.5*a.provision.w/L,pollen,.91,.83);
   }
  }
  record?.(a,start,out.length);
 }
}

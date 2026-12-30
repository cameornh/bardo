import {striderPose} from './surface-stride.js';

const ebony=[.024,.017,.012],umber=[.092,.049,.024],sepia=[.156,.084,.043];
const ochre=[.47,.246,.073],straw=[.72,.51,.237],eye=[.009,.006,.005];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

export function drawStriders(sites,camera,limit,out,span,record,outside,focalPixels){
 for(const a of sites){
  if(!a.present||!a.skate||a.alive===false||outside?.(a))continue;
  const d=camera?Math.hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>Math.min(limit,12))continue;
  const first=out.length,L=a.size*(a.sizeScale??1),pixels=(focalPixels||700)*L/Math.max(d,.0001);
  const {point:p,head:h,legs}=striderPose(a);
  function segment(u,v,r,c,flat=1){
   const row=span(out,...u,...v,L*r,...c,1,.014,0,flat,c===eye?.10:.38);
   if(row){row.micro=true;row.materialId=c===eye?'fauna-eye-gloss':'insect-chitin';}
  }
  // Tapered abdomen, wing cases and narrow pale lateral seams.
  segment(p(-.545,-.003),p(.065),.071,umber,.79);
  segment(p(-.125),p(.346,.01),.087,ebony,.89);
  segment(h(-.036),h(.144,.012),.078,umber,.85);
  if(pixels>12)segment(p(.072,.049),p(.33,.05),.058,umber,.56);
  for(const side of [-1,1]){
   if(pixels>12){
    segment(p(-.495,.019,side*.015),p(.153,.053,side*.029),.046,sepia,.48);
    segment(p(-.49,.004,side*.023),p(.15,.009,side*.089),.009,ochre);
    segment(p(-.027,.027,side*.081),p(.305,.042,side*.064),.012,straw);
    segment(h(.018,.021,side*.069),h(.106,.019,side*.064),.038,eye);
    const root=h(.108,.018,side*.041),hinge=h(.273,.052,side*.108);
    const elbow=h(.343,.072,side*.199);
    segment(root,hinge,.009,ochre);
    segment(hinge,elbow,.006,umber);
    segment(elbow,h(.435,.064,side*.29),.005,ebony);
   }
  }
  for(const [i,{root,knee,foot,tip}] of legs.entries()){
   const radius=i%3?.014:.022;
   if(pixels>28){
    const joint=mix(root,knee,.27);
    segment(root,joint,radius*1.14,ochre);
    segment(joint,knee,radius,umber);
    segment(mix(root,knee,.88),mix(knee,foot,.06),radius*.89,ebony);
   }else segment(root,knee,radius,umber);
   segment(knee,foot,.0103,ebony);
   segment(foot,tip,.0075,ebony);
  }
  record?.(a,first,out.length);
 }
}

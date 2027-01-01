import {hunterShape} from './pond-hunter-form.js';
import {backswimmerPose} from './backswimmer-body.js';

const belly=[.034,.032,.021],sidewall=[.102,.079,.037],wing=[.59,.471,.281],collar=[.77,.632,.386];
const eye=[.101,.015,.009],tibia=[.353,.178,.053],joint=[.134,.067,.019],comb=[.205,.141,.051];
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

// Core spans also form the contact hull. Only surface details and
// individual bristles can be removed from a distant animal.
export function backswimmerShape(a,out,span,pixels=0){
 const L=a.size*(a.sizeScale??1),{point:p,head:h,legs}=backswimmerPose(a);
 function part(u,v,r,paint,flat=1){
  const row=span(out,...u,...v,L*r,...paint,1,.014,+(a.y<a.surface),flat,paint===eye?.14:.38);
  if(row){row.micro=true;row.materialId=paint===eye?'fauna-eye-gloss':'insect-chitin';}
 }
 // Boat-shaped back below the dark belly. The long wing cases narrow
 // towards the breathing tip, with the beak folded under the head.
 part(p(-.412,.017),p(.257,.013),.139,sidewall,.73);
 part(p(-.51,.032),p(.042,.025),.094,belly,.81);
 part(p(-.423,.08),p(.243,.068),.083,belly,.73);
 part(p(.123,-.019),p(.323,-.017),.157,sidewall,.77);
 part(h(-.04),h(.156),.127,collar,.92);
 part(h(.156,.048),h(.09,.149),.024,joint);
 part(h(.094,.147),h(-.045,.147),.015,joint);
 for(const side of [-1,1]){
  part(h(.014,.005,.116*side),h(.146,.013,.09*side),.066,eye,1.29);
  part(p(-.471,-.014,.019*side),p(.192,-.075,.071*side),.089,wing,.99);
  if(pixels>22){
   part(p(-.44,-.019,.038*side),p(.132,.004,.154*side),.013,collar);
   part(p(.229,-.12,.031*side),p(.31,-.052,.132*side),.018,collar);
   part(p(-.41,-.054,.009*side),p(.118,-.156,.044*side),.012,collar,.61);
   part(p(-.425,.123,.042*side),p(.076,.139,.06*side),.011,comb);
   part(p(-.476,-.027,.03*side),p(-.277,-.092,.054*side),.035,sidewall,.63);
   for(let j=0;j<5;j++){
    const x=-.334+j*.074,edge=.096+j*.011;
    part(p(x,.137+j*.002,.034*side),p(x+.021,.071,edge*side),.0065,sidewall);
   }
  }
 }
 for(const {root,knee,foot,tip,spread} of legs){
  const oar=spread!=null;
  part(root,knee,oar?.028:.022,tibia);
  part(knee,foot,oar?.017:.015,tibia);
  part(foot,tip,oar?.014:.01,joint);
  if(pixels<22)continue;
  part(mix(root,knee,.87),mix(knee,foot,.1),.015,joint);
  if(!oar||pixels<49)continue;
  const origin=p(0),rake=mix(p(-.117),p(-.206,.01),spread).map((x,i)=>x-origin[i]);
  for(let j=0;j<14;j++){
   const t=j/14,q=mix(foot,tip,t);
   const end=mix(foot,tip,t+.14-.07*spread);
   part(q,end.map((x,i)=>x+rake[i]*(.28+.24*Math.sin(t*Math.PI))),.0035,comb);
  }
 }
}

export function rowerShape(a,out,span,pixels=0){
 const shape=a.kind==='backswimmer'?backswimmerShape:hunterShape;
 shape(a,out,span,pixels);
}

export function drawRowers(sites,camera,limit,out,span,record,outside,focalPixels){
 for(const a of sites){
  if(!a.present||!a.oars||a.alive===false||outside?.(a))continue;
  const d=camera?Math.hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>Math.min(limit,12))continue;
  const first=out.length;
  rowerShape(a,out,span,(focalPixels||700)*a.size*(a.sizeScale??1)/Math.max(.0001,d));
  record?.(a,first,out.length);
 }
}

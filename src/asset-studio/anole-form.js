import {sampleStride} from './ground-stride.js';
import {axisPoint,reptileHead,reptileFrame} from './reptile-anatomy.js';
import {drawWhiptail} from './racerunner.js';

const {cos,sin,hypot,min}=Math;

// The upper and lower jaws taper together along the gaze axis. The small
// eye sits in a blue-green lid. Specular response belongs to the material.
function draw(a,out,segment,oval,alpha,detail,fine){
 const {length:L,root}=reptileFrame(a);
 const {base,head,dir,yaw}=reptileHead(a);
 const mix=(one,two,t)=>one.map((c,i)=>c+(two[i]-c)*t);
 const olive=Math.pow(a.tint,3);
 const green=mix([.165,.445,.049],[.31,.197,.082],olive);
 const limb=mix(green,[.112,.17,.056],.32);
 const chin=[.67,.73,.385],flank=mix(green,chin,.26);
 const cross=(f,h,z=0)=>axisPoint(a,f*L,h*L,z*L);
 const point=(f,h,z=0)=>({x:head.x+L*(dir.x*f-sin(yaw)*z),y:head.y+L*(dir.y*f+h),z:head.z+L*(dir.z*f+cos(yaw)*z)});
 function line(p,q,r,c,height=1,overlap=.15){
  const x=(q.x-p.x)*overlap,y=(q.y-p.y)*overlap,z=(q.z-p.z)*overlap;
  segment(out,p.x-x,p.y-y,p.z-z,q.x+x,q.y+y,q.z+z,r*L,...c,alpha,.039,0,height,.47,0,0,.002);
 }
 function ovalAt(p,l,w,h,c,eye=false){
  const row=oval(out,p.x,p.y,p.z,dir.x*l*L,dir.y*l*L,dir.z*l*L,-sin(yaw)*w*L,0,cos(yaw)*w*L,h/w,
   ...c,alpha,.035,0,eye?.15:.5,0,0,.002);
  if(eye&&row)row.materialId='fauna-eye-gloss';
 }
 const tail=axisPoint(a,root,0);
 drawWhiptail(a,out,segment,alpha,0,tail,limb);
 const hip=cross(-.115,.002),waist=cross(-.026,.004),chest=cross(.069,.009);
 line(tail,hip,.035,limb,.92,.31);
 line(hip,waist,.046,green,.85,.28);
 line(waist,chest,.048,green,.88,.25);
 line(chest,base,.039,flank,.98,.4);
 line(base,head,.034,green,.92,.24);
 ovalAt(point(.004,0),.056,.041,.035,green);
 ovalAt(point(.039,-.003),.058,.033,.026,green);
 ovalAt(point(.077,-.009),.036,.019,.015,flank);
 if(!detail)return;
 line(cross(-.115,-.017),cross(.064,-.016),.033,flank,.67,.02);
 line(cross(.112,-.006),point(.031,-.023),.022,chin,.65,.04);
 ovalAt(point(.055,-.021),.054,.022,.009,chin);
 for(const sign of [-1,1]){
  const side=(f,h,z)=>point(f,h,z*sign);
  ovalAt(side(.011,.009,.034),.022,.011,.019,mix([.115,.42,.37],limb,olive*.6));
  ovalAt(side(.013,.009,.041),.013,.009,.012,[.43,.30,.104],true);
  ovalAt(side(.013+.003*(a.gazeYaw??0)*sign,.009+.003*(a.gazePitch??0),.048),.008,.005,.008,[.012,.01,.006],true);
  if(fine){
   line(side(.007,-.013,.037),side(.098,-.016,.015),.0021,limb,.65,0);
   ovalAt(side(.093,-.001,.014),.0037,.002,.002,[.083,.092,.019]);
  }
 }
 for(const [i,f] of a.stride.feet.entries()){
  const knee={x:f.kx,y:f.ky,z:f.kz},rear=i%2===0;
  line({x:f.hx,y:f.hy,z:f.hz},knee,rear?.017:.014,green,.94);
  line(knee,f,rear?.012:.01,limb);
  if(!fine)continue;
  for(let j=-2;j<=2;j++){
   const yaw=f.yaw+(i<2?-1:1)*((rear?1.21:.51)+j*.46);
   const reach=L*(.053-.0045*j*j)*(rear?1.18:.9);
   const toe=t=>({x:f.x+cos(yaw)*t*reach,y:f.y-.004*L*t,z:f.z+sin(yaw)*t*reach});
   line(f,toe(1),.0027,limb,.81);
   line(toe(.59),toe(.96),.0041,flank,.56);
  }
 }
}

export function drawAnoles(list,camera,limit,out,segment,oval,record,outside,focal,lag,display,land){
 for(const raw of list){
  if(!raw.present||raw.alive===false||!raw.stride||outside?.(raw))continue;
  const d=camera?hypot(camera.x-raw.x,camera.y-raw.y,camera.z-raw.z):0;
  const range=min(limit,19);
  if(d>=range)continue;
  const first=out.length,a=sampleStride(raw,lag);
  const dy=display&&land&&display!==land&&!a.carried?display.height(a.x,a.z)-land.height(a.x,a.z):0;
  const pixels=focal&&d?focal*a.len/d:Infinity;
  draw(a,out,segment,oval,min(1,5*(1-d/range)),pixels>9,pixels>65);
  for(let i=first;i<out.length;i++){
   out[i].cy+=dy;
   out[i].materialId??='scaled-skin';
   out[i].micro=true;
  }
  record?.(raw,first,out.length);
 }
}

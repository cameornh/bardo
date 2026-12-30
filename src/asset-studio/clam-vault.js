// The two leaves rotate about one straight ligament parallel to local X.
// Distances in the profile are fractions of adult length, angles in radians.
const {cos,sin,abs,sqrt,min,max,hypot,PI}=Math;
export const pivot=-.235, seat=-.09, gape=.61, span=.483;
export const ridge=(u,ribs,phase)=>cos(PI*ribs*(u+.032*sin(5*u+phase))+phase);
export function profile(form,x){
 const u=max(-1,min(1,x/span)),wave=ridge(u,form.ribs,form.phase);
 const r=sqrt(max(.002,1-u*u));
 return {rise:.18+(.398+.036*wave)*r,breadth:(.174+.018*wave)*r};
}

export function saddle(x,z){
 return seat+1.24*x*x+2.65*z*z;
}

// Signed clearance to one open half-ellipse. Beyond the cut, only
// the rolled edge can touch an object. Use a round lip bound for the
// thinner, folded tissue. The inside of the leaf has a soft lining.
function leafGap(p,y,z,c,s,extension,lined){
 const v=y-pivot,t=(c*v+s*z)/p.rise,w=c*z-s*v;
 const lip=hypot(v-c*p.rise,z-s*p.rise)-.019;
 const heel=hypot(v,z)-.037;
 const arc=(hypot(2*t-1,max(0,w)/p.breadth)-1)*min(p.breadth,p.rise*.5);
 const section=max(arc-.019,-arc-(lined?.043:.019));
 const wall=w<0?hypot(max(0,section),w):section;
 const rim=lined?hypot(v-c*p.rise+.038-.065*extension,z-s*p.rise+.021*extension)-.025-.035*extension:Infinity;
 return min(heel,lip,rim,wall);
}

// A vertical interval at one abscissa. An occupant can bridge the lips,
// sit entirely below them, or be outside. Test the continuous path of
// the wall against the load before allowing a closing stroke.
function columnGap(q,angle,side=0){
 const c=cos(angle),s=sin(angle),extension=angle/gape;
 let d=Infinity;
 for(let i=0;i<=q.n;i++){
  const y=q.low+(q.high-q.low)*i/q.n;
  if(!side){
   d=min(d,leafGap(q,y,abs(q.z),c,s,extension,true));
  }else d=min(d,leafGap(q,y,q.z*side,c,s,extension,false));
 }
 return d-q.radius;
}

function column(a,x,z,bottom,top,radius){
 const c=cos(a.yaw),s=sin(a.yaw),dx=(x-a.x)/a.len,dz=(z-a.z)/a.len;
 const u=c*dx+s*dz,v=c*dz-s*dx,r=radius/a.len;
 if(abs(u)>span+r||abs(v)>.51+r)return;
 const lo=(bottom-a.y)/a.len,hi=(top-a.y)/a.len;
 if(hi<pivot-.05||lo>.45)return;
 const low=min(lo+r,(lo+hi)/2),high=max(hi-r,(lo+hi)/2);
 return {...profile(a.hinge??a.valve,u),x:u,z:v,low,high,radius:r,
  floor:saddle(u,v),n:max(1,Math.ceil((high-low)/max(.019,r)))};
}

export const walker={eye:1.62,radius:.118,height:.074/(PI*.118**2)};

// Projected immersed area drives the withdrawal reflex. Test the
// current aperture, not a sphere around the animal. Sample a broad
// load across its extent along the hinge as well as through its centre.
export function loadCavity(a,loads){
 const angle=a.hinge.angle,c=cos(angle),s=sin(angle),cs=cos(a.yaw),sn=sin(a.yaw);
 let stimulus=0;
 const walls=[];
 for(const b of loads){
  const dx=b.x-a.x,dz=b.z-a.z;
  if(abs(dx)>a.len+b.l||abs(dz)>a.len+b.l)continue;
  const yaw=(b.yaw??0)-a.yaw;
  const breadth=hypot(b.l*sin(yaw),b.w*cos(yaw));
  const length=hypot(b.l*cos(yaw),b.w*sin(yaw));
  const h=b.h;
  if(max(breadth,length)*h<.0004*a.len*a.len)continue;
  const q=column(a,b.x,b.z,b.y-h/2,b.y+h/2,.5*breadth);
  if(!q)continue;
  const y=(b.y-a.y)/a.len,half=h/(2*a.len);
  const top=pivot+c*q.rise;
  const depth=max(0,min(top,y+half)-max(q.floor,y-half));
  // Horizontal half-width of the interior at the immersed midpoint.
  const v=min(top,y+half)-depth*.5-pivot,w=abs(q.z);
  const t=(v*c+w*s)/q.rise;
  const edge=s*v+q.breadth*sqrt(max(0,4*t*(1-t)));
  if(depth>0&&w*c<edge&&abs(q.x)<span){
   stimulus+=depth*min(length/a.len,2*(span-abs(q.x)));
  }
  if(w>.08+max(q.breadth,s*q.rise)+q.radius||y+half<q.floor)continue;
  walls.push(q);
  if(length>.07*a.len){
   for(const sign of [-1,1]){
    const du=sign*.37*length;
    const other=column(a,b.x+du*cs,b.z+du*sn,b.y-h*.36,b.y+h*.36,breadth*.36);
    if(other)walls.push(other);
   }
  }
 }
 return {intrusion:stimulus>=.003,walls};
}

// A fixed or actively supported obstacle supplies the reaction. The
// adductor can spend its whole reserve isometrically against a blockage.
export function limitStroke(from,to,walls){
 if(!walls.length||to>=from)return to;
 const n=Math.ceil((from-to)/.018);
 for(const q of walls){
  let safe=from;
  const bound=min(0,columnGap(q,from))-.000001;
  for(let i=1;i<=n;i++){
   let trial=from+(to-from)*i/n;
   if(columnGap(q,trial)<bound){
    for(let k=0;k<8;k++){
     const mid=.5*(safe+trial);
     if(columnGap(q,mid)<bound)trial=mid;else safe=mid;
    }
    to=safe;break;
   }
   safe=trial;
  }
 }
 return to;
}

export function shellGap(a,x,y,z,eye,height,radius){
 const feet=y-eye;
 const q=column(a,x,z,feet,feet+height,radius);
 if(!q)return Infinity;
 const leaf=a.valve;
 let gap=columnGap(q,(leaf??a.hinge).angle,leaf?.side);
 if(!leaf&&q.x*q.x/.464**2+q.z*q.z/.186**2<1)
  gap=min(gap,max((feet-a.y)/a.len-q.floor,pivot-(feet+height-a.y)/a.len));
 return gap*a.len;
}

// Sweep the standing capsule in small increments, including fast travel.
// Accept motion out of an existing overlap (e.g. a hand moved the shell).
export function sweepShellBeds(records,from,to){
 if(!records)return false;
 const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
 const distance=hypot(dx,dy,dz);
 if(!distance)return false;
 let end=1,lift=0;
 for(const rec of records.values())for(const a of rec.shellBed??[]){
  if(!(a.valves||a.valve)||a.carried||abs(a.x-from.x)>a.len+distance||
     abs(a.z-from.z)>a.len+distance||abs(a.y-from.y)>a.len+walker.eye+distance)continue;
  const n=Math.ceil(distance/(walker.radius*.44)),p={};
  function gap(t){
   p.x=from.x+t*dx;p.y=from.y+t*(dy+lift);p.z=from.z+t*dz;
   return shellGap(a,p.x,p.y,p.z,walker.eye,walker.height,walker.radius);
  }
  // A planted foot can follow the rising saddle. Limit the grade so
  // walking into a steep wall cannot lift the swimmer over it.
  if(!dy&&a.valves){
   const foot=from.y-walker.eye;
   const at=column(a,to.x,to.z,foot,foot+walker.height,walker.radius);
   if(at&&abs(at.z)<.16&&abs(at.x)<.38){
    const rise=a.y+a.len*at.floor-foot;
    if(rise>0&&rise<min(.14,1.1*distance))lift=rise;
   }
  }
  let safe=0,prev=gap(0);
  for(let i=1;i<=n;i++){
   let t=i*end/n;
   const d=gap(t);
   if(d<min(0,prev)-1e-7){
    for(let k=0;k<10;k++){
     const mid=.5*(t+safe);
     if(gap(mid)<min(0,prev))t=mid;else safe=mid;
    }
    end=safe;break;
   }
   safe=t;prev=d;
  }
 }
 if(end===1&&!lift)return false;
 to.x=from.x+dx*end;to.y=from.y+(dy+lift)*end;to.z=from.z+dz*end;
 return true;
}

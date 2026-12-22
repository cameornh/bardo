// Local coordinates in units of the visitor's half-length. The broad
// mantle terminates in a rolled collar ahead of the fin insertions.
const {sin,cos,hypot,sqrt,max,min,exp,PI,atan2}=Math;
const pearl=[.64,.48,.42],copper=[.38,.133,.093];
const tint=(c,t)=>c.map(k=>t*k);
const limit=(v,r)=>min(r,max(-r,v));
const bell=(u,w)=>exp(-u*u/(w*w));
const links=7;

// A compliant arm crown. Integrate the trailing bend of successive sections
// relative to the head. A muscular strike changes the resting length of the
// two extensible clubs. The eight arms have fixed lengths throughout.
export function stepArms(v,dt,flow,attention){
 const yaw=v.bodyYaw??v.yaw;
 const p=v.armPose??={yaw,extension:0,bend:Array(links).fill(0),speed:Array(links).fill(0)};
 const turn=atan2(sin(yaw-p.yaw),cos(yaw-p.yaw));
 p.yaw=yaw;
 // Each lateral eye slews towards the bearing at its own optical centre.
 // Limit convergence when a target passes behind the other eye.
 const gaze=p.gaze??=[[0,0],[0,0]];
 for(const [i,eye] of gaze.entries()){
  const side=i*2-1;
  let x=0,y=0;
  if(attention){
   const dx=attention.x-v.x,dz=attention.z-v.z;
   const f=dx*cos(yaw)+dz*sin(yaw)-.49*v.size;
   const b=side*(dz*cos(yaw)-dx*sin(yaw))-.18*v.size;
   const h=(attention.y??v.y)-v.y-.028*v.size;
   const d=hypot(f,b,h)||1;
   x=limit(f/d,.37);y=limit(h/d,.31);
  }
  eye[0]+=(x-eye[0])*(1-exp(-dt*13));
  eye[1]+=(y-eye[1])*(1-exp(-dt*13));
 }
 const side=cos(yaw)*((flow?.z??0)-(v.vz??0))-sin(yaw)*((flow?.x??0)-(v.vx??0));
 const reach=v.state==='pursuing baitfish'?1:0;
 p.extension+=(reach-p.extension)*(1-exp(-dt*(reach?24:9)));
 const steps=max(1,Math.ceil(dt*90)),h=dt/steps;
 for(let k=0;k<steps;k++)for(let j=0;j<links;j++){
  const t=(j+1)/links,parent=j?p.bend[j-1]:0;
  const omega=32-13*t;
  const d=p.bend[j]-turn/steps;
  const target=parent+limit(side*.19,.12)*t;
  p.speed[j]=(p.speed[j]+h*omega*omega*(target-d))/(1+1.7*h*omega);
  p.bend[j]=limit(parent+limit(d+h*p.speed[j]-parent,.27),1.07);
 }
}

export function armPath(v,i){
 const club=i>=8,side=i===8?-1:1,a=i*PI/4,p=v.phase;
 const spread=sin(a),across=cos(a),reach=v.armPose?.extension??0;
 let x=.582,y=club?-.071:.116*spread,z=club?.08*side:.138*across;
 const length=club?.66+.44*reach:.47+.076*cos(2*a)+.037*sin(3*a);
 const path=[[x,y,z]];
 for(let j=0;j<links;j++){
  const t=(j+.5)/links;
  const curl=.76*cos(3.85*t-1.05)+.18*sin(.74*p+2*i-4*t);
  const pitch=club?-.13+.144*sin(4*t+p*.6)* (1-reach):spread*curl-.126+.12*sin(6*t+.43*p-i);
  const sweep=(club?side*(.22-.29*t):across*curl+.14*cos(p*.53+2*i+5*t))+(v.armPose?.bend[j]??0);
  const d=length/links;
  x+=d*cos(pitch)*cos(sweep);y+=d*sin(pitch);z+=d*cos(pitch)*sin(sweep);
  path.push([x,y,z]);
 }
 return path;
}

export const armRadius=(i,t)=>i>=8?.017+.023*bell(t-.876,.12):.051*(1-.87*t*t);

export function finSection(v,t,count){
 const a=t*PI,w=.297*sin(a)**.82,slope=.39*sin(v.phase-3.8*t);
 return {x:-.61-.328*cos(a),y:.006+slope*w*.48,z:.114+w*.47,slope,
  length:.44*PI/count*(.22+.86*sin(a)),height:.012+.013*sin(a),width:.032+w*.71};
}

// Blunt cap, almost cylindrical trunk and slightly flared lip. Fit each
// covariance to the meridian and circumference with the same local normals
// used for the angle-dependent reflector stacks.
function mantle(u,squeeze){
 const a=min(1,u/.3)*PI/2,flare=bell(u-.974,.026);
 const x=u<.3?-.91+.3*(1-cos(a)):-.61+.973*(u-.3)/.7;
 const radius=sin(a)*(.226+.016*sin(PI*u)-.038*u**3+.019*flare)*squeeze;
 return {x,radius};
}
export function drawBriefSquid(v,pixels,point,lobe,line,oval,rows,fade,uw){
 const fine=pixels>142,mid=pixels>52,detail=pixels>21;
 const r=v.size,p=v.phase,yaw=v.bodyYaw??v.yaw,C=cos(yaw),S=sin(yaw);
 const squeeze=.971+.029*cos(p);
 const aim=(x,y,z)=>[C*x-S*z,y,S*x+C*z];
 const shift=sin(132*r+3*(v.rank??0));
 function coat(e,spacing){
  if(!e)return;
  e.squidIridophore=true;e.spacing=spacing;
 }
 function panel(u,vv,w,a,b,thickness,rgb,normal,bend){
  const e=oval(rows,...point(u,vv,w),...aim(...a).map(x=>x*r),...aim(...b).map(x=>x*r),
   thickness,...rgb,fade,.08,uw,.29,0,0,.01);
  if(!e)return;
  [e.nx,e.ny,e.nz]=aim(...normal);
  e.bend=bend;e.micro=e.skin=true;
  return e;
 }
 if(detail){
  // The visceral mass is inset from the muscular wall, leaving the
  // water-filled margin and posterior cap translucent. The renderer
  // composites the thin wall samples back to front over this core.
  lobe(-.175,-.011,0,.456,.127*squeeze,.137*squeeze,[.46,.241,.162]);
  lobe(-.137,.089,0,.498,.047,.068,[.685,.508,.387]);
  const N=fine?18:mid?13:7,M=fine?18:mid?12:8,da=PI*2/M;
  for(let i=0;i<N;i++){
   const u=(i+.5)/N,{x,radius:R}=mantle(u,squeeze);
   const lo=mantle(i/N,squeeze),hi=mantle((i+1)/N,squeeze);
   const dx=hi.x-lo.x,dr=hi.radius-lo.radius,d=hypot(dx,dr);
   for(let k=0;k<M;k++){
    const a=(k+.5)*da,b=sin(a),c=cos(a),h=.91*R*c;
    const shell=1-.2*c+.058*sin(12*u+3*a);
    const color=tint(u>.949?copper:pearl,shell);
    const n=[-dr,dx*c/.91,dx*b],length=hypot(...n);
    const e=panel(x,h,R*b,[dx,.91*dr*c,dr*b],[0,-da*R*b,da*R*c],.158,
     color,n.map(t=>t/length),[u<.3?PI/(.6*N):0,da*dx/d,0,0]);
    if(e&&u<.95){
     // Optical depth per sample accounts for overlapping tangent patches.
     e.soft=.46;
     e.density*=1-exp(-(.57+.15*sin(PI*u)));
     e.trans=.32;
    }
    if(u<.95&&c>-.72)coat(e,.979+.062*sin(5*u+2*c+shift)+.047*c);
   }
  }
  // Sparse reddish chromatophores sit just outside the reflector layer.
  for(let i=0;i<(fine?154:mid?42:0);i++){
   const u=.12+.796*((.618034*i+1+.13*shift)%1),a=2.39996*i+sin(i*57.9);
   const {x,radius}=mantle(u,squeeze),R=radius+(fine?.014:.019);
   const b=sin(a),c=cos(a),size=.006+.009*(.5+.5*sin(i*18.13));
   panel(x,.91*R*c,R*b,[size*1.34,0,0],[0,-size*b,size*c],.43,
    tint(copper,.44+.57*(.5+.5*cos(i*7.21))),[0,c,b],[0,0,0,0]);
  }
 }else coat(lobe(-.22,0,0,.69,.214,.233,pearl),.987);
 // The broad fin margin runs round the posterior cap. A travelling
 // wave changes both its elevation and its reflecting normal.
 for(const side of [-1,1]){
  const count=fine?24:mid?12:5;
  for(let i=0;i<count;i++){
   const t=(i+.5)/count;
   const {x,y,z,length,height,width,slope:dy}=finSection(v,t,count);
   // Resolve the span of the thin membrane so its feathered edge
   // stays narrow even when the whole fin is translucent.
   const strips=fine?4:mid?2:1;
   for(let j=0;j<strips;j++){
    const across=(2*j+1)/strips-1,offset=width*across;
    const depth=height*(1-.42*across),len=hypot(1,dy);
    const e=lobe(x,y+offset*dy,side*(z+offset),length,depth,width/strips,
     [.57,.426,.371],detail?.545-.064*across:.83,detail?.43:.23,side*dy);
    if(e){
     Object.assign(e,{nx:S*side*dy/len,ny:1/len,nz:-C*side*dy/len,micro:true});
     coat(e,.91+.08*t+.04*across);
    }
   }
  }
 }
 lobe(.46,.012,0,.232,.169,.198,[.55,.386,.321]);
 for(const side of [-1,1]){
  lobe(.48,.026,side*.173,.128,.128,.063,[.21,.13,.107]);
  const eye=lobe(.49,.028,side*.19,.115,.112,.068,[.56,.615,.59],1,.068);
  if(eye){
   const [f,h]=v.armPose?.gaze?.[side>0?1:0]??[0,0];
   eye.iris={side,f,h};eye.rough=.105;eye.micro=true;
  }
 }
 if(detail){
  lobe(.389,-.137,0,.175,.059,.083,pearl);
  lobe(.544,-.145,0,.046,.035,.054,copper);
  for(const side of [-1,1]){
   for(let j=0;j<7;j++)lobe(.382+j*.029,.129-.002*j,side*.122,.009,.009,.008,copper);
  }
 }
 for(let i=0;i<10;i++){
  const path=armPath(v,i),club=i>=8,skip=fine?1:mid?2:4;
  for(let j=0;j<links;j+=skip){
   const end=min(links,j+skip),t=(j+end)*.5/links;
   const radius=armRadius(i,t);
   line(point(...path[j]),point(...path[end]),radius,tint(pearl,.82+.17*cos(i*1.14)),1,.11);
   if(fine&&j>1&&(!club||j>4)){
    const [x,y,z]=path[j],d=hypot(y,z)||1;
    lobe(x,y-radius*y/d,z-radius*z/d,.012,.009,.011,[.8,.62,.52]);
   }
  }
 }
}

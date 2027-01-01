import {randomSequence} from './family.js';
import {section,apron} from './gallery-section.js';
import {bedById} from './coastal-bed-stocks.js';

const {cos,sin,hypot,max,min,PI}=Math;
const shell=[.374,.31,.176],malt=[.667,.413,.213],cream=[.905,.743,.491];
const clay=[.652,.219,.073];

// Local coordinates follow the actual segments, including in the hand.
// The same primitives supply the surface for a pick or a contact.
export function galleryShape(a,out,span,dy=0,fine=true,visibility=1){
 const L=a.len*a.sizeScale;
 const line=(u,v,r,col,flat=1,trans=.12)=>{
  const e=span(out,...u,...v,L*r,...col,visibility,.016,a.ashore?0:1,flat,.38,0,trans);
  if(e)e.micro=e.bedAligned=true;
  return e;
 };
 const duct=bedById.get(a.speciesId).duct;
 if(a.worm)parchment(a,line,L,duct,dy,fine);
 else mud(a,line,L,duct,dy,fine);
}

function mud(a,line,L,d,dy,fine){
 const c=cos(a.yaw),s=sin(a.yaw),pitch=sin(a.stride.pitch);
 const p=(u,h,w=0)=>[a.x+L*(u*c-w*s),a.y+dy+L*(h+pitch*u),a.z+L*(u*s+w*c)];
 const yaw=.36*(a.gazeYaw??0)*(a.gazeWeight??0),tilt=.43*(a.gazePitch??0)*(a.gazeWeight??0);
 const head=(u,h,w=0)=>p(.18+u*cos(yaw)-w*sin(yaw),h+tilt*u,w*cos(yaw)+u*sin(yaw));
 line(p(-.185,-.004),p(.246,0),.105,shell,.9);
 line(p(-.065,.038),head(.107,.007),.077,malt,.76);
 line(head(.018,.023),head(.169,.013),.035,shell,.6);
 let base=p(-.127,-.005);
 for(const [i,q] of a.stride.tail.nodes.entries()){
  const next=[q.x,q.y+dy,q.z],r=q.r/L;
  const dx=base[0]-next[0],dz=base[2]-next[2],m=hypot(dx,dz)||1;
  const t=(u,h,w)=>[next[0]+L*(dx*u-dz*w)/m,next[1]+L*h,next[2]+L*(dz*u+dx*w)/m];
  line(base,next,r,i%2?malt:shell,.87);
  if(fine){
   line(t(.016,.75*r,-r*.72),t(.016,.75*r,r*.72),.012,cream,.63);
   for(const side of [-1,1])line(t(.008,.69*r,.57*side*r),t(.016,.07*r,.94*side*r),.009,cream);
   if(i<d.fans){
    const sweep=.5*d.stroke*sin(a.gait-i*2*PI/d.fans);
    for(const sign of [-1,1]){
     line(t(.038,-.023,.027*sign),t(sweep,-.094,sign*d.radius),.031,cream,.56,.34);
    }
   }
  }
  if(i===a.stride.tail.nodes.length-1){
   for(let k=-2;k<=2;k++){
    const tip=t(-.132+.015*k*k,.002,.066*k);
    line(t(.022,0,.013*k),tip,.046,k?malt:clay,.33,.23);
    if(fine)line(t(-.02,.013,.018*k),tip,.007,cream,.39);
   }
  }
  base=next;
 }
 for(const side of [-1,1]){
  if(fine){
   line(p(.183,.028,.046*side),p(.058,.084,.042*side),.013,malt,.66);
   line(p(.064,.084,.042*side),p(-.144,.055,.056*side),.012,malt,.57);
  }
  // A working cheliped rakes back low and recovers clear of the
  // sediment. Rotate the whole distal fan about the elbow, including
  // the filtering bristles, for contact and display alike.
  const stroke=a.gait+side*PI/2;
  const rake=(a.pumping??0)*(.12+.16*max(0,1-(a.bedY-a.bed)/(.26*L)));
  const swing=rake*cos(stroke),lift=rake*sin(stroke);
  const claw=(u,h,w)=>{
   const reach=(u-.156)*cos(lift)-(h+.054)*sin(lift);
   const z=w-.161*side;
   return p(.156+reach*cos(swing)-z*sin(swing),-.054+(h+.054)*cos(lift)+(u-.156)*sin(lift),
    .161*side+z*cos(swing)+reach*sin(swing));
  };
  const elbow=p(.156,-.054,.161*side),wrist=claw(.31,-.059,.203*side);
  line(p(.091,-.036,.055*side),elbow,.041,shell);
  line(elbow,wrist,.046,malt);
  line(wrist,claw(.495,-.026,.152*side),.056,clay,.92);
  if(!fine)continue;
  line(claw(.437,-.042,.144*side),claw(.551,-.053,.112*side),.022,malt);
  line(claw(.428,-.002,.181*side),claw(.528,.002,.168*side),.022,cream);
  line(claw(.518,.002,.168*side),claw(.556,-.027,.133*side),.011,clay);
  for(let j=0;j<10;j++){
   const u=.263+.022*j;
   line(claw(u,-.042,(.18-.005*j)*side),claw(u+.032,-.067,(.061-.005*j+.009*sin(j*2))*side),.0039,cream,1,.32);
  }
  const eye=head(.075,.046,.058*side);
  line(head(.027,.013,.043*side),eye,.02,cream);
  line(eye,head(.108,.05,.057*side),.019,[.041,.026,.016],1,0);
  for(let j=0;j<2;j++){
   const joint=head(.19+.015*j,.022+.017*j,(.068+.054*j)*side);
   line(head(.065,0,.047*side),joint,.011,malt);
   line(joint,head(.357+.146*j,.079+.019*j,(.118+.209*j)*side),.0044,cream);
  }
 }
 if(fine)for(const f of a.stride.feet){
  const knee=[f.kx,f.ky+dy,f.kz];
  line([f.hx,f.hy+dy,f.hz],knee,.018,malt);
  line(knee,[f.x,f.y+dy,f.z],.012,cream);
 }
}

// Thin, cupped blades use the common volume transport pass. The field is
// measured in radii along each axis and extinction in inverse metres.
function membrane(e,extinction,cup=0){
 if(!e)return;
 const a=hypot(e.ax,e.ay,e.az),b=hypot(e.sx,e.sy,e.sz);
 e.soft=.5;
 e.seaForm={tag:[a,b/a,b*e.thirdRatio,-21],frame:[cup,extinction,0,0],optics:[1.388,.89,.31,.35]};
}

const milk=[.88,.811,.688],blush=[.81,.441,.298],silk=[.934,.893,.79];
function parchment(a,line,L,d,dy,fine){
 const {joints:b,elevations:y,radii:r}=a.spine,last=y.length-1;
 const node=i=>[b[2*i],y[i]+dy,b[2*i+1]];
 let prev=null;
 for(let i=0;i<=last;i++){
  const u=2*max(0,i-1),v=2*min(last,i+1),dx=b[u]-b[v],dz=b[u+1]-b[v+1],m=hypot(dx,dz)||1;
  const slope=(y[u/2]-y[v/2])/m,c=1/hypot(1,slope);
  const p=(f,h,w=0)=>{
   const x=(f-slope*h)*c;
   return [b[i*2]+L*(dx*x-dz*w)/m,y[i]+dy+L*(h+slope*f)*c,b[i*2+1]+L*(dz*x+dx*w)/m];
  };
  const radius=r[i]/L;
  if(i){
   const blushAmount=max(0,1-i/6)+.24*(i/last)**3;
   const tone=milk.map((v,j)=>v+(blush[j]-v)*blushAmount);
   const body=line(node(i-1),node(i),.53*(r[i-1]+r[i])/L,tone,.93,.14);
   if(body){
    // Overlap the neighbouring soft rings along their own tangent.
    // Keep the free head and tail ends rounded at their original size.
    if(i>1&&i<last){
     body.ax*=1.4;body.ay*=1.4;body.az*=1.4;
    }
    body.skinParent=prev;
    body.rough=.3;
    prev=body;
   }
  }
  if(!fine)continue;
  // One flexible paddle at each of the three pump stations. Tilt the
  // whole blade with its power stroke. No separate ribs or painted rims.
  const k=(i-8)/2;
  if(Number.isInteger(k)&&k>=0&&k<d.fans){
   const stroke=.5*d.stroke*sin(a.gait-k*2*PI/d.fans);
   const fan=line(p(-stroke*.25,.017),p(stroke,.064+d.radius),d.radius,silk,.18,.41);
   if(fan){
    // The free edge spans the tube, even when a fan passes vertical.
    fan.sx=-L*d.radius*dz/m;fan.sy=0;fan.sz=L*d.radius*dx/m;
   }
   membrane(fan,338,.47);
  }
  if(i===7)line(p(-.026,.021),p(.052,.033),.034,[.466,.276,.146],.83,.16);
  for(const side of [-1,1]){
   if(i===0){
    const joint=p(.075,.034,.044*side);
    line(p(-.012,.005,.017*side),joint,.012,blush);
    line(joint,p(.143,.022,.06*side),.006,milk);
   }
   if(i===5){
    // The pair of aliform lobes holds the mucus net upstream of the
    // collecting cup. The free ends curl back along the trunk.
    const wing=line(p(.043,.011,.031*side),p(-.111,.12,.079*side),.043,silk,.32,.4);
    membrane(wing,325,.72);
   }else if(i<5||i>8){
    const w=radius*side;
    const fringe=line(p(.017,.003,.36*w),p(-.029,.011,1.78*w),.023,i<5?blush:milk,.45,.31);
    membrane(fringe,i<5?680:414,.23);
   }
  }
 }
}

// Thin layers folded up out of the tube lining. The exposed height
// follows consolidation and burial at each mouth independently.
export function drawGalleries(list,eye,ground,land,out,span){
 for(const p of list){
  const {x,z,length:L,r:R,lining,bound}=p;
  if(!lining||bound<.01||eye&&hypot(x-eye.x,p.bed-eye.y,z-eye.z)>42*L)continue;
  const random=randomSequence((x*1e6)^(z*1e7)),q=section(p);
  const sand=apron(p,q).height*L;
  for(const b of p.ports){
   const h=land.height(b.x,b.z),bed=ground.height(b.x,b.z)+b.bed-h;
   const exposed=R*bound*.66*lining;
   if(h-b.bed>sand+exposed)continue;
   const phase=random()*2*PI;
   const count=42;
   for(let i=0;i<count;i++){
    const a=2*PI*i/count,dx=cos(a),dz=sin(a);
    const fold=.054*sin(3*a+phase)+.027*cos(9*a-phase);
    const height=sand+exposed*(1+.19*sin(2*a+phase)+.092*sin(5*a)+.084*random());
    const radius=R*(1.075+fold);
    const cx=b.x+dx*radius,cz=b.z+dz*radius;
    const tone=.91+.14*random();
    const e=span(out,cx-dx*.078*R,bed-R*.49,cz-dz*.078*R,
     cx+dx*.063*R,bed+height,cz+dz*.063*R,.264*R,
     .64*tone,.424*tone,.192*tone,1,.022,1,.15,.68,0,.24);
    if(!e)continue;
    // Orient the wide axis tangent to the paper, including vertical folds.
    e.sx=-dz*.264*R;e.sy=0;e.sz=dx*.264*R;
    e.micro=e.bedAligned=true;
   }
  }
 }
}

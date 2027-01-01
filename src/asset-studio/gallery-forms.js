import {randomSequence} from './family.js';
import {bankProfile,galleryHeight} from './bed-gallery.js';
import {bedById} from './coastal-bed-stocks.js';

const {cos,sin,hypot,max,min,PI}=Math;
const shell=[.374,.31,.176],malt=[.667,.413,.213],cream=[.905,.743,.491],ivory=[.949,.864,.698];
const clay=[.652,.219,.073],rose=[.786,.322,.208],olive=[.237,.177,.076];

// Local coordinates follow the actual segments, including in the hand.
// The same primitives supply the surface for a pick or a contact.
export function galleryShape(a,out,span,dy=0,fine=true,visibility=1){
 const L=a.len*a.sizeScale;
 const line=(u,v,r,col,flat=1,trans=.12)=>{
  const e=span(out,...u,...v,L*r,...col,visibility,.016,a.ashore?0:1,flat,.38,0,trans);
  if(e)e.micro=e.bedAligned=true;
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
  const elbow=p(.156,-.054,.161*side),wrist=p(.31,-.059,.203*side);
  line(p(.091,-.036,.055*side),elbow,.041,shell);
  line(elbow,wrist,.046,malt);
  line(wrist,p(.495,-.026,.152*side),.056,clay,.92);
  if(!fine)continue;
  line(p(.437,-.042,.144*side),p(.551,-.053,.112*side),.022,malt);
  line(p(.428,-.002,.181*side),p(.528,.002,.168*side),.022,cream);
  line(p(.518,.002,.168*side),p(.556,-.027,.133*side),.011,clay);
  for(let j=0;j<10;j++){
   const u=.263+.022*j;
   line(p(u,-.042,(.18-.005*j)*side),p(u+.032,-.067,(.061-.005*j+.009*sin(j*2))*side),.0039,cream,1,.32);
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

function parchment(a,line,L,d,dy,fine){
 const {joints:b,elevations:y,radii:r}=a.spine,last=y.length-1;
 for(let i=0;i<=last;i++){
  const u=2*max(0,i-1),v=2*min(last,i+1),dx=b[u]-b[v],dz=b[u+1]-b[v+1],m=hypot(dx,dz)||1;
  const p=(f,h,w=0)=>[b[i*2]+L*(dx*f-dz*w)/m,y[i]+dy+L*h,b[i*2+1]+L*(dz*f+dx*w)/m];
  const radius=r[i]/L;
  if(i)line([b[u],y[i-1]+dy,b[u+1]],p(0,0),radius,i<=4?cream:i===7?olive:ivory,1,.23);
  if(!fine)continue;
  if(i>=5&&i<=7)line(p(-.023,radius*.72),p(.027,radius*.72),.024,olive,.79);
  const k=(i-8)/2;
  if(Number.isInteger(k)&&k>=0&&k<d.fans){
   const stroke=.5*d.stroke*sin(a.gait-k*2*PI/d.fans);
   for(let j=-3;j<=3;j++){
    const h=.018+d.radius*cos(j*.43),w=d.radius*sin(j*.43);
    line(p(0,.005),p(stroke,h,w),.022,cream,.66,.39);
    line(p(stroke*.8,h*.88,w*.88),p(stroke,h,w),.019,rose,.6,.26);
   }
  }
  for(const side of [-1,1]){
   if(i===0){
    const base=p(.052,.018,.034*side),bend=p(.111,.039,.023*side);
    line(p(-.031,.005),base,.031,rose,.78);
    line(base,bend,.013,cream);
    line(bend,p(.169,.029,.061*side),.007,ivory);
   }
   if(i>12)line(p(.016,.005,.021*side),p(-.019,.014,radius*side),.009,rose,.62,.2);
   if(i===5){
    // The broad wings ahead of the pouch are separate from the pistons.
    for(let j=0;j<6;j++){
     line(p(.025-.01*j,.014,.027*side),p(.059-.025*j,.051+.008*j,(.088+.009*sin(j*.7))*side),.022,cream,.68,.31);
    }
   }else{
    const tip=p(-.01,.008,side*radius*1.53);
    line(p(.009,0,.6*side*radius),tip,.51*radius,i<5?rose:cream,.72,.27);
    if(i<5||i>12)line(tip,p(-.023,.016,2*side*radius),.004,malt);
   }
  }
 }
}

// Sloping banks merge into the substrate. Only the two mouths of the
// lined passage expose the folded paper above the sand.
export function drawGalleries(list,eye,ground,land,out,span){
 for(const g of list){
  const {x,z,yaw,length:L,r:R,lining,bound}=g;
  const dist=eye?hypot(x-eye.x,g.bed-eye.y,z-eye.z):0;
  if(bound<.01||dist>42*L)continue;
  const c=cos(yaw),s=sin(yaw),random=randomSequence((x*1e6)^(z*1e7));
  const point=(u,w)=>[x+c*u-s*w,z+s*u+c*w];
  const datum=b=>b.bed+(ground&&land?ground.height(b.x,b.z)-land.height(b.x,b.z):0);
  const sand=[.353,.293,.191],paper=[.694,.484,.216];
  const patch=(px,y,pz,dx,dz,r,h,tone,color=sand)=>{
   const e=span(out,px-dx,y,pz-dz,px+dx,y,pz+dz,r,
    color[0]*tone,color[1]*tone,color[2]*tone,1,.015,1,h/r,.84,0,color===paper?.18:0);
   if(e)e.micro=e.bedAligned=true;
  };
  const bank=([x1,z1],[x2,z2],bed,lip)=>{
   const mx=(x1+x2)*.5,mz=(z1+z2)*.5,dx=x2-x1,dz=z2-z1;
   const height=galleryHeight(g,mx,mz),width=R*(.4+.21*random()),tone=.72+.41*random();
   const h=height*(lip&&lining?.37:.95);
   patch(mx,bed,mz,dx,dz,width,h,tone);
   if(!lip&&dist<6*L){
    const spread=R/hypot(dx,dz);
    for(let j=0;j<4;j++){
     const v=(random()-.5)*spread,t=random()-.5;
     patch(mx+dx*t-dz*v,bed,mz+dz*t+dx*v,dx*.52,dz*.52,
      width*(.55+.4*random()),h*(.49+.55*random()),tone*(.75+.41*random()));
    }
   }
   if(lip&&lining){
    const variation=.86+.22*random();
    patch(mx,bed,mz,dx,dz,.176*R,height*variation,.83+.24*random(),paper);
    patch(mx,bed+.88*height*variation,mz,.81*dx,.81*dz,.13*R,.098*height,1.16+.19*random(),paper);
   }
   if(dist>6*L)return;
   for(let j=0;j<9;j++){
    const t=random()-.5,b=(random()-.5)*2*width/hypot(dx,dz);
    const px=mx+dx*t-dz*b,pz=mz+dz*t+dx*b;
    const grain=width*(.036+.164*random()),angle=2*PI*random();
    const y=bed+h*max(0,1-(b*hypot(dx,dz)/width)**2);
    patch(px,y,pz,grain*cos(angle),grain*sin(angle),grain*.75,min(.23*h,grain),tone*(.58+1.23*random()));
   }
  };
  const base=datum(g);
  for(const sign of [-1,1]){
   const edge=i=>{
    const u=i*.119*L;
    return point(u,bankProfile(g,u,sign).offset);
   };
   for(let i=-6;i<6;i++)bank(edge(i),edge(i+1),base,false);
   const floor=datum(g.ports[sign<0?0:1]);
   const lip=i=>{
    const a=i*PI/10,r=R*(1+.068*cos(a*3+z)+.053*sin(a*7+x));
    return point(sign*.777*L+r*cos(a),r*sin(a));
   };
   for(let i=0;i<20;i++)bank(lip(i),lip(i+1),floor,true);
  }
 }
}

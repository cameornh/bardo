import {eyeSite,snout,trunk} from './lined-seahorse.js';
import {meld,ellipsoid,sectionDepth} from './sea-surface-math.js';
import {horseForm} from './seahorse-form.js';

export const isHorseSurface=type=>type<=horseForm.trunk&&type>=horseForm.eye;

// Smooth transverse sections through the same stations as the contact
// hull. Widen the horizontal cuts where the neck inclines. Interpolate
// the centre, depth and half breadth with shared derivatives at the joins.
const breadth=[.044,.054,.061,.06,.051,.042,.039,.043,.05];
const depth=[1,1,1,1,1.16,1.34,1.14,1.27,1.16];
const section=trunk.map(([x,,r],i)=>[x,r*depth[i],breadth[i]]);
const gradient=section.map((p,i)=>p.map((_,j)=>{
 if(!i||i===section.length-1)return 0;
 const a=section[i-1][j],b=section[i+1][j];
 return (b-a)/(trunk[i+1][1]-trunk[i-1][1]);
}));
const num=x=>x.toFixed(7);
const vec=xs=>'vec3('+xs.map(num).join(',')+')';
const coeffs=section.slice(1).map((b,i)=>{
 const dz=trunk[i+1][1]-trunk[i][1],a=section[i];
 const m=gradient[i].map(x=>x*dz),n=gradient[i+1].map(x=>x*dz);
 const c=a.map((x,j)=>3*(b[j]-x)-2*m[j]-n[j]);
 const d=a.map((x,j)=>2*(x-b[j])+m[j]+n[j]);
 return {a,m,c,d,dz};
});
function sampleSection(z){
 const i=trunk.findIndex((p,i)=>i>0&&z<=p[1]);
 if(i<0)return section.at(-1);
 const {a,m,c,d,dz}=coeffs[i-1],t=sat((z-trunk[i-1][1])/dz);
 return a.map((x,j)=>x+t*(m[j]+t*(c[j]+t*d[j])));
}
const curves=coeffs.map(({a,m,c,d,dz},i)=>{
 return `if(z<=${num(trunk[i+1][1])}){
   float t=clamp((z-(${num(trunk[i][1])}))/${num(dz)},0.,1.);
   return ${vec(a)}+t*(${vec(m)}+t*(${vec(c)}+t*${vec(d)}));
  }`;
}).join('\n  ');
const sites=snout.map(([x,z])=>vec([x,0,z]));
const eye=vec([eyeSite[0],eyeSite[2],eyeSite[1]]);

export const seahorseGLSL=/* glsl */`
 const float horseBody=${horseForm.trunk}.,horseHead=${horseForm.head}.;
 const float horseTail=${horseForm.tail}.,horseEye=${horseForm.eye}.;
 bool isSeahorse(float part){return part<=horseBody && part>=horseEye;}
 vec3 horseSection(float z){
  ${curves}
  return ${vec(section.at(-1))};
 }
 float horsePeak(float x){return 1./(1.+x*x);}
 float horseRod(vec3 p,vec3 a,vec3 b,float u,float v){
  vec3 d=b-a;
  float t=clamp(dot(d,p-a)/dot(d,d),0.,1.);
  return length(p-a-t*d)-mix(u,v,t);
 }
 float horseSkull(vec3 p,float seed,out vec3 f){
  p.y=abs(p.y);
  // The gill cover narrows into a shallow jaw below the tubular snout.
  vec3 cheek=p-${sites[0]};
  cheek.z+=.14*cheek.x;
  float d=seaOval(cheek,vec3(.085,.058,.072));
  d=seaMeld(d,seaOval(p-${sites[1]},vec3(.058,.054,.058)),.027);
  d=seaMeld(d,horseRod(p,${sites[2]},${sites[3]},.036,.017),.025);
  d=seaMeld(d,horseRod(p,${sites[3]},${sites[4]}-vec3(.012,0,0),.016,.012),.008);
  vec3 lip=p-${sites[4]};
  d=seaMeld(d,seaOval(lip+vec3(.009,0.,0.),vec3(.009,.015,.017)),.004);
  d=seaMeld(d,horseRod(p,vec3(.071,0.,-.044),vec3(.271,0.,-.026),.021,.004),.008);
  d=max(d,-seaOval(lip,vec3(.014,.009,.01)));
  // A folded operculum, cheek spur and raised brow around each globe.
  vec3 q=p-${eye};
  float orbit=length(q.xz);
  float rim=length(vec2(orbit-.023,q.y+.005))-.0085;
  d=seaMeld(d,rim,.009);
  d=seaMeld(d,horseRod(q,vec3(-.019,-.009,.014),vec3(-.009,.004,.042),.013,.003),.008);
  d=seaMeld(d,horseRod(p,vec3(.047,.038,-.022),vec3(.016,.064,-.047),.018,.003),.013);
  // An inclined, scalloped coronet with short points at the folded edges.
  float high=.111+.009*sin(seed*2.);
  vec3 crown=p-vec3(.018,0.,.063);
  crown.x+=.43*crown.z;
  d=seaMeld(d,seaOval(crown,vec3(.034,.029,.044)),.018);
  d=seaMeld(d,horseRod(p,vec3(.012,.017,.072),vec3(-.014,.033,high),.017,.004),.012);
  d=seaMeld(d,horseRod(p,vec3(.024,.012,.074),vec3(.026,.017,high-.009),.015,.004),.009);
  d=seaMeld(d,horseRod(p,vec3(.016,0.,.076),vec3(-.025,0.,high+.006),.021,.004),.009);
  f=vec3(orbit,q.x,q.z);
  return d;
 }
 // A low relief around a rounded polygon. The broad and narrow ridges
 // meet at the same ring coordinates as the pigment, even on a bent tail.
 float horseTrunk(vec3 p,out vec3 f){
  vec3 h=horseSection(p.z);
  float v=(p.x-h.x)/h.y;
  float row=(.189-p.z)*30.15+.36*v+.2*v*v;
  float ring=horsePeak(5.8*(fract(row+.5)-.5));
  float k=floor(row+.5);
  float raised=(k==0.||k==2.||k==4.||k==6.||k==10.)?1.:.25;
  float inChest=smoothstep(-.165,-.142,p.z)*(1.-smoothstep(.18,.217,p.z));
  float ridge=horsePeak(10.*(v+.57))+horsePeak(12.*(v-.15))+.68*horsePeak(13.*(v-.73));
  float back=smoothstep(.7,.985,-v);
  float rib=(.00165+.0025*ridge+.0046*back)*ring*(.73+raised);
  float neck=1.-inChest;
  float spine=horsePeak(6.*(fract((p.z-.23)*23.)-.5));
  float plates=inChest*(.0024*ridge+rib)+.007*neck*back*spine;
  vec2 xy=vec2(v,p.y/h.z);
  float end=p.z-clamp(p.z,-.155,.374);
  float d=(length(vec3(xy,end/.049))-1.)*h.z;
  f=vec3(v,row,ridge);
  return d-plates;
 }
 float horseLink(vec3 p,vec4 link,vec4 bend,out vec3 f){
  float x0=-link.x+bend.x*p.z,x1=link.x-bend.y*p.z;
  float u=clamp((p.x-x0)/max(.003,x1-x0),0.,1.);
  float r=mix(link.y,link.z,u);
  // The diagonal through a mitre is longer than its projection onto
  // either neighbouring link. Both sides therefore meet at full radius.
  // Cubic Hermite bow between the two joints. The centre goes through
  // both contacts, with the common tangent at either end. Transform z
  // into the local cross section before evaluating the plate profile.
  float slope=mix(-bend.x,bend.y,u);
  float bow=2.*link.x*u*(1.-u)*mix(bend.x,bend.y,u);
  float z=p.z*length(vec2(1.,slope))+bow;
  float v=z/r,row=(link.w+u*bend.z)*36.;
  float edge=horsePeak(6.*(fract(row+.5)-.5));
  float side=abs(p.y)/r;
  float ridge=horsePeak((abs(v)-.73)*9.);
  vec2 crossSection=vec2(v,side*1.08);
  float wide=mix(length(crossSection),sqrt(length(crossSection*crossSection)),.28);
  // Close the last cross section only beyond the tip. A round cylinder
  // along that entire link would cut off the ridges at its first joint.
  if(bend.w>.5)wide=length(vec2(wide,max(0.,p.x-x1)/r));
  float wall=(wide-1.-.047*ridge-(.042+.054*ridge)*edge)*r;
  // Only the free end is exposed. Keep the unclipped distance for the
  // normal so the internal cuts between moving links do not catch light.
  f=vec3(v,row,wall);
  return max(wall,(bend.w>.5?x0-p.x:max(x0-p.x,p.x-x1))-.001);
 }
 float seahorseField(vec3 p,vec4 tag,vec4 frame,vec4 aux,out vec3 f){
  f=vec3(0.);
  if(tag.w==horseTail)return horseLink(p,frame,aux,f);
  if(tag.w==horseEye)return length(p)-.021;
  p+=frame.xyz;
  if(tag.w==horseHead)return horseSkull(p,tag.y,f);
  return horseTrunk(p,f);
 }
 float horseLine(float d,float halfWidth,float px){
  return 1.-smoothstep(halfWidth*.52,halfWidth+px,abs(d));
 }
 // Broken strands, reticulation and chromatophore patches share material
 // coordinates. Filter the finest markings out as their footprint shrinks.
 vec3 seahorsePigment(vec3 p,vec4 tag,vec4 frame,vec4 aux,vec3 f,float px){
  float seed=tag.y;
  if(tag.w==horseEye){
   vec3 n=p/.021;
   float t=dot(normalize(n),aux.xyz);
   vec3 axis=normalize(cross(vec3(0.,0.,1.),aux.xyz));
   float spokes=sin(17.*atan(dot(n,cross(axis,aux.xyz)),dot(n,axis)+.0001)+seed);
   vec3 iris=mix(vec3(.048,.022,.01),vec3(.604,.347,.083),smoothstep(.18,.7,t));
   iris*=1.+.15*spokes*(1.-smoothstep(.0006,.0025,px));
   return mix(iris,vec3(.009,.006,.004),smoothstep(.751-px*9.,.781+px*9.,t));
  }
  bool tail=tag.w==horseTail;
  p=tail?vec3(f.x*.029,p.y,f.y*.022):p+frame.xyz;
  float fine=1.-smoothstep(.0014,.005,px);
  float clear=1.-smoothstep(.002,.013,px);
  vec3 b=p+seed;
  float bloom=3.*(seaCloud(b*34.)-.5);
  float fleck=2.4*(seaCloud(b*114.+.33*bloom)-.5);
  float grain=2.4*(seaCloud(b*317.+.43*fleck)-.5);
  float detail=bloom+.57*clear*fleck+.25*fine*grain;
  float mark=0.,back=0.,belly=0.,saddle=0.;
  vec3 cream=vec3(.851,.734,.479);
  if(tag.w==horseHead){
   // Narrow broken lines diverge from the orbit across the cheek.
   float spread=max(0.,-f.y);
   float arc=f.z-.26*f.y+.0019*detail;
   float trail=arc/(.008+.217*spread);
   float star=horseLine(fract(trail+.5)-.5,.135,px*15.);
   mark=star*smoothstep(.015,.039,spread)*(1.-smoothstep(.073,.143,spread))
      *(1.-smoothstep(1.7,2.55,abs(trail)))*.91;
   mark+=.5*horseLine(f.x-.025-.001*detail,.002,px);
   mark+=.43*horseLine(p.z+.014+.0015*detail,.0016,px)*smoothstep(.12,.19,p.x)*(1.-smoothstep(.257,.285,p.x));
   belly=smoothstep(.016,.058,-p.z);
   back=smoothstep(.01,.098,p.z);
   saddle=.22*smoothstep(.022,.029,f.x)*(1.-smoothstep(.029,.046,f.x));
  }else{
   float v=f.x+.026*detail;
   float row=f.y+.064*bloom;
   float rib=fract(row+.5)-.5;
   float bars=.5+.5*cos(1.53*row+.42*bloom+seed);
   back=smoothstep(.25,1.,-v);
   belly=smoothstep(.14,.935,v);
   saddle=bars*(.22+.41*back);
   float spot=length(vec2((rib+.047*bloom)*6.7,(abs(v)-.57+.031*fleck)*10.2));
   float beads=1.-smoothstep(.51,1.+px*64.,spot+.085*grain-.16*bloom);
   if(tail){
    mark=.93*beads+.27*horseLine(abs(v)-.68,.068,px*6.)*smoothstep(-.26,.3,bloom);
    saddle+=.16*horsePeak(5.*rib);
   }else{
    float neck=smoothstep(.066,.255,p.z);
    // Long, ivory pinstripes follow the S of the neck. They break into
    // small dashes and flecks on the keels at the shoulder.
    float contour=v+.14*sin(17.*p.z+seed)+.054*sin(42.*p.z);
    float tracks=horseLine(contour+.57,.048,px*7.)+horseLine(contour+.136,.045,px*7.)
                +horseLine(contour-.32,.047,px*7.)+horseLine(contour-.68,.038,px*7.);
    mark=.81*neck*tracks*(1.-smoothstep(.295,.38,p.z))+.73*beads*(1.-neck);
    mark+=(1.-neck)*(.34*f.z+.18*horsePeak(6.*rib))*(.66+.24*bloom);
    saddle*=1.-neck*.67;
   }
  }
  mark=clamp(mark*(.84+.23*detail)+.45*fine*smoothstep(1.21,1.63,detail),0.,1.);
  vec3 ground=mix(vec3(.414,.196,.048),vec3(.55,.292,.071),.45+.42*cos(seed));
  ground=mix(ground,vec3(.715,.473,.189),.75*belly);
  ground=mix(ground,vec3(.156,.061,.025),clamp(.29*back+saddle-.19*detail*clear,0.,.87));
  ground*=1.+.137*clear*bloom+.119*clear*fleck+.096*fine*grain;
  return mix(ground,cream,mark*clear);
 }
`;

// CPU reference for picking. Resolve the posed surface inside the bounds,
// including the water below the snout and on the inside of a tight curl.
const {abs,min,max,hypot,sqrt,floor,sin}=Math;
const sat=x=>min(1,max(0,x));
const smooth=t=>t*t*(3-2*t);
const peak=x=>1/(1+x*x);
const pulse=t=>peak(6*(t-Math.round(t)));
function bodyField(x,y,z){
 const [X,h,w]=sampleSection(z);
 const v=(x-X)/h,row=(.189-z)*30.15+.36*v+.2*v*v,k=floor(row+.5);
 const ring=peak(5.8*(row-k));
 const raised=k===0||k===2||k===4||k===6||k===10?1:.25;
 const chest=smooth(sat((z+.165)/.023))*(1-smooth(sat((z-.18)/.037)));
 const ridge=peak(10*(v+.57))+peak(12*(v-.15))+.68*peak(13*(v-.73));
 const back=smooth(sat((-v-.7)/.285));
 const rib=(.00165+.0025*ridge+.0046*back)*ring*(.73+raised);
 const plates=chest*(.0024*ridge+rib)+.007*(1-chest)*back*pulse((z-.23)*23-.5);
 return (hypot(v,y/w,(z-min(.374,max(-.155,z)))/.049)-1)*w-plates;
}
function linkField(x,y,z,[half,base,tip,offset],[a,b,step,end]){
 const lo=-half+a*z,hi=half-b*z;
 const t=sat((x-lo)/max(.003,hi-lo)),r=base+(tip-base)*t;
 const h=z*hypot(1,(a+b)*t-a)+2*half*t*(1-t)*(a+(b-a)*t);
 const v=h/r,s=y*1.08/r,ridge=peak((abs(v)-.73)*9);
 let wide=.72*hypot(v,s)+.28*sqrt(hypot(v*v,s*s));
 if(end)wide=hypot(wide,max(0,x-hi)/r);
 const wall=(wide-1-.047*ridge-(.042+.054*ridge)*pulse((offset+step*t)*36))*r;
 return max(wall,(end?lo-x:max(lo-x,x-hi))-.001);
}
function skullField(x,y,z,seed){
 y=abs(y);
 const [base,brow,chin,tube,lip]=snout;
 const [u,v,w]=eyeSite;
 const cheek=x-base[0];
 let d=ellipsoid(cheek,y,z-base[1]+.14*cheek,.085,.058,.072);
 const join=(f,k)=>{d=meld(d,f,k);};
 const rod=(a,b,c,u,v,w,r,t,k)=>{
  const dx=x-a,dy=y-b,dz=z-c;
  u-=a;v-=b;w-=c;
  const s=sat((dx*u+dy*v+dz*w)/(u*u+v*v+w*w));
  join(hypot(dx-u*s,dy-v*s,dz-w*s)-r-(t-r)*s,k);
 };
 join(ellipsoid(x-brow[0],y,z-brow[1],.058,.054,.058),.027);
 rod(chin[0],0,chin[1],tube[0],0,tube[1],.036,.017,.025);
 rod(tube[0],0,tube[1],lip[0]-.012,0,lip[1],.016,.012,.008);
 join(ellipsoid(x-lip[0]+.009,y,z-lip[1],.009,.015,.017),.004);
 rod(.071,0,-.044,.271,0,-.026,.021,.004,.008);
 d=max(d,-ellipsoid(x-lip[0],y,z-lip[1],.014,.009,.01));
 join(hypot(hypot(x-u,z-v)-.023,y-w+.005)-.0085,.009);
 rod(u-.019,w-.009,v+.014,u-.009,w+.004,v+.042,.013,.003,.008);
 rod(.047,.038,-.022,.016,.064,-.047,.018,.003,.013);
 const high=.111+.009*sin(seed*2);
 join(ellipsoid(x-.018+.43*(z-.063),y,z-.063,.034,.029,.044),.018);
 rod(.012,.017,.072,-.014,.033,high,.017,.004,.012);
 rod(.024,.012,.074,.026,.017,high-.009,.015,.004,.009);
 rod(.016,0,.076,-.025,0,high+.006,.021,.004,.009);
 return d;
}
export function horseDistance({tag,frame,aux},x,y,z){
 if(tag[3]===horseForm.eye)return hypot(x,y,z)-.021;
 if(tag[3]===horseForm.tail)return linkField(x,y,z,frame,aux);
 x+=frame[0];y+=frame[1];z+=frame[2];
 return tag[3]===horseForm.head?skullField(x,y,z,tag[1]):bodyField(x,y,z);
}

export function horseDepth(form,o,ray,a,b,c){
 const L=form.tag[0];
 return sectionDepth(horseDistance,form,o,ray,a/L,b/L,c/L,.57);
}

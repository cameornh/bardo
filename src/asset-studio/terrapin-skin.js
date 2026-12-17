// All coordinates refer to one oriented covariance. The back and plastron
// meet on the same flared margin. Only the dorsal surface grows a keel.
export const terrapinGLSL=/* glsl */`
 float terrapinWidth(float x){return 1.-.097*x+.092*x*x;}
 float terrapinField(vec3 p,float type){
  if(type==0.){
   vec2 q=vec2(p.x,p.z/terrapinWidth(p.x));
   float h=p.y+.346;
   float r2=dot(q,q);
   if(h>0.){
    float spine=max(0.,1.-8.*abs(q.y));
    float knot=fract(2.74*q.x+.52)-.47;
    float keel=spine*spine*max(0.,1.-5.3*knot*knot);
    h-=.152*keel*smoothstep(.38,.9,h)*(1.-smoothstep(.58,.83,abs(q.x)));
    h/=1.312;
   }else h/=.598;
   // A projecting lip at the row of marginal scutes.
   return r2*(1.+.105*smoothstep(.025,.37,h))+h*h-1.;
  }
  if(type==1.){
   // Broad jaw muscles, narrower upturned snout and a flat chin.
   vec2 orbit=(p.xy-vec2(.39,.28))*vec2(1.56,1.);
   p.z/=1.-.22*p.x+.087*exp(-dot(orbit,orbit)*10.);
   p.y-=.116*p.x*p.x;
   p.y*=p.y<0.?1.13:1.;
   p.x*=.964;
   return dot(p,p)-1.-.145*p.x*p.x*(1.-p.x*p.x);
  }
  if(type==5.){
   // Fuller elbow and a bent, tapering wrist over the web.
   p.y-=.115*(1.-p.x*p.x);
   p.yz/=1.-.23*p.x;
   return dot(p.yz,p.yz)+.49*p.x*p.x+.51*pow(abs(p.x),4.)-1.;
  }
  return dot(p,p)-1.;
 }

 float terrapinHit(vec3 o,vec3 d,float type){
  float mid=-dot(o,d);
  float r=dot(o+d*mid,o+d*mid);
  if(type>=2.&&type!=5.){
   if(r>=1.)discard;
   return mid+sqrt(1.-r);
  }
  if(r>1.66)discard;
  // Search only grazing rays for an interior point. The flattened underside
  // and the overhanging rim shift it away from the Gaussian centre plane.
  if(terrapinField(o+d*mid,type)>0.){
   float stepSize=.38;
   for(int i=0;i<5;i++){
    float l=terrapinField(o+d*(mid-stepSize),type);
    float h=terrapinField(o+d*(mid+stepSize),type);
    if(min(l,h)<terrapinField(o+d*mid,type))mid+=l<h?-stepSize:stepSize;
    stepSize*=.5;
   }
   if(terrapinField(o+d*mid,type)>0.)discard;
  }
  float hi=mid+1.72;
  for(int i=0;i<11;i++){
   float t=.5*(mid+hi);
   if(terrapinField(o+d*t,type)>0.)hi=t;else mid=t;
  }
  return .5*(mid+hi);
 }

 // A row of five vertebrals meets four costals on each side. Their shared
 // zigzag sutures are also the outer contours of the nested growth ridges.
 vec3 terrapinScutes(vec3 p,float seed,out float relief){
  vec2 q=vec2(p.x,p.z/terrapinWidth(p.x));
  float grain=coastalMark(q*2.45);
  vec2 w=q+.009*vec2(sin(24.*q.y+seed*4.)+sin(13.*q.x),sin(q.x*23.)+cos(q.y*17.));
  float theta=atan(w.y,w.x);
  vec3 horn=mix(vec3(.219,.106,.039),vec3(.467,.313,.127),seed);
  vec3 base=mix(vec3(.09,.08,.063),vec3(.033,.029,.023),seed);
  if(p.y<-.405){
   vec2 belly=abs(w);
   float seam=min(belly.y,abs(fract(3.26*w.x+.064*sin(w.y*10.)+.5)-.5));
   relief=.67*smoothstep(.003,.026,seam);
   return mix(horn,base,.88*smoothstep(.72,.99,length(w)))*(.54+.59*relief+.17*grain);
  }
  // Develop the curved flanks onto the same plane as the spine.
  vec2 uv=w*1.111;
  float v=abs(uv.y);
  float x=uv.x*2.57;
  float k=clamp(floor(x+.5),-2.,2.);
  float a=abs(x-k)*2.;
  float edge=.449-.121*min(1.,a)-.029*abs(x)+.12*max(0.,abs(x)-2.);
  bool center=v<edge;
  float cell=center?k:clamp(floor(x)+.5,-1.5,1.5);
  float u=abs(x-cell)*2.;
  float outer=length(uv);
  // End plates terminate on the curved rim instead of a fictitious
  // next column of shields.
  float axial=abs(x)>abs(cell)&&abs(cell)>1.4?0.:u;
  float inner=center?max(axial,max(1.-(edge-v)/.436,1.-(1.-outer)/.23)):
   max(axial,max(1.-(v-edge)/.372,1.-(1.-outer)/.307));
  float D=max(0.,inner);
  float grainID=fract(31.13*cell+seed*16.1+sign(uv.y)*float(!center)*.37);
  float curl=length(vec2((x-cell)*1.87,(v-(center?0.:.61))*(center?2.45:3.1)));
  float ring=mix(D,curl,.34*(1.-smoothstep(.54,1.,D)))+.013*grain;
  float line=ring*(5.45+1.38*grainID)+.08*sin(11.*ring+seed);
  float fine=1.-smoothstep(.14,.48,fwidth(line));
  float grooves=sin(line*6.28318);
  float band=smoothstep(.2,.99,grooves)*fine;
  float seam=1.-smoothstep(.006,.052,abs(D-1.));
  float core=1.-smoothstep(.115+.126*seed,.38+.102*seed,ring+.11*grain);
  if(center)core*=.53+.47*smoothstep(.013,.085,v);
  vec3 col=mix(base,vec3(.189,.157,.099),band*(.68-.33*seed));
  col=mix(col,horn,core*(.33+.5*seed));
  col*=.83+.36*grainID+.42*grain+.13*grooves*fine;
  col=mix(col,vec3(.245,.22,.154),seam*.77);
  relief=.49*(1.-smoothstep(.59,1.,D))+.108*grooves*fine-.36*seam;
  // Short amber shields around the edge with darker junctions.
  float rim=smoothstep(.988,1.016,outer);
  float sector=theta*3.81972+.046*sin(9.*theta);
  float gap=abs(fract(sector)-.5);
  float inset=(1.-smoothstep(.21,.497,gap))*smoothstep(1.,1.103,outer+.019*grain);
  vec3 margin=mix(base,horn,inset*(.64+.21*sin(21.*floor(sector))));
  margin+=vec3(.111,.089,.058)*smoothstep(.45,.49,gap);
  relief=mix(relief,inset*.38,rim);
  return mix(col,margin*(1.+grain*.33),rim);
 }

 float terrapinFreckles(vec3 p,float seed){
  // Three-dimensional cells keep the spots intact over the crown and throat.
  vec3 v=p+seed*11.;
  vec3 h=fract(floor(v)*vec3(.1031,.103,.0973));
  h+=dot(h,h.yxz+33.33);
  h=fract((h.xxy+h.yzz)*h.zyx);
  float r=length(fract(v)-.5-.49*(h-.5));
  return (1.-smoothstep(.168,.268+.094*h.y,r))*smoothstep(.09,.29,h.z);
 }
 void terrapinSurface(vec3 o,vec3 d,mat3 axes,vec3 size,vec3 data,
                      out float depth,inout vec3 color,out vec3 normal){
  float type=data.x,seed=data.y;
  depth=terrapinHit(o,d,type);
  vec3 p=o+d*depth;
  vec3 n=p;
  if(type<2.||type==5.){
   vec3 e=vec3(.003,0.,0.);
   n=vec3(terrapinField(p+e.xyz,type)-terrapinField(p-e.xyz,type),
          terrapinField(p+e.yxz,type)-terrapinField(p-e.yxz,type),
          terrapinField(p+e.zyx,type)-terrapinField(p-e.zyx,type));
  }
  normal=normalize(axes*(n/size));
  if(type==0.){
   float relief;
   color=terrapinScutes(p,seed,relief);
   // Gradient of scute relief on the actual tangent plane, including on
   // the curved flank where planar bump maps would stretch into stripes.
   vec3 local=axes*(p*size/data.z);
   vec3 dx=dFdx(local),dy=dFdy(local);
   vec3 a=cross(dy,normal),b=cross(normal,dx);
   float det=dot(dx,a);
   vec3 slope=(dFdx(relief)*a+dFdy(relief)*b)*sign(det)/max(abs(det),1e-9);
   normal=normalize(normal-.0018*slope/max(1.,.004*length(slope)));
  }else if(type!=4.){
   vec3 q=p*size/data.z;
   float grain=coastalMark(vec2(q.x+.43*q.z,q.y+.67*q.z)*8.);
   float spots=max(terrapinFreckles(q*46.,seed),.83*terrapinFreckles(q*102.,seed+.33));
   if(type==1.){
    spots*=1.-smoothstep(-.36,.69,p.x+.43*p.y);
    color*=.83+.2*smoothstep(-.22,.82,-p.y);
   }
   color*= (1.+grain*.37)*(1.-.978*spots);
   if(type==1.){
    float mouth=p.y+.254-.091*p.x+.096*sin(5.9*p.x);
    float bill=smoothstep(.20,.75,p.x-.38*p.y);
    color=mix(color,vec3(.534,.423,.241),bill*(1.-smoothstep(.011,.45,mouth)));
    color*=1.-.94*(1.-smoothstep(.012,.069,abs(mouth)))*smoothstep(.08,.53,p.x);
    float nose=length((vec2(abs(p.z),p.y)-vec2(.117,.307))*vec2(1.25,1.));
    if(p.x>.74)color*=.05+.95*smoothstep(.035,.071,nose);
    float eye=length((p.xy-vec2(.39,.28))*vec2(1.61,1.));
    vec3 iris=mix(vec3(.005,.004,.003),vec3(.167,.132,.062),smoothstep(.122,.157,eye));
    iris*=1.-.81*smoothstep(.175,.232,eye);
    color=mix(iris,color,smoothstep(.19,.253,eye));
    color*=1.+.19*exp(-abs(eye-.259)*30.);
   }
  }
 }
`;

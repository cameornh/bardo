import {maskGLSL} from './mask-surface.js';

// Johnson & Christy (1972), Au at 659.5, 548.6 and 450.9 nm.
// The gold is an optically thick plating. Its volume is unresolved.
// Normal-incidence reflectance at the dielectric/conductor boundary.
const au=[[.14,3.697],[.43,2.455],[1.38,1.914]];
export function goldIn(index){
 return au.map(([n,k])=>((n-index)**2+k*k)/((n+index)**2+k*k));
}
export const gold=goldIn(1),wetGold=goldIn(1.333);

// Coordinates are forward, lateral, up. One covariance encloses each
// surface. A cut through an opening sees the actual back of the cavity.
export const seaSurfaceGLSL=/* glsl */`
 float seaOval(vec3 p,vec3 r){
  vec3 q=p/r;
  return length(q)*(length(q)-1.)/max(.0001,length(q/r));
 }
 float seaBox(vec3 p,vec3 r,float bevel){
  vec3 d=abs(p)-r+bevel;
  return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-bevel;
 }
 float seaMeld(float a,float b,float k){
  float t=max(0.,k-abs(a-b));
  return min(a,b)-.25*t*t/k;
 }
 #ifndef THIN_TISSUE
 ${maskGLSL}
 #endif
 // A continuous trumpet wall. Roll the edge by rounding the end of
 // the meridian. The inner surface closes above the stem, leaving a bowl.
 float duskField(vec3 q,float phase,out vec3 petal){
  float z=q.z+.5;
  q.x-=z*z*.107*sin(phase);
  float a=atan(q.y,q.x+.000001);
  float flute=cos(8.*a+phase+1.6*z)+.36*sin(4.*a-2.*phase)+.12*cos(24.*a+2.7*z);
  float wave=cos(5.*a-.62+phase);
  float r=length(q.xy);
  float top=.913+.037*wave+.031*flute;
  float u=smoothstep(.23,.99,z);
  float stem=.068+.071*exp(-max(z,0.)*14.);
  float radius=stem+u*(.185+.043*z+.028*flute*u)+.047*pow(max(z,0.),6.);
  float thickness=.011+.047*(1.-smoothstep(.37,.91,z))+.007*exp(-abs(top-z)*38.);
  float inside=radius-r-2.*thickness;
  petal=vec3(z,flute,r-radius+thickness);
  float wall=max(r-radius,min(inside,z-.47));
  return max(-z-.018,-seaMeld(-wall,top-z,.015));
 }
 // A ridged shield, broad at the shoulders and trailing into two swept
 // points. Fine radial flutes fade to a smooth edge at the mantle.
 float fanField(vec3 p,out vec3 pattern){
  float t=clamp(.5-.53*p.x,0.,1.);
  float wing=abs(p.y);
  float lobe=.24*smoothstep(.15,.61,wing);
  float angle=atan(p.y,1.24-p.x);
  float ribs=cos(46.*angle+2.8*p.y)+.18*cos(92.*angle+5.6*p.y);
  p.x+=lobe+.036*ribs*t;
  p.z+=.56*p.y*p.y-.038*ribs*t;
  vec3 shell=p/vec3(.896,.53+.16*t,.284);
  float r=length(shell.xy);
  pattern=vec3(r,ribs,t);
  return (length(shell)-1.)*.284;
 }
 #ifdef THIN_TISSUE
 // Grow the folds along meridians from the apex. The fluted margin
 // contracts with the pump radius used for water displacement.
 float bellField(vec3 p,vec4 frame,float pulse,out vec3 pattern){
  float a=atan(p.z,p.y+.00001);
  float train=1.-smoothstep(-.47,.18,p.x);
  float theta=8.*a+.68*sin(4.*p.x)+.53*train*sin(5.*a+.74*pulse);
  float fold=cos(theta)+.34*cos(2.*theta+.74)+.16*cos(4.*theta);
  float hem=-.434-.03*fold-.026*cos(4.*a)+.019*pulse;
  float skirt=1.-smoothstep(-.455,-.155,p.x);
  float width=frame.x*(.826+.132*skirt+(.024+.055*skirt)*train*fold)
             *mix(1.,frame.z,train);
  float hull=seaOval(vec3(max(0.,p.x),p.yz),vec3(.5,width,width));
  float wall=.017+.024*smoothstep(-.34,.48,p.x)+.003*fold*train+.01*exp(-abs(p.x-hem)*58.);
  pattern=vec3(train,theta,p.x-hem);
  return max(max(hull,-wall-hull),hem-p.x);
 }
 #endif
 float seaField(vec3 p,vec4 tag,vec4 frame,vec4 aux,out vec3 pattern){
  pattern=vec3(0.);
  #ifdef THIN_TISSUE
  if(tag.w== -15.)return duskField(p,tag.y,pattern);
  return bellField(p,frame,tag.y,pattern);
  #else
  if(tag.w== -14.)return maskField(p,tag.xyz,frame,aux,pattern);
  if(tag.w== -16.)return fanField(p,pattern);
  if(tag.w== -19.){
   float x=clamp(p.x,-.5,.5);
   return length(vec3(p.x-x,p.yz))-mix(tag.y,frame.x,x+.5);
  }
  // A flared, bevelled cutting edge with a rounded root.
  p.y*=1.+clamp((p.z-.006)*6.,-.13,.13);
  p.x+=.18*p.y*p.y/tag.y+.085*p.z*p.z/.03;
  return seaBox(p,vec3(.021,tag.y,.03),.014);
  #endif
 }
 #ifdef THIN_TISSUE
 // Integrate each occupied interval of the ray, including the far wall
 // and any overlap of folds. Linear interpolation at zero crossings keeps
 // the minimum step from turning a thin membrane into a binary cutout.
 float tissueOpacity(vec3 p,vec3 dir,float remaining,vec4 tag,vec4 frame){
  vec3 unit=normalize(dir),ignored;
  float metres=length(unit*tag.xxz);
  float limit=remaining*length(dir),tau=0.;
  float d=seaField(p,tag,frame,vec4(0.),ignored);
  for(int i=0;i<80;i++){
   float stepSize=min(limit,max(.004,.68*abs(d)));
   p-=stepSize*unit;
   float nextD=seaField(p,tag,frame,vec4(0.),ignored);
   float fraction=d*nextD<0. ? -min(d,nextD)/abs(nextD-d) : step(d+nextD,0.);
   tau+=frame.y*metres*stepSize*fraction;
   limit-=stepSize;
   if(tau>5.5 || limit<=0.)break;
   d=nextD;
  }
  return 1.-exp(-tau);
 }
 #endif
 void seaSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec4 tag,vec4 frame,vec4 aux,
                 out float depth,inout vec3 color,out vec3 normal,out float transmission,out float opacity){
  vec3 scale=size/vec3(tag.x,tag.x,-tag.z);
  vec3 dir=ray*scale;
  float pixel=max(length(dFdx(o*scale)),length(dFdy(o*scale)));
  float mid=-dot(o,ray);
  vec3 offset=o+ray*mid;
  float reach=sqrt(max(0.,2.58-dot(offset,offset)));
  float stop=mid-reach;
  depth=mid+reach;
  float tol=clamp(pixel*.22,.00029,.002);
  float march=(tag.w== -14.?.67:tag.w== -15.||tag.w== -18.?.55:.81)/length(dir);
  vec3 p,f;
  for(int i=0;i<72;i++){
   p=(o+ray*depth)*scale;
   float d=seaField(p,tag,frame,aux,f);
   if(d<tol)break;
   depth-=d*march;
   if(depth<stop)discard;
  }
  p=(o+ray*depth)*scale;
  if(seaField(p,tag,frame,aux,f)>tol)discard;
  vec2 e=vec2(.001,-.001);
  vec3 ignore;
  vec3 g=e.xyy*seaField(p+e.xyy,tag,frame,aux,ignore)
        +e.yyx*seaField(p+e.yyx,tag,frame,aux,ignore)
        +e.yxy*seaField(p+e.yxy,tag,frame,aux,ignore)
        +e.xxx*seaField(p+e.xxx,tag,frame,aux,ignore);

  transmission=0.;
  #ifdef THIN_TISSUE
  opacity=tissueOpacity(p,dir,depth-stop,tag,frame);
  if(tag.w== -15.){
   float bloom=smoothstep(.12,1.01,f.x+.039*f.y);
   color=mix(color,vec3(.483,.164,.331),bloom);
   color=mix(color,vec3(.78,.452,.621),smoothstep(.68,.955,f.x+.035*f.y));
   color=mix(color,vec3(.33,.093,.287),.46*(1.-smoothstep(-.019,.009,f.z))*bloom);
   transmission=.72*smoothstep(.47,.948,f.x);
  }else{
   // The canals fork towards the hem. Filter the finer cross fibres
   // before they become smaller than a pixel.
   float radius=length(p.yz);
   float phase=abs(fract(f.y/6.283185+.5)-.5);
   float split=.26*smoothstep(.26,.78,f.x);
   float gap=abs(phase-split)*radius*.7854;
   float stripe=1.-smoothstep(.001,.005+pixel,gap);
   float fibres=sin(f.y*7.+3.*sin(p.x*8.))*sin(f.y*13.-p.x*8.);
   float detail=1.-smoothstep(.002,.01,pixel);
   float hem=1.-smoothstep(.0,.09,f.z);
   float muscle=smoothstep(-.3,.43,p.x);
   vec3 silk=mix(vec3(.274,.47,.551),color,muscle);
   silk=mix(silk,vec3(.36,.221,.343),hem*.87);
   silk+=.103*detail*fibres*f.x;
   // The smaller vessels branch obliquely between the main canals.
   float twigs=abs(fract(p.x*28.+phase*3.3+.17*sin(3.*f.y))-.5);
   float web=(1.-smoothstep(.025,.095,twigs))*exp(-gap*51.);
   float fan=(.36+.42*f.x)*stripe+.48*web+.12*cos(2.*f.y);
   float fillet=1.-smoothstep(.006,.021,f.z);
   color=mix(silk,vec3(.747,.777,.723),clamp(.87*fillet+fan*detail*smoothstep(.06,.19,radius),0.,1.));
   transmission=.64-.34*muscle;
  }
  #else
  opacity=1.;
  if(tag.w== -14.){
   vec3 relief=g;
   color=maskInlay(p,frame,aux,tag.y,pixel,relief,color);
   float lining=1.-smoothstep(.001,.005,f.y),lens=smoothstep(-.001,.001,f.x);
   g=mix(relief,normalize(g),max(lining,lens));
   color=mix(color,vec3(.012,.016,.022),lining);
   color=mix(color,vec3(.244,.034,.039),lens);
  }else if(tag.w== -16.){
   color=mix(vec3(.144,.194,.265),vec3(.515,.63,.621),smoothstep(.09,.97,f.x+.17*f.y));
   color=mix(color,vec3(.779,.608,.497),smoothstep(.92,1.,f.x));
  }
  #endif
  normal=normalize(axes*(g*vec3(1.,1.,-tag.x/tag.z)));
 }`;

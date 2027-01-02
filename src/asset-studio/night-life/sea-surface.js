import {transportGLSL} from '../volume-transport.js';
import {hareSurfaceGLSL} from '../sea-hare-surface.js';
import {plateGLSL} from '../isopod-surface.js';
import {shieldGLSL} from '../longnose-surface.js';
import {seahorseGLSL} from '../seahorse-surface.js';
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
export const tissueFormsGLSL=/* glsl */`
 bool tissueForm(float kind){
  return kind== -15. || kind== -18. || kind== -20. || kind== -21. || kind== -26.;
 }
`;

export const seaSurfaceGLSL=/* glsl */`
 ${tissueFormsGLSL}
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
 // Sample pigment in the volume so markings wrap over folds and crests.
 vec4 seaSeeds(vec3 cell){
  vec4 n=dot(cell,vec3(1.,113.,317.))+vec4(0.,1.,113.,114.);
  return fract(4375.29*sin(mod(n,1137.)*1.71));
 }
 float seaCloud(vec3 q){
  vec3 cell=floor(q),f=fract(q);
  f=f*f*(3.-2.*f);
  vec4 r=mix(seaSeeds(cell),seaSeeds(cell+vec3(0.,0.,1.)),f.z);
  return mix(mix(r.x,r.y,f.x),mix(r.z,r.w,f.x),f.y);
 }
 #ifndef THIN_TISSUE
 ${maskGLSL}
 ${seahorseGLSL}
 ${shieldGLSL}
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
  // The sensory hood thickens around the two ocelli, and tapers
  // towards the mouth. Its outer lamina continues into both ridges.
  if(p.x>.288){
   vec3 orbit=vec3(p.x-.39,abs(p.y)-.368*frame.x,p.z-.068*frame.x);
   float rim=seaOval(orbit,vec3(.055,.158*frame.x,.146*frame.x));
   hull=seaMeld(hull,rim,.019);
  }
  float wall=.017+.024*smoothstep(-.34,.48,p.x)+.003*fold*train+.01*exp(-abs(p.x-hem)*58.);
  pattern=vec3(train,theta,p.x-hem);
  return max(max(hull,-wall-hull),hem-p.x);
 }
 ${hareSurfaceGLSL}
 ${plateGLSL}
 #endif
 float seaField(vec3 p,vec4 tag,vec4 frame,vec4 aux,out vec3 pattern){
  pattern=vec3(0.);
  #ifdef THIN_TISSUE
  if(tag.w== -26.)return plateField(p,tag,frame,pattern);
  if(tag.w== -21.){
   // A soft membrane with a shallow cup and an unconstrained rim.
   float y=p.y/tag.y;
   p.z-=frame.x*(y*y-.24);
   if(frame.w!=0.){
    // Rounded articles retain their cross section right up to a joint.
    float radius=1.-.5*(abs(frame.w)+frame.w*clamp(p.x,-1.,1.));
    p.x*=abs(p.x);
    p.yz/=radius;
    return seaOval(p,vec3(1.,tag.y,1.))*.75;
   }
   return seaOval(p,vec3(1.,tag.y,1.));
  }
  if(tag.w== -20.)return hareField(p,tag,frame,pattern);
  if(tag.w== -15.)return duskField(p,tag.y,pattern);
  return bellField(p,frame,tag.y,pattern);
  #else
  if(tag.w== -25.)return shieldField(p);
  if(isSeahorse(tag.w))return seahorseField(p,tag,frame,aux,pattern);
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
 ${transportGLSL}
 // In the local orthonormal basis, positive Z is up. Convert to the
 // field's anisotropic units only for distance and gradient evaluation.
 struct WallPath {vec3 offset,ray,outward;float travel,entry,exitF;};
 vec3 wallNormal(vec3 p,vec4 tag,vec4 frame){
  vec2 e=vec2(.001,-.001);
  vec3 f;
  vec3 g=e.xyy*seaField(p+e.xyy,tag,frame,vec4(0.),f)
        +e.yyx*seaField(p+e.yyx,tag,frame,vec4(0.),f)
        +e.yxy*seaField(p+e.yxy,tag,frame,vec4(0.),f)
        +e.xxx*seaField(p+e.xxx,tag,frame,vec4(0.),f);
  return normalize(g/tag.xxz);
 }
 WallPath traceWall(vec3 p,vec3 ray,float limit,vec4 tag,vec4 frame,float eta){
  WallPath path=WallPath(vec3(0.),ray,ray,0.,0.,0.);
  vec3 f,offset=vec3(0.);
  float d=seaField(p,tag,frame,vec4(0.),f);
  int crossings=0;
  // Integrate occupied intervals only. Refine a sign change within
  // the step, bend there, then resume in the new medium. The depth
  // of an opaque inclusion can terminate the ray between folds.
  for(int i=0;i<80;i++){
   if(limit<=0. || frame.y*path.travel>7.)break;
   vec3 dir=path.ray/tag.xxz;
   float stepM=min(limit,max(.004,.68*abs(d))/length(dir));
   vec3 next=p+stepM*dir;
   float h=seaField(next,tag,frame,vec4(0.),f);
   bool inside=d<0.;
   bool crossFace=inside!=(h<0.);
   float ds=crossFace?stepM*d/(d-h):stepM;
   if(inside)path.travel+=ds;
   offset+=ds*path.ray;
   limit-=ds;
   if(crossFace && eta!=1.){
    p+=ds*dir;
    vec3 n=wallNormal(p,tag,frame);
    n=faceforward(n,path.ray,n);
    float ratio=inside?1./eta:eta;
    float F=interfaceF(dot(n,path.ray),ratio);
    vec3 bent=refract(path.ray,n,ratio);
    if(crossings==0)path.entry=F;
    if(dot(bent,bent)<.5){
     // A trapped ray continues inside, with the same bulk losses.
     if(!inside){path.entry=1.;break;}
     path.ray=reflect(path.ray,n);
    }else{
     if(crossings>0)path.exitF+=F*(1.-path.exitF);
     if(inside)path.outward=-n;
     path.ray=bent;
     inside=!inside;
    }
    crossings++;
    // Start just on the transmitted (or reflected) side of the
    // boundary, avoiding a second hit from interpolation error.
    float bias=min(limit,.00035*min(tag.x,tag.z));
    offset+=bias*path.ray;
    p+=bias*path.ray/tag.xxz;
    limit-=bias;
    if(inside)path.travel+=bias;
    d=inside?-.0001:.0001;
    path.offset=offset;
   }else{
    p=next;d=h;
    if(crossFace){
     float rest=stepM-ds;
     if(!inside)path.travel+=rest;
     offset+=rest*path.ray;limit-=rest;
    }
    if(inside || crossFace)path.offset=offset;
   }
  }
  return path;
 }
 float tissueOpacity(vec3 p,vec3 dir,float remaining,vec4 tag,vec4 frame){
  vec3 metres=dir*tag.xxz;
  WallPath path=traceWall(p,-normalize(metres),remaining*length(metres),tag,frame,1.);
  return 1.-exp(-frame.y*path.travel);
 }
 #endif
 float seaRelief(vec3 p,vec4 tag,vec4 frame,vec4 aux){
  vec3 f;
  float d=seaField(p,tag,frame,aux,f);
  #ifndef THIN_TISSUE
  if(tag.w==horseTail)return f.z;
  #endif
  return d;
 }
 uniform vec3 turquoiseTint,liningTint;
 uniform vec2 liningFinish;
 void seaSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec4 tag,vec4 frame,vec4 aux,
                 out float depth,inout vec3 color,out vec3 normal,inout vec2 finish){
  vec3 scale=size/vec3(tag.x,tag.x,-tag.z);
  vec3 dir=ray*scale;
  float pixel=max(length(dFdx(o*scale)),length(dFdy(o*scale)));
  float mid=-dot(o,ray);
  vec3 offset=o+ray*mid;
  float reach=sqrt(max(0.,2.58-dot(offset,offset)));
  float stop=mid-reach;
  depth=mid+reach;
  float tol=clamp(pixel*.22,.00029,.002);
  float march=(tag.w== -14.?.49:tissueForm(tag.w)?.55:.81)/length(dir);
  #ifndef THIN_TISSUE
  if(isSeahorse(tag.w)){
   march=.57/length(dir);
   tol=min(tol,.00062);
  }
  #endif
  // Do not exhaust the ray budget skimming one fold before the next.
  // Match the volumetric step and interpolate back to the entrance.
  float stride=tag.w== -20.?.004/length(dir):0.;
  if(tag.w== -26.)tol=.00029;
  if(tag.w== -25.){
   march=.69/length(dir);
   stride=.0015/length(dir);
   tol=min(tol,.00038);
  }
  float last=depth,previous=0.;
  vec3 p,f;
  for(int i=0;i<72;i++){
   p=(o+ray*depth)*scale;
   float d=seaField(p,tag,frame,aux,f);
   if(d<tol){
    if(stride>0.&&d<0.&&previous>0.)depth=mix(depth,last,(.35*tol-d)/(previous-d));
    break;
   }
   previous=d;last=depth;
   depth-=max(stride,d*march);
   if(depth<stop)discard;
  }
  p=(o+ray*depth)*scale;
  if(seaField(p,tag,frame,aux,f)>tol)discard;
  vec2 e=vec2(.001,-.001);
  vec3 g=e.xyy*seaRelief(p+e.xyy,tag,frame,aux)
        +e.yyx*seaRelief(p+e.yyx,tag,frame,aux)
        +e.yxy*seaRelief(p+e.yxy,tag,frame,aux)
        +e.xxx*seaRelief(p+e.xxx,tag,frame,aux);

  #ifdef THIN_TISSUE
  if(tag.w== -26.){
   color=platePigment(f,frame,color,pixel);
  }else if(tag.w== -21. && frame.z>0.){
   // A faint band of pigment at each articulation. No second wall
   // across the segment, so the optical path is counted only once.
   float band=smoothstep(.45,.96,abs(p.x));
   float fleck=seaCloud(vec3(p.x,p.y/tag.y,p.z)*6.)-.5;
   color*=1.+frame.z*(fleck-band);
  }else if(tag.w== -21. && frame.z<0.){
   vec3 q=vec3(p.x,p.y/tag.y,p.z);
   float cloud=seaCloud(4.3*q)+.62*(seaCloud(19.*q)-.5);
   float rim=smoothstep(.71,1.06,abs(q.y)+.22*q.x*q.x+.17*(cloud-.5));
   float stain=smoothstep(.045,.73,cloud+.29*abs(p.x));
   color=mix(vec3(.947,.835,.666),color,-frame.z*stain*(1.-rim));
  }else if(tag.w== -20.){
   color=harePigment(p,f,tag,frame,pixel,color,g);
  }else if(tag.w== -15.){
   float bloom=smoothstep(.12,1.01,f.x+.039*f.y);
   color=mix(color,vec3(.483,.164,.331),bloom);
   color=mix(color,vec3(.78,.452,.621),smoothstep(.68,.955,f.x+.035*f.y));
   color=mix(color,vec3(.33,.093,.287),.46*(1.-smoothstep(-.019,.009,f.z))*bloom);

  }else if(tag.w== -18.){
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
   float fan=(.87+.24*f.x)*stripe+.75*web+.11*cos(2.*f.y);
   float fillet=1.-smoothstep(.006,.021,f.z);
   color=mix(silk,vec3(.747,.777,.723),clamp(.87*fillet+fan*detail*smoothstep(.06,.19,radius)*(1.-smoothstep(.22,.365,p.x)),0.,1.));

  }
  #else
  if(tag.w== -25. || (tag.w== -19. && frame.y>0.)){
   color=chitinPigment(p,tag,frame,aux,color,pixel,finish);
  }else if(isSeahorse(tag.w)){
   color*=seahorsePigment(p,tag,frame,aux,f,pixel);
  }else if(tag.w== -14.){
   vec3 relief=g;
   color=maskInlay(p,frame,aux,tag.y,pixel,relief,color)*turquoiseTint;
   float lens=smoothstep(-.001,.001,f.x);
   float gum=smoothstep(-.001,.001,f.z);
   g=mix(relief,normalize(g),max(gum,lens));
   color=mix(color,vec3(.182,.017,.027)*liningTint,gum);
   color=mix(color,vec3(.244,.034,.039)*liningTint,lens);
   finish=mix(finish,liningFinish,max(gum,lens));
  }else if(tag.w== -16.){
   color=mix(vec3(.144,.194,.265),vec3(.515,.63,.621),smoothstep(.09,.97,f.x+.17*f.y));
   color=mix(color,vec3(.779,.608,.497),smoothstep(.92,1.,f.x));
  }
  #endif
  normal=normalize(axes*(g*vec3(1.,1.,-tag.x/tag.z)));
 }`;

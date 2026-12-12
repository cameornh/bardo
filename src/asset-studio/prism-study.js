// Equilateral prism cross-section in metres. The entry face pivots about
// the incident beam, so each wavelength leaves from its own exit position.
import {prismPath,greenLine} from './spectral-prism.js';
import {spectralBands,refractiveIndex} from './spectral-optics.js';
export const primaryBands=[{nm:610,rgb:[1,0,0]},{nm:550,rgb:[0,1,0]},{nm:460,rgb:[0,0,1]}];
export function prismFootprints(angle,count,single=false,primaries=false){
 const nodes=single?[greenLine]:primaries?primaryBands:spectralBands(count),i=angle*Math.PI/180,tilt=Math.PI/6-i;
 return nodes.flatMap(({nm,rgb})=>{
  const ray=prismPath(angle,nm);if(!ray)return [];
  const n=refractiveIndex(1.62,36,nm),inside=-i+Math.asin(Math.sin(i)/n);
  const rightNormal=Math.PI/3-i;
  const travel=.43301270189/Math.cos(inside-rightNormal);
  const bottomNormal=tilt-Math.PI/2;
  // At high incidence the base can intercept an internal ray first.
  if(travel*Math.cos(inside-bottomNormal)>.43301270189)return [];
  const ey=1.50+travel*Math.sin(inside),ex=-1.35+travel*Math.cos(inside);
  const x=ex+ey/Math.tan(ray.angle*Math.PI/180);
  return [{x,rgb:rgb.map(c=>c*ray.power),nm}];
 });
}
export const prismStudyGLSL=`
uniform vec4 deposits[64];uniform int depositCount;
vec3 receiverFloor(vec3 p){
 vec3 base=mix(vec3(.115,.122,.129),vec3(.085,.091,.098),smoothstep(.482,.5,max(abs(fract(p.x)-.5),abs(fract(p.z)-.5))));
 vec3 flux=vec3(0.);
 for(int i=0;i<64;i++){
  if(i>=depositCount)break;
  vec2 d=(p.xz-vec2(deposits[i].x,0.))/vec2(.009,.16);
  flux+=deposits[i].yzw*exp(-.5*dot(d,d));
 }
 return base+max(vec3(0.),flux)*3.;
}
vec3 benchRoom(vec3 p,vec3 ray,bool mirror){
 float t=ray.y<-.0001?-p.y/ray.y:1e4;
 vec3 ceiling=vec3(.026,.041,.058)+.10*max(0.,ray.y);
 ceiling+=vec3(2.)*smoothstep(.94,.952,dot(ray,normalize(vec3(-.36,.72,.45))));
 ceiling+=vec3(.75)*smoothstep(.56,.58,ray.x)*(1.-smoothstep(.08,.13,abs(ray.y-.28)));
 vec3 floorColor=t>0.&&t<100.?receiverFloor(p+t*ray):ceiling;
 if(mirror&&ray.z<-.0001){
  float wall=(-1.15-p.z)/ray.z;vec3 hit=p+wall*ray;
  if(wall>0.&&wall<t&&abs(hit.x)<1.5&&hit.y>.05&&hit.y<1.38){
   if(abs(hit.x)>1.46||hit.y<.085||hit.y>1.34)return vec3(.26);
   vec3 bounced=reflect(ray,vec3(0.,0.,1.));
   return bounced.y<-.0001?.94*receiverFloor(hit-bounced*hit.y/bounced.y):vec3(.12,.15,.17);
  }
 }
 return floorColor;
}
// Ray versus five outward planes. The ray can start outside or inside.
bool prismHit(vec3 origin,vec3 ray,out float enter,out float leave,out vec3 front,out vec3 back){
 float a=radians(30.)-incidence,c=cos(a),s=sin(a);
 vec2 centre=vec2(-1.35,1.5)-mat2(c,s,-s,c)*vec2(-.25,.14433757);
 vec3 p=origin-vec3(centre,0.);enter=-1e4;leave=1e4;front=vec3(0.);back=front;
 for(int i=0;i<5;i++){
  vec3 n;float span;
  if(i<3){
   float ang=a+radians(i==0?150.:i==1?30.:-90.);n=vec3(cos(ang),sin(ang),0.);span=.28867513;
  }else{n=vec3(0.,0.,i==3?1.:-1.);span=.38;}
  float h=span-dot(n,p),d=dot(n,ray);
  if(abs(d)<.00001){if(h<0.)return false;continue;}
  float t=h/d;
  if(d<0.&&t>enter){enter=t;front=n;}
  if(d>0.&&t<leave){leave=t;back=n;}
 }
 return leave>max(.00001,enter);
}
vec3 prismRoom(vec2 pixel){
 vec3 eye=vec3(2.9,2.6,4.1),f=normalize(vec3(-.18,.78,0.)-eye);
 vec3 right=normalize(cross(f,vec3(0.,1.,0.))),up=cross(right,f);
 vec3 d=normalize(f+.46*(pixel.x*right+pixel.y*up)),front,back;
 float t0,t1;vec3 col=benchRoom(eye,d,true);
 if(!prismHit(eye,d,t0,t1,front,back)||t0<=0.)return col;
 vec3 firstFace=front;vec3 p=eye+t0*d,reflection=benchRoom(p,reflect(d,front),true);
 for(int c=0;c<3;c++){
  float nm=c==0?610.:c==1?550.:460.;
  float n=1.62+(.62/36.)*(1./(nm*nm)-1./(587.56*587.56))/(1./(486.13*486.13)-1./(656.27*656.27));
  vec3 r=refract(d,firstFace,1./n),start=p+.0002*r,nIn,nOut;
  if(!prismHit(start,r,t0,t1,nIn,nOut)){col[c]=reflection[c];continue;}
  vec3 outRay=refract(r,-nOut,n);vec3 exitP=start+t1*r;
  for(int bounce=0;bounce<3;bounce++){
   if(dot(outRay,outRay)>.5)break;
   r=reflect(r,nOut);start=exitP+.0002*r;
   if(!prismHit(start,r,t0,t1,nIn,nOut))break;
   exitP=start+t1*r;outRay=refract(r,-nOut,n);
  }
  float F=.056+.944*pow(1.+dot(d,firstFace),5.);
  col[c]=dot(outRay,outRay)>.5?mix(benchRoom(exitP,outRay,true)[c],reflection[c],F):reflection[c];
 }
 return col;
}`;

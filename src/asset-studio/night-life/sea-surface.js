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
 float maskField(vec3 p,vec3 tag,vec4 bone,vec4 eye,out vec3 pattern){
  p.y=abs(p.y);
  float w=bone.x,h=bone.y;
  float z=p.z;
  vec3 q=p-vec3(-.015,0.,.052);
  float d;
  if(tag.y<.5){
   // Narrow, almost pear-shaped temples, drooping cheeks.
   d=seaOval(q,vec3(.14,w+clamp(q.z,-.11,.1)*.24,.155));
   vec3 b=p-vec3(.032,.781*w,-.048);
   b.z+=.22*b.y;
   d=seaMeld(d,seaOval(b,vec3(.075,.059,.054)),.036);
  }else if(tag.y<1.5){
   // Low table-top cranium, squared cheek arches and a scowling brow.
   d=seaBox(q,vec3(.126,w-.019,.108),.078);
   vec3 b=p-vec3(.092,.475*w,.084);
   b.z-=.38*b.y;
   d=seaMeld(d,seaBox(b,vec3(.049,.112,.031),.029),.026);
   d=seaMeld(d,seaBox(p-vec3(.024,.76*w,-.067),vec3(.072,.059,.033),.024),.025);
  }else{
   // Twin peaks divided by a saddle. Tips turn up over round orbits.
   d=seaOval(q,vec3(.147,w,.128));
   vec3 b=p-vec3(-.038,w*.59,.119);
   b.y-=.48*b.z;
   d=seaMeld(d,seaOval(b,vec3(.097,.079,.107)),.039);
   b=p-vec3(.031,.91*w,-.043);
   b.z-=.39*b.y;
   d=seaMeld(d,seaOval(b,vec3(.073,.069,.033)),.021);
  }
  float jaw=clamp((-z-.022)/h,0.,1.);
  float width=tag.y<.5?.36:tag.y<1.5?.72:.435;
  vec3 stem=p-vec3(.033+.025*jaw,0.,-.444*h);
  d=seaMeld(d,seaBox(stem,vec3(.066,w*width,.48*h),.043),.036);
  // Continuous jaw and turned-up or down corners follow the bite arc.
  float t=min(1.18,p.y/bone.w);
  vec3 arch=vec3(p.x-.069+.038*t*t,max(0.,p.y-bone.w*1.034),z+h-.035-bone.z*t*t);
  d=seaMeld(d,seaBox(arch,vec3(.056,.038,.032),.029),.024);
  // Excavate both orbital bowls and a bifurcated nasal opening.
  vec3 a=p-vec3(.131,eye.y,eye.x);
  a.z-=a.y*eye.w;
  float hEye=tag.y<.5?.077:tag.y<1.5?.045:.061;
  float socket=seaOval(a,vec3(.09,eye.z*1.06,hEye));
  d=-seaMeld(-d,socket,.012);
  // Shape the membrane in the same tilted frame as the orbit, tucking
  // the edge into the bone. Only the inset gold pupil moves.
  float lens=seaOval(a+vec3(.075,0.,0.),vec3(.04,eye.z*.948,hEye*.932));
  pattern=vec3(d-lens,0.,0.);
  d=min(d,lens);
  vec3 nose=p-vec3(.106,.009,-.053);
  float nares;
  if(tag.y<.5){
   nose.y+=.29*nose.z;
   nares=seaOval(nose,vec3(.154,.018,.041));
  }else if(tag.y<1.5){
   nose.y-=.023;
   nose.z-=.29*nose.y;
   nares=seaBox(nose,vec3(.177,.016,.022),.015);
  }else{
   nares=(abs(nose.z)+.81*p.y-.04);
   nares=max(nares,-.174-p.x);
  }
  return -seaMeld(-d,nares,.007);
 }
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
 float bellField(vec3 p,float radius,float pulse,out vec3 pattern){
  float a=atan(p.z,p.y+.00001),r=length(p.yz);
  float train=1.-smoothstep(-.45,.07,p.x);
  float fold=cos(10.*a+.55*p.x),notch=.5+.5*fold;
  float width=radius*(.86-.14*pulse*train+.092*train*fold);
  float hull=seaOval(vec3(max(0.,p.x+.015),p.yz),vec3(.51,width,width));
  float hem=-.413-.061*fold+.033*pulse;
  float inside=width-r-.029-.09*smoothstep(-.38,-.16,p.x);
  pattern=vec3(train,notch,p.x-hem);
  return max(hull,max(hem-p.x,min(inside,-p.x-.15)));
 }
 float seaField(vec3 p,vec4 tag,vec4 frame,vec4 aux,out vec3 pattern){
  pattern=vec3(0.);
  if(tag.w== -14.)return maskField(p,tag.xyz,frame,aux,pattern);
  if(tag.w== -15.)return duskField(p,tag.y,pattern);
  if(tag.w== -16.)return fanField(p,pattern);
  if(tag.w== -18.)return bellField(p,frame.x,tag.y,pattern);
  // A flared, bevelled cutting edge with a rounded root.
  p.y*=1.+clamp((p.z-.006)*6.,-.13,.13);
  p.x+=.18*p.y*p.y/tag.y+.085*p.z*p.z/.03;
  return seaBox(p,vec3(.021,tag.y,.03),.014);
 }
 void seaSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec4 tag,vec4 frame,vec4 aux,
                 out float depth,inout vec3 color,out vec3 normal,out float transmission){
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
  normal=normalize(axes*(g*vec3(1.,1.,-tag.x/tag.z)));
  transmission=0.;
  if(tag.w== -14.){
   color=mix(color,vec3(.244,.034,.039),smoothstep(-.001,.001,f.x));
  }else if(tag.w== -15.){
   float bloom=smoothstep(.12,1.01,f.x+.039*f.y);
   color=mix(color,vec3(.483,.164,.331),bloom);
   color=mix(color,vec3(.78,.452,.621),smoothstep(.68,.955,f.x+.035*f.y));
   color=mix(color,vec3(.33,.093,.287),.46*(1.-smoothstep(-.019,.009,f.z))*bloom);
   transmission=.72*smoothstep(.47,.948,f.x);
  }else if(tag.w== -18.){
   float vein=smoothstep(.70,.997,f.y)*smoothstep(-.33,.05,p.x)*(1.-smoothstep(.2,.45,p.x));
   color=mix(color,vec3(.233,.121,.39),smoothstep(.0,.86,f.x));
   color=mix(color,vec3(.119,.476,.501),.72*vein);
   color=mix(color,vec3(.704,.251,.277),1.-smoothstep(.015,.187,f.z));
   transmission=.55*f.x;
  }else if(tag.w== -16.){
   color=mix(vec3(.144,.194,.265),vec3(.515,.63,.621),smoothstep(.09,.97,f.x+.17*f.y));
   color=mix(color,vec3(.779,.608,.497),smoothstep(.92,1.,f.x));
  }
 }`

import {pivot,seat,span} from './clam-vault.js';
import {mantleTop,seatX,seatZ} from './clam-form.js';

// Both layers share the ligament and rib phase of valveSection. Work in
// shell lengths so the mantle markings and growth lines follow the valves.
// Gradients, including those of the ruffles, go to the scene lighting.
export const clamGLSL=/* glsl */`
 float clamJoin(float a,float b,float k){
  float t=max(0.,k-abs(a-b));
  return min(a,b)-.25*t*t/k;
 }
 vec4 clamField(vec3 p,vec4 tag){
  float leaf=floor(tag.z/8.);
  bool vault=leaf>0.;
  float u=clamp(p.x/${span},-1.,1.);
  float r=sqrt(max(.002,1.-u*u));
  float phase=3.14159265*mod(tag.z,8.)*(u+.032*sin(5.*u+tag.y))+tag.y;
  float wave=cos(phase);
  float base=-.15+.13*u*u;
  float rise=.105+(.14+.032*wave)*r-base;
  float breadth=(.162+.024*wave)*r;
  float turn=tag.x*(.18+.82*r);
  if(vault){
   base=${pivot};
   rise=.18+(.398+.036*wave)*r;
   breadth=(.174+.018*wave)*r;
   turn=tag.x;
  }
  float c=cos(turn),s=sin(turn),z=abs(p.z);
  vec2 local=mat2(c,-s,s,c)*vec2(p.y-base,z);
  float t=local.x/rise;
  float arc=(length(vec2(2.*t-1.,local.y/breadth))-1.)*min(breadth,.5*rise);
  float cut=abs(p.x)-.483;
  if(tag.w == -11.125){
   float shell=max(abs(arc)-.017,-local.y-.006);
   shell=max(shell,max(-local.x,local.x-rise)-.019);
   float layer=149.*t+1.4*wave+.91*sin(13.*t+5.*u+tag.y);
   shell-=.0032*pow(.5+.5*sin(layer),4.);
   // Thick ligament and basal carbonate below the saddle.
   float heel=length(vec2(p.x*.35,z+.025))-.153;
   shell=clamJoin(shell,max(heel,abs(p.y-base)-.031),.021);
   if(vault)shell=max(shell,leaf==1.?p.z:-p.z);
   return vec4(max(cut,shell),t,layer,phase);
  }

  // A saddle rising to the sides, with a fleshy skirt reaching to the
  // margin. A narrow inhalant slit and one raised excurrent aperture.
  float extension=tag.x/.61;
  vec2 lip=vec2(base+c*rise,s*rise);
  float floorY=(vault?${seat}:${mantleTop})+${seatX}*p.x*p.x+${seatZ}*z*z;
  float seat=max(.68*(p.y-min(floorY,lip.x-.047)),
                 (length(vec3(p.x/.464,(p.y+(vault?.092:.048))/(vault?.236:.167),z/.186))-1.)*.156);
  float funnel=length((p.xz-vec2(-.273,0.))*vec2(.69,1.));
  float slit=length((p.xz-vec2(.275,0.))*vec2(.29,1.));
  float trumpet=length(vec2(funnel-.035,.70*(p.y-.060)))-.016;
  seat=max(clamJoin(seat,trumpet,.029),max(.019-funnel,.010-slit));
  vec2 rim=lip+vec2(.065*extension-.038,-.021*extension);
  vec2 v=rim-vec2(-.047,.128*r);
  vec2 q=vec2(p.y,z)-rim;
  float path=clamp(-dot(q,v)/max(.00001,dot(v,v)),0.,1.);
  float skirt=length(q+v*path)-mix(.018+.013*extension,.055,path);
  float width=.019+extension*(.057+.011*sin(phase*2.+tag.y));
  float across=q.y/width;
  float fold=sin(3.*phase+4.*q.y)+.48*sin(5.3*phase+1.);
  q.x+=.23*q.y+.006*extension*fold;
  float frill=(length(vec2(q.x/(.016+.017*extension),across))-1.)*(.016+.017*extension);
  // Keep the inner tissue inside the lower shell. The free frill
  // extends over the lip in the open pose.
  float liner=(length(vec2(2.*t-1.,max(0.,local.y)/breadth))-1.)*min(breadth,.5*rise);
  float body=max(clamJoin(seat,skirt,.022),max(base+.018-p.y,liner+.011));
  if(vault){
   // Follow the concave face of each real leaf. A straight line
   // from shoulder to lip would bisect the standing space when shut.
   float lining=max(max(-arc-.043,arc+.012),-local.y);
   body=max(clamJoin(seat,lining,.024),max(base+.018-p.y,liner+.009));
  }
  float tissue=clamJoin(body,frill,.025);
  // Use mantle coordinates away from the growing edge. Continuing
  // the lip coordinates onto the saddle stretches spots into rays.
  if(vault){
   float interior=smoothstep(.055,.18,length(q));
   across=mix(across,z*6.,interior);
   phase=mix(phase,phase*.51+6.*p.y,interior);
  }
  return vec4(max(cut,tissue),across,phase,q.x);
 }

 void clamSurface(vec3 o,vec3 ray,mat3 axes,vec4 tag,out float depth,inout vec3 color,out vec3 normal){
  bool vault=tag.z>7.;
  vec3 scale=vault?vec3(.49,.335,.42):vec3(.49,.24,.33);
  vec3 screenPoint=(vault?o-ray*dot(o,ray):o)*scale;
  float pixel=max(length(dFdx(screenPoint)),length(dFdy(screenPoint)));
  float fine=1.-smoothstep(.002,.014,pixel);
  float mid=-dot(o,ray);
  vec3 q=o+ray*mid;
  float span=2.56-dot(q,q);
  if(span<0.)discard;
  float rad=sqrt(span),tol=clamp(.36*pixel,.00045,.004);
  // The live ray starts at the eye. Clip its near end to the eye
  // even when the camera is between the leaves or below the rim.
  depth=vault?min(-.0005,mid+rad):mid+rad;
  if(depth<mid-rad)discard;
  vec4 f;
  for(int i=0;i<96;i++){
   if(i==72&&!vault)break;
   f=clamField((o+depth*ray)*scale,tag);
   if(f.x<tol)break;
   depth-=max(.00072,(vault?.94:1.03)*f.x);
   if(depth<mid-rad)discard;
  }
  if(f.x>=tol)discard;
  vec3 p=(o+depth*ray)*scale;
  vec2 e=vec2(.0011,-.0011);
  vec3 n=normalize(e.xyy*clamField(p+e.xyy,tag).x+e.yyx*clamField(p+e.yyx,tag).x
                   +e.yxy*clamField(p+e.yxy,tag).x+e.xxx*clamField(p+e.xxx,tag).x);
  vec2 uv=vec2(p.x,p.y*.77+abs(p.z)*.62)+vec2(tag.y,0.);
  vec3 grain=texture2D(grainMap,uv*.67).rgb*2.-1.;
  float mark=coastalMark(uv*.21);
  if(tag.w == -11.125){
   float flute=.5+.5*cos(f.w);
   float band=sin(f.z+.38*grain.x)+.5*sin(f.z*.29+3.*mark);
   float ivory=smoothstep(.08,.99,f.y+.16*band+.11*flute+.48*mark);
   ivory*=.91+.09*sin(7.*f.w+5.*f.y+mark*3.);
   color*=mix(vec3(.39,.295,.25),vec3(1.25,1.20,1.19),ivory)*(1.+.15*grain.x*fine);
  }else{
   float fleck=coastalMark(uv*.63);
   float crest=smoothstep(-.11,.025,f.w);
   float vein=sin(f.z*3.1+4.*f.y+5.*fleck+sin(f.z*2.));
   float cell=sin(f.z*1.71-3.*f.y+2.*mark)*sin(15.*f.y+2.*vein);
   float brightness=.5+.29*sin(f.z+1.6*mark)+.21*vein;
   color*=mix(vec3(.14,.16,.28),vec3(1.42,1.65,1.24),clamp(.8*brightness+.42*mark+.42*crest,0.,1.));
   float band=abs(f.y-.525+.135*vein);
   float line=1.-smoothstep(.03,.16,band);
   float spots=smoothstep(.67,.93,cell+.27*grain.g)*fine;
   color=mix(color,color*vec3(.19,.12,.24),crest*line);
   color+=vec3(.11,.56,.40)*crest*(spots+.41*smoothstep(.76,.98,f.y));
   // Two staggered scales of pigment rosettes in mantle coordinates.
   vec2 cells=vec2(p.x*67.,(abs(p.z)+p.y*.36)*72.)+.7*vec2(fleck,mark);
   vec2 seed=fract(sin(mat2(53.,27.,73.,107.)*floor(cells))*861.81);
   float d=length(fract(cells)-.5+.38*(seed-.5));
   float ring=smoothstep(.17,.23,d)*(1.-smoothstep(.24,.34,d));
   vec3 rosette=mix(vec3(.23,.79,.61),vec3(.82,.66,.16),smoothstep(.72,.90,seed.y));
   float rosettes=crest*smoothstep(.11,.46,seed.x+.25*vein)*fine;
   color=mix(color,rosette,ring*rosettes*.88);
   color*=1.-.84*rosettes*(1.-smoothstep(.11,.24,d));
   color*=1.+.31*fine*grain.r;
  }
  normal=normalize(axes*(n+fine*grain*(tag.w == -11.125?.16:.064)));
 }
`;

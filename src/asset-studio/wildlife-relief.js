// Surface relief inside a projected Gaussian. Coordinates are in units
// of the covariance radii. The throat spans the whole chord in one
// primitive, so its normal never resets at an articulation sample.
import {throatGLSL,throatTolerance} from './wader-neck.js';
export const reliefGLSL=/* glsl */`
 ${throatGLSL}
 float wildlifeRelief(vec3 p,vec4 tag,float fine){
  if(tag.w==-11.75)return throatField(p,tag);
  float a=atan(p.z,p.y)+tag.y;
  float angle=tag.x*(a+.42*p.x+.17*p.x*p.x);
  float rib=pow(.5+.5*cos(angle),2.);
  float coil=p.x*30.+a+.54*rib;
  float cord=pow(.5+.5*sin(coil),3.);
  float shoulder=1.-smoothstep(.43,1.,abs(p.x));
  float growth=.93+.065*shoulder*rib+.024*fine*cord+.058*p.x;
  return length(p)-growth;
 }
 void wildlifeSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec4 tag,
                      out float depth,inout vec3 color,out vec3 normal){
  float pixel=max(length(dFdx(o)),length(dFdy(o)));
  float fine=1.-smoothstep(.025,.092,pixel);
  float mid=-dot(o,ray);
  float radius=sqrt(max(0.,2.58-dot(o+mid*ray,o+mid*ray)));
  depth=mid+radius;
  float eps=clamp(.2*pixel,.001,.013);
  float rate=tag.w==-11.75?.88/length(ray*vec3(.625*tag.y,.16,.079)):.49;
  if(tag.w==-11.75)eps=${throatTolerance};
  for(int i=0;i<58;i++){
   float dist=wildlifeRelief(o+ray*depth,tag,fine);
   if(dist<eps)break;
   depth-=dist*rate;
   if(depth<mid-radius||i==57)discard;
  }
  vec3 p=o+ray*depth;
  vec2 e=vec2(.006,-.006);
  vec3 n=e.xyy*wildlifeRelief(p+e.xyy,tag,fine)+e.yyx*wildlifeRelief(p+e.yyx,tag,fine)
        +e.yxy*wildlifeRelief(p+e.yxy,tag,fine)+e.xxx*wildlifeRelief(p+e.xxx,tag,fine);
  normal=normalize(axes*(n/size));
  if(tag.w==-11.25){
   float a=atan(p.z,p.y)+tag.y;
   vec2 uv=vec2(p.x+.14*sin(a),cos(a)+.21*p.x);
   float grain=texture2D(grainMap,uv*.8).x-.5;
   float band=sin(12.*p.x+.7*sin(3.*a)+3.*grain);
   float flecks=sin(tag.x*a-1.6*p.x)+band+2.5*grain;
   color=mix(color,vec3(.33,.195,.115),.6*smoothstep(.2,1.47,flecks));
   color=mix(color,vec3(.85,.73,.55),.48*smoothstep(.36,1.,band));
  }
 }
`;

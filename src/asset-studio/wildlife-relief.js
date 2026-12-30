// Surface relief inside a projected Gaussian. Coordinates are in units
// of the covariance radii. The throat spans the whole chord in one
// primitive, so its normal never resets at an articulation sample.
import {throatGLSL,throatTolerance} from './wader-neck.js';
export const reliefGLSL=/* glsl */`
 ${throatGLSL}
 float wildlifeRelief(vec3 p,vec4 tag,float fine){
  if(tag.w==-11.75)return throatField(p,tag);
  float a=atan(p.z,p.y)+tag.y;
  if(tag.z>0.){
   if(tag.z==4.){
    // A paired siphon has an open lumen and a gently flared rim.
    float r=length(p.yz)+.044*fine*sin(15.*a)*smoothstep(.41,1.,p.x);
    float wall=r-.86+.076*p.x-.18*smoothstep(.6,.92,p.x);
    float end=abs(p.x)-.963+.024*fine*cos(15.*a);
    return max(max(wall,end),min(.63-r,p.x-.5));
   }
   // The aperture opens on the underside, left of the columella.
   if(tag.z==3.)return max(length(p)-.98,.85-length((p+vec3(.03,.52,0.))*vec3(1.,.79,1.08)));
   // A sinistral whorl. Following increasing azimuth takes the suture
   // down the axis, toward the long canal. Knobs crown the shoulder.
   float t=atan(p.z,p.y);
   float u=p.x+.182*t+.046*sin(2.*t);
   // The overlap closes beneath the previous coil at the suture.
   u=mix(u,p.x,smoothstep(2.17,3.141593,abs(t)));
   float shoulder=exp(-32.*(u-.43)*(u-.43));
   float point=pow(.5+.5*cos(tag.x*t+tag.y+.54*u),5.);
   float thread=.012*fine*cos(u*64.+t);
   float r=length(p.yz)-shoulder*(.062+.223*point)-thread;
   float shell=length(vec2(u,r/(.911+.423*clamp(u,-.93,.7))))-.961;
   if(tag.z==2.)shell=max(shell,.63-length((p+vec3(.37,.71,-.35))*vec3(1.,.87,1.3)));
   return shell;
  }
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
   if(tag.z>0.){
    if(tag.z==4.){
     float rim=smoothstep(.68,.94,p.x);
     color*=1.+.33*grain+fine*.07*sin(44.*p.x+clamp(3.*grain,-1.,1.));
     color=mix(color,vec3(.534,.31,.145),rim);
     if(length(p.yz)<.68)color=vec3(.085,.042,.027);
     return;
    }
    if(tag.z==3.){
     color*=1.+.11*grain+.078*sin(p.x*78.+p.z*5.);
     return;
    }
    float t=atan(p.z,p.y);
    float line=(tag.x+5.)*t+tag.y;
    float bend=1.9*sin(5.*p.x+cos(t*5.))+.72*sin(14.*p.x+line)+.23*sin(32.*p.x+t);
    float stripe=cos(line+bend+grain*1.45)+.36*sin(7.*t+.9*p.x);
    float thread=cos(91.*p.x+t);
    vec3 base=mix(vec3(.924,.741,.523),vec3(.613,.35,.147),.45+.38*sin(5.*p.x+tag.y));
    base=mix(base,vec3(.274,.112,.048),fine*smoothstep(.66,1.08,stripe));
    color*=base*(1.+fine*(.08*thread+.23*grain))/vec3(.72,.59,.41);
    return;
   }
   float band=sin(12.*p.x+.7*sin(3.*a)+3.*grain);
   float flecks=sin(tag.x*a-1.6*p.x)+band+2.5*grain;
   color=mix(color,vec3(.33,.195,.115),.6*smoothstep(.2,1.47,flecks));
   color=mix(color,vec3(.85,.73,.55),.48*smoothstep(.36,1.,band));
  }
 }
`;

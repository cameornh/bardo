// Shared sun, sky and wet surface response. Materials are calibrated directly
// in display space. Each projected Gaussian evaluates the sky SH in view space.
export const light=`
uniform float clock;
uniform vec2 span;
uniform vec3 sun;
uniform sampler2D soil,water,detail,historyTex;
uniform highp sampler2DShadow shadowDepth;
uniform mat4 shadowVP;
float sat(float v){return clamp(v,0.,1.);}
vec2 uvAt(vec2 p){return clamp(p/span+.5,vec2(.0025),vec2(.9975));}
vec4 sand(vec2 p){return texture(soil,uvAt(p));}
vec4 sea(vec2 p){return texture(water,uvAt(p));}
float patchNoise(vec2 x){return texture(detail,x).r;}
float fb(vec2 x){
 return .53*patchNoise(x)+.29*patchNoise(x*2.47+.83)+.18*patchNoise(x*5.81-.63);
}
vec3 sky(vec3 d){
 float t=max(0.,d.y);
 vec3 c=mix(vec3(.83,.86,.87),vec3(.28,.56,.78),pow(smoothstep(.0,.8,t),.56));
 vec2 u=d.xz/(.09+t);
 c+=.12*smoothstep(.47,.79,fb(u*vec2(.17,.33)+clock*.0005))*smoothstep(.0,.12,t);
 float bright=max(0.,dot(sun,d));
 return c+vec3(1.,.84,.61)*(.31*pow(bright,14.)+2.*pow(bright,490.));
}
float shade(vec3 pos,vec3 n){
 vec4 clip=shadowVP*vec4(pos+n*.0036,1.);
 vec3 s=clip.xyz*.5+.5;
 if(max(abs(s.x-.5),abs(s.y-.5))>.495)return 1.;
 s.z-=.00033;
 vec2 stepUV=vec2(.00037,.00019);
 float lit=texture(shadowDepth,s)*2.;
 lit+=texture(shadowDepth,s+vec3(stepUV,0.))+texture(shadowDepth,s-vec3(stepUV,0.));
 stepUV=vec2(stepUV.y,-stepUV.x);
 lit+=texture(shadowDepth,s+vec3(stepUV,0.))+texture(shadowDepth,s-vec3(stepUV,0.));
 return lit/6.;
}
vec3 illuminate(vec3 base,vec3 n,float shadow){
 return base*(vec3(.40,.51,.645)*(.71+.29*n.y)+vec3(.78,.665,.50)*max(0.,dot(n,sun))*shadow);
}
`;
// Outside the fixed patch, fold the geometry into a purely visual extension.
// Use the same world-space join in both stages and the shadow pass.
const extension=`
float edgeFade(vec2 p){
 vec2 d=abs(p)-span*.43;
 return smoothstep(0.,2.1,max(d.x,d.y));
}
float beachHeight(vec2 p){
 float z=p.y-.41*sin(p.x*.92)-.22*cos(p.x*1.82);
 return clamp(z*.091,-1.,1.35)+.023*sin(p.x*1.57+p.y*2.2);
}
float swell(vec2 p){
 return .044+.046*sin(p.y*2.-clock*1.18+.37*p.x)+.019*cos(.74*p.x-p.y*3.+clock);
}`;
export const surfaceVS=`
uniform sampler2D soil,water;
uniform vec2 span;
uniform float clock;
varying vec3 wp;
${extension}
void main(){
 vec2 p=position.xz;
 vec2 uv=clamp(p/span+.5,vec2(.0025),vec2(.9975));
 float h=texture(soil,uv).x;
 #ifndef SHADOW_PASS
 h+=texture(water,uv).x;
 #endif
 if(max(abs(p.x/span.x),abs(p.y/span.y))>.43){
  vec2 ext=max(vec2(0.),abs(p/span)-.44)/.06;
  p+=sign(p)*ext*ext*ext*vec2(110.,p.y<0.?190.:42.);
  float outer=edgeFade(p);
  #ifndef SHADOW_PASS
  h=mix(h,max(beachHeight(p),swell(p)),outer);
  #else
  h=mix(h,beachHeight(p),outer);
  #endif
 }
 wp=vec3(p.x,h,p.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
export const surfaceFS=light+extension+`
varying vec3 wp;
uniform vec3 stones[5];
float heightAt(vec2 p){return sand(p).x;}
float surf(vec2 p){return sand(p).x+sea(p).x;}
vec2 chop(vec2 p){
 vec2 t=vec2(.013,-.037)*clock;
 return texture(detail,p*vec2(.49,1.2)+t).gb-vec2(.5,.155)+
       (texture(detail,p*vec2(.24,.66)-t*.43).gb-vec2(.5,.155))*1.7;
}
void main(){
 vec2 p=wp.xz;vec3 V=normalize(cameraPosition-wp);
 float dist=distance(wp,cameraPosition);
 float offshore=edgeFade(p);
 vec4 s=sand(p),w=sea(p);
 vec2 memory=texture(historyTex,uvAt(p)).xy*(1.-offshore);
 float h=w.x;
 if(offshore>0.){
  float floorY=beachHeight(p);
  h=mix(w.x,max(0.,swell(p)-floorY),offshore);
  s.y=mix(s.y,.024*(1.-smoothstep(.09,.18,floorY)),offshore);
  s.w=mix(s.w,1.-smoothstep(.04,.09,floorY),offshore);
 }
 vec2 ex=vec2(.036,0.),ez=ex.yx;
 float x1=heightAt(p+ex),x0=heightAt(p-ex),z1=heightAt(p+ez),z0=heightAt(p-ez);
 float relief=(x1+x0+z1+z0-4.*s.x);
 float pit=clamp(1.-max(0.,relief)*6.,.54,1.);
 vec3 N=normalize(mix(vec3(x0-x1,.072,z0-z1),vec3(0.,.072,-.0065),offshore));
 vec3 H=normalize(V+sun);
 float shadow=mix(shade(vec3(p.x,s.x,p.y),N),1.,offshore);
 float contact=1.;
 for(int i=0;i<5;i++){
  vec3 rock=stones[i];float d=length(p-rock.xy)/rock.z;
  contact*=.48+.52*smoothstep(.60,1.32,d);
 }
 vec2 grad=chop(p);
 float wave=smoothstep(.001,.035,h);
 vec2 flow=w.yz/max(.003,h)*(1.-offshore);
 vec2 waterSlope=vec2(surf(p-ex)-surf(p+ex),surf(p-ez)-surf(p+ez))/.072;
 vec3 W=normalize(vec3(waterSlope.x,1.,waterSlope.y));
 W=normalize(mix(W,vec3(0.,1.,0.),offshore)+vec3(grad.x,0.,grad.y)*(.043+.064*length(flow)+.07*offshore)*wave);
 vec2 bedXZ=p+clamp(h,0.,.46)*(refract(-V,W,.75).xz+.08*grad);
 vec2 b=bedXZ;
 float dune=fb(b*.31+vec2(.63,.1));
 float mottle=fb(b*1.71);
 float streak=fb(b*vec2(.23,2.86)+.055*mottle);
 vec4 grain=texture(detail,b*1.43);
 vec4 dust=texture(detail,b*3.77+.3);
 float wet=smoothstep(.08,.99,s.y/.024+.115*(mottle-.5));
 float film=smoothstep(.22,1.,s.w+.18*(streak-.5));
 float sheen=max(film,smoothstep(.0002,.003,h));
 float wash=max(wet,.92*sheen);
 float contours=.045*exp(-abs(wet-.37)*32.)+.043*exp(-abs(film-.06)*18.)
   +min(.12,memory.x*3.)+.13*memory.y*(.7+grain.a);
 float mottling=.15*(dune-.5)+.14*(mottle-.5)+.085*(streak-.5);
 float grit=(grain.a-.5)*.37+(dust.a-.5)*.26+(texture(detail,b*.72+.13).a-.5)*.19;
 float flecks=smoothstep(.88,1.,grain.a)*.21+smoothstep(.92,.998,dust.a)*.36;
 float mineral=smoothstep(.89,.99,texture(detail,b*.46).a)*.23;
 vec3 tint=mix(vec3(.858,.743,.593),vec3(.655,.496,.36),wash);
 tint+=vec3(1.,.96,.84)*(mottling+grit*(1.-.52*sheen)+flecks-mineral-contours);
 tint+=vec3(.023,.022,.02)*smoothstep(.38,.68,streak);
 vec3 micro=normalize(N+vec3(grain.g-.5,0.,grain.b-.5)*.235*(1.-wash*.7));
 vec3 base=illuminate(tint,micro,shadow)*pit*contact;
 float spark=pow(sat(dot(H,micro)),68.)*shadow;
 base+=vec3(1.,.92,.78)*spark*(.05+.21*wet);
 vec3 refl=reflect(-V,W);
 float F=pow(1.-sat(dot(W,V)),4.);
 base=mix(base,sky(reflect(-V,N))*(.57+.43*shadow),sheen*(.08+.5*F));
 if(h>.00003||s.z>.009||offshore>.01){
  float over=clamp(h/max(.27,V.y),0.,3.);
  float turb=clamp(w.w/max(h,.001)*65.,0.,1.)*(1.-offshore);
  float curvature=(surf(p-ex)+surf(p+ex)+surf(p-ez)+surf(p+ez)-4.*(s.x+w.x))/.001296;
  float focus=clamp(-curvature*h*.24,-.29,.8)*(1.-offshore);
  float caustic=.2*pow(sat(1.-abs(grad.y+.45*grad.x)*4.),5.);
  base*=1.+shadow*wave*(1.-turb)*(focus+caustic)*exp(-over);
  vec3 atten=exp(-vec3(2.8,1.56,1.21)*over*(1.+turb*2.7));
  vec3 column=mix(vec3(.047,.32,.36),vec3(.48,.389,.265),turb)*(.64+.36*shadow);
  base=base*atten+column*(1.-atten);
  vec3 reflection=sky(refl);
  // Intersect the reflected ray with the irregular stones' bounding volumes.
  for(int i=0;i<5;i++){
   vec3 r=stones[i];vec3 dc=vec3(r.x,texture(soil,uvAt(r.xy)).x+.48*r.z,r.y)-wp;
   float t=max(0.,dot(dc,refl)),miss=length(dc-refl*t)/r.z;
   reflection=mix(reflection,vec3(.17,.18,.2),.94*(1.-smoothstep(.74,.99,miss))*smoothstep(.0,.2,t));
  }
  float shine=pow(sat(dot(W,H)),480.)*1.35+pow(sat(dot(W,H)),38.)*.105;
  float a=smoothstep(.0003,.009,h+.002*(mottle-.5));
  base=mix(base,reflection,a*(.12+.83*F+.12*wave));
  base+=a*shine*shadow*vec3(1.,.92,.76)*(1.-base*.76)*mix(.32,1.,wave);
  // Multiple generations of mobile foam, pinholes in the rim and stranded lace.
  vec2 q=p-clamp(flow,vec2(-1.4),vec2(1.4))*.025+grad*.004;
  float cell=fb(q*1.05+vec2(0.,clock*.008));
  float lace=fb(q*3.21+.045*cell);
  float front=(1.-smoothstep(.012,.075,h))*smoothstep(.001,.011,h);
  float foam=mix(s.z,.63*front,offshore);
  // High coverage packs bubbles together. In older foam the same islands
  // break into thin, connected walls and finally a few individual flecks.
  float pattern=foam*.56+front*.28+(cell-.5)*.84+(lace-.5)*.62+.19*(grain.a-.5);
  float blanket=smoothstep(.28,.78,pattern);
  float rim=smoothstep(.24,.46,pattern);
  // Two short, overlapping backtraces limit stretching of individual
  // bubbles. The much larger patches follow the conserved face transfers.
  float phase=fract(clock*1.9);
  vec2 drift=.19*clamp(flow,vec2(-1.),vec2(1.))*smoothstep(.001,.035,h);
  vec2 uv0=q-drift*(phase-.5),uv1=q-drift*(fract(phase+.5)-.5);
  float blend=abs(2.*phase-1.);
  float air=mix(texture(detail,uv0*.68).b,texture(detail,uv1*.68).b,blend);
  float small=mix(texture(detail,uv0*1.43+.23).b,texture(detail,uv1*1.43+.23).b,blend);
  float holes=max(smoothstep(.32,.62,air),smoothstep(.28,.54,small)*.86);
  float walls=1.-smoothstep(.013,.089,abs(lace-.51));
  float mask=blanket+.28*rim*walls+.41*rim*smoothstep(.39,.84,grain.a);
  mask=sat(mask)*(1.-.88*holes)*smoothstep(.024,.22,foam);
  vec3 froth=mix(vec3(.38,.48,.62),vec3(1.,.99,.934),shadow);
  froth*=.81+.19*grain.a+.11*lace+.12*smoothstep(.23,.42,air)-.045*front;
  base=mix(base,froth,mask);
 }
 gl_FragColor=vec4(mix(base,sky(-V),smoothstep(12.,100.,dist)*.75),1.);
}`;

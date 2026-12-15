import {sampleSurface} from './surface.js';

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
const mat2 turn=mat2(.8,.6,-.6,.8);
float patchNoise(vec2 x){return texture(detail,x).r;}
float fb(vec2 x){
 return .46*patchNoise(turn*x)+.32*patchNoise(x*2.37+.83)+.22*patchNoise(transpose(turn)*x*5.41-.63);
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
${sampleSurface}
varying vec3 wp;
${extension}
void main(){
 vec2 p=position.xz;
 vec2 uv=clamp(p/span+.5,vec2(.0025),vec2(.9975));
 vec4 field=surfaceAt(uv);
 float h=field.x;
 #ifndef SHADOW_PASS
 h+=field.y;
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
uniform vec4 grip;
uniform sampler2D frothMap;
${sampleSurface}
float surf(vec4 sampleAtOffset,float level){
 return mix(level,sampleAtOffset.x+sampleAtOffset.y,smoothstep(.0001,.004,sampleAtOffset.y));
}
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
 vec4 field=surfaceAt(uvAt(p));
 s.xyz=field.xwz;
 float h=field.y;
 if(offshore>0.){
  float floorY=beachHeight(p);
  h=mix(h,max(0.,swell(p)-floorY),offshore);
  s.y=mix(s.y,.024*(1.-smoothstep(.09,.18,floorY)),offshore);
  s.w=mix(s.w,1.-smoothstep(.04,.09,floorY),offshore);
 }
 vec2 ex=vec2(.027,0.),ez=ex.yx;
 vec4 east=surfaceAt(uvAt(p+ex)),west=surfaceAt(uvAt(p-ex)),north=surfaceAt(uvAt(p-ez)),south=surfaceAt(uvAt(p+ez));
 float x1=east.x,x0=west.x,z1=south.x,z0=north.x;
 float relief=(x1+x0+z1+z0-4.*s.x);
 float pit=clamp(1.-max(0.,relief)*6.,.54,1.);
 vec3 N=normalize(mix(vec3(x0-x1,.054,z0-z1),vec3(0.,.054,-.005),offshore));
 vec3 H=normalize(V+sun);
 float shadow=mix(shade(vec3(p.x,s.x,p.y),N),1.,offshore);
 if(grip.w>0.){
  vec3 delta=grip.xyz-wp;
  float d=length(delta-sun*dot(sun,delta))/grip.w;
  shadow*=.15+.85*smoothstep(.6,1.15,d);
 }
 float contact=1.;
 for(int i=0;i<5;i++){
  vec3 rock=stones[i];float d=length(p-rock.xy)/rock.z;
  contact*=.48+.52*smoothstep(.60,1.32,d);
 }
 vec2 grad=chop(p);
 float wave=smoothstep(.001,.035,h);
 vec2 flow=clamp(w.yz/max(.003,w.x),vec2(-1.6),vec2(1.6))*(1.-offshore);
 float level=field.x+field.y;
 vec4 neighbours=vec4(surf(east,level),surf(west,level),surf(south,level),surf(north,level));
 vec2 waterSlope=(neighbours.yw-neighbours.xz)/.054;
 vec3 W=normalize(vec3(waterSlope.x,1.,waterSlope.y));
 W=normalize(mix(W,vec3(0.,1.,0.),offshore)+vec3(grad.x,0.,grad.y)*(.037+.057*length(flow)+.06*offshore)*wave);
 vec2 bedXZ=p+clamp(h,0.,.46)*(refract(-V,W,.75).xz+.08*grad);
 // Irregular mineral sorting and grain detail stay locked to the bed.
 // Warp only the broader scales. A stretched grain is visible at grazing angles.
 vec2 b=bedXZ;
 vec2 warp=vec2(patchNoise(b*.094+.53),patchNoise(turn*b*.131-.14))-.5;
 vec2 bank=b+.109*warp;
 float dune=fb(bank*.23+vec2(.63,.1));
 float mottle=fb(bank*1.27+warp*.32);
 float streak=fb(bank*vec2(.21,2.25)+.055*mottle);
 vec4 grain=texture(detail,turn*b*1.43+warp*.052);
 vec4 dust=texture(detail,b*3.77+.3);
 float wet=smoothstep(.08,.99,s.y/.024+.115*(mottle-.5));
 float film=smoothstep(.22,1.,s.w+.18*(streak-.5));
 float sheen=max(film,smoothstep(.0002,.003,h));
 float wash=max(wet,.91*sheen);
 float trace=memory.y*smoothstep(.18,.67,.5*mottle+.5*streak+.27*grain.a);
 // Film ages long after a wave drains. Pick out the old waterline where
 // neighbouring ages jump, even when the next wave is further out.
 vec2 da=vec2(sand(p+ex).w-sand(p-ex).w,sand(p+ez).w-sand(p-ez).w);
 trace+=.57*length(da)*(1.-sheen)*(1.-offshore);
 float contours=.048*exp(-abs(wet-.37)*29.)+.053*exp(-abs(film-.06)*18.)
   +min(.17,memory.x*4.4)+.25*trace*(.62+grain.a);
 float mottling=.115*(dune-.5)+.111*(mottle-.5)+.055*(streak-.5);
 float grit=(grain.a-.5)*.37+(dust.a-.5)*.29+(texture(detail,b*.72+.13).a-.5)*.196;
 float flecks=smoothstep(.88,1.,grain.a)*.21+smoothstep(.92,.998,dust.a)*.36;
 float mineral=smoothstep(.85,.99,texture(detail,transpose(turn)*b*.56+warp*.07).a)*(.27+trace*.25);
 vec3 tint=mix(vec3(.865,.749,.597),vec3(.617,.449,.306),wash);
 tint+=vec3(1.,.96,.84)*(mottling+grit*(1.-.53*sheen)+flecks-mineral-contours);
 tint+=vec3(.021,.02,.018)*smoothstep(.38,.68,streak);
 vec3 micro=normalize(N+vec3(grain.g-.5,0.,grain.b-.155)*.19*(1.-wash*.7));
 vec3 base=illuminate(tint,micro,shadow)*pit*contact;
 float spark=pow(sat(dot(H,micro)),68.)*shadow;
 base+=vec3(1.,.92,.78)*spark*(.05+.21*wet);
 vec3 refl=reflect(-V,W);
 float F=pow(1.-sat(dot(W,V)),4.);
 base=mix(base,sky(reflect(-V,N))*(.57+.43*shadow),sheen*(.08+.5*F));
 if(h>.00003||s.z>.009||offshore>.01){
  float over=clamp(h/max(.27,V.y),0.,3.);
  float turb=clamp(w.w/max(h,.001)*65.,0.,1.)*(1.-offshore);
  float curvature=(dot(neighbours,vec4(1.))-4.*level)/.000729;
  float focus=clamp(-curvature*h*.15,-.18,.37)*smoothstep(.52,.98,contact)*(1.-offshore);
  float caustic=.2*pow(sat(1.-abs(grad.y+.45*grad.x)*4.),5.);
  base*=1.+shadow*wave*(1.-turb)*(focus+caustic)*exp(-over);
  vec3 atten=exp(-vec3(2.73,1.75,1.46)*over*(1.+turb*2.2));
  vec3 column=mix(vec3(.087,.255,.29),vec3(.49,.399,.296),turb)*(.64+.36*shadow);
  base=base*atten+column*(1.-atten);
  vec3 reflection=sky(refl)*vec3(.87,.895,.914);
  // Intersect the reflected ray with the irregular stones' bounding volumes.
  for(int i=0;i<5;i++){
   vec3 r=stones[i];vec3 dc=vec3(r.x,texture(soil,uvAt(r.xy)).x+.48*r.z,r.y)-wp;
   float t=max(0.,dot(dc,refl)),miss=length(dc-refl*t)/r.z;
   reflection=mix(reflection,vec3(.17,.18,.2),.94*(1.-smoothstep(.74,.99,miss))*smoothstep(.0,.2,t));
  }
  float shine=pow(sat(dot(W,H)),480.)*1.35+pow(sat(dot(W,H)),38.)*.105;
  float a=smoothstep(.0003,.009,h+.002*(mottle-.5));
  base=mix(base,reflection,a*(.049+.87*F+.055*wave));
  base+=a*shine*shadow*vec3(1.,.92,.76)*(1.-base*.76)*mix(.32,1.,wave);
  // Estimate the distance to the moving contact line from the solved depth
  // and local bank slope. A still wet bank alone cannot generate a breaker.
  vec2 dh=vec2(east.y-west.y,south.y-north.y)/.054;
  float width=h/clamp(length(dh),.044,.25);
  float foam=mix(s.z,.38*(1.-smoothstep(0.,.045,h)),offshore);
  vec2 drift=.24*flow*smoothstep(.001,.026,h);
  float phase=fract(clock*1.36),blend=abs(2.*phase-1.);
  vec2 q=p-.042*flow*wave;
  vec2 t=vec2(clock*.008,-clock*.017);
  vec2 twist=vec2(fb(q*.76+t),fb(turn*q*1.41-t))-.5;
  q+=.064*twist+.007*grad;
  vec2 uv0=q-drift*(phase-.5),uv1=q-drift*(fract(phase+.5)-.5);
  vec2 film0=texture(frothMap,uv0*.64).rg,film1=texture(frothMap,uv1*.64+.23).rg;
  vec2 cells=mix(1.-smoothstep(vec2(.015),vec2(.20,.14),film0),
                 1.-smoothstep(vec2(.015),vec2(.20,.14),film1),blend);
  float pattern=fb(q*.92+t*.49);
  float lace=fb(q*3.38-t*.84);
  float edge=width+.012*(lace-.5)+.025*(pattern-.5);
  float activeFoam=smoothstep(.055,.44,foam);
  float edgeWidth=.022+.093*foam+.035*(pattern-.5);
  float rim=(1.-smoothstep(edgeWidth*.52,edgeWidth+.02,edge))*activeFoam;
  float lip=smoothstep(.00013,.0011,h);
  // Small round air pockets in freshly packed foam. Expanding cells
  // leave winding connected films in the wake as the bubbles drain.
  float air=mix(texture(detail,uv0*1.67).b,texture(detail,uv1*1.67+.23).b,blend);
  float small=mix(texture(detail,uv0*3.57+.23).b,texture(detail,uv1*3.57).b,blend);
  float holes=max(smoothstep(.41,.72,air),smoothstep(.33,.69,small)*.75);
  float wall=max(cells.r,.74*cells.g);
  float cover=foam+.73*(pattern-.5)+.44*(lace-.5)+.13*(grain.a-.5);
  float sheet=smoothstep(.57,.94,cover);
  float threads=wall*smoothstep(.115,.64,cover);
  float bright=max(rim,max(sheet,threads)*activeFoam);
  float spray=smoothstep(.54,.9,grain.a)*smoothstep(.19,.74,cover);
  float mask=sat(bright+.42*spray*activeFoam)*(1.-.87*holes)*mix(.38,1.,lip);
  vec3 froth=mix(vec3(.37,.465,.59),vec3(1.,.986,.936),shadow);
  froth*=.83+.136*grain.a+.112*lace+.128*smoothstep(.26,.49,air);
  base*=1.-activeFoam*.22*(1.-smoothstep(.001,.026,edge))*(1.-rim*lip);
  base=mix(base,froth,mask);
 }
 gl_FragColor=vec4(mix(base,sky(-V),smoothstep(12.,100.,dist)*.75),1.);
}`;

// Mellita tenuis, in the disc's covariance frame. +Y is anterior. The
// unpaired opening is behind the mouth, between the two posterior petals.
// Centers, directions and half sizes in fractions of the two disc radii.
export const lunules = [
 {x:.747,y:.248,dx:.964,dy:.266,length:.139,width:.032},
 {x:.517,y:-.54,dx:.647,dy:-.763,length:.149,width:.034},
 {x:0,y:-.63,dx:0,dy:-1,length:.194,width:.038}
];
const slot=({x,y,dx,dy,length,width})=>
 `center=vec2(${x},${y});axis=normalize(vec2(${dx},${dy}));radii=vec2(${length},${width});`;

// Intersect the upper and lower halves of a single flattened Gaussian.
// 'toward' is the unit ray toward the eye in the local covariance frame.
// Changing the depth here also moves the fragment depth and water clip.
export const dollarGLSL=/* glsl */`
 // Resolve all texture taps at the footprint before cutting openings.
 // Neighboring ray derivatives inside a slot may be on a different wall.
 vec4 dollarGrain(vec2 coord,float pitch,float aa){
  return textureLod(grainMap,coord*pitch,max(0.,log2(aa*pitch*float(textureSize(grainMap,0).x))));
 }
 // Two intersecting caps meet at a thin rim. Use their common ray
 // interval for the body and the back of every slot, even at grazing angles.
 vec2 dollarCap(vec3 p,vec3 toward,float r,float face){
  vec3 a=vec3(p.xy,(p.z*face+1.)*.57735027),b=vec3(toward.xy,toward.z*face*.57735027);
  float t=-dot(a,b)/dot(b,b);
  vec3 q=a+b*t;
  float det=r*r+1./3.-dot(q,q);
  if(det<0.)discard;
  return t+vec2(-1.,1.)*sqrt(det/dot(b,b));
 }
 float dollarRim(vec2 q,float seed){
  // A fuller anterior, two shallow shoulders and a blunter trailing margin.
  float theta=atan(q.x,q.y+.00001);
  return 1.-.071*smoothstep(.73,1.,-q.y)
   +.014*cos(theta*5.)-.010*cos(theta*3.)
   +.007*sin(theta*9.+seed)+.004*sin(theta*17.+seed*2.);
 }
 float dollarBand(float d,float w,float aa){
  return 1.-smoothstep(w-aa,w+aa,abs(d));
 }
 void keyholeDollar(vec3 closest,vec3 toward,vec3 across,vec3 up,vec3 shape,
     float live,inout float depth,inout vec3 pigment,out vec3 normal){
  if(dot(closest,closest)>1.09)discard;
  vec3 p=closest+toward*sqrt(max(0.,1.-dot(closest,closest)));
  float seed=shape.z;
  float rim=dollarRim(p.xy,seed);
  vec2 top=dollarCap(closest,toward,rim,1.);
  vec2 base=dollarCap(closest,toward,rim,-1.65);
  depth=min(top.y,base.y);
  float back=max(top.x,base.x);
  if(depth<back)discard;
  p=closest+depth*toward;
  float face=top.y<base.y?1.:-1.65;
  vec3 gradient=vec3(p.xy,(p.z*face+1.)*face/3.);
  vec2 q=p.xy;
  float aa=max(.0004,length(fwidth(q))*.45);
  float r=length(q)/rim;
  vec2 center,axis,radii;
  if(abs(q.x)<.245){${slot(lunules[2])}}
  else if(q.y<-.18){${slot(lunules[1])}}
  else{${slot(lunules[0])}}
  float side=q.x<0.?-1.:1.;
  center.x*=side;axis.x*=side;
  mat2 frame=mat2(axis,vec2(-axis.y,axis.x));
  vec2 h=((q-center)*frame)/radii;
  float gap=dot(h,h);
  bool wall=gap<1.;
  if(wall){
   // Far wall of the open shaft. If the eye ray leaves the underside
   // first, show the actual sand (or water) through this lunule.
   vec2 v=(-toward.xy*frame)/radii;
   float a=dot(v,v),b=dot(h,v);
   if(a<.000001)discard;
   float exitT=(sqrt(b*b+a*(1.-gap))-b)/a;
   depth-=exitT;
   if(depth<back)discard;
   p=closest+depth*toward;
   gradient=vec3(-frame*((h+v*exitT)/radii),0.);
   q=p.xy;
  }

  // Petaloids are paired tracts of tiny pores, with a pale interporous
  // strip. Fade individual pits before the tracts drop below a pixel.
  vec2 uv=q+vec2(seed,-seed);
  float cloud=dollarGrain(uv,.072,aa).a*2.-1.;
  vec2 irregular=q+.004*(dollarGrain(uv,.21,aa).gb-.5)+.005*cloud;
  vec2 u=vec2(abs(irregular.x),irregular.y-.046);
  vec2 lateral=vec2(.964,.266),rear=vec2(.647,-.763);
  vec2 petal=dot(u,lateral)>u.y?lateral:vec2(0.,1.);
  if(dot(u,rear)>dot(u,petal))petal=rear;
  vec2 perpendicular=vec2(-petal.y,petal.x);
  float reach=petal.y>.9?.605:petal.y>0.?.54:.516;
  float along=dot(u,petal),acrossPetal=dot(u,perpendicular);
  float t=clamp((along-.039)/reach,0.,1.);
  float span=pow(max(0.,sin(3.141593*t)),.79);
  float halfWidth=(.085+.041*t)*span;
  float track=abs(acrossPetal)-halfWidth;
  float tract=smoothstep(0.,.13,t)*(1.-smoothstep(.91,1.,t));
  float vein=tract*dollarBand(track,.019,aa);
  float detail=1.-smoothstep(.002,.011,aa);
  float row=(fract(51.*along+.13*cloud)-.5)*.0196;
  float pit=length(vec2(row,abs(track)-.012));
  float pores=tract*dollarBand(pit,.005,min(.007,aa))*detail;
  float rib=dollarBand(row,.0035,min(.007,aa))*vein*detail;
  float mid=dollarBand(acrossPetal,.004,aa)*tract;
  float lip=dollarBand(sqrt(gap)-1.,.25,min(.8,aa*26.));
  float halo=dollarBand(sqrt(gap)-1.38,.22,min(.8,aa*26.));
  float disc=length(u);
  vec2 slope=vec2(0.);
  perpendicular.x*=sign(irregular.x);
  if(!wall && p.z>0.){
   // Warm recessed pores, a raised central rib and softly worn sutures.
   float ridge=tract*dollarBand(acrossPetal,.70*halfWidth,aa+.009);
   float seam=dollarBand(acrossPetal,.003,aa)*(1.-tract)*smoothstep(.22,.75,r);
   float tip=dollarBand(disc,.047,aa);
   float apical=dollarBand(length(u-petal*.032),.008,aa)*detail;
   pigment*=1.+mix(.10,.46,live)*ridge-.09*mid-.13*seam
             +mix(-.19,.72,live)*vein-(.35-.19*live)*pores-.09*rib-.14*tip-.43*apical;
   pigment*=1.+.08*tract*dollarBand(abs(track)-.026,.006,aa);
   slope+=perpendicular*sign(acrossPetal)*tract*detail*
     (.12*sign(track)*dollarBand(abs(track)-.019,.009,aa)-.068*ridge);
  }else if(!wall){
   // Branching food grooves on the oral face converge at the mouth.
   float stem=max(0.,along-.245);
   float fork=stem*(.24+.54*stem)+.012*sin(14.*along)*smoothstep(.18,.32,along);
   float split=max(0.,along-.438);
   float branch=abs(abs(acrossPetal)-fork)-split*(.16+.4*split);
   float furrow=dollarBand(branch,.016-.011*t,aa+.004)*smoothstep(.056,.095,disc)*(1.-smoothstep(.62,.88,r));
   float mouth=dollarBand(disc,.071,aa);
   pigment*=.9-.24*furrow-.68*mouth+.11*dollarBand(disc-.083,.014,aa);
   slope+=perpendicular*sign(acrossPetal)*sign(branch)*furrow*.21;
  }
  // The living coat is a nap of short, tilted spines. Stretch clusters
  // along the nearest food path. Mips integrate them at beach scale.
  vec3 grit=dollarGrain(uv,1.29,aa).rgb-.5;
  float grain=grit.r;
  vec2 nap=vec2(along*.53,acrossPetal*1.44)+seed;
  vec3 surfaceGrain=dollarGrain(mix(uv,nap,live),3.4,aa).rgb-.5;
  float flecks=surfaceGrain.r;
  float patina=.32*cloud+.38*grain+.62*flecks;
  pigment*=1.+patina*(.91+.84*live);
  pigment*=mix(vec3(1.,.915,.76)+vec3(.03,.06,.09)*cloud,vec3(1.23,.86,.73)+grain*vec3(.6,.9,.26),live);
  pigment*=1.-(.25+.12*live)*smoothstep(.67,1.,r)+.21*smoothstep(.975,1.,r);
  pigment*=mix(vec3(1.),vec3(.81,.72,.6),smoothstep(.83,1.,r)*(.67+.33*cloud));
  if(wall) pigment*=vec3(.58,.48,.39);
  else{
   pigment*=1.-.28*lip+.15*halo;
   vec2 bevel=frame*(h/radii);
   slope+=bevel/max(1.,length(bevel))*lip*.24;
   slope+=grit.gb*.52+surfaceGrain.gb*(.64+live*.8);
   gradient.xy-=slope*abs(gradient.z)/shape.xy;
  }
  normal=normalize(mat3(across,cross(up,across),up)*(gradient*vec3(shape.xy,1.)));
 }
`;

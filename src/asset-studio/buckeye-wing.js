// Panel coordinates are forward and outboard in body lengths. The two
// radii bound the projected covariance. Only the thin lamina inside the
// contour can be picked or occlude light.
export const buckeyeWings=[
 {fore:false,level:-.016,frame:[-.31,.5,.52,.53]},
 {fore:true,level:.011,frame:[.37,.64,.49,.67]}
];

function roundMax(a,b,k){
 const h=Math.max(0,k-Math.abs(a-b));
 return Math.max(a,b)+h*h/(4*k);
}
export function wingBoundary(x,z,fore){
 if(!fore){
  // Narrower at the root. The rear edge bows back into a broad tornus.
  const v=.982*(z-.504),u=(x+.311-.46*v*v-.07*v)/(1.025+.20*v);
  return Math.hypot(u*(1-.43*Math.min(.25,v*v)),v)-.5;
 }
 const leading=x-(.188+.875*z-.284*z*z);
 const margin=z-(1.027+.75*x-.56*x*x);
 return roundMax(roundMax(leading,margin,.147),roundMax(-.006-.062*z-x,-z,.08),.20);
}
// Sample one chord per collision strip once, independently of the
// camera. The same tilted axes then carry the strips and the visual edge.
export const wingChords=buckeyeWings.flatMap(({fore,level,frame:[,z]})=>{
 const count=fore?8:6;
 const step=2*z/count;
 return Array.from({length:count},(_,i)=>{
  const w=step*(i+.5),x=fore?.115+.29*w:-.31;
  function edge(sign){
   let lo=0,hi=1;
   for(let j=0;j<16;j++){
    const mid=.5*(lo+hi);
    if(wingBoundary(x+sign*mid,w,fore)>0)hi=mid;else lo=mid;
   }
   return x+sign*lo;
  }
  return {fore,level,w,width:.82*step,rear:edge(-1),front:edge(1)};
 });
});

export function wingDepth(wing,o,d){
 if(Math.abs(d.z)<1e-5)return -Infinity;
 const t=-o.z/d.z,[x,z,r,s]=wing.frame;
 return wingBoundary(x+r*(o.x+t*d.x),z+s*(o.y+t*d.y),wing.fore)<=0?t:-Infinity;
}

export const wingBoundaryGLSL=`
 float wingRoundMax(float a,float b,float k){
  float h=max(0.,k-abs(a-b));
  return max(a,b)+h*h/(4.*k);
 }
 float wingBoundary(vec2 p,bool fore){
  float x=p.x,z=p.y;
  if(!fore){
   float v=.982*(z-.504),u=(x+.311-.46*v*v-.07*v)/(1.025+.20*v);
   return length(vec2(u*(1.-.43*min(.25,v*v)),v))-.5;
  }
  float leading=x-(.188+.875*z-.284*z*z);
  float margin=z-(1.027+.75*x-.56*x*x);
  return wingRoundMax(wingRoundMax(leading,margin,.147),wingRoundMax(-.006-.062*z-x,-z,.08),.20);
 }
`;

// Distances and filter widths are in body lengths. Scales change the
// pigment and micro-normal locally, with no extra layers above the wing.
export const buckeyeWingGLSL=wingBoundaryGLSL+`
 float scaleCoverage(float distanceToEdge,float width,float pixel){
  float r=width+pixel*.67;
  return 1.-smoothstep(-r,r,distanceToEdge);
 }
 vec3 buckeyeSpot(vec3 base,vec2 p,vec2 center,float radius,float pixel,float scatter){
  vec2 v=(p-center)*vec2(1.02,.98);
  float r=length(v)+scatter;
  vec3 dark=vec3(.021,.012,.015),ochre=vec3(.58,.29,.068);
  vec3 col=mix(base,dark,scaleCoverage(r-radius,.014,pixel));
  col=mix(col,ochre,scaleCoverage(r-.88*radius,.009,pixel));
  col=mix(col,dark,scaleCoverage(r-.735*radius,.007,pixel));
  float crescent=length(v+vec2(.12,-.052)*radius)+scatter;
  col=mix(col,mix(vec3(.108,.066,.184),vec3(.187,.14,.30),smoothstep(-.4,.58,v.y/radius)),
   scaleCoverage(crescent-.5*radius,.014,pixel));
  float core=length(v-vec2(.082,-.036)*radius)+scatter;
  return mix(col,dark,scaleCoverage(core-.505*radius,.011,pixel));
 }
 // A fritillary's three pale forewing marks are enclosed in black.
 // The hindwing has elongated pale patches on its underside only.
 vec3 fritillaryScales(vec2 p,bool fore,bool underside,float hem,float fan,float vein,float pixel,float scatter,float seed){
  vec3 black=vec3(.013,.008,.006),ivory=vec3(.86,.782,.61);
  vec3 orange=mix(vec3(.76,.087,.008),vec3(.92,.203,.012),.28+seed*.46+.19*sin(6.*p.y));
  float x=p.x,z=p.y;
  vec3 c=underside?mix(vec3(.36,.192,.055),orange,fore?.66:.08):orange;
  float margin=fore?1.027+.75*x-.56*x*x-z:hem;
  float ribs=fan*(fore?49.:39.)+.3*sin(z*8.);
  float band=margin-.113-.031*sin(ribs)+scatter;
  float distal=fore?1.:smoothstep(.25,.57,z-.39*x);
  float border=scaleCoverage(band,.011,pixel)*distal;
  c=mix(c,black,border);
  float bays=length(vec2((margin-.061)*1.22,.077*sin(.5*ribs+.86)))+scatter;
  c=mix(c,underside?ivory:orange,scaleCoverage(bays-.032,.007,pixel)*border);
  float spots=length(vec2(.076*cos(.5*ribs+.32),margin-.196))+.015*sin(3.*ribs)+scatter;
  float rim=scaleCoverage(spots-.036,.012,pixel)*distal;
  c=mix(c,black,rim);
  if(fore){
   float cell=min(length((p-vec2(.343,.37))*vec2(.73,1.)),
              min(length(p-vec2(.453,.531)),length((p-vec2(.393,.656))*vec2(.72,1.))))+scatter;
   c=mix(c,black,scaleCoverage(cell-.077,.013,pixel));
   c=mix(c,ivory,scaleCoverage(cell-.037,.01,pixel));
   float islands=min(min(length((p-vec2(.619,.81))*vec2(1.,.72)),length((p-vec2(.464,.87))*vec2(.76,1.))),
                    min(length(p-vec2(.282,.824)),length((p-vec2(.121,.598))*vec2(1.,.74))));
   c=mix(c,black,scaleCoverage(islands+scatter-.061,.011,pixel));
   if(underside)c=mix(c,ivory,scaleCoverage(islands+scatter-.041,.01,pixel));
  }else{
   float inner=length((p-vec2(-.32,.56))*vec2(.82,1.))+.006*sin(x*56.);
   inner=min(inner,.031+length((p-vec2(-.486,.32))*vec2(1.,.82)));
   c=mix(c,black,scaleCoverage(inner+scatter-.081,.011,pixel));
   if(underside){
    float bars=length(vec2(.102*sin(fan*13.),(hem-.278)*.55))+scatter+.18*(1.-distal);
    c=mix(c,black,scaleCoverage(bars-.071,.01,pixel));
    c=mix(c,ivory,scaleCoverage(bars-.054,.01,pixel));
   }
  }
  c=mix(c,black,.75*scaleCoverage(hem-.017,.009,pixel));
  return mix(c,black,.52*vein);
 }
 vec3 mothScales(vec2 p,bool fore,float edge,float vein,float pixel,float scatter,float seed){
  bool yellow=!fore&&seed>0.;
  vec3 wool=yellow?vec3(.91,.334,.013):vec3(.79,.744,.627);
  // Broken rows of spots vary with the individual and the wing cell.
  vec2 cells=vec2((p.x-.24*p.y)*5.2,p.y*4.75-.38*sin(8.*p.x));
  vec2 cell=floor(cells);
  float n=fract(sin(dot(cell,vec2(19.7,42.3))+abs(seed)*80.)*513.742);
  vec2 offset=.16*sin(vec2(33.,57.)*n);
  float d=length((fract(cells)-.5+offset)*vec2(.183,.224))+scatter;
  float size=(fore?.014:.021)+.023*fract(n*29.4);
  float marks=scaleCoverage(d-size,.008,pixel)*smoothstep(fore?.43:.73,fore?.47:.82,n);
  float spot=length(p-(fore?vec2(.265,.67):vec2(-.385,.616)))+scatter;
  marks=max(marks,scaleCoverage(spot-.043,.007,pixel));
  return mix(wool*(1.-.11*vein),vec3(.018,.012,.009),marks*smoothstep(.01,.071,edge));
 }
 void buckeyeWing(vec3 o,vec3 d,mat3 axes,vec3 panel,vec4 frame,float pixel,out float depth,inout vec3 color,out vec3 normal){
  if(abs(d.z)<1.e-5)discard;
  depth=-o.z/d.z;
  vec2 p=frame.xy+(o.xy+d.xy*depth)*frame.zw;
  bool fore=panel.x>.5;
  float edge=-wingBoundary(p,fore);
  if(edge<0.)discard;
  float resolved=1.-smoothstep(.003,.017,pixel);
  float powder=barbNoise(p*vec2(233.,146.))*resolved;
  float clouds=barbNoise(p*vec2(8.,12.))+.54*barbNoise(p*vec2(29.,41.));
  float scatter=.008*powder+.005*barbNoise(p*69.)*resolved;
  vec2 q=p+vec2(.007,-.016)*clouds;
  float x=q.x,z=q.y,outer=smoothstep(.18,.84,z+.29*abs(x));
  float fan=atan(x-(fore?.128:-.13),z+.067);
  float rays=fan*(fore?41.:32.)+.36*sin(19.*z+fan);
  float vein=outer*scaleCoverage(abs(sin(.5*rays))-.105,.14,pixel*14.)*(1.-smoothstep(.012,.042,pixel));
  float hem=edge+.006*cos(rays)+scatter;
  vec3 tawny=vec3(.423,.218,.098),umber=vec3(.051,.028,.023),cream=vec3(.768,.613,.384);
  vec3 base=fore?vec3(.166,.098,.06):vec3(.12,.066,.036);
  if(abs(panel.z)>.5){
   bool butterfly=abs(panel.z)<2.;
   vec3 pigment=butterfly?fritillaryScales(q,fore,d.z*panel.y>0.,hem,fan,vein,pixel,scatter,fract(panel.z)):
     mothScales(q,fore,edge,vein,pixel,scatter,panel.z);
   vec3 average=butterfly?vec3(.605,.116,.014):(!fore&&panel.z>0.?vec3(.78,.281,.032):vec3(.745,.694,.58));
   color*=mix(pigment,average,smoothstep(.047,.19,pixel))*(1.+.074*clouds+.16*powder)/base;
   normal=normalize(axes*vec3(.087*powder,.087*barbNoise(p*193.+.47)*resolved,1.))*sign(d.z);
   return;
  }
  vec3 c=mix(base,vec3(.285,.16,.087),.5*smoothstep(.14,.74,z)+.14*clouds);
  c=mix(c,umber,.52*outer*scaleCoverage(abs(hem-.098)-.063,.038,pixel));
  if(fore){
   float band=abs(z-.824-.337*x-.024*cos(10.*x))+scatter;
   float width=.113+.031*cos(7.*x)+.009*cos(rays);
   c=mix(c,cream,scaleCoverage(band-width,.029,pixel)*smoothstep(.01,.1,edge));
   for(int i=0;i<2;i++){
    float k=float(i);
    vec2 cell=q-vec2(.369+.008*k,.38+.145*k);
    cell.y-=.16*cell.x;
    float bar=length(cell*vec2(.426,1.))+scatter;
    c=mix(c,umber,scaleCoverage(bar-.064-.004*k,.016,pixel));
    c=mix(c,vec3(.56,.139,.044),scaleCoverage(bar-.039-.004*k,.012,pixel));
   }
   c=mix(c,tawny,.88*scaleCoverage(abs(hem-.084)-.023,.021,pixel)*smoothstep(.88,1.04,z));
   c=buckeyeSpot(c,q,vec2(.208,.893),.157,pixel,scatter);
   c=buckeyeSpot(c,q,vec2(.617,1.055),.085,pixel,scatter);
  }else{
   float arch=hem+.004*cos(2.*rays);
   float rust=scaleCoverage(abs(arch-.104)-.047,.019,pixel)*smoothstep(.12,.31,-x);
   c=mix(c,vec3(.56,.146,.038),rust);
   c=buckeyeSpot(c,q,vec2(-.348,.718),.184,pixel,scatter);
   c=buckeyeSpot(c,q,vec2(-.562,.393),.101,pixel,scatter);
  }
  // The narrow buff line follows the curved outer margin.
  c=mix(c,cream,.42*outer*scaleCoverage(abs(hem-.043)-.009,.014,pixel));
  c=mix(c,umber,.76*outer*scaleCoverage(hem-.026,.015,pixel));
  c=mix(c,tawny,.68*outer*scaleCoverage(edge-.012,.009,pixel));
  c=mix(c,umber,.33*vein);
  // The underside has a quieter pattern, especially on the hindwing.
  if(d.z*panel.y>0.)c=mix(vec3(.286,.176,.11),c,fore?.64:.22);
  color*=mix(c,base,smoothstep(.05,.22,pixel))*(1.+.16*clouds*(1.-smoothstep(.012,.063,pixel))+.22*powder)/base;
  vec2 relief=vec2(powder,barbNoise(p*vec2(184.,155.)+4.3)*resolved);
  normal=normalize(axes*vec3(.11*relief,1.))*sign(d.z);
 }
`;

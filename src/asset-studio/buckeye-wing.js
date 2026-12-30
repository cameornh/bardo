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
 void buckeyeWing(vec3 o,vec3 d,mat3 axes,vec2 panel,vec4 frame,float pixel,out float depth,inout vec3 color,out vec3 normal){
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

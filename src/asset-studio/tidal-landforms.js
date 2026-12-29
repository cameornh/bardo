// Geological initial conditions, metres. Each small tidal catchment drains
// down the same grade from the relict dune trough to the open bay. Coordinates
// are in the original survey frame, independent of the camera and prop tiles.
const {min,max,abs,sin,exp,floor}=Math;
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(x,y,w)=>x+w*(y-x);
const bell=x=>exp(-x*x);

export function drainageAxis(d){
 return 6.1*sin(d*.071)+2.8*sin(d*.143+.61);
}
// Geometry and flow share the same meander, fork, mouth and watershed.
function drainage(a,d,pitch){
 const valley=a-drainageAxis(d);
 const id=floor(valley/pitch);
 const reach=sin(2.37*id+.8);
 const x=valley-(id+.5)*pitch-6.4*sin(1.72*id+d*.081);
 const head=191+5*reach,feed=smooth(head,249,d);
 const split=(1-smooth(196,238,d))*(15+4*reach);
 const cove=smooth(227,273,d);
 const width=1.38+3.45*feed+(12+6*reach)*cove;
 const fade=1-smooth(.30,.44,abs(valley/pitch-id-.5));
 return {id,reach,x,head,feed,split,width,fade,cove};
}

// Flood enters the creeks towards smaller d, opposite the main Gulf inlet.
// Blend the two local tangents where the tributaries converge.
export function creekCurrent(a,d,spacing,rate){
 if(d<=185||d>=302)return null;
 const {id,x,split,head,width,fade,reach}=drainage(a,d,spacing/3.2);
 const east=bell((x-split)/width),west=bell((x+split)/width);
 const taper=smooth(head+6,227,d)*(1-smooth(259,302,d))*fade;
 const speed=-min(.38,max(-.38,rate*2.6))*taper*max(east,west);
 if(abs(speed)<.0001)return null;
 const u=min(1,max(0,(d-196)/42));
 const ds=-(15+4*reach)*6*u*(1-u)/42;
 const bend=6.1*.071*Math.cos(d*.071)+2.8*.143*Math.cos(d*.143+.61)
  +6.4*.081*Math.cos(1.72*id+d*.081)+ds*(east-west)/(east+west);
 const cross=speed/Math.hypot(1,bend);
 return {cross,along:cross*bend};
}

export function tidalPlatform(h,a,d,spacing){
 if(d<=116||d>=319)return h;
 const pitch=spacing/3.2;
 const {reach,x,head,feed,split,width,fade,cove}=drainage(a,d,pitch);
 // A fresh or brackish low between older ridges. Its closed end and the
 // head of the active creek are separated by a dry saddle.
 if(d<185){
  const pond=bell((x+8*reach)/(.235*pitch))*bell((d-151-6*reach-3.4*sin(.115*x))/11)*fade;
  const slack=smooth(.085,.78,pond)*smooth(-.45,.52,reach);
  return mix(h,min(h,.26-1.16*pond),slack);
 }
 // A scalloped marsh front with a gradual change to exposed mudflat.
 // High spots persist as hammocks. Retain depressions in older lagoons.
 const edge=243+10*sin(a*.042)+7*sin(a*.087+1.4);
 const cross=d-edge;
 const platform=smooth(186,226,d)*(1-smooth(28,56,cross));
 const relief=.085*sin(.21*a+.18*d)+.044*sin(.62*a-.31*d);
 const grade=.035-.0074*cross+relief+.095*(h-.85);
 const settled=mix(h,min(h,grade),platform);
 const flat=mix(settled,max(settled,grade),.86*platform*smooth(-1.29,-.25,h));
 // A widening tidal prism feeds the incised trunk. The branches merge
 // before the mouth opens into a cove. Pinching width at the head leaves
 // a divide between adjoining catchments.
 const branch=abs(abs(x)-split);
 const channel=bell(branch/width);
 const apron=bell(branch/(width*1.8));
 const bed=-.028-.69*feed-.44*cove-.06*sin(a*.21);
 const cut=mix(flat,min(flat,bed),(.77*channel+.23*apron)*smooth(head,head+16,d)*(1-smooth(279,319,d)));
 return mix(flat,cut,fade);
}

// Same profile in the terrain, burial, shadow and climate passes.
export const tidalPlatformGLSL=/* glsl */`
 float tidalPlatform(float h,float a,float d,float spacing){
  if(d<=116. || d>=319.)return h;
  float pitch=spacing/3.2;
  float valley=a-(6.1*sin(d*.071)+2.8*sin(d*.143+.61));
  float id=floor(valley/pitch);
  float x=valley-(id+.5)*pitch-6.4*sin(1.72*id+d*.081);
  float fade=1.-smoothstep(.30,.44,abs(valley/pitch-id-.5));
  float reach=sin(2.37*id+.8);
  if(d<185.){
   float pond=coastBell((x+8.*reach)/(.235*pitch))*coastBell((d-151.-6.*reach-3.4*sin(.115*x))/11.)*fade;
   float slack=smoothstep(.085,.78,pond)*smoothstep(-.45,.52,reach);
   return mix(h,min(h,.26-1.16*pond),slack);
  }
  float edge=243.+10.*sin(a*.042)+7.*sin(a*.087+1.4);
  float span=d-edge;
  float platform=smoothstep(186.,226.,d)*(1.-smoothstep(28.,56.,span));
  float relief=.085*sin(.21*a+.18*d)+.044*sin(.62*a-.31*d);
  float grade=.035-.0074*span+relief+.095*(h-.85);
  float settled=mix(h,min(h,grade),platform);
  float shelf=mix(settled,max(settled,grade),.86*platform*smoothstep(-1.29,-.25,h));
  float head=191.+5.*reach,feed=smoothstep(head,249.,d);
  float fork=1.-smoothstep(196.,238.,d);
  float split=fork*(15.+4.*reach);
  float branch=abs(abs(x)-split);
  float cove=smoothstep(227.,273.,d);
  float width=1.38+3.45*feed+(12.+6.*reach)*cove;
  float channel=coastBell(branch/width),apron=coastBell(branch/(width*1.8));
  float bed=-.028-.69*feed-.44*cove-.06*sin(a*.21);
  float cut=mix(shelf,min(shelf,bed),(.77*channel+.23*apron)*smoothstep(head,head+16.,d)*(1.-smoothstep(279.,319.,d)));
  return mix(shelf,cut,fade);
 }`;

// Cross-section shared with the cores and local pressure solver. Drain
// from the centre of the loose bed through a short transition layer.
export const looseDepth=f=>(f.fill??0)+(f.sheet+f.shoal)*(1-f.cut);
export const flowPath=depth=>.09+.52*depth;

// Relative potential for a survey without a contact load.
export function seepPotential(e,facies,externalHead){
 const bed=e.elevation;
 const loose=looseDepth(facies);
 const head=e.waterTable-max(externalHead,bed);
 if(head<=0||loose<=0)return 0;
 const gradient=head/flowPath(loose);
 return smooth(.02,.16,loose)*smooth(.05,.85,gradient)
  *(1-smooth(.08,.32,e.slope))*(1-smooth(.15,.7,facies.cut))
  *(1-smooth(.08,.38,externalHead-bed));
}

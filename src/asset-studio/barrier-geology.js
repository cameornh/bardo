import {tidalPlatform,tidalPlatformGLSL} from './tidal-landforms.js';

// Idealized Gulf barrier cross-sections. Alongshore and shore-normal coordinates
// and elevations are metres. High water records include storm wave runup.
const clamp = x => Math.max(0,Math.min(1,x));
const smooth = (a,b,x) => {const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const bell = x => Math.exp(-x*x);
export const initialRunup = 1.65;

export function stormRecord(previous, water, waveRunup) {
 if(!previous)return previous;
 // Share the tide model’s surge, setup and wave runup.
 const crest=water+waveRunup;
 return Math.max(previous,Math.min(4,Math.floor(crest*10)/10));
}

export function inletOffset(d){return 9*Math.sin(d/56)+4*Math.sin(d/29+.6);}
export function barrierCell(along,spacing){
 const period=spacing*2.7, index=Math.floor(along/period);
 return {period, inlet:(index+.47+.10*Math.sin(index*1.39))*period,
  fan:(index+.18+.045*Math.sin(index*2.33))*period, sill:1.18+.38*Math.sin(index*1.71)};
}
export function inletStrength(along,d,spacing){
 if(d<=-94 || d>=323)return 0;
 const {inlet}=barrierCell(along,spacing);
 const width=9+11*Math.max(1-smooth(-15,55,d),smooth(195,268,d));
 const offset=Math.abs(along-inlet-inletOffset(d));
 return (1-smooth(.48,1.72,offset/width))*smooth(-94,-40,d)*(1-smooth(277,323,d));
}
export function barrierFacies(along,d,extra,spacing,runup,cell=barrierCell(along,spacing)){
 const {inlet,fan,sill}=cell;
 if(d<=-94 || d>=323 || (Math.abs(along-inlet)>116 && Math.abs(along-fan)>122))return {cut:0,shoal:0,throat:0,sheet:0};
 const mouth=Math.max(1-smooth(-15,55,d),smooth(195,268,d));
 const offset=Math.abs(along-inlet-inletOffset(d)),width=9+11*mouth;
 const cut=(1-smooth(.48,1.72,offset/width))*smooth(-94,-40,d)*(1-smooth(277,323,d));
 // The two jets expand beyond the throat. Slower margins accumulate
 // sand on curved ebb and flood lobes either side of the scoured axis.
 const lateral=along-inlet-inletOffset(d);
 const rim=bell((offset-width*1.64)/(width*.97));
 const ebb=bell((d+47-.013*lateral*lateral-.27*lateral)/15);
 const flood=bell((d-277+.012*lateral*lateral-.18*lateral)/19);
 const shoal=rim*(1.14*ebb+.79*flood)*smooth(-94,-72,d)*(1-smooth(291,323,d))*(1-smooth(86,116,offset));
 const reach=clamp((runup-sill)/1.9), length=40+64*reach;
 const u=(d-(32+extra))/length;
 const axis=along-fan-5*u;
 const throat=reach*bell((d-32-extra)/14)*bell(axis/8);
 const sheet=u>0&&u<1?reach*1.28*smooth(0,.18,u)*(1-smooth(.48,1,u))*bell(axis/(6+23*u)):0;
 return {cut,shoal,throat,sheet};
}
export function barrierHeight(h,along,d,extra,spacing,runup){
 if(!runup || d<=-94 || d>=323)return h;
 h=tidalPlatform(h,along,d,spacing);
 const cell=barrierCell(along,spacing),{fan,inlet,sill}=cell;
 if(Math.abs(along-inlet)>116 && Math.abs(along-fan)>122)return h;
 const f=barrierFacies(along,d,extra,spacing,runup,cell);
 // The runup threshold is also the physical saddle elevation. Preserve a
 // connected low path through the ridge before a new storm spreads its fan.
 const saddle=bell((along-fan)/11)*smooth(-3,10,d)*(1-smooth(50+extra,70+extra,d));
 const bed=h-Math.max(0,h-sill)*saddle;
 const surface=bed+f.shoal+f.sheet-Math.max(0,bed-.64)*Math.min(1,f.throat*2);
 return surface+(Math.min(surface,-1.75-.35*Math.cos(d/57))-surface)*f.cut;
}
export function sedimentCore(along,d,sheet,cut,shoal=0){
 const layers=[];
 const delta=shoal*(1-cut);
 if(delta>.012)layers.push({name:'Tidal delta sand',thickness:delta});
 if(sheet>.012)layers.push({name:'Overwash sand',thickness:sheet});
 if(cut>.6)layers.push({name:'Channel shell lag',thickness:.13+.06*Math.cos(along/19)});
 const marsh=smooth(75,232,d);
 layers.push({name:'Barrier sand',thickness:.30+2.5*(1-marsh)+.18*(1+Math.sin(along/47))});
 if(marsh>.12)layers.push({name:'Buried marsh peat',thickness:.12+.53*marsh});
 layers.push({name:'Lagoon mud',thickness:.78+.47*marsh},{name:'Older coastal sand',thickness:Infinity});
 return layers;
}

export const barrierGLSL=`
 uniform float barrierRunup;
 ${tidalPlatformGLSL}
 // A small hardware sine error multiplied by the inlet period can
 // displace a steep bank by millimetres. Fold into [-pi/2,pi/2] before
 // evaluating the sine series for kilometre-scale offsets.
 float surveySin(float angle){
  float x=angle-6.28318530718*round(angle*.159154943092);
  x=clamp(x,-3.14159265359-x,3.14159265359-x);
  float q=x*x;
  return x*(1.+q*(-.166666666667+q*(.008333333333+q*(-.0001984126984+q*(.00000275573192-q*.0000000250521084)))));
 }
 vec2 surveyCenters(float i,float period){
  return (i+vec2(.47,.18)+vec2(.10,.045)*vec2(surveySin(i*1.39),surveySin(i*2.33)))*period;
 }
 vec4 barrierFacies(float a,float d,float extra){
  float period=2.7*coastProfile.w,i=floor(a/period);
  vec2 centers=surveyCenters(i,period);
  float inlet=centers.x,fan=centers.y;
  if(d<=-94. || d>=323. || (abs(a-inlet)>116. && abs(a-fan)>122.))return vec4(0.);
  float mouth=max(1.-smoothstep(-15.,55.,d),smoothstep(195.,268.,d));
  float w=9.+11.*mouth,off=abs(a-inlet-9.*sin(d/56.)-4.*sin(d/29.+.6));
  float cut=(1.-smoothstep(.48,1.72,off/w))*smoothstep(-94.,-40.,d)*(1.-smoothstep(277.,323.,d));
  float lateral=a-inlet-9.*sin(d/56.)-4.*sin(d/29.+.6);
  float rim=coastBell((off-w*1.64)/(w*.97));
  float ebb=coastBell((d+47.-.013*lateral*lateral-.27*lateral)/15.);
  float flood=coastBell((d-277.+.012*lateral*lateral-.18*lateral)/19.);
  float shoal=rim*(1.14*ebb+.79*flood)*smoothstep(-94.,-72.,d)*(1.-smoothstep(291.,323.,d))*(1.-smoothstep(86.,116.,off));
  float reach=clamp((barrierRunup-1.18-.38*sin(i*1.71))/1.9,0.,1.);
  float u=(d-32.-extra)/(40.+64.*reach),axis=a-fan-5.*u;
  float throat=reach*coastBell((d-32.-extra)/14.)*coastBell(axis/8.);
  float sheet=u>0.&&u<1.?reach*1.28*smoothstep(0.,.18,u)*(1.-smoothstep(.48,1.,u))*coastBell(axis/(6.+23.*u)):0.;
  return vec4(cut,shoal,throat,sheet);
 }
 float barrierHeight(float h,float a,float d,float extra){
  if(barrierRunup<=0.||d<=-94.||d>=323.)return h;
  h=tidalPlatform(h,a,d,coastProfile.w);
  float period=2.7*coastProfile.w,i=floor(a/period);
  vec2 centers=surveyCenters(i,period);
  if(abs(a-centers.x)>116. && abs(a-centers.y)>122.)return h;
  vec4 f=barrierFacies(a,d,extra);
  float fan=centers.y,sill=1.18+.38*sin(i*1.71);
  float saddle=coastBell((a-fan)/11.)*smoothstep(-3.,10.,d)*(1.-smoothstep(50.+extra,70.+extra,d));
  float bed=h-max(0.,h-sill)*saddle;
  float surface=bed+f.y+f.w-max(0.,bed-.64)*min(1.,f.z*2.);
  return mix(surface,min(surface,-1.75-.35*cos(d/57.)),f.x);
 }`;

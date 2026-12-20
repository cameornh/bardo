import {ThermalSightlines, thermalPathGLSL, warmAir, liveMirageGain} from '../thermal-sightlines.js';
import {AIR_CAPACITY} from './material-air.js';

// The coastal weather reservoir is spatially broad. Resolve the warm layer
// touching sunlit dry dunes, cooler marine air, and heat in active material cells.
export function duneAirWarming(dry,layer,sun){return 8*sun*dry*layer;}
export function hotAirFraction(celsius){
 const t=Math.max(0,Math.min(1,(celsius-30)/12));
 return t*t*(3-2*t);
}
// Relative strength of the index gradient. Uniform warmth does not bend rays.
export const thermalContrast=(anomaly,skin,wind)=>Math.min(4,Math.abs(anomaly+skin/(1+.16*wind))/12);
export class CoastalHeat{
 constructor(trackHot=false,gradient=false){
  this.gradient=gradient;
  this.paths=new ThermalSightlines(trackHot);
  this.heights=new Float32Array(4096);this.xs=new Float64Array(4096);this.zs=new Float64Array(4096);
 }
 bedNode(x,z){
  const i=(Math.imul(x,73856093)^Math.imul(z,19349663))&4095;
  if(this.xs[i]!==x||this.zs[i]!==z){
   this.heights[i]=this.land.height(x*8,z*8);this.xs[i]=x;this.zs[i]=z;
  }
  return this.heights[i];
 }
 bed(x,z){
  const u=x/8,v=z/8,i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
  const a=this.bedNode(i,j),b=this.bedNode(i+1,j),c=this.bedNode(i,j+1),d=this.bedNode(i+1,j+1);
  return (a+(b-a)*fx)*(1-fz)+(c+(d-c)*fx)*fz;
 }
 update(view,now){
  const garden=view.garden,land=garden.land,air=view.activePhysics?.materialWorld?.air;
  if(this.land!==land){this.land=land;this.xs.fill(NaN);this.paths.state=null;}
  const weather=this.paths.hotTexture&&garden.weather?.mode!=='steady'?garden.weather:null;
  const temperature=weather?.targetAirTemp??land.climate.airTemperature;
  const sea=view.sea?.seaLevel??land.climate.seaLevelOffset;
  const sun=Math.max(0,garden.heatSunlight),eye=view.camera.position;
  const cells=air?.cells.size?air.cells:null;
  const wind=this.gradient?weather?.windSpeed??land.climate.prevailingWindSpeed??0:0;
  const wet=this.gradient?garden.weather?.surfaceWetness??0:0;
  // Static views reuse the path integral. A disappearing local heat source
  // changes the state key too, so its last hot frame cannot get stuck.
  this.paths.update(eye.x,eye.y,eye.z,now,[temperature,sea,sun,!!cells,wind,wet,land.barrierRevision].join('/'),(x,y,z,probe)=>{
   if(y<sea-.1)return 0;
   const cell=cells&&cells.get(Math.floor(x)+','+Math.floor(y)+','+Math.floor(z));
   const anomaly=(cell?.heat??0)/AIR_CAPACITY;
   if(y>sea+28){
    if(probe)probe.hot=.025*hotAirFraction(temperature+anomaly);
    return .025*(this.gradient?thermalContrast(anomaly,0,wind):warmAir(temperature+anomaly));
   }
   const bed=this.bed(x,z),height=y-Math.max(bed,sea);
   if(height<-.25)return 0;
   const dry=Math.min(1,Math.max(0,(bed-sea)*1.6));
   const layer=Math.exp(-Math.max(0,height)/3.8);
   const skin=duneAirWarming(dry*(1-wet),layer,sun);
   const celsius=temperature+anomaly+skin;
   const mixing=.025+layer*(.12+.85*dry)*(.18+.82*sun);
   if(probe)probe.hot=hotAirFraction(celsius)*mixing;
   return (this.gradient?thermalContrast(anomaly,skin,wind):warmAir(celsius))*mixing;
  },!!cells);
 }
 dispose(){this.paths.dispose();}
}

export const coastalRefractionGLSL=thermalPathGLSL+`
 uniform float uHeatTime;
 #ifdef ISLAND_REFRACTION
 uniform float seaMirage;
 uniform vec3 mirageShore; // local inland gradient and signed shore distance
 #endif
 vec2 coastalHeatUv(vec2 uv){
  float d=min(texture2D(sceneDepth,uv).r,texture2D(bulkDepth,uv).r);
  vec3 at=viewPoint(uv,d);float metres=length(at);
  if(metres<=10.)return uv;
  vec3 ray=normalize(at*mat3(viewMatrix));
  float heat=pathWarmth(pathColumns(ray),metres)*smoothstep(10.,30.,metres);
  #ifdef ISLAND_REFRACTION
   // Two-image approximation of a turning ray over a warm surface.
   // Below the fold, progressively lower rays sample a higher source.
   // A distant dune can have an almost entirely marine foreground even
   // when the ray ends on land. Integrate the near-water part of the path.
   float crossShore=dot(mirageShore.xy,ray.xz)*min(metres,550.);
   vec4 shore=mirageShore.z+crossShore*vec4(.125,.375,.625,.875);
   float waterFraction=1.-dot(smoothstep(vec4(-18.),vec4(8.),shore),vec4(.25));
   float thermal=max(seaMirage*waterFraction,heat);
   float band=.0045*thermal;
   float elevation=ray.y;
   float inverseBranch=2.*max(0.,band-elevation)
     *smoothstep(-.012,-.002,elevation)*(1.-smoothstep(0.,.004,elevation-band))
     *smoothstep(50.,220.,metres)*smoothstep(.04,.35,thermal);
  #else
   float inverseBranch=0.;
  #endif
  if(heat<.003&&inverseBranch<.00001)return uv;
  vec2 warp=thermalEddies(cameraPosition,ray,metres,uHeatTime)*heat*.0027;
  #if defined(ISLAND_REFRACTION) && !defined(COMPOSITE_HEAT)
   warp*=${liveMirageGain.toFixed(1)};
  #endif
  warp+=(mat3(viewMatrix)*vec3(0.,inverseBranch,0.)).xy;
  // Convert angular deflection to UV with the actual field of view.
  vec2 offset=.5*warp/vec2(inverseProjection[0][0],inverseProjection[1][1]);
  vec2 halfPixel=.5/viewport;
  vec2 tap=clamp(uv+offset,halfPixel,1.-halfPixel);
  float other=min(texture2D(sceneDepth,tap).r,texture2D(bulkDepth,tap).r);
  // A distant sample cannot pull a nearby tool, animal or rock across its edge.
  return mix(uv,tap,smoothstep(10.,30.,length(viewPoint(tap,other))));
 }`;

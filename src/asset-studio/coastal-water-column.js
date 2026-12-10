// A local survey of the actual edited bed. A fixed lattice lets adjacent
// camera positions interpolate the same samples. Distances are in metres.
export const BED_SPACING=6, BED_SIDE=7;
export function updateWaterColumn(u,terrain,eye){
 const half=(BED_SIDE-1)/2, x=(Math.floor(eye.x/BED_SPACING)-half)*BED_SPACING;
 const z=(Math.floor(eye.z/BED_SPACING)-half)*BED_SPACING;
 const bed=u.columnBed,origin=u.columnOrigin.value;
 const driftRevision=terrain.base?.version;
 if(bed.terrain!==terrain||bed.revision!==terrain.version||bed.driftRevision!==driftRevision||origin.x!==x||origin.y!==z){
  for(let j=0;j<BED_SIDE;j++)for(let i=0;i<BED_SIDE;i++)
   bed.value[j*BED_SIDE+i]=terrain.height(x+i*BED_SPACING,z+j*BED_SPACING);
  bed.terrain=terrain;bed.revision=terrain.version;bed.driftRevision=driftRevision;origin.set(x,z);
 }
}

export const bedGLSL=/* glsl */`
 uniform vec4 columnState; // sea level, organics, suspended-bed mixing height, active
 uniform vec2 columnOrigin;
 uniform float columnBed[${BED_SIDE**2}];
 float surveyWeight(vec2 p){
  vec2 uv=(p-columnOrigin)/${(BED_SPACING*(BED_SIDE-1)).toFixed(1)}-.5;
  return 1.-smoothstep(.40,.50,max(abs(uv.x),abs(uv.y)));
 }
 float sampledBed(vec2 p){
  vec2 q=clamp((p-columnOrigin)/${BED_SPACING}.0,0.,${BED_SIDE-1}.0);
  ivec2 cell=min(ivec2(q),ivec2(${BED_SIDE-2}));vec2 f=q-vec2(cell);
  int k=cell.x+${BED_SIDE}*cell.y;
  return mix(mix(columnBed[k],columnBed[k+1],f.x),mix(columnBed[k+${BED_SIDE}],columnBed[k+${BED_SIDE+1}],f.x),f.y);
 }
`;
// Ecology reports relative biomass, with one representing the reference stock.
// This is an optical response curve, not a conversion to chlorophyll units.
export function planktonPigment(stock=1){
 const t=Math.min(1,Math.max(0,(stock-1)/1.25));
 return t*t*(3-2*t);
}

export const waterCoefficientsGLSL=/* glsl */`
 uniform float columnPigment;
 vec3 coastalAbsorption(){
  vec3 filterColor=color/max(.001,max(color.r,max(color.g,color.b)));
  vec3 dissolved=columnState.y*vec3(.010,.025,.10);
  return (vec3(.175,.039,.026)+absorption*(1.-.89*sqrt(filterColor))*.47+dissolved+columnPigment*vec3(.42,.045,.44))*(.48+.72*opacity);
 }
 vec3 coastalScattering(float silt,float organics){
  vec3 filterColor=color/max(.001,max(color.r,max(color.g,color.b)));
  vec3 tint=mix(vec3(.53,1.,.98),sqrt(filterColor),.34);
  return scattering*(columnPigment*vec3(.33,1.28,.83)+tint*(.19+.94*organics)+vec3(1.,.93,.78)*1.25*silt);
 }`;
// Keep the cloud-shadow midpoint within the bed survey even at the
// edge of a camera cell. Retain scattered light as contrast fades.
export const WATER_REACH=2*BED_SPACING*((BED_SIDE-1)/2-1);
export function submergedEye(view,eye){
 const sea=view.sea;
 return !!sea&&eye.y<sea.height(eye.x,eye.z)&&
  (!view.garden||eye.y>(view.activePhysics?.sandTerrain??view.sand).height(eye.x,eye.z));
}

// Keep the budget proportional to remaining contrast. From above, only
// the refracted part of a sight line crosses water, never the whole ray.
export function waterDetail(view,eye){
 if(!view.beachDetail||!view.garden||!view.sea)return null;
 return {under:submergedEye(view,eye),level:view.sea.seaLevel};
}
export function waterScale(water,nearest,top){
 if(!water||top>=water.level)return 1;
 const depth=water.level-top;
 const distance=water.under?nearest:Math.min(nearest,depth*1.5);
 const t=Math.min(1,Math.max(0,(distance/WATER_REACH-.25)/.75));
 // Ease back to the ordinary budget as a swimmer breaks the surface.
 const f=Math.min(1,depth/.25);
 return 1-t*t*(3-2*t)*f*f*(3-2*f);
}

export const waterFadeGLSL=`
 const float waterReach=${WATER_REACH.toFixed(1)};
 float waterFade(float metres){return smoothstep(.25*waterReach,waterReach,metres);}
`;
export const columnGLSL=waterFadeGLSL+bedGLSL+waterCoefficientsGLSL+/* glsl */`
 uniform sampler2D columnFlux;
 uniform vec2 columnFluxOrigin;
 uniform float columnFocus;
 vec3 coastalSightPath(vec3 background,vec3 start,vec3 ray,float travel,vec3 ambient,vec3 key,vec3 toLight,float cover){
  float fade=waterFade(travel);
  float distanceM=mix(min(travel,waterReach),waterReach,fade);
  vec3 trans=vec3(1.),sum=vec3(0.);
  vec3 upRay=-refract(-toLight,vec3(0,1,0),1./max(1.001,ior));
  float forward=clamp(dot(ray,upRay),0.,1.);
  // Forward scatter around the refracted beam. The long sight lines
  // outside the window lose contrast as suspended biomass increases.
  float phase=mix(.32,.085,columnPigment)+1.75*pow(forward,6.)
              +(1.3+5.5*columnPigment)*pow(forward,40.)
              +(2.+12.*columnPigment)*pow(forward,105.);
  vec3 absorb=coastalAbsorption();
  float last=0.;
  for(int i=1;i<=4;i++){
   float f=float(i)*.25,end=distanceM*f*f,ds=end-last;
   vec3 p=start+ray*((end+last)*.5);last=end;
   float bed=sampledBed(p.xz),silt=exp(-max(0.,p.y-bed)/columnState.z);
   float depth=max(0.,columnState.x-p.y);
   vec3 scatter=coastalScattering(silt,columnState.y);
   vec3 extinction=absorb+scatter,stepT=exp(-extinction*ds);
   float focus=1.;
   if(columnFocus>.001){
    float focusDepth=clamp(columnState.x-bed,.1,4.);
    vec2 landing=p.xz-upRay.xz*((focusDepth-depth)/max(.25,upRay.y));
    vec2 uv=(landing-columnFluxOrigin)/36.;
    float edge=1.-smoothstep(.32,.48,max(abs(uv.x),abs(uv.y)));
    float gain=textureLod(columnFlux,uv+.5,1.+.15*ds).r*5.;
    focus+=edge*columnFocus*clamp(depth/focusDepth,0.,1.)*(gain-1.);
   }
   vec3 downT=exp(-extinction*depth/max(.25,upRay.y));
   vec3 source=ambient*(1.-.62*columnPigment)*vec3(.56,1.,.78)*exp(-vec3(.16,.074,.06)*depth)+key*(max(0.,toLight.y)*phase*focus*cover)*downT;
   #ifdef STUDIO_RETRO
   // Backscatter is strongest in the near field. Integrate the softened
   // inverse square law over the interval so long rays retain that light.
   if(studioHeadlamp.w>0.){
    float gain=(atan(end)-atan(end-ds))/ds;
    source+=.22*cameraCone(dot(ray,studioHeadlamp.xyz))*gain*trans*sqrt(stepT);
   }
   #endif
   sum+=trans*(1.-stepT)*(scatter/extinction)*source;
   trans*=stepT;
  }
  return background*trans*(1.-fade)+sum;
 }`;

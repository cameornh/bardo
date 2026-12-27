// Render at the actual water intersection. The optical skin uses metres in the
// survey and stays attached to the same clock and fields as the moving surface.
import {SURF_COLUMNS,SURF_STEP} from './shore-break.js';

import {PROFILE_SEGMENTS,PROFILE_GAIN_STEPS,PROFILE_MAX_GAIN} from './shore-profile.js';

export const shoreRollerGLSL=/* glsl */`
 uniform sampler2D surfSections;uniform vec2 surfWindow;
 uniform sampler2D surfProfile;
 vec2 projectedRoller(vec2 p,float footprint){
  if(surfWindow.y==0.)return vec2(0.);
  float col=dot(p,vec2(.906308,-.422618))/${SURF_STEP}.-surfWindow.x;
  if(col<0.||col>=${SURF_COLUMNS-1}.)return vec2(0.);
  float dist=length(cameraPosition.xz-p);
  float visible=(1.-smoothstep(105.,150.,dist))*smoothstep(0.,4.,min(col,${SURF_COLUMNS-1}.-col));
  if(visible<=0.)return vec2(0.);
  int i=int(col);float across=dot(p,vec2(.422618,.906308));vec2 roller=vec2(0.);
  for(int k=0;k<2;k++){
   vec4 l=texelFetch(surfSections,ivec2(i,k),0),r=texelFetch(surfSections,ivec2(i+1,k),0);
   if(max(l.z,r.z)<=0.)continue;
   if(l.y==0.)l.xy=r.xy;if(r.y==0.)r.xy=l.xy;
   vec4 s=mix(l,r,fract(col));
   float q=(across-s.x)/s.y;
   if(q<=-1.||q>=2.)continue;
   vec2 tap=vec2((q+1.)*${PROFILE_SEGMENTS/3}.,1.+clamp(s.z/${PROFILE_MAX_GAIN},0.,1.)*${PROFILE_GAIN_STEPS}.);
   ivec2 ij=min(ivec2(tap),ivec2(${PROFILE_SEGMENTS-1},${PROFILE_GAIN_STEPS}));vec2 t=tap-vec2(ij);
   vec2 curve=mix(mix(texelFetch(surfProfile,ij,0).xy,texelFetch(surfProfile,ij+ivec2(1,0),0).xy,t.x),
                  mix(texelFetch(surfProfile,ij+ivec2(0,1),0).xy,texelFetch(surfProfile,ij+ivec2(1,1),0).xy,t.x),t.y);
   float resolved=1./(1.+footprint*footprint/(s.y*s.y));
   roller+=visible*resolved*curve*vec2(s.w,smoothstep(.18,.93,s.z)*(.52+.48*max(0.,1.-s.w/max(.01,s.z))));
  }
  return roller;
 }
`;

export const coastalSeaCoverage = shoreRollerGLSL+/* glsl */`
 uniform bool regionalSurf;
 uniform vec4 seaLife; // bloom, organic load, plankton food, foam history interpolation
 uniform sampler2D foamHistory,breakingCoverage;
 uniform float windWhitecaps;
 uniform vec2 surfaceDrift;
 float seaNoise(vec2 p,float footprint){
  return mix(cwNoise(p),.5,smoothstep(.35,1.4,footprint));
 }
 vec2 foamGrains(vec2 uv,float footprint){
  float pixels=footprint*float(textureSize(foamHistory,0).x);
  return textureLod(foamHistory,uv,log2(max(1.,pixels))).ba;
 }
 // Approximate unresolved bubble density in a stretching sheet. A pair
 // of differently sized eddies bends the fine bubble walls. Integrate
 // over the pixel footprint as the gaps become too small to resolve.
 float foamDensity(vec2 uv,float span){
  float eddy=seaNoise(uv*vec2(2.5,4.1),span*4.1);
  float froth=seaNoise(uv*vec2(8.,13.)+eddy*3.,span*13.);
  vec2 walls=foamGrains(uv*vec2(2.1,3.6)+vec2(eddy,froth)*.32,span*3.6);
  float filling=smoothstep(.29,.71,.58*eddy+.42*froth);
  return .13+1.32*filling+.94*walls.x+.76*walls.y;
 }
 // Aerated rollers spread into bubble rafts. The wake is carried shoreward
 // from the continuous impact line and thins into holes and connecting films.
 float breakerWash(vec2 p,float organic,float span,float pocket,vec2 cells){
  if(surfWindow.y==0.)return 0.;
  float col=dot(p,vec2(.906308,-.422618))/${SURF_STEP}.-surfWindow.x;
  float vis=1.-smoothstep(95.,145.,length(p-cameraPosition.xz));
  if(col<0.||col>=${SURF_COLUMNS-1}.||vis==0.)return 0.;
  int i=int(floor(col));float c=dot(p,vec2(.422618,.906308)),foam=0.;
  for(int k=2;k<5;k++){
   vec4 l=texelFetch(surfSections,ivec2(i,k),0),r=texelFetch(surfSections,ivec2(i+1,k),0);
   vec4 s=mix(l,r,fract(col));
   // Across a cycle rollover, the oldest record is already fully drained.
   if(abs(l.y-r.y)>5.){
    // The expired event and the incoming event have different positions.
    // Extend the live event to the seam and taper its coverage to zero.
    float u=fract(col);
    if(l.y<r.y){s=l;s.w*=1.-u;}else{s=r;s.w*=u;}
   }
   float t=s.y,life=3.0+4.*organic;
   if(t<-.45||t>=life||s.w<.01)continue;
   float age=max(t,0.),run=sqrt(9.81*s.z)*.72;
   float front=s.x+run*age/(1.+.15*age);
   float broad=s.z*(.65+.93*age)+.14;
   if(abs(c-front)>3.6*broad)continue;
   vec2 material=vec2(dot(p,vec2(.906308,-.422618)),(c-front)/(1.+.34*age));
   float swirl=seaNoise(material*vec2(.29,.69)+vec2(.36*age,2.1),span*.69);
   float bubbles=cwNoise(material*vec2(1.36,1.87)+vec2(2.7,-1.4)*swirl);
   float ribbon=(c-front)/broad+(swirl-.5)*1.45+(pocket-.5)*.68;
   float veil=exp(-ribbon*ribbon*1.35)*smoothstep(-.45,.10,t)*(1.-smoothstep(.45,life,t));
   float films=1.-smoothstep(.045,.22,abs(bubbles-.48));
   films=mix(films,.48,smoothstep(.12,.63,span));
   float fresh=.77+.21*cells.x-.33*mix(smoothstep(.60,.82,bubbles),.22,smoothstep(.12,.63,span));
   float coverage=mix(fresh,.06+.86*films+.48*cells.x*smoothstep(.18,.60,swirl),smoothstep(.24,2.6,age));
   if(regionalSurf&&veil>.001)coverage*=foamDensity(material,span);
   foam=max(foam,s.w*veil*coverage);
  }
  return foam*vis;
 }
 vec2 surfCoverage(vec3 surface,vec2 slope,float shore,float span,out float churn){
  float gulf=1.-smoothstep(6.,22.,shore);
  float bay=smoothstep(240.,270.,shore);
  // Integrate the area that is breaking, rather than thresholding the height
  // of a coarse triangle or taking a time derivative of a packed height mip.
  vec4 samples=texture2D(breakingCoverage,uv1(surface.xz));
  vec2 activity=mix(samples.rg,samples.ba,seaLife.w);
  float shoal=gulf*smoothstep(-52.,-5.,shore);
  // The opaque depth belongs to the actual edited bed. Near breaking, the
  // crest-to-trough excursion approaches the available water depth.
  float depthSample=texelFetch(sceneDepth,ivec2(gl_FragCoord.xy),0).r;
  float depth=10.;
  if(submerged<.5&&depthSample<1.){
   vec3 bed=viewPoint(gl_FragCoord.xy/viewport,depthSample);
   depth=max(.04,surface.y-cameraPosition.y-dot(viewMatrix[1].xyz,bed));
  }
  float spilling=shoal*(1.-smoothstep(.18,1.7,depth));
  float front=mix(activity.x,activity.y,shoal);
  float windFace=-dot(slope,shoreRipple.xy);
  float windCrest=smoothstep(.26-windWhitecaps*.6,.72,windFace+.38*activity.x);
  float windBreak=sqrt(windWhitecaps)*windCrest;
  front=max(front,windBreak);
  // At arm's length the sheet resolves the individual rising face, including
  // local displacement. Hand it off before its camera-centred triangles grow.
  float resolved=(1.-smoothstep(14.,38.,length(surface.xz-cameraPosition.xz)))*(1.-smoothstep(.18,.80,span));
  if(resolved>0.){
   vec4 heights=textureLod(height1,uv1(surface.xz),0.);
   float rise=clamp(dot(heights.ba-heights.rg,unpack16)*144.,-3.,3.);
   float crest=surface.y-seaLevel,face=-dot(slope,vec2(.422618,.906308));
   float localSpill=shoal*smoothstep(.44,.91,2.*max(0.,crest)/depth);
   float local=smoothstep(.02,.32,crest)*smoothstep(.07-.09*localSpill,.49-.23*shoal,rise+1.7*face);
   local=max(local,localSpill*smoothstep(-.05,.13,face+.30*rise));
   local=max(local,sqrt(windWhitecaps)*smoothstep(.26-windWhitecaps*.6,.72,windFace+.35*rise+.16*crest));
   front=mix(front,local,resolved);
   spilling=mix(spilling,smoothstep(.10,.70,localSpill+.48*rise),resolved);
  }
  churn=front;
  vec2 history=texture2D(foamHistory,uv1(surface.xz)).rg;
  float trail=mix(history.r,history.g,seaLife.w)*seaLife.y;
  vec2 p=surface.xz-surfaceDrift;
  float pocket=seaNoise(p*.16+vec2(9.,17.),span*.16);
  float lace=cwNoise(p*1.72+vec2(2.8*pocket,-1.7*pocket));
  vec2 stretched=vec2(dot(p,vec2(.43,.90)),dot(p,vec2(.90,-.43)));
  vec2 cells=foamGrains(stretched*vec2(1.2,.64)+vec2(lace,pocket),span*1.2);
  float filament=1.-smoothstep(.024,.145,abs(lace-.49));
  filament=mix(filament,.24,smoothstep(.1,.65,span))*(.32+1.03*cells.x);
  float saltWater=max(gulf,.43*bay);
  float tips=front*smoothstep(.18,.62,pocket)*(.18+.49*filament+.58*cells.x);
  float aerated=front*shoal*(.20+.80*spilling)*(.5+.5*pocket);
  return saltWater*vec2(breakerWash(surface.xz,seaLife.y,span,pocket,cells)+aerated+tips*(.78+.22*shoal),trail*(.55+.57*shoal)*filament*(.35+.65*pocket));
 }`;

// Suspended spray and the foam it came from see the same sky and sun.
export const foamLightingGLSL=/* glsl */`
 vec3 foamIncident(vec3 p){
  vec3 up=vec3(0.,1.,0.);
  vec4 cloud=cloudSky(up);
  vec3 skyIrradiance=mix(env(up,1.),cloud.rgb+cloud.a*marineZenith,.38);
  return skyIrradiance+sunColor*max(0.,sunDirection.y)*cloudBeam(p);
 }
 vec3 foamLight(vec3 incident,float pigment){
  vec3 color=mix(vec3(.86,.94,.95),vec3(.92,.84,.63),pigment);
  return (.82*incident+.18*dot(incident,vec3(.213,.715,.072)))*color;
 }`;

export const coastalSeaOptics=coastalSeaCoverage+foamLightingGLSL+/* glsl */`
 // Trapped air rides the surface film. The same rafts catch light above
 // and below water, with a quieter reflection on the air side.
 vec3 surfaceCaps(vec3 light,vec3 p,float span,float churn,vec3 sky){
  if(span>.036)return light;
  vec2 film=p.xz-surfaceDrift;
  float raft=cwNoise(film*.56+coastalWater.zw*.09);
  float density=(.095+.28*seaLife.y+.38*churn)*smoothstep(.24,.66,raft);
  vec2 q=film*12.;ivec2 id=ivec2(floor(q));
  float seed=cwHash(id);
  float presence=smoothstep(seed,seed+.065,density);
  if(presence<=0.)return light;
  float phase=fract(shoreRipple.w*(.073+.066*seed)+cwHash(id+ivec2(61,29)));
  presence*=smoothstep(0.,.10,phase)*(1.-smoothstep(.86,1.,phase));
  vec2 centre=.365+.27*vec2(cwHash(id+ivec2(17,5)),cwHash(id-ivec2(29,41)));
  float radius=.075+.125*pow(cwHash(id+ivec2(3,37)),1.6);
  vec2 cap=(fract(q)-centre)/radius;
  float theta=6.283*fract(17.*seed)+.45*phase;
  vec2 axis=vec2(cos(theta),sin(theta));
  vec2 pair=vec2(dot(cap,axis),dot(cap,vec2(-axis.y,axis.x)));
  vec2 delta=cap;
  float scale=1.;
  if(pair.x>.98&&fract(131.*seed)>.31){delta=cap-1.43*axis;scale=.43;}
  else if(pair.y< -1.&&fract(73.*seed)>.63){delta=cap+1.28*vec2(-axis.y,axis.x);scale=.28;}
  float r=length(delta)/scale,aa=max(.075,12.*span/(radius*scale));
  float resolved=1.-smoothstep(.35,1.4,aa);
  float rim=(1.-smoothstep(.11,.11+aa,abs(r-.8)))*resolved;
  float glint=pow(clamp(.5+.5*dot(delta/scale,sunDirection.xz/max(.1,length(sunDirection.xz))),0.,1.),3.);
  return mix(light,light*.55+sky*(.16+1.23*glint),mix(.42,.83,submerged)*presence*rim);
 }
 vec3 seaRadiance(vec3 light,vec3 p,vec2 slope,float shore,float span,float air,vec3 normal){
  if(shore>=22.&&shore<=240.)return light;
  float churn;
  vec2 coverage=surfCoverage(p,slope,shore,span,churn);
  vec3 incident=foamIncident(p);
  vec3 waterTint=vec3(.030,.066,.040);
  float marine=max(1.-smoothstep(6.,22.,shore),smoothstep(240.,270.,shore));
  light=mix(light,light*vec3(.88,.95,.87)+incident*waterTint,.12*marine*clamp(seaLife.z,0.,2.));
  // The lower side of a hooked lip sees water across the hollow instead
  // of a full sky hemisphere. A thin sunlit edge still transmits blue-green.
  float hollow=air*(1.-smoothstep(-.72,.36,normal.y));
  light*=1.-.53*hollow;
  light+=incident*vec3(.012,.061,.052)*hollow*max(0.,-dot(normal,sunDirection));
  vec3 foam=foamLight(incident,seaLife.y*coverage.y);
  float distanceInWater=submerged>.5?length(cameraPosition-p):0.;
  light=surfaceCaps(light,p,span,churn,incident);
  float jet=0.;
  if(air>.001){
   vec2 film=p.xz+vec2(1.1,-.4)*p.y-surfaceDrift;
   float breakup=seaNoise(film*2.1+1.6*cwNoise(film*.51),span*2.1);
   float pores=foamGrains(film*vec2(.63,.84)+breakup,span*.84).x;
   // Aeration collects in twisting streaks across the overturning face.
   vec2 streak=vec2(dot(film,vec2(.906308,-.422618)),dot(film,vec2(.422618,.906308)));
   float filament=seaNoise(streak*vec2(.94,5.6)+2.6*breakup,span*5.6);
   jet=air*(.20+1.34*smoothstep(.24,.74,breakup)+.62*filament+.48*pores);
  }
  // Counting the same folded crest as both a spilling whitecap and
  // a jet clipped most of the face to solid white. Combine the stronger
  // local source with the advected raft as optical depths.
  float opacity=clamp(coverage.x+.78*coverage.y+jet,0.,.97);
  if(regionalSurf){
   if(air>.001){
    vec2 film=p.xz-surfaceDrift;
    vec2 uv=vec2(dot(film,vec2(.906308,-.422618)),dot(film,vec2(.422618,.906308))+.66*p.y);
    jet*=foamDensity(uv,span);
   }
   opacity=1.-exp(-max(coverage.x,jet)-.78*coverage.y);
   foam*=1.-.42*hollow;
  }
  light=mix(light,foam,opacity);
  if(seaLife.x<=0.||marine<=0.)return light;
  // Dense surface aggregations occupy irregular streaks. Only stressed cells
  // flash. A local tool or impact can excite an otherwise perfectly quiet pocket.
  vec2 q=p.xz-surfaceDrift;
  float pocket=seaNoise(q*vec2(.046,.068)+coastalWater.zw*.017,span*.068);
  float density=seaLife.x*marine*smoothstep(.23,.71,pocket);
  float dark=1.-smoothstep(-.14,-.012,coastalSolarY);
  light=mix(light,incident*vec3(.51,.23,.085),.075*density*density*(1.-dark));
  if(dark<=0.)return light;
  // Unresolved pixels still receive the area-weighted light of active crests.
  float stress=max(mix(smoothstep(.14,.78,churn),churn,smoothstep(.35,2.8,span)),air);
  for(int i=0;i<12;i++){
   if(i>=ringCount)break;
   vec4 r=rings[i];if(r.z<0.||r.z>2.)continue;
   float d=length(p.xz-r.xy),q=d-2.*r.z;
   stress=max(stress,min(1.,abs(r.w)*9.)*exp(-7.*q*q-1.9*r.z-d*ringAttenuation[i]));
  }
  float phase=cwNoise(q*1.9)*3.+shoreRipple.w*1.6;
  vec2 grains=foamGrains(q*mat2(3.7,2.1,-2.1,3.7)+vec2(pocket,0.),span*4.26);
  float pulse=mix(exp(-5.*fract(phase)),(1.-exp(-5.))/5.,smoothstep(.05,.48,span));
  float flashes=.10+.30*grains.x+3.8*grains.y*pulse;
  // Air haze is applied by the ocean compositor to reflected and emitted light alike.
  float contrast=exp(-.236*distanceInWater);
  return light+vec3(.012,.57,1.26)*(dark*density*stress*flashes*contrast);
 }`;

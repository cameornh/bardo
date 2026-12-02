// Render at the actual water intersection. The optical skin uses metres in the
// survey and stays attached to the same clock and fields as the moving surface.
export const coastalSeaOptics = /* glsl */`
 uniform vec4 seaLife; // bloom, organic load, plankton food, foam history interpolation
 uniform sampler2D foamHistory;
 uniform float windWhitecaps;
 uniform vec2 surfaceDrift;
 vec2 surfCoverage(vec3 surface,vec2 slope,float shore,float span,out float churn){
  float gulf=1.-smoothstep(6.,22.,shore);
  float bay=smoothstep(240.,270.,shore);
  vec4 band=texture2D(height1,uv1(surface.xz));
  float rise=clamp(dot(band.ba-band.rg,unpack16)*144.,-3.,3.);
  float face=-dot(slope,vec2(.422618,.906308));
  float crest=surface.y-seaLevel;
  float shoal=gulf*smoothstep(-52.,-5.,shore);
  // The opaque depth belongs to the actual edited bed. Near breaking, the
  // crest-to-trough excursion approaches the available water depth.
  float depthSample=texelFetch(sceneDepth,ivec2(gl_FragCoord.xy),0).r;
  float depth=10.;
  if(submerged<.5&&depthSample<1.){
   vec3 bed=viewPoint(gl_FragCoord.xy/viewport,depthSample);
   depth=max(.04,surface.y-cameraPosition.y-dot(viewMatrix[1].xyz,bed));
  }
  float spilling=shoal*smoothstep(.44,.91,2.*max(0.,crest)/depth);
  float front=smoothstep(.02,.32,crest)*smoothstep(.07-.09*spilling,.49-.23*shoal,rise+1.7*face);
  front=max(front,spilling*smoothstep(-.05,.13,face+.30*rise));
  float windFace=-dot(slope,shoreRipple.xy);
  float windCrest=smoothstep(.26-windWhitecaps*.6,.72,windFace+.35*rise+.16*crest);
  float windBreak=sqrt(windWhitecaps)*windCrest;
  front=max(front,windBreak);
  churn=front;
  vec2 history=texture2D(foamHistory,uv1(surface.xz)).rg;
  float trail=mix(history.r,history.g,seaLife.w)*seaLife.y;
  vec2 p=surface.xz-surfaceDrift;
  float pocket=cwNoise(p*.16+vec2(9.,17.));
  float lace=cwNoise(p*1.72+vec2(2.8*pocket,-1.7*pocket));
  vec2 stretched=vec2(dot(p,vec2(.43,.90)),dot(p,vec2(.90,-.43)));
  vec2 cells=texture2D(foamHistory,stretched*vec2(1.2,.64)+vec2(lace,pocket)).ba;
  float filament=1.-smoothstep(.024,.145,abs(lace-.49));
  filament=mix(filament,.24,smoothstep(.1,.65,span))*(.32+1.03*cells.x);
  float saltWater=max(gulf,.43*bay);
  float tips=front*smoothstep(.18,.62,pocket)*(.18+.49*filament+.58*cells.x);
  float aerated=front*shoal*smoothstep(.10,.70,spilling+.48*rise)*(.5+.5*pocket);
  return saltWater*vec2(aerated+tips*(.78+.22*shoal),trail*(.55+.57*shoal)*filament*(.35+.65*pocket));
 }
 vec3 seaRadiance(vec3 light,vec3 p,vec2 slope,float shore,float span,float air){
  if(shore>=22.&&shore<=240.)return light;
  float churn;
  vec2 coverage=surfCoverage(p,slope,shore,span,churn);
  vec3 incident=env(vec3(0.,1.,0.),1.)+.42*sunColor*max(0.,sunDirection.y)*cloudSun(p.xz*.001);
  vec3 foamColor=mix(vec3(.86,.94,.95),vec3(.92,.84,.63),seaLife.y*coverage.y);
  vec3 waterTint=vec3(.030,.066,.040);
  float marine=max(1.-smoothstep(6.,22.,shore),smoothstep(240.,270.,shore));
  light=mix(light,light*vec3(.88,.95,.87)+incident*waterTint,.12*marine*clamp(seaLife.z,0.,2.));
  vec3 foam=incident*foamColor;
  float distanceInWater=submerged>.5?length(cameraPosition-p):0.;
  if(submerged>.5)foam=inWater(foam,distanceInWater);
  light=mix(light,foam,clamp(coverage.x+.78*coverage.y,0.,.89));
  if(seaLife.x<=0.||marine<=0.)return light;
  // Dense surface aggregations occupy irregular streaks. Only stressed cells
  // flash. A local tool or impact can excite an otherwise perfectly quiet pocket.
  vec2 q=p.xz-surfaceDrift;
  float pocket=cwNoise(q*vec2(.046,.068)+coastalWater.zw*.017);
  float density=seaLife.x*marine*smoothstep(.23,.71,pocket);
  float dark=1.-smoothstep(-.14,-.012,sunDirection.y);
  light=mix(light,incident*vec3(.51,.23,.085),.075*density*density*(1.-dark));
  if(dark<=0.)return light;
  float stress=max(smoothstep(.14,.78,churn),air);
  for(int i=0;i<12;i++){
   if(i>=ringCount)break;
   vec4 r=rings[i];if(r.z<0.||r.z>2.)continue;
   float d=length(p.xz-r.xy),q=d-2.*r.z;
   stress=max(stress,min(1.,abs(r.w)*9.)*exp(-7.*q*q-1.9*r.z-d*ringAttenuation[i]));
  }
  float phase=cwNoise(q*1.9)*3.+shoreRipple.w*1.6;
  vec2 grains=texture2D(foamHistory,q*mat2(3.7,2.1,-2.1,3.7)+vec2(pocket,0.)).ba;
  float flashes=.10+.30*grains.x+3.8*grains.y*exp(-5.*fract(phase));
  float contrast=exp(-.016*length(cameraPosition-p)-.22*distanceInWater);
  return light+vec3(.012,.57,1.26)*(dark*density*stress*flashes*contrast);
 }`;

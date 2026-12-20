import {bedGLSL,waterCoefficientsGLSL} from './coastal-water-column.js';
// The interface and detached liquid use the same linear-light transport.
// Reconstruct metres along the view ray from the original (pre-water) depth.
export const sceneProjection = /* glsl */`
 uniform sampler2D sceneColor,sceneDepth;
 uniform vec2 viewport;
 uniform mat4 inverseProjection;
 vec3 viewPoint(vec2 uv,float depth){
  vec4 h=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
  return h.xyz/h.w;
 }
`;
export const medium=sceneProjection+/* glsl */`
 uniform vec3 color;
 uniform float absorption,scattering,opacity,ior;
 vec3 litWaterPath(vec3 incident,float travel,vec3 direct,float verticalCos){
  float concentration=.3+1.6*opacity;
  vec3 tint=vec3(.009)+.14*color;
  vec3 sigmaS=scattering*tint/max(tint.r,max(tint.g,tint.b));
  vec3 filterColor=color/max(.001,max(color.r,max(color.g,color.b)));
  vec3 extinction=sigmaS+(.06+(1.-sqrt(color))*.4+absorption*(1.-.85*filterColor))*concentration;
  vec3 transmission=exp(-extinction*min(travel,100.));
  vec3 scatter=env(vec3(0.,1.,0.),1.)*.88*sigmaS/extinction;
  // Single scattering of the direct beam below the interface. Integrate the
  // product of incoming and outgoing transmittance along the refracted ray.
  vec3 extinctionBoth=extinction*(1.+verticalCos);
  vec3 beam=direct*sigmaS/extinctionBoth*(1.-exp(-extinctionBoth*min(travel,100.)));
  return incident*transmission+scatter*(1.-transmission)+beam;
 }
 vec3 inWater(vec3 incident,float travel){
  return litWaterPath(incident,travel,vec3(0.),0.);
 }`;
export const interfaceOptics = /* glsl */`
 uniform sampler2D mirrorColor;
 #ifdef MARINE_ENVIRONMENT
 ${bedGLSL}
 ${waterCoefficientsGLSL}
 vec3 throughCoastalWater(vec3 incident,float run,float depth,float bedDepth,vec3 beam,float incomingY){
  // Analytic average of an exponential suspension between surface and hit.
  float q=max(.0001,depth/max(.1,columnState.z)),silt=(1.-exp(-q))/q;
  silt*=exp(-max(0.,bedDepth-depth)/columnState.z);
  vec3 scatter=coastalScattering(silt,columnState.y);
  vec3 ext=coastalAbsorption()+scatter,t=exp(-ext*run);
  // Integrate the beam down to each scattering point and back to the
  // surface. A midpoint sample loses the entire sunlit layer over deep water.
  float pathScale=1.+depth/max(.0001,run*max(.25,incomingY));
  vec3 direct=beam*(1.-exp(-ext*(run*pathScale)))/pathScale;
  vec3 diffuse=env(vec3(0,1,0),1.)*.60*(1.-t);
  return incident*t+(diffuse+direct)*(scatter/ext);
 }
 uniform sampler2D marineMirrorDepth;
 uniform vec3 marineZenith,marineHorizon;
 #endif
 #ifdef PARCEL_OPTICS
 uniform sampler2D bulkColor,bulkDepth,bounceColor,bounceDepth;
 uniform bool opticsHasBulk,hasOpticsBounce;
 #endif
 uniform vec3 skyColor,boundsMin,boundsMax;
 uniform vec4 properties;
 uniform mat4 mirrorVP,projectionMatrix;
 uniform float submerged;uniform bool finiteBed;
 vec3 opticalSurface(vec3 p,vec3 normal,float thickness,float bubbles){
  vec3 incident=normalize(p-cameraPosition),n=faceforward(normal,incident,normal);
  vec3 vp=(viewMatrix*vec4(p,1.)).xyz;
  vec2 uv=gl_FragCoord.xy/viewport;
  bool under=submerged>.5;
  float eta=under?ior:1./ior;
  vec3 transmitted=refract(incident,n,eta),reflected=reflect(incident,n);
  float f0=pow((ior-1.)/(ior+1.),2.);
  float fresnel=f0+(1.-f0)*pow(1.-clamp(-dot(incident,n),0.,1.),5.);
  if(dot(transmitted,transmitted)<.01)fresnel=1.;
  vec3 through=skyColor;
  #ifdef MARINE_ENVIRONMENT
  if(finiteBed&&under&&dot(transmitted,transmitted)>.01){
   // Exact dielectric reflectance from the dense side, including the rapid
   // transition to internal reflection at the boundary of Snell's window.
   float ci=clamp(-dot(incident,n),.0001,1.),ct=abs(dot(transmitted,n));
   vec2 rs=vec2(eta*ci-ct,ci-eta*ct)/vec2(eta*ci+ct,ci+eta*ct);
   fresnel=.5*dot(rs,rs);
   vec4 sky=cloudSky(transmitted);
   vec3 clear=mix(marineHorizon,marineZenith,pow(max(0.,transmitted.y),.48));
   float sunAngle=length(transmitted-sunDirection);
   float width=clamp(fwidth(sunAngle),.002,.018);
   float disc=1.-smoothstep(.009-width,.009+width,sunAngle);
   through=lowSunDisc(sky.rgb,transmitted,0.,sky.a,0.)+sky.a*(marineMoon(transmitted,clear,clear,0.)+sunColor*(disc*4.8+.26*exp(-9.*sunAngle)));
  }
  #endif
  vec3 travelDir=mat3(viewMatrix)*transmitted;float travel=100.;
  bool parcel=thickness>0.;
  #ifdef PARCEL_OPTICS
  if(parcel){
   // See the already shaded moving ocean through both sides of a detached drop.
   vec4 bent=projectionMatrix*vec4(vp+travelDir*thickness,1.);
   vec2 tap=clamp(bent.xy/max(.001,bent.w)*.5+.5,vec2(0.),vec2(1.));
   float z=texture2D(sceneDepth,tap).r,wz=opticsHasBulk?texture2D(bulkDepth,tap).r:1.;
   if(viewPoint(tap,min(z,wz)).z>vp.z+.004){tap=uv;z=texture2D(sceneDepth,tap).r;wz=opticsHasBulk?texture2D(bulkDepth,tap).r:1.;}
   through=wz<z?texture2D(bulkColor,tap).rgb:texture2D(sceneColor,tap).rgb;
   travel=thickness;
  }else
  #endif
  {
   // A finite pond has a visible bed behind the interface. At silhouettes
   // the bent ray can leave the depth image: use the original sight line's
   // thickness and radiance there, continuously tending to zero at the bank.
   if(finiteBed&&!under){
    float bedDepth=texture2D(sceneDepth,uv).r;
    if(bedDepth<1.){
     vec3 bed=viewPoint(uv,bedDepth);
     travel=max(0.,vp.z-bed.z)*min(4.,length(vp)/max(.02,-vp.z));
     through=texture2D(sceneColor,uv).rgb;
    }
   }
   // March the refracted ray against the source depth. A single UV offset
   // duplicates silhouettes when the original pixel straddles a depth edge.
   if(dot(transmitted,transmitted)>.01&&!(finiteBed&&!under&&(length(vp)>160.||travel>6.0))){
    vec3 safeDir=mix(vec3(.000001),transmitted,greaterThan(abs(transmitted),vec3(.000001)));
    vec3 a=(boundsMin-p)/safeDir,b=(boundsMax-p)/safeDir,nearT=min(a,b),farT=max(a,b);
    float lo=max(.006,max(nearT.x,max(nearT.y,nearT.z))),last=min(farT.x,min(farT.y,farT.z));
    float stride=.13,hi=lo;
    for(int i=0;i<11;i++){
     if(boundsMax.x<boundsMin.x||hi>last+.13)break;
     vec3 candidate=vp+travelDir*hi;vec4 clip=projectionMatrix*vec4(candidate,1.);
     vec2 tap=clip.xy/max(.001,clip.w)*.5+.5;
     if(clip.w<=0.||any(lessThan(tap,vec2(0.)))||any(greaterThan(tap,vec2(1.))))break;
     float d=texture2D(sceneDepth,tap).r;vec3 visiblePoint=viewPoint(tap,d);float sceneZ=visiblePoint.z;
     bool validSide=true;
     #ifdef MARINE_ENVIRONMENT
     validSide=!finiteBed||!under||cameraPosition.y+dot(viewMatrix[1].xyz,visiblePoint)>=p.y-.035;
     #endif
     if(validSide&&d<.999999&&sceneZ<vp.z-.001&&candidate.z<=sceneZ){
      for(int j=0;j<4;j++){
       float m=.5*(lo+hi);vec3 c=vp+travelDir*m;vec4 cp=projectionMatrix*vec4(c,1.);
       vec2 mid=cp.xy/cp.w*.5+.5;float z=viewPoint(mid,texture2D(sceneDepth,mid).r).z;
       if(z<vp.z-.001&&c.z<=z){hi=m;tap=mid;}else lo=m;
      }
      through=texture2D(sceneColor,tap).rgb;travel=hi;break;
     }
     lo=hi;hi+=stride;stride=stride*1.6+.02;
    }
   }
  }
  float beamVis=1.;
  #ifdef COASTAL_CLOUD_BEAM
  beamVis=cloudBeam(p);
  #endif
  if(!under||parcel){
   #ifdef MARINE_ENVIRONMENT
   if(finiteBed){
    float incomingY=sqrt(max(0.,1.-(1.-sunDirection.y*sunDirection.y)/(ior*ior)));
    vec3 beam=.72*sunColor*max(0.,sunDirection.y)*beamVis;
    float depth=travel*abs(transmitted.y);
    float bedDepth=mix(depth,max(0.,p.y-sampledBed(p.xz)),surveyWeight(p.xz));
    through=throughCoastalWater(through,travel,depth,bedDepth,beam,incomingY);
   }else
   #endif
   through=inWater(through,travel);
  }
  vec3 reflection=env(reflected,0.);
  if(!under){
   #ifdef MARINE_ENVIRONMENT
   if(finiteBed){
    reflection=marineSkyRadiance(reflected,properties.x,marineHorizon,marineZenith);
    // Unresolved wave slopes spread the lunar image mostly in elevation
    // at grazing incidence. Resolved normals still break it into glints.
    float alignment=dot(reflected,moonDir);
    if(marineSun.y<0.&&moonDir.y>0.&&alignment>.86){
     float across=dot(reflected.xz,vec2(-moonDir.z,moonDir.x));
     float spread=1.+18.*properties.x*properties.x;
     float streak=exp(-(94.*max(0.,1.-alignment)+1600.*across*across)/spread)/spread;
     reflection+=sunColor*(14.*beamVis*streak*smoothstep(.86,.94,alignment)*(1.-smoothstep(.28,.84,moonDir.y)));
    }
   }
   #endif
   vec4 projected=mirrorVP*vec4(p,1.);
   vec3 planarRay=reflect(incident,vec3(0.,1.,0.));
   vec4 shifted=mirrorVP*vec4(p+(reflected-planarRay)*min(2.,.22*length(vp)),1.);
   vec2 mu=shifted.xy/max(.001,shifted.w)*.5+.5;
   if(projected.w>0.&&all(greaterThan(mu,vec2(0.)))&&all(lessThan(mu,vec2(1.)))){
    vec4 mirrored=texture2D(mirrorColor,mu);
    #ifdef MARINE_ENVIRONMENT
    if(finiteBed&&texture2D(marineMirrorDepth,mu).r>=1.)mirrored.a=0.;
    #endif
    reflection=mix(reflection,mirrored.rgb,mirrored.a);
   }
  }else{
   #ifdef MARINE_ENVIRONMENT
   if(finiteBed){
    // A grazing ray looks back into the water. Recover the reflected bed or
    // object when visible in the source capture; use sandy bottom irradiance
    // outside it. Clamping the UV would smear the screen edge around the eye.
    float bed=sampledBed(p.xz);
    float run=clamp((p.y-bed)/max(.04,-reflected.y),.04,65.);
    vec3 hit=p+run*reflected;
    vec4 projected=projectionMatrix*viewMatrix*vec4(hit,1.);
    vec2 tap=projected.xy/max(.001,projected.w)*.5+.5;
    vec3 bedLight=env(vec3(0,1,0),1.)*vec3(.44,.41,.31)+sunColor*beamVis*max(0.,sunDirection.y)*vec3(.29,.27,.20);
    if(projected.w>0.&&all(greaterThan(tap,vec2(0.)))&&all(lessThan(tap,vec2(1.)))){
     float d=texture2D(sceneDepth,tap).r;
     vec3 sampleView=viewPoint(tap,d);
     float sampleY=cameraPosition.y+dot(viewMatrix[1].xyz,sampleView);
     float valid=(1.-smoothstep(.12,1.5,abs(-sampleView.z-projected.w)))*float(d<1.&&sampleY<p.y);
     bedLight=mix(bedLight,texture2D(sceneColor,tap).rgb,valid);
    }
    float depth=max(0.,p.y-bed);
    reflection=throughCoastalWater(bedLight,run,depth,depth,sunColor*beamVis*.24*max(0.,sunDirection.y),1.);
   }else
   #endif
   reflection=inWater(reflection,32.);
  }
  reflection=mix(reflection,env(n,1.),.65*properties.x*properties.x);
  bool shallowEdge=finiteBed&&!under&&!parcel;
  float meniscus=shallowEdge?smoothstep(0.,.065,travel):1.;
  #ifdef PARCEL_OPTICS
  if(parcel&&properties.y>.98){
   // Trace a curved mirror's reflected ray through the same scene capture.
   reflection=env(reflected,0.);vec3 dir=mat3(viewMatrix)*reflected;
   float t=.025,prior=t;
   for(int i=0;i<24;i++){
    vec3 q=vp+dir*t;vec4 clip=projectionMatrix*vec4(q,1.);
    vec2 tap=clip.xy/max(.001,clip.w)*.5+.5;
    if(clip.w<=0.||any(lessThan(tap,vec2(0.)))||any(greaterThan(tap,vec2(1.))))break;
    float depth=texture2D(sceneDepth,tap).r,bd=hasOpticsBounce?texture2D(bounceDepth,tap).r:1.,pickD=min(depth,bd),delta=viewPoint(tap,pickD).z-q.z;
    if(pickD<.999999&&delta>=0.&&delta<.08+t-prior){
     reflection=bd<depth?texture2D(bounceColor,tap).rgb:texture2D(sceneColor,tap).rgb;break;
    }
    prior=t;t=t*1.37+.035;
   }
   fresnel=1.;reflection*=color;
  }
  #endif
  vec3 radiance=mix(through,reflection,fresnel);
  float glint=pow(max(0.,dot(reflected,normalize(sunDirection))),mix(180.,14.,properties.x*properties.x))*meniscus;
  glint*=beamVis;
  #ifdef MARINE_ENVIRONMENT
  if(under&&finiteBed)glint=0.;
  #endif
  radiance+=sunColor*vec3(.92,.91,.88)*glint*.32;
  vec3 localGlint;
  vec3 localLight=studioIrradiance(p,n,-incident,properties.x,localGlint);
  radiance+=meniscus*(localGlint*mix(.12,.7,properties.y)+localLight*color*.08*(1.-exp(-scattering*travel)));
  if(shallowEdge)radiance=mix(through,radiance,.22+.78*meniscus);
  vec3 bubbleLight=env(n,1.)+localLight;
  #ifdef MARINE_ENVIRONMENT
  if(finiteBed)bubbleLight+=sunColor*max(0.,sunDirection.y)*beamVis;
  #endif
  radiance=mix(radiance,bubbleLight*vec3(.93,.98,1.),bubbles);
  #ifdef MARINE_ENVIRONMENT
  if(finiteBed&&under)return radiance; // the final coastal sight path includes the interface
  #endif
  return under?inWater(radiance,length(vp)):radiance;
 }`;

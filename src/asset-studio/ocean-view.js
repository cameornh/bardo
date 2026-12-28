import {projectionGLSL} from './vertex-wobble.js';
import {aerialVeilGLSL,cloudShadowGLSL,cloudSkyGLSL} from './coastal-clouds.js';
import {shoreFrameGLSL} from './shore-break-view.js';
import {BreakingGrid,breakerVertex} from './breaking-grid.js';
import {scoopProfile} from './ocean.js';
import * as THREE from 'three';
import {WhitewaterView} from './whitewater-view.js';
import {WaterCapture} from './water-capture.js';
import {medium,interfaceOptics} from './water-optics.js';
import {LiquidParcels} from './liquid-parcels.js';
import {OCEAN_SIZE as N,WAVE_BANDS} from './ocean.js';

import {wave} from './wave-surface.js';
import {bloomConcentration,fillFoamDetail,windWhitecapFraction} from './coastal-sea.js';
import {coastalSeaOptics} from './coastal-sea-optics.js';
import {coastalRippleOptics} from './coastal-ripple-optics.js';

function waveTexture(){
 const t=new THREE.DataTexture(new Uint8Array(4*N*N),N,N);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;
 t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;
 return t;
}
export class OceanView{
 constructor(scene,environment,lighting,sunDirection=null,sunColor=null,shadowUniforms={}) {
  this.scene=scene;this.bands=WAVE_BANDS.map(()=>({height:waveTexture(),slope:waveTexture()}));
  this.foamTexture=waveTexture();this.breakingTexture=waveTexture();
  fillFoamDetail(this.foamTexture.image.data,N);
  this.uniforms={environment,strikeFoot:{value:new THREE.Vector4()},islandHorizon:{value:false},
   coastalSolarY:{value:1},marineShadow:{value:null},cloudDriftKm:{value:new THREE.Vector2()},moonDir:{value:new THREE.Vector3()},moonParams:{value:new THREE.Vector4()},marineSun:{value:new THREE.Vector3()},marineFlash:{value:0},cloudBelow:{value:0},marineSkyShift:{value:new THREE.Vector2()},marineSky:{value:null},marineMirrorDepth:{value:null},marineHorizon:{value:new THREE.Color()},marineZenith:{value:new THREE.Color()},
   regionalSurf:{value:false},windWhitecaps:{value:0},foamHistory:{value:this.foamTexture},breakingCoverage:{value:this.breakingTexture},seaLife:{value:new THREE.Vector4()},surfaceDrift:{value:new THREE.Vector2()},
   sunDirection:sunDirection??{value:new THREE.Vector3(-.6,1,.5).normalize()},
   sunColor:sunColor??{value:new THREE.Color(1.1,1.02,.88)},
   ...shadowUniforms,
   shoreRipple:{value:new THREE.Vector4(1,0,0,0)},
   seaLevel:{value:0},coastalWater:{value:new THREE.Vector4(0,10.5,0,0)},ecoWater:{value:new THREE.Vector4(0.18,0.10,1.0,0.96)},weatherWater:{value:new THREE.Vector4(0,0,0,0)},hazeDensity:{value:1},bandMix:{value:new THREE.Vector3()},ringCount:{value:0},ringAttenuation:{value:new Float32Array(12)},clipWaves:{value:false},clipHeights:{value:new THREE.Vector2()},
   rings:{value:Array.from({length:12},()=>new THREE.Vector4())},color:{value:new THREE.Color()},properties:{value:new THREE.Vector4()}};
  this.bands.forEach((b,i)=>{
   this.uniforms['height'+i]={value:b.height};this.uniforms['slope'+i]={value:b.slope};
  });
  this.capture=new WaterCapture(this.uniforms,lighting);
  const geometry=new THREE.PlaneGeometry(2,2,100,100);geometry.rotateX(-Math.PI/2);
  const p=geometry.attributes.position;
  // The outermost ring reaches grazing rays even from the maximum orbit height.
  const axis=u=>{const a=Math.abs(u);return Math.sign(u)*(18*a+55*a**3+9950*a**12+2e6*a**100);};
  const spacing=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),a=Math.max(Math.abs(x),Math.abs(z));
   spacing[i]=axis(a+.01)-axis(Math.max(0,a-.01));
   p.setXYZ(i,axis(x),0,axis(z));
  }
  geometry.setAttribute('spacing',new THREE.BufferAttribute(spacing,1));
  const material=new THREE.ShaderMaterial({uniforms:this.uniforms,side:THREE.DoubleSide,
   vertexShader:projectionGLSL(this.uniforms)+wave+`
   varying vec3 surface;uniform bool finiteBed,islandHorizon;
   #ifdef BREAKING_GRID
   ${breakerVertex}
   #else
   ${shoreFrameGLSL}
   varying vec3 dxOffset,dzOffset;varying vec2 referenceXZ;varying float sheetDetail;
   attribute float spacing;
   #endif
   void main(){
    #ifdef BREAKING_GRID
    refineOcean(surface);
    #else
    surface=(modelMatrix*vec4(position,1.)).xyz;
    surface.y=surfaceHeight(surface.xz,spacing);referenceXZ=surface.xz;dxOffset=vec3(0.);dzOffset=vec3(0.);sheetDetail=0.;
    #endif
    vec4 clip=rasterClip(projectionMatrix*viewMatrix*vec4(surface,1.));
    gl_Position=finiteBed&&!islandHorizon?clip:vec4(clip.xy,min(clip.z,clip.w*.9999997),clip.w);}`,
   fragmentShader:'#define MARINE_ENVIRONMENT\n'+wave+lighting+medium+aerialVeilGLSL+cloudSkyGLSL+cloudShadowGLSL+'uniform float coastalSolarY;\n'+interfaceOptics+coastalRippleOptics+coastalSeaOptics+`varying vec3 surface;
   uniform bool islandHorizon;uniform vec4 ecoWater,weatherWater,strikeFoot;
   uniform float hazeDensity;
   varying vec3 dxOffset,dzOffset;
   varying vec2 referenceXZ;varying float sheetDetail;
   void main(){
    if(finiteBed&&gl_FragCoord.z>=texelFetch(sceneDepth,ivec2(gl_FragCoord.xy),0).r)discard;
    float dShore=coastalWater.x>.5?cwShoreDist(surface.xz,coastalWater.zw):0.;
    vec2 slope=waterSlopeAtShore(referenceXZ,dShore);
    vec3 area=cross(vec3(0.,slope.y,1.)+dzOffset,vec3(1.,slope.x,0.)+dxOffset);
    vec3 n=area*inversesqrt(max(1.e-10,dot(area,area)));
    float air=.49*smoothstep(.35,1.18,1.-area.y);

    float path=length(surface-cameraPosition);
    if(coastalWater.x>.5&&weatherWater.x>.01){
     float ripFade=1./(1.+path*.048);
     if(ripFade>.015){
      vec2 pA=surface.xz*3.8,cellA=floor(pA),fA=fract(pA)-.5;
      vec2 rA=vec2(fract(sin(dot(cellA,vec2(127.1,311.7)))*43758.5453),fract(sin(dot(cellA,vec2(269.5,183.3)))*43758.5453));
      float phA=fract(weatherWater.y*2.4+rA.x*7.3);
      vec2 dA=fA-(rA-.5)*.45;
      float distA=length(dA);
      float ringA=sin((distA-phA*.45)*46.)*exp(-abs(distA-phA*.45)*18.)*(1.-phA)*smoothstep(0.,.06,phA);
      vec2 gA=distA>.002?(dA/distA)*ringA:vec2(0.);

      vec2 pB=surface.xz*6.1+vec2(4.7,-3.1),cellB=floor(pB),fB=fract(pB)-.5;
      vec2 rB=vec2(fract(sin(dot(cellB,vec2(113.5,271.9)))*43758.5453),fract(sin(dot(cellB,vec2(197.3,341.7)))*43758.5453));
      float phB=fract(weatherWater.y*3.1+rB.y*9.1+.37);
      vec2 dB=fB-(rB-.5)*.45;
      float distB=length(dB);
      float ringB=sin((distB-phB*.45)*42.)*exp(-abs(distB-phB*.45)*16.)*(1.-phB)*smoothstep(0.,.06,phB);
      vec2 gB=distB>.002?(dB/distB)*ringB:vec2(0.);

      vec2 rainSlope=(gA*.7+gB*.5)*weatherWater.x*ripFade*.14;
      n=normalize(n+vec3(-rainSlope.x,0.,-rainSlope.y));
     }
    }
    float span=max(length(dFdx(surface.xz)),length(dFdy(surface.xz)));
    if(islandHorizon&&finiteBed){
     // Beyond the simulation grid the repeating wave slopes alias into
     // long parallel streaks. Filter their contrast by the pixel footprint.
     float unresolved=smoothstep(.85,8.,span);
     n=normalize(mix(n,vec3(0.,1.,0.),.91*unresolved));
     slope*=1.-.91*unresolved;
     air*=1.-unresolved;
    }
    if(coastalWater.x>.5){
     vec2 roller=projectedRoller(surface.xz,span);
     vec2 face=vec2(.422618,.906308)*roller.x*(1.-sheetDetail);
     n=normalize(n-vec3(face.x,0.,face.y)*n.y);
     air=max(air,roller.y);
     vec2 ripple=filteredRippleSlope(surface.xz,surface.y,span);
     n=normalize(n-vec3(ripple.x,0.,ripple.y)*n.y);
    }
    // Resolve local aeration only once, together with the bubble rafts.
    vec3 radiance=opticalSurface(surface,n,-1.,regionalSurf?0.:air);
    if(coastalWater.x>.5){
     vec3 aerated=seaRadiance(radiance,surface,slope,dShore,span,air,n);
     // A repeating patch of whitecaps becomes visible across many kilometres.
     // Keep the shore break, integrate offshore flecks into broad wind patches.
     float distant=islandHorizon?smoothstep(140.,720.,path)*smoothstep(12.,95.,-dShore):0.;
     if(distant>0.){
      float windPatch=cwNoise((surface.xz-surfaceDrift)*.007);
      vec3 diffuseSea=env(vec3(0.,1.,0.),1.)+sunColor*cloudBeam(surface);
      radiance+=diffuseSea*windWhitecaps*(.18+.44*windPatch)*distant;
     }
     radiance=mix(aerated,radiance,distant);
     float swaleZone=smoothstep(24.,46.,dShore)*(1.-smoothstep(195.,235.,dShore));
     float eut=clamp(ecoWater.y,0.,1.);
     vec3 swaleCol=mix(vec3(.86,.84,.68),vec3(.74,.86,.58),eut);
     vec3 swaleGlow=mix(vec3(.018,.016,.008),vec3(.012,.026,.010),eut);
     radiance=mix(radiance,radiance*swaleCol+swaleGlow*(1.-clamp(length(radiance),0.,1.)),swaleZone*(.52+.16*eut));
    }
    if(strikeFoot.w>.001&&cameraPosition.y>surface.y){
     // Reflect the lower luminous column in the displaced wave normals.
     vec3 R=reflect(normalize(surface-cameraPosition),n);
     vec3 delta=strikeFoot.xyz-surface;
     float reach=dot(delta.xz,R.xz)/max(.001,dot(R.xz,R.xz));
     vec3 closest=delta+vec3(0.,clamp(reach*R.y-delta.y,0.,350.),0.);
     float glint=pow(max(0.,dot(R,normalize(closest))),360.);
     radiance+=vec3(.76,.88,1.35)*strikeFoot.w*glint*smoothstep(0.,3.,reach)/(1.+max(0.,reach)*.0009);
    }
    // Blend only the very long atmospheric sight paths into the sky at the horizon.
    float haze=1.-exp(-path*(coastalWater.x>.5?.00020*max(1.,hazeDensity):.000085));
    if(islandHorizon&&finiteBed)haze=mix(mix(haze,1.,smoothstep(4800.,9800.,path)),aerialVeil(path,hazeDensity),smoothstep(60.,640.,cameraPosition.y));
    gl_FragColor=vec4(mix(radiance,skyColor,haze),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   }`});
  this.mesh=new THREE.Mesh(geometry,material);this.mesh.frustumCulled=false;scene.add(this.mesh);
  this.breakingGrid=new BreakingGrid(this.mesh);
  this.effectsScene=new THREE.Scene();this.effects=new WhitewaterView(this.effectsScene,this.uniforms,wave,lighting);
  this.parcels=new LiquidParcels(scene,this.uniforms,wave,lighting);this.show(false);
 }
 show(on){this.mesh.visible=this.parcels.mesh.visible=on;}
 update(sea,camera,m,resources){
  this.show(true);this.mesh.position.set(camera.position.x,0,camera.position.z);
  for(let b=0;b<sea.bands.length;b++){
   const field=sea.bands[b],cache=this.bands[b];this.uniforms.bandMix.value.setComponent(b,field.mix);
   if(this.lastSea===sea&&cache.version===field.version)continue;
   const bytes=cache.height.image.data,slopes=cache.slope.image.data,scale=120*N/(2*field.metres);
   let low=Infinity,high=-Infinity;
   for(let i=0;i<N*N;i++)for(let f=0;f<2;f++){
    const grid=field.frames[f],x=i%N,z=i-x;
    const dx=grid[z+(x+1)%N]-grid[z+(x+N-1)%N],dz=grid[(i+N)%(N*N)]-grid[(i+N*N-N)%(N*N)];
    slopes[i*4+2*f]=Math.max(0,Math.min(255,Math.round(128+scale*dx)));
    slopes[i*4+2*f+1]=Math.max(0,Math.min(255,Math.round(128+scale*dz)));
    const value=Math.round(Math.min(1,Math.max(0,.5+grid[i]/12))*65535);
    low=Math.min(low,grid[i]);high=Math.max(high,grid[i]);
    bytes[i*4+2*f]=value>>8;bytes[i*4+2*f+1]=value&255;
   }
   cache.low=low;cache.high=high;
   cache.height.needsUpdate=cache.slope.needsUpdate=true;cache.version=field.version;
  }
  this.lastSea=sea;
  const u=this.uniforms;
  const land=sea.coastal?.land,history=sea.foamHistory;
  u.regionalSurf.value=land?.coastVersion===1;
  if(land&&history){
   const climate=land.climate;
   const concentration=bloomConcentration(land.seed,climate?.dayOfYear??155,climate?.solarHour??12);
   u.seaLife.value.set(concentration,sea.organicLoad,resources?.phytoplankton??resources?.plankton??1,history.mix);
   u.surfaceDrift.value.set(sea.driftX,sea.driftZ);
   if(this.foamSource!==history||this.foamVersion!==history.version){
    const data=this.foamTexture.image.data;
    for(let i=0;i<N*N;i++){
     data[4*i]=Math.round(255*history.previous[i]);data[4*i+1]=Math.round(255*history.current[i]);
    }
    this.breakingTexture.image.data.set(history.breaking);this.breakingTexture.needsUpdate=true;
    this.foamTexture.needsUpdate=true;this.foamSource=history;this.foamVersion=history.version;
   }
  }
  u.windWhitecaps.value=windWhitecapFraction(sea.speed);
  u.shoreRipple.value.set(sea.wx,sea.wz,.14*(1-Math.exp(-sea.speed/7)),sea.time);
  u.seaLevel.value=sea.seaLevel||0;u.color.value.set(m.color);u.properties.value.set(m.roughness,m.metallic,m.opacity,m.emission);
  if(sea.coastal?.land)u.coastalWater.value.set(1,sea.coastal.waveDecayLen||10.5,sea.coastal.land.x,sea.coastal.land.z);
  else u.coastalWater.value.set(0,10.5,0,0);
  if(sea.coastal?.ecoWater){
   const [turb,eut,plank,sdo]=sea.coastal.ecoWater;
   u.ecoWater.value.set(turb,eut,plank,sdo);
   const turbShift=Math.max(-0.08,Math.min(0.65,(turb-0.18)/0.70));
   u.scattering.value=Math.max(0.02,m.scattering+turbShift*0.20+Math.max(0,plank-1)*0.02);
   u.absorption.value=Math.max(0.05,m.absorption+Math.max(0,turb-0.18)*0.22);
   if(turbShift>0)u.color.value.lerp(new THREE.Color(0.32,0.52,0.44),Math.min(0.45,turbShift*0.55));
  }else{
   u.ecoWater.value.set(0.18,0.10,1.0,0.96);
   u.absorption.value=m.absorption;u.scattering.value=m.scattering;
  }
  u.opacity.value=m.opacity;u.ior.value=m.ior;
  // The interpolated wave cannot leave the sum of its individual band ranges.
  // Include the signed ripple envelope and the packed texture interpolation error.
  const margin=sea.ripples.reduce((a,r)=>a+(r.scoop?scoopProfile(r,sea.time).depth:Math.abs(r.a)*Math.exp(-1.3*(sea.time-r.t))),.01);
  u.clipHeights.value.set((sea.seaLevel||0)-margin,(sea.seaLevel||0)+margin);
  for(const b of this.bands){u.clipHeights.value.x+=b.low;u.clipHeights.value.y+=b.high;}
  u.ringCount.value=sea.ripples.length;
  sea.ripples.forEach((r,i)=>{
   u.ringAttenuation.value[i]=r.attenuation;
   if(r.scoop){const {width2,depth}=scoopProfile(r,sea.time);u.rings.value[i].set(r.x,r.z,-width2,depth);}
   else u.rings.value[i].set(r.x,r.z,sea.time-r.t,r.a);
  });
  this.breakingGrid.update(sea,camera.position);this.parcels.update(sea,camera);this.effects.update(sea,camera,resources);
 }
 dispose(){this.breakingTexture.dispose();this.foamTexture.dispose();this.breakingGrid.dispose();this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.parcels.dispose();this.capture.dispose();this.effects.dispose();for(const b of this.bands){b.height.dispose();b.slope.dispose();}}
}

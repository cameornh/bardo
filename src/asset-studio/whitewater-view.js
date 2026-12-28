import {projectionGLSL,rayShiftGLSL} from './vertex-wobble.js';
import {cloudSkyGLSL} from './coastal-clouds.js';
import {foamLightingGLSL} from './coastal-sea-optics.js';
import {planktonPigment,waterFadeGLSL} from './coastal-water-column.js';
import {bubbleEmitter,MAX_BUBBLES,visitSuspension,MAX_SUSPENSION} from './coastal-bubbles.js';
import * as THREE from 'three';
import {SURF_PARTICLES} from './shore-break.js';
import {visitFloatingWrack,WRACK_CAPACITY} from './coastal-sea.js';

// Breakers retain their physical world position as the camera moves.
function drawLocal(p,camera,visit){
 if(!p.windCrest){visit(1);return;}
 const distance=Math.hypot(p.x-camera.position.x,p.z-camera.position.z);
 if(distance<64)visit(Math.min(1,(64-distance)/16));
}
export class WhitewaterView{
 constructor(scene,uniforms,wave,lighting){
  const geometry=new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));geometry.setIndex([0,1,2,0,2,3]);
  this.attrs={};for(const [name,n] of [['packet',4],['axis',3],['style',4]]){
   this.attrs[name]=new THREE.InstancedBufferAttribute(new Float32Array((384+3*WRACK_CAPACITY+SURF_PARTICLES+MAX_BUBBLES+MAX_SUSPENSION)*n),n);
   geometry.setAttribute(name,this.attrs[name]);
  }
  geometry.instanceCount=0;
  const material=new THREE.ShaderMaterial({uniforms,depthWrite:false,transparent:true,
   vertexShader:projectionGLSL(uniforms,true)+wave+`flat varying vec3 centerView,surfaceNormal;attribute vec4 packet,style;attribute vec3 axis;uniform vec2 viewport;varying vec2 gaussian;varying vec4 appearance;flat varying vec2 brushSeed;
   #ifdef COASTAL_PIGMENT
    varying vec2 brushUV;flat varying vec3 sprayWorld;
   #endif
   void main(){
    vec3 p=packet.xyz;brushSeed=axis.xz+packet.w;
    vec2 slope=vec2(0.);
    if(style.z<.5){p.y+=elevation(p.xz)+(style.w<0.?.002:.018);slope=waterSlope(p.xz);}
    if(style.z>1.5&&style.z<2.5)p.y=elevation(p.xz)-packet.y;
    float immersion=1.;
    if(style.z>2.5)immersion=smoothstep(0.,.065,elevation(p.xz)-p.y);
    vec3 c=(viewMatrix*vec4(p,1.)).xyz;centerView=c;surfaceNormal=mat3(viewMatrix)*normalize(vec3(-slope.x,1.,-slope.y));float z=max(.03,-c.z);
    float bound=packet.w*2.6*max(1.,style.y);
    vec2 slopes=1./vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    // Perspective projection is locally linear only in front of the eye.
    // Offscreen spray close to the eye plane can otherwise cover the sky.
    if(-c.z<.04||any(greaterThan(abs(c.xy),z*slopes+bound*sqrt(1.+slopes*slopes)))){
     gl_Position=vec4(2.,2.,2.,1.);appearance=vec4(0.);gaussian=vec2(0.);return;
    }
    vec3 major=normalize(axis);
    vec3 normal=abs(major.y)>.95?vec3(1,0,0):vec3(0,1,0);
    if(style.w<0.){major=normalize(vec3(axis.x,dot(slope,axis.xz),axis.z));normal=normalize(vec3(-slope.x,1.,-slope.y));}
    vec3 side=normalize(cross(normal,major)),up=cross(major,side);
    mat3 M=mat3(viewMatrix)*mat3(major*style.y,side,up*mix(.23,1.,min(style.z,1.)));
    vec3 jx=vec3(1.,0.,c.x/z)*projectionMatrix[0][0]*viewport.x*.5*packet.w/z;
    vec3 jy=vec3(0.,1.,c.y/z)*projectionMatrix[1][1]*viewport.y*.5*packet.w/z;
    vec3 a=jx*M,b=jy*M;float xx=dot(a,a),yy=dot(b,b),xy=dot(a,b),minPixel=.17;
    float sx=sqrt(xx+minPixel),sy=xy/sx;gaussian=position.xy*2.6;
    #ifdef COASTAL_PIGMENT
     sprayWorld=p;
     vec3 local=a*(gaussian.x/sx)+(b-a*(sy/sx))*(gaussian.y/sqrt(max(.001,yy+minPixel-sy*sy)));
     brushUV=local.xy*vec2(.47,.73)+vec2(style.y*.71,style.w*.32);
    #endif
    vec2 offset=vec2(sx*gaussian.x,sy*gaussian.x+sqrt(max(.001,yy+minPixel-sy*sy))*gaussian.y);
    vec4 clip=rasterClip(projectionMatrix*vec4(c,1.));clip.xy+=2.*offset*clip.w/viewport;
    gl_Position=clip;appearance=style;appearance.x*=immersion*smoothstep(.35*bound,2.*bound,z);
    appearance.x*=sqrt(max(0.,xx*yy-xy*xy)/max(.00001,(xx+minPixel)*(yy+minPixel)-xy*xy));
   }`,
   fragmentShader:rayShiftGLSL(uniforms)+lighting+waterFadeGLSL+`uniform mat4 projectionMatrix;uniform vec2 viewport;uniform sampler2D bulkDepth,foamHistory;uniform float submerged;
   #ifdef COASTAL_PIGMENT
    uniform vec3 marineZenith;
    uniform bool regionalSurf;
    ${cloudSkyGLSL}
    ${foamLightingGLSL}
    varying vec2 brushUV;flat varying vec3 sprayWorld;uniform sampler2D grainMap;uniform vec4 coastalWater;
   #endif
   flat varying vec3 centerView,surfaceNormal;varying vec2 gaussian;varying vec4 appearance;flat varying vec2 brushSeed;void main(){
    gl_FragDepth=gl_FragCoord.z;
    #ifdef COASTAL_PIGMENT
     float shellAA=appearance.z>1.5?clamp(fwidth(length(gaussian)/1.65),.04,1.):0.;
    #endif
    float contact=1.;
    if(appearance.z<.5){
     vec2 uv=gl_FragCoord.xy/viewport;
     vec3 ray=vec3((2.*uv-1.-rasterDelta)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.);
     float denom=dot(surfaceNormal,ray);
     #ifdef COASTAL_PIGMENT
      if(abs(denom)<.004)discard;
      contact=smoothstep(.004,.05,abs(denom));
     #else
      if(abs(denom)<.035)discard;
     #endif
     float t=dot(centerView,surfaceNormal)/denom;if(t<.03)discard;
     vec4 clip=projectionMatrix*vec4(ray*t,1.);
     float z=.5+.5*clip.z/clip.w,wet=texture2D(bulkDepth,uv).r;
     float metres=clamp(.014*t,.045,.24);
     vec4 allowance=projectionMatrix*vec4(ray*(t+metres),1.);
     float err=abs(.5+.5*allowance.z/allowance.w-z);
     if(wet>=1.)discard;
     #ifdef COASTAL_PIGMENT
      contact*=1.-smoothstep(.15,1.25,(z-wet)/max(err,1.e-9));
     #else
      if(z>wet+err)discard;
     #endif
     gl_FragDepth=min(z,wet-.00000012);
    }
    float alpha=contact*appearance.x*exp(-.5*dot(gaussian,gaussian));
    if(appearance.w<0.&&submerged>.5)alpha*=exp(-.20*length(centerView));
    #ifdef COASTAL_PIGMENT
     if(coastalWater.x>.5 && appearance.z<.5)alpha*=exp2((texture2D(grainMap,brushUV).a-.5)*.9);
    #endif
    if(appearance.w>=2.){
     float grains=texture2D(foamHistory,gaussian*vec2(.29,.43)+brushSeed).b;
     alpha*=.20+.77*grains;
    }
    if(alpha<.005)discard;
    vec3 sky=env(vec3(0,1,0),1.);
    vec3 tint=mix(vec3(.94,.98,1.),vec3(.95,.79,.48),clamp(appearance.w>=2.?appearance.w-2.:appearance.w,0.,1.)*.7);
    vec3 light=(sky+vec3(.43))*tint;

    #ifdef COASTAL_PIGMENT
     if(coastalWater.x>.5&&appearance.w>=0.){
      if(regionalSurf&&appearance.z<1.5){
       float pigment=appearance.w>=2.?appearance.w-2.:appearance.w;
       light=foamLight(foamIncident(sprayWorld),clamp(pigment,0.,1.));
      }else light=(sky+.35*sunColor*max(0.,sunDirection.y)*cloudBeam(sprayWorld))*tint;
     }
     if(appearance.z>2.5&&appearance.z<3.5){
      vec3 beam=-refract(-sunDirection,vec3(0,1,0),.75);
      float facing=max(0.,dot(beam,normalize(sprayWorld-cameraPosition)));
      light=(sky*.56+sunColor*max(0.,sunDirection.y)*cloudBeam(sprayWorld)
             *(.25+1.65*pow(facing,8.)))*vec3(.71,1.,.9);
      alpha*=exp(-.2*length(centerView));
     }else if(appearance.z>1.5){
      // Dissolve the shell into a single soft glint below pixel scale.
      float r=length(gaussian)/1.65;
      float aa=shellAA;
      float rim=1.-smoothstep(.065,.10+aa,abs(r-.81));
      vec2 beam=(mat3(viewMatrix)*sunDirection).xy;
      vec2 facing=beam/max(.08,length(beam));
      float arc=pow(clamp(.5+.30*dot(gaussian,facing),0.,1.),5.);
      float bead=1.-smoothstep(.08,.25+aa,length(gaussian/1.65-.55*facing));
      float shell=.055+.77*rim+.48*bead;
      alpha=appearance.x*mix(shell,.83*exp(-.65*dot(gaussian,gaussian)),smoothstep(.25,.75,aa));
      alpha*=exp(-.19*length(centerView))*(1.-smoothstep(.94,1.12+aa,r));
      light=light*vec3(.71,.95,1.)*(.76+1.8*arc+1.25*bead);
     }
    #endif
    if(appearance.w<0.){
     vec3 incident=sky;
     #ifdef COASTAL_PIGMENT
      incident+=.35*sunColor*max(0.,sunDirection.y)*cloudBeam(sprayWorld);
     #endif
     light=incident*mix(vec3(.40,.43,.23),vec3(.53,.39,.22),-appearance.w-1.);
    }
    #ifdef COASTAL_PIGMENT
     if(submerged>.5&&coastalWater.x>.5)alpha*=1.-waterFade(length(centerView));
    #endif
    gl_FragColor=vec4(light,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  this.cloud=new THREE.Mesh(geometry,material);this.cloud.frustumCulled=false;this.cloud.renderOrder=3;scene.add(this.cloud);
 }
 setCoastalPigment(grainMap){
  const material=this.cloud.material;
  material.uniforms.grainMap=grainMap;
  material.defines.COASTAL_PIGMENT=1;
  material.needsUpdate=true;
 }
 update(sea,camera,resources){
  this.windSpray?.update(sea,camera);
  let count=0;
  for(const p of sea.whitewater.particles)drawLocal(p,camera,fade=>{
   const spray=p.kind==='spray',foam=p.kind==='foam',t=p.age/p.life;
   const size=p.size*(spray?1:1+t*.25),alpha=fade*Math.min(1,p.age*15)*Math.min(1,(1-t)*4)*(spray?.35:foam?.59:.46);
   this.attrs.packet.setXYZW(count,p.x,spray?p.y:(p.relief??0),p.z,size);
   this.attrs.axis.setXYZ(count,spray?p.vx:-p.dz,spray?p.vy+.001:0,spray?p.vz:p.dx);
   this.attrs.style.setXYZW(count++,alpha,spray?1.7:p.aspect,spray?1:0,foam?sea.organicLoad:0);
  });
  const eye=camera.position;
  const air=sea.shoreBreak&&eye.y<sea.height(eye.x,eye.z)?bubbleEmitter(sea,eye,(x,depth,z,r,aspect,opacity)=>{
   this.attrs.packet.setXYZW(count,x,depth,z,r/1.65);
   this.attrs.axis.setXYZ(count,0,1,0);
   this.attrs.style.setXYZW(count++,opacity,aspect,2,0);
  }):null;
  if(air)visitSuspension(sea,eye,planktonPigment(resources?.phytoplankton),(x,y,z,r,opacity,bubble)=>{
   this.attrs.packet.setXYZW(count,x,y,z,r);
   this.attrs.axis.setXYZ(count,0,1,0);
   this.attrs.style.setXYZW(count++,opacity,1,bubble?4:3,0);
  });
  sea.shoreBreak?.particles(camera.position,(x,y,z,r,dx,dy,dz,aspect,alpha,airborne,pigment)=>{
   this.attrs.packet.setXYZW(count,x,y,z,r);this.attrs.axis.setXYZ(count,dx,dy,dz);
   this.attrs.style.setXYZW(count++,alpha,aspect,airborne?1:0,pigment);
  },air);
  visitFloatingWrack(sea,camera.position,resources?.wrack??1,(x,z,size,angle,aspect,fade,pigment)=>{
   const dx=Math.cos(angle),dz=Math.sin(angle),bend=.36*(2*pigment-1);
   for(let j=-1;j<=1;j++){
    const along=j*size*aspect*.66,side=bend*Math.abs(along)*.45,turn=angle+j*bend;
    this.attrs.packet.setXYZW(count,x+dx*along-dz*side,0,z+dz*along+dx*side,size*(j===0?.58:.42));
    this.attrs.axis.setXYZ(count,Math.cos(turn),0,Math.sin(turn));
    this.attrs.style.setXYZW(count++,fade*(j===0?.46:.34),aspect,0,-1-pigment);
   }
  });
  this.cloud.geometry.instanceCount=count;
  if(count)for(const a of Object.values(this.attrs)){
   a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true;
  }
 }
 dispose(){this.windSpray?.dispose();this.cloud.removeFromParent();this.cloud.geometry.dispose();this.cloud.material.dispose();}
}

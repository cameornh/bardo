import {projectionGLSL} from './vertex-wobble.js';
import {dropletLightGLSL} from './droplet-illumination.js';
import * as T from 'three';
import {SeaSprayField,packetsPerSource,maxSpraySources,sprayRange} from './sea-spray.js';

// One record per plume, reused by every packet in the plume. The vertex
// shader animates both populations against ocean time, including full pause.
const vertex=`
 attribute vec4 launch,air;
 uniform vec2 viewport;
 uniform float sprayTime,submerged;
 varying vec2 gaussian;
 flat varying vec3 world;
 flat varying float opacity,mist;
 float randomSpray(uint key){
  key=(key^(key>>16u))*0x21f0aaadu;
  key=(key^(key>>15u))*0x735a2d97u;
  return float((key^(key>>15u))>>8u)/16777216.;
 }
 void main(){
  gl_Position=vec4(2.,2.,2.,1.);opacity=0.;
  uint lane=uint(gl_InstanceID)%${packetsPerSource}u;
  uint key=uint(air.w*16777215.)^(lane*2654435761u);
  float a=randomSpray(key),b=randomSpray(key+37u),c=randomSpray(key+701u),d=randomSpray(key+1949u);
  mist=lane<13u?1.:0.;
  float t=sprayTime-launch.w-.44*a;
  float gust=min(length(air.xy),55.);
  vec2 wind=air.xy/max(.01,length(air.xy)),crosswind=vec2(-wind.y,wind.x);
  float lift=(1.9+3.8*b)*(.78+.48*air.z);
  float life=mix(2.*lift/9.81,1.25+1.85*c,mist);
  if(submerged>.5||t<=0.||t>=life)return;
  float age=t/life;
  float travel=gust*(mist>.5?.59*(t-.46*(1.-exp(-t/.46))):(.10*t+.09*t*t));
  float height=mist>.5?(.65+1.2*b)*(1.-exp(-2.6*t))+.52*t*(.4+c):lift*t-4.905*t*t;
  vec2 side=crosswind*((a-.5)*2.5+(2.*d-1.)*(.25+1.2*t));
  vec2 xz=launch.xz+side+wind*(travel+.85*(c-.5));
  world=vec3(xz.x,launch.y+.035+height,xz.y);
  float distanceFade=1.-smoothstep(${sprayRange-25}.,${sprayRange}.,length(cameraPosition-launch.xyz));
  if(distanceFade<=0.)return;
  vec3 center=(viewMatrix*vec4(world,1.)).xyz;
  float depth=-center.z;
  float radius=mist>.5?(.12+.22*d+t*(.18+.16*b))*(.75+.44*air.z):(.018+.055*c)*(.82+.3*air.z);
  vec3 major=normalize(vec3(wind.x,mist>.5?.12:(lift-9.81*t)/max(1.,gust*.23),wind.y));
  vec3 sideAxis=vec3(crosswind.x,0.,crosswind.y);
  float stretch=mist>.5?1.6+1.5*age:1.55+.7*b;
  float bound=2.5*radius*stretch;
  if(depth<max(.12,.45*bound)||abs(center.x)>depth/projectionMatrix[0][0]+bound*2.||
     abs(center.y)>depth/projectionMatrix[1][1]+bound*2.)return;
  mat3 basis=mat3(viewMatrix)*mat3(major*stretch,sideAxis,cross(major,sideAxis)*(mist>.5?.61:.82))*radius;
  vec3 px=vec3(1.,0.,center.x/depth)*basis*(.5*projectionMatrix[0][0]*viewport.x/depth);
  vec3 py=vec3(0.,1.,center.y/depth)*basis*(.5*projectionMatrix[1][1]*viewport.y/depth);
  float xx=dot(px,px),yy=dot(py,py),xy=dot(px,py);
  float sx=sqrt(xx+.22),shear=xy/sx,sy=sqrt(max(.001,yy+.22-shear*shear));
  gaussian=2.5*position.xy;
  vec2 off=vec2(sx*gaussian.x,shear*gaussian.x+sy*gaussian.y);
  gl_Position=rasterClip(projectionMatrix*vec4(center,1.));
  gl_Position.xy+=off*2./viewport*gl_Position.w;
  float coverage=sqrt(max(0.,xx*yy-xy*xy))/(sx*sy);
  opacity=coverage*air.z*distanceFade*smoothstep(0.,.09,age)*(1.-smoothstep(.36,1.,age))*
   smoothstep(.45*bound,2.*bound+.1,depth)*mix(.95,.44,mist);
 }`;

export class SeaSprayView{
 constructor(scene,uniforms,lighting,optics=null){
  this.field=new SeaSprayField();
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  for(const name of ['launch','air']){
   const attr=new T.InstancedBufferAttribute(new Float32Array(maxSpraySources*4),4,false,packetsPerSource);
   geometry.setAttribute(name,attr.setUsage(T.DynamicDrawUsage));
  }
  this.clock={value:0};
  const material=new T.ShaderMaterial({uniforms:{...uniforms,...(optics?{incidentBow:optics.incidentBow,solarDirection:optics.solarDirection}:{}),sprayTime:this.clock},transparent:true,
   depthTest:true,depthWrite:false,vertexShader:projectionGLSL(uniforms)+vertex,
   fragmentShader:lighting+(optics?dropletLightGLSL+'uniform vec3 solarDirection;':'')+`
    varying vec2 gaussian;
    flat varying vec3 world;
    flat varying float opacity,mist;
    uniform float marineFlash;
    void main(){
     float r=dot(gaussian,gaussian);
     float alpha=opacity*exp(-.64*r)*(1.-smoothstep(4.5,6.25,r));
     if(alpha<.004)discard;
     vec3 eyeRay=normalize(world-cameraPosition);
     float forward=pow(max(0.,dot(eyeRay,sunDirection)),mix(12.,4.,mist));
     vec3 sky=env(vec3(0.,1.,0.),1.);
     float visibility=cloudBeam(world);
     vec3 beam=max(0.,sunDirection.y)*sunColor*visibility;
     vec3 light=sky*(1.02+.24*(1.-mist))+beam*(.48+1.55*forward)+marineFlash*vec3(.66,.78,1.);
     ${optics?'light+=2.1*visibility*dropletBow(dot(eyeRay,solarDirection),mist,(world.y-cloudProjection.z)*.001);':''}
     gl_FragColor=vec4(light,clamp(alpha,0.,.92));
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`});
  this.mesh=new T.Mesh(geometry,material);
  this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.renderOrder=3.1;
  geometry.instanceCount=0;scene.add(this.mesh);
  this.write=(index,x,y,z,birth,wx,wz,strength,seed)=>{
   geometry.attributes.launch.setXYZW(index,x,y,z,birth-this.epoch);
   geometry.attributes.air.setXYZW(index,wx,wz,strength,seed);
  };
 }
 update(sea,camera){
  // Keep GPU ages precise even after long visits. Preserve the old epoch
  // whenever the cached source buffer is reused.
  const previous=this.epoch;
  this.epoch=Math.floor(sea.time);
  const count=this.field.update(sea,camera.position,this.write);
  const g=this.mesh.geometry;
  if(count===null)this.epoch=previous;
  else{
   g.instanceCount=count*packetsPerSource;
   if(count)for(const name of ['launch','air']){
    const a=g.attributes[name];
    a.clearUpdateRanges();a.addUpdateRange(0,count*4);a.needsUpdate=true;
   }
  }
  this.clock.value=sea.time-this.epoch;
  this.mesh.visible=g.instanceCount>0;
 }
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}

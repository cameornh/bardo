import {waterFadeGLSL} from './coastal-water-column.js';
import {volumeWidth} from './bounce-volume.js';
import * as T from 'three';
import {waveHeight} from './wave-surface.js';
import {SHADOW_GLSL} from './coastal-shadows.js';

// Four horizontal cross sections of the reflected ray field. Each channel
// carries irradiance, not geometry. Receivers interpolate at their own height.
export const heights=[.18,.62,1.55,3.5];
const grid=128;
const quadVertex=`
 varying vec2 uvScreen;
 void main(){uvScreen=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const field=`
 uniform vec3 bouncePatch; // centre XZ and width
 uniform float level;
 const vec4 layers=vec4(${heights.join(',')});
`;

// Use the beach's existing bed and curling water capture. Elsewhere use the
// same spectral bands and impulse rings as the visible water.
const normals=waveHeight+field+`
 varying vec2 uvScreen;
 uniform sampler2D shoreHeights;
 uniform vec2 causticOrigin;
 uniform bool beach;
 uniform vec3 sunDirection;
 ${SHADOW_GLSL}
 void main(){
  vec2 xz=bouncePatch.xy+(uvScreen-.5)*bouncePatch.z;
  float stepSize=bouncePatch.z/${grid}.;
  float h,wet=1.;
  if(beach){
   vec4 raw=texture2D(shoreHeights,(xz-causticOrigin)/36.+.5);
   vec2 levels=vec2(dot(raw.rg,vec2(256.,1.)),dot(raw.ba,vec2(256.,1.)))*(32./257.)-16.;
   h=levels.x;wet=smoothstep(.01,.10,h-levels.y);
  }else h=surfaceHeight(xz,stepSize);
  vec2 slope=vec2(dFdx(h),dFdy(h))/stepSize;
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  float c=max(0.,dot(sunDirection,n));
  vec3 p=vec3(xz.x,h,xz.y);
  float power=wet*sampleSunShadow(p,n)*c*(.02+.98*pow(1.-c,5.));
  gl_FragColor=vec4(.5+.5*n.xz,.5+.2*(h-level),power*6.);
 }`;
const launch=field+`
 uniform sampler2D waveMap;
 uniform vec3 sunDirection;
 varying vec4 flux;
 void main(){
  int i=gl_VertexID%(${grid*grid}),k=gl_VertexID/(${grid*grid});
  ivec2 cell=ivec2(i%${grid},i/${grid});
  vec4 src=texelFetch(waveMap,cell,0);
  vec2 slope=2.*src.xy-1.;
  vec3 n=vec3(slope.x,sqrt(max(0.,1.-dot(slope,slope))),slope.y);
  vec3 r=reflect(-sunDirection,n);
  float rise=layers[k]-(src.z-.5)*5.;
  vec2 uv=(vec2(cell)+.5)/${grid}.+r.xz*rise/(max(.05,r.y)*bouncePatch.z);
  gl_Position=vec4(uv*2.-1.,0.,1.);
  gl_PointSize=4.;
  flux=vec4(0.);
  if(r.y<=.05||rise<0.||src.a<=0.)gl_Position.x=2.;
  else flux[k]=src.a;
 }`;
const splat=`
 varying vec4 flux;
 void main(){vec2 q=(gl_PointCoord-.5)*4.;gl_FragColor=.32*exp(-dot(q,q))*flux;}`;

// Positions are reconstructed from the completed scene, including the
// transparent vegetation resolve. Never sample a prior frame's indirect light.
const common=`
 varying vec2 uvScreen;
 uniform sampler2D directMap,depthMap;
 uniform mat4 unproject;
 vec3 pointAt(vec2 uv){
  vec4 q=unproject*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
  return q.xyz/q.w;
 }`;
const gather=common+field+`
 uniform vec3 sunDirection,sunColor;
 uniform mat3 worldRotation;uniform mat4 projectionMatrix;
 uniform vec2 pixel;
 uniform sampler2D reflected;
 uniform bool water,hasVolume,terrainReady;
 uniform sampler2D shoreHeights;
 uniform vec2 causticOrigin;
 uniform highp sampler3D occupancy;
 uniform vec3 volumeOrigin;
 uniform int bounceCount;
 uniform vec4 bounceSite[8],bounceFlux[8],bounceAxis[8];
 // Keep the end cells out of the ray so surfaces do not shadow themselves.
 float visibility(vec3 a,vec3 b){
  // The island already captures the edited sand bed under the waves.
  // Test the light segment against that bed even outside the view.
  if(terrainReady&&dot(a-b,a-b)>.04){
   for(int k=1;k<=3;k++){
    vec3 p=mix(a,b,float(k)*.25);
    vec2 uv=(p.xz-causticOrigin)/36.+.5;
    if(any(greaterThan(abs(uv-.5),vec2(.499))))continue;
    float bed=dot(texture2D(shoreHeights,uv).ba,vec2(256.,1.))*(32./257.)-16.;
    if(p.y+.045<bed)return 0.;
   }
  }
  if(!hasVolume)return 1.;
  vec3 start=(a-volumeOrigin)/${volumeWidth},end=(b-volumeOrigin)/${volumeWidth};
  if(any(lessThan(max(start,end),vec3(0.)))||any(greaterThan(min(start,end),vec3(1.))))return 1.;
  float len=length(b-a);
  if(len<.24)return 1.;
  int count=min(40,1+int((len-.22)/.055));
  float occ=0.;
  for(int i=0;i<40;i++){
   if(i>=count)break;
   float t=mix(.11/len,1.-.11/len,(float(i)+.5)/float(count));
   vec3 v=mix(start,end,t);
   if(all(greaterThan(v,vec3(0.)))&&all(lessThan(v,vec3(1.))))occ=max(occ,texture(occupancy,v).r);
   if(occ>.52)return 0.;
  }
  return 1.-smoothstep(.12,.52,occ);
 }
 vec3 localDiffuse(vec3 p,vec3 n){
  vec3 result=vec3(0.);
  for(int i=0;i<8;i++){
   if(i>=bounceCount)break;
   if(bounceFlux[i].w>.5)continue;
   vec3 d=bounceSite[i].xyz-p;
   float q=dot(d,d)*bounceSite[i].w;
   if(q>8.)continue;
   vec3 l=d*inversesqrt(max(.000001,dot(d,d)));
   float amount=max(0.,dot(n,l))*max(0.,dot(-l,bounceAxis[i].xyz));
   if(amount>.001)result+=bounceFlux[i].rgb*amount*exp(-q)*visibility(p,bounceSite[i].xyz);
  }
  return result;
 }
 vec3 shorter(vec3 a,vec3 b){return dot(a,a)<dot(b,b)?a:b;}
 vec3 normalAt(vec2 uv,vec3 p){
  vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
  vec3 dx=shorter(pointAt(uv+x)-p,p-pointAt(uv-x));
  vec3 dy=shorter(pointAt(uv+y)-p,p-pointAt(uv-y));
  vec3 n=cross(dx,dy);
  return n*inversesqrt(max(1e-24,dot(n,n)));
 }
 vec3 fromWater(vec3 p,vec3 n){
  float h=p.y-level;
  vec2 q=(p.xz-bouncePatch.xy)/bouncePatch.z;
  float fade=1.-smoothstep(.35,.49,max(abs(q.x),abs(q.y)));
  float facing=max(0.,dot(n,sunDirection*vec3(1.,-1.,1.)));
  if(h<.015||h>4.||fade*facing<=0.)return vec3(0.);
  vec4 f=texture2D(reflected,q+.5);
  vec3 t=clamp((vec3(h)-layers.xyz)/(layers.yzw-layers.xyz),0.,1.);
  float energy=f.x+dot(f.yzw-f.xyz,t);
  if(energy<=0.)return vec3(0.);
  vec3 source=p+sunDirection*vec3(1.,-1.,1.)*(h/max(.1,sunDirection.y));
  return visibility(p,source)*sunColor*(energy/6.)*facing*fade*smoothstep(.015,.16,h)*(1.-smoothstep(3.5,4.,h));
 }
 void main(){
  vec2 uv=uvScreen;
  #ifdef DIFFUSE_FOOTPRINT
   // Reconstruct both endpoints at the centres of their depth texels.
   uv=(floor(uv/pixel)+.5)*pixel;
  #endif
  vec3 p=pointAt(uv);
  if(-p.z>40.||p.z>=0.){gl_FragColor=vec4(0.);return;}
  vec3 n=normalAt(uv,p),sum=vec3(0.);
  vec3 world=cameraPosition+worldRotation*p,wn=worldRotation*n;
  #ifdef DIFFUSE_FOOTPRINT
   // Neighbouring receivers integrate different parts of each annulus.
   // Fixed in time, so a paused scene never accumulates or shimmers.
   vec2 cell=floor(gl_FragCoord.xy);
   float angle=6.2831853*fract(52.982*fract(dot(cell,vec2(.06711056,.00583715))));
   vec2 arm=vec2(cos(angle),sin(angle));
   float jitter=fract(dot(cell,vec2(.24512233,.43015971)));
   float weight=0.;
  #else
   vec2 arm=vec2(1.,0.);
  #endif
  float reach=min(.39,1.45*projectionMatrix[1][1]/(-p.z));
  for(int i=0;i<16;i++){
   #ifdef DIFFUSE_FOOTPRINT
    float lo=float(i)/16.,hi=lo+.0625;
    float ring=hi*hi*hi*hi-lo*lo*lo*lo;
    float radius=sqrt(lo*lo*lo*lo+jitter*ring);
    vec2 v=uv+arm*vec2(pixel.x/pixel.y,1.)*reach*radius;
    v=(floor(v/pixel)+.5)*pixel;
   #else
    float s=(float(i)+.65)/16.;
    vec2 v=uv+arm*vec2(pixel.x/pixel.y,1.)*reach*s*s;
   #endif
   arm=mat2(-.737369,.675490,-.675490,-.737369)*arm;
   if(any(lessThan(v,pixel))||any(greaterThan(v,1.-pixel)))continue;
   vec3 b=pointAt(v),d=b-p;
   float d2=dot(d,d);
   if(d2<.000004||d2>9.)continue;
   vec3 l=d*inversesqrt(d2);
   float cosine=dot(n,l);
   if(cosine<.04)continue;
   bool blocked=false;
   #ifdef DIFFUSE_FOOTPRINT
    // Bias by a depth footprint and the separation of the surfaces.
    // A centimetre-sized foreground object can occlude a short path.
    float bias=2.*pixel.y*max(-p.z,-b.z)/projectionMatrix[1][1]+.04*sqrt(d2);
    int checks=radius*reach<.055?1:3;
   #else
    float bias=.035+.08*sqrt(d2);
    int checks=d2<.0625?1:3;
   #endif
   for(int j=1;j<=checks;j++){
    float t=checks==1?.5:float(j)*.25,z=mix(p.z,b.z,t);
    if(pointAt(mix(uv,v,t*b.z/z)).z>z+bias){blocked=true;break;}
   }
   if(blocked)continue;
   vec3 donor=normalAt(v,b);
   float emit=max(0.,dot(donor,-l));
   if(emit<.01)continue;
   vec3 flux=visibility(world,cameraPosition+worldRotation*b)*min(vec3(3.),texture2D(directMap,v).rgb);
   #ifdef DIFFUSE_FOOTPRINT
    // Project the annulus onto the emitter's tangent plane. The
    // annulus supplies the integration weight, but the emitting disk
    // is only one resolved texel. Conflating the two loses energy as
    // the sample budget decreases. The hemisphere bounds total flux.
    float scale=-2.*b.z/projectionMatrix[1][1];
    float area=scale*scale/max(.15,dot(donor,b)/b.z);
    float disk=area*pixel.y*pixel.y/3.14159265;
    float form=cosine*emit*ring*reach*reach*area/(d2+disk);
    sum+=flux*form;
    weight+=form;
   #else
    sum+=flux*cosine*emit/(1.+d2);
   #endif
  }
  #ifdef DIFFUSE_FOOTPRINT
   vec3 lit=sum/max(1.,weight);
  #else
   vec3 lit=sum*(2.3/16.);
  #endif
  if(bounceCount>0)lit+=localDiffuse(world,wn);
  if(water)lit+=fromWater(world,wn);
  gl_FragColor=vec4(lit*(1.-smoothstep(26.,40.,-p.z)),1./(1.-p.z));
 }`;
// Pool the interleaved directions on the small light buffer, before
// compositing. Reject disjoint surfaces using the projected pixel size.
// The centre's depth stays intact for the full-resolution resolve.
const integrate=`
 varying vec2 uvScreen;
 uniform sampler2D irradiance;
 uniform mat4 projectionMatrix;
 void main(){
  vec4 centre=texture2D(irradiance,uvScreen);
  if(centre.a<=0.){gl_FragColor=centre;return;}
  vec2 texel=1./vec2(textureSize(irradiance,0));
  float footprint=2.*texel.y*(1.-centre.a)/projectionMatrix[1][1];
  vec3 sum=vec3(0.);
  float weight=0.;
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
   vec2 d=vec2(i,j);
   vec4 b=texture2D(irradiance,uvScreen+texel*d);
   float dz=abs(b.a-centre.a)/max(.0005,b.a);
   float w=max(0.,1.-.115*dot(d,d))*(1.-smoothstep(2.*footprint,7.*footprint+.001,dz));
   sum+=b.rgb*w;
   weight+=w;
  }
  gl_FragColor=vec4(sum/weight,centre.a);
 }`;
const resolve=common+waterFadeGLSL+`
 uniform vec4 columnState;
 uniform sampler2D indirectMap;
 uniform float gain;
 void main(){
  vec3 c=texture2D(directMap,uvScreen).rgb;
  vec3 hit=pointAt(uvScreen);float z=-hit.z;
  if(z<40.){
   #ifdef COASTAL_RESOLVE
   // Reject disjoint light samples before interpolation. A filtered
   // depth at a rock edge can otherwise match neither surface.
   ivec2 size=textureSize(indirectMap,0);
   vec2 at=uvScreen*vec2(size)-.5;
   ivec2 cell=ivec2(floor(at));
   vec2 f=fract(at);
   vec4 b=vec4(0.);
   for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec4 tap=texelFetch(indirectMap,clamp(cell+ivec2(i,j),ivec2(0),size-1),0);
    float w=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y);
    w*=1.-smoothstep(.015,.12,abs(tap.a*(1.+z)-1.));
    b+=vec4(tap.rgb,1.)*w;
   }
   float match=1./max(.35,b.a);
   #else
   vec4 b=texture2D(indirectMap,uvScreen);
   float match=1.-smoothstep(.015,.12,abs(b.a*(1.+z)-1.));
   #endif
   float shade=1.-smoothstep(.12,1.25,dot(c,vec3(.2126,.7152,.0722)));
   if(columnState.w>.5)match*=1.-waterFade(length(hit));
   c+=gain*match*shade*b.rgb*sqrt(clamp(c*4.+.035,0.,1.));
  }
  gl_FragDepth=texture2D(depthMap,uvScreen).r;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

export class SurfaceBounce{
 constructor(view){
  const type=view.renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType;
  this.frame=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
  this.light=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
  this.waves=new T.WebGLRenderTarget(grid,grid,{type,depthBuffer:false});
  this.atlas=new T.WebGLRenderTarget(grid,grid,{depthBuffer:false});
  const empty=()=>({value:Array.from({length:8},()=>new T.Vector4())});
  const u=this.u={bounceCount:{value:0},bounceSite:empty(),bounceAxis:empty(),bounceFlux:empty(),
   occupancy:{value:null},terrainReady:{value:false},hasVolume:{value:false},volumeOrigin:{value:new T.Vector3()},...view.oceanView.uniforms,...view.shadowUniforms,
   directMap:{value:this.frame.texture},depthMap:{value:this.frame.depthTexture},
   indirectMap:{value:this.light.texture},unproject:{value:new T.Matrix4()},pixel:{value:new T.Vector2()},
   gain:view.shadowUniforms.bounceStrength,worldRotation:{value:new T.Matrix3()},
   bouncePatch:{value:new T.Vector3()},water:{value:false},level:{value:0},
   beach:{value:false},shoreHeights:{value:null},causticOrigin:{value:new T.Vector2()},
   waveMap:{value:this.waves.texture},reflected:{value:this.atlas.texture}};
  const tri=new T.BufferGeometry();
  tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const pass=(fragmentShader,opts={})=>{
   const mesh=new T.Mesh(tri,new T.ShaderMaterial({vertexShader:quadVertex,fragmentShader,uniforms:u,
    depthWrite:false,depthTest:false,...opts}));
   mesh.frustumCulled=false;return mesh;
  };
  this.normalPass=pass(normals);
  // Historical studio sessions keep their original sample pattern.
  const diffuse=view.spectralOptics!==false;
  this.gather=pass(gather,diffuse?{defines:{DIFFUSE_FOOTPRINT:1}}:{});
  if(diffuse){
   this.rawLight=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
   u.irradiance={value:this.rawLight.texture};
   this.integrate=pass(integrate);
  }
  this.resolve=pass(resolve,{defines:view.islandShore?{COASTAL_RESOLVE:1}:{},depthWrite:true,depthTest:true,depthFunc:T.AlwaysDepth});
  const g=new T.BufferGeometry();
  g.setDrawRange(0,4*grid*grid);
  this.rays=new T.Points(g,new T.ShaderMaterial({vertexShader:launch,fragmentShader:splat,uniforms:u,
   transparent:true,depthWrite:false,depthTest:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor}));
  this.rays.frustumCulled=false;
  this.size=new T.Vector2();
 }
 begin(r,island=false){
  this.output=r.getRenderTarget();
  const {x,y}=r.getDrawingBufferSize(this.size);
  this.frame.setSize(x,y);
  // Bound island cost independently of the drawing buffer. Keep full
  // workshop sampling density for thin carved details in small scenes.
  const scale=island?Math.min(1/3,300/x,200/y):Math.min(1/3,420/x,300/y);
  this.light.setSize(Math.ceil(x*scale),Math.ceil(y*scale));
  this.rawLight?.setSize(this.light.width,this.light.height);
  r.setRenderTarget(this.frame);
 }
 finish(view){
  const {camera,renderer:r,sea,garden}=view,u=this.u;
  const clear=r.autoClear;
  const volume=view.bounceVolume;
  u.hasVolume.value=!!volume?.previous.length;
  u.occupancy.value=u.hasVolume.value?volume.texture:null;
  if(u.hasVolume.value)u.volumeOrigin.value.copy(volume.origin);
  const coast=garden?.sunCaustics.uniforms;
  u.terrainReady.value=!!(coast?.causticDaylight.value&&coast.shoreHeights.value);
  if(u.terrainReady.value){
   u.causticOrigin.value.copy(coast.causticOrigin.value);
   u.shoreHeights.value=coast.shoreHeights.value;
  }
  u.water.value=!!(sea&&view.reflectPool&&u.sunDirection.value.y>.1&&(!garden||coast.causticDaylight.value>0));
  u.pixel.value.set(1/this.size.x,1/this.size.y);
  u.worldRotation.value.setFromMatrix4(camera.matrixWorld);
  u.unproject.value.copy(camera.projectionMatrixInverse);
  try{
   r.autoClear=false;
   if(u.water.value){
    u.beach.value=!!garden;u.level.value=sea.seaLevel;
    const width=garden?16:8;
    const center=garden?coast.causticOrigin.value:{x:Math.round(view.controls.target.x),y:Math.round(view.controls.target.z)};
    u.bouncePatch.value.set(center.x,center.y,width);
    u.causticOrigin.value.copy(center);u.shoreHeights.value=coast?.shoreHeights.value??null;
    r.setRenderTarget(this.waves);r.render(this.normalPass,camera);
    r.setRenderTarget(this.atlas);
    r.getContext().clearBufferfv(r.getContext().COLOR,0,zero);
    r.render(this.rays,camera);
   }
   r.setRenderTarget(this.rawLight??this.light);r.render(this.gather,camera);
   if(this.integrate){r.setRenderTarget(this.light);r.render(this.integrate,camera);}
   r.setRenderTarget(this.output);r.render(this.resolve,camera);
  }finally{r.setRenderTarget(this.output);r.autoClear=clear;}
 }
 dispose(){
  for(const target of [this.frame,this.light,this.atlas,this.waves])target.dispose();
  for(const obj of [this.normalPass,this.gather,this.resolve,this.rays])obj.material.dispose();
  this.rawLight?.dispose();this.integrate?.material.dispose();
  this.gather.geometry.dispose();this.rays.geometry.dispose();
 }
}
const zero=new Float32Array(4);

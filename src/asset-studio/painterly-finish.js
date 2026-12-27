import * as T from 'three';
import {bindHotSightline,thermalFinishGLSL} from './thermal-finish.js';

const controls=[
 ['anisotropy','Anisotropic smoothing',0,100,0,'%'],['flowRadius','Smoothing radius',1,16,6,' px'],
 ['kuwahara','Kuwahara',0,100,0,'%'],['sectorRadius','Variance window radius',1,12,5,' px'],
 ['brush','Depth-guided oil paint',0,100,0,'%'],['brushSize','Brush size',2,24,9,' px']
];
export const painterlyControls='<fieldset><legend>Painterly effects</legend>'+controls.map(([key,label,min,max,initial])=>
 `<label for="studio-${key}">${label}<output for="studio-${key}" id="studio-${key}-value"></output><input id="studio-${key}" type="range" min="${min}" max="${max}" value="${initial}"></label>`).join('')+'</fieldset>';
export const livePainterlyDefaults=Object.freeze({anisotropy:50,flowRadius:16,kuwahara:35,sectorRadius:2,brush:60,brushSize:5});
export function bindPainterly($,params,defaults={}){
 const settings={};
 for(const [key,,min,max,fallback,unit] of controls){
  const initial=defaults[key]??fallback;
  const input=$(key),specified=params.get(key);
  const n=specified===null?initial:Number(specified);
  input.value=Number.isFinite(n)?Math.min(max,Math.max(min,n)):initial;
  input.oninput=()=>{settings[key]=input.valueAsNumber;$(key+'-value').textContent=input.value+unit;};
  input.onchange=()=>{input.oninput();const url=new URL(location.href);
   if(settings[key]===initial)url.searchParams.delete(key);else url.searchParams.set(key,input.value);
   history.replaceState(history.state,'',url);};
  input.oninput();
 }
 return settings;
}

const vertexShader='varying vec2 uvScreen;void main(){uvScreen=position.xy*.5+.5;gl_Position=vec4(position,1.);}';
const common=`varying vec2 uvScreen;uniform sampler2D image,structure;uniform vec2 pixel;
 uniform float strength,radius;
 vec3 color(vec2 uv){return texture2D(image,uv).rgb;}
 vec2 tangentAt(vec2 uv){
  vec2 d=texture2D(structure,uv).rg*2.-1.;
  #ifdef ISLAND_FINISH
   // The bisector between +X and d is the half-angle tangent. Use
   // the complementary form near -X to avoid subtracting equal values.
   float m=length(d)+abs(d.x);
   if(m<1.e-8)return vec2(1.,0.);
   return normalize(d.x>=0.?vec2(m,d.y):vec2(abs(d.y),d.y<0.?-m:m));
  #else
   float angle=.5*atan(d.y,d.x);return vec2(cos(angle),sin(angle));
  #endif
 }`;
const tensor=common+`
 void main(){
  // Smooth a color structure tensor, then store its double-angle tangent.
  // Opposite edge directions interpolate identically in this representation.
  vec3 t=vec3(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 q=uvScreen+pixel*2.*vec2(i,j);
   vec3 gx=color(q+vec2(pixel.x,0.))-color(q-vec2(pixel.x,0.));
   vec3 gy=color(q+vec2(0.,pixel.y))-color(q-vec2(0.,pixel.y));
   float weight=float((2-abs(i))*(2-abs(j)));
   t+=weight*vec3(dot(gx,gx),dot(gy,gy),dot(gx,gy));
  }
  vec2 direction=vec2(t.y-t.x,-2.*t.z)/max(.0002,t.x+t.y);
  gl_FragColor=vec4(.5+.5*direction,length(direction),1.);
 }`;
const smooth=common+`
 void collect(vec2 offset,float spatial,vec3 center,inout vec3 sum,inout float weights){
  vec3 sampleColor=color(uvScreen+offset*pixel),delta=sampleColor-center;
  float weight=spatial*exp(-dot(delta,delta)*28.);
  sum+=weight*sampleColor;weights+=weight;
 }
 void main(){
  vec4 base=texture2D(image,uvScreen);vec2 t=tangentAt(uvScreen),n=vec2(-t.y,t.x);
  float coherence=texture2D(structure,uvScreen).b;
  vec3 sum=base.rgb;float weights=1.;
  for(int j=1;j<=4;j++){
   float f=float(j)/4.,s=exp(-2.*f*f);
   for(int signIndex=0;signIndex<2;signIndex++){
    float along=f*radius*(signIndex==0?-1.:1.);
    vec2 mid=tangentAt(uvScreen+t*along*.5*pixel);
    if(dot(t,mid)<0.)mid=-mid;
    collect(along*normalize(t+mid),s,base.rgb,sum,weights);
    collect(along*n*mix(.85,.15,coherence),s*.65,base.rgb,sum,weights);
   }
  }
  gl_FragColor=vec4(mix(base.rgb,sum/weights,strength),base.a);
 }`;
// Metal can compile nested loops with dynamic quadrant indices into a
// branch per sample per quadrant. Resolve the same 49 taps up front, in
// the same order. The two center axes belong to both adjacent quadrants.
function fixedQuadrants(){
 let taps='';
 for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
  const rgb=x||y?`color(uvScreen+vec2(${x}.,${y}.)*pixel*radius/3.)`:'base.rgb';
  taps+=`{vec3 c=${rgb};`;
  for(let k=0;k<4;k++)if((k%2?x>=0:x<=0)&&(k<2?y<=0:y>=0))
   taps+=`sums[${k}]+=c;squares[${k}]+=c*c;`;
  taps+='}\n';
 }
 return taps;
}
const kuwahara=common+`
 void main(){
  vec4 base=texture2D(image,uvScreen);
  vec3 sums[4],squares[4];
  for(int k=0;k<4;k++){sums[k]=vec3(0.);squares[k]=vec3(0.);}
  #ifdef ISLAND_FINISH
   ${fixedQuadrants()}
  #else
  for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){
   vec3 c=color(uvScreen+vec2(x,y)*pixel*radius/3.);
   for(int k=0;k<4;k++){
    if(((k%2==0)?x<=0:x>=0)&&((k<2)?y<=0:y>=0)){sums[k]+=c;squares[k]+=c*c;}
   }
  }
  #endif
  vec3 pigment=vec3(0.);float total=0.;
  for(int k=0;k<4;k++){
   vec3 mean=sums[k]/16.,v=max(vec3(0.),squares[k]/16.-mean*mean);
   float w=1./(1.+pow(dot(v,vec3(1.))*1800.,2.));
   pigment+=mean*w;total+=w;
  }
  gl_FragColor=vec4(mix(base.rgb,pigment/total,strength),base.a);
 }`;
const paint=common+thermalFinishGLSL+`
 uniform sampler2D depthMap;uniform vec2 clipPlanes;
 #ifdef ISLAND_FINISH
 uniform sampler2D sourceImage;
 // Compare eye depths on a cross instead of using a 2x2 derivative
 // quad. At occlusions retain the original narrow foreground contour.
 float occlusionEdge(float z){
  vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
  vec4 d=vec4(texture2D(depthMap,uvScreen+x).r,texture2D(depthMap,uvScreen-x).r,
              texture2D(depthMap,uvScreen+y).r,texture2D(depthMap,uvScreen-y).r);
  vec4 delta=abs((1.-d+d*clipPlanes.x/clipPlanes.y)*(z/clipPlanes.x)-1.);
  return smoothstep(.05,.26,max(max(delta.x,delta.y),max(delta.z,delta.w)));
 }
 #endif
 uniform mat4 inverseProjection,cameraWorld,worldToClip;
 uniform float focalPixels;
 float eye(float d){return clipPlanes.x/((1.-d)+d*clipPlanes.x/clipPlanes.y);}
 vec3 worldAt(vec2 uv,float d){
  vec4 v=inverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);
  return (cameraWorld*vec4(v.xyz/v.w,1.)).xyz;
 }
 vec3 hashCell(vec2 cell){
  vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yzz)*p.zyx);
 }
 vec3 layer(vec3 pos,vec3 normal,vec3 u,vec3 v,vec3 axis,float cell,float mpp,bool sky,vec3 base){
  vec2 at=vec2(dot(pos,u),dot(pos,v))/cell,grid=floor(at);
  float best=-1.;vec3 paintColor=base;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   vec2 tile=grid+vec2(x,y);vec3 noise=hashCell(tile);
   vec2 delta=(tile+.22+.56*noise.xy-at)*cell;
   vec3 off=u*delta.x+v*delta.y;off-=axis*dot(normal,off)/dot(normal,axis);
   vec3 world=pos+off+(sky?cameraWorld[3].xyz:vec3(0.));
   vec4 clip=worldToClip*vec4(world,1.);if(clip.w<=0.)continue;
   vec2 uv=.5+.5*clip.xy/clip.w;
   if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))continue;
   vec2 dp=(uvScreen-uv)/pixel/(cell/mpp);
   #ifdef ISLAND_FINISH
    // Coverage is zero past 1.38 along and .55 across a stroke.
    if(dot(dp,dp)>2.25||best>=.70+.30*noise.z)continue;
   #endif
   float dz=texture2D(depthMap,uv).r;
   if(sky!=(dz>=.9999999))continue;
   if(!sky&&abs(eye(dz)-clip.w)>max(.035,clip.w*.009+cell*.32))continue;
   float coherence=texture2D(structure,uv).b;
   vec2 t=tangentAt(uv);
   vec2 fallback=vec2(cos(noise.z*2.2-.8),sin(noise.z*2.2-.8));
   if(dot(t,fallback)<0.)fallback=-fallback;
   t=normalize(mix(fallback,t,smoothstep(.12,.72,coherence)));
   float along=dot(dp,t)/(1.06+.32*noise.y);
   float across=dot(dp,vec2(-t.y,t.x))+.14*(noise.x-.5)*along*along;
   float taper=sqrt(max(0.,1.-along*along));
   float edge=.42*taper*(.91+.09*cos(along*12.+noise.z*5.))-abs(across);
   float coverage=smoothstep(-.06,.08,edge)*(1.-smoothstep(.83,1.,abs(along)));
   float order=coverage*(.70+.30*noise.z);
   if(order>best){
    best=order;
    float ridge=.023*cos(across*34.+noise.y*4.+.8*along)*taper;
    paintColor=mix(base,color(uv)*(1.+ridge),coverage);
   }
  }
  return paintColor;
 }
 void main(){
  vec4 base=texture2D(image,uvScreen);float raw=texture2D(depthMap,uvScreen).r;
  bool sky=raw>=.9999999;vec3 pos=worldAt(uvScreen,raw);
  if(sky)pos=normalize(pos-cameraWorld[3].xyz)*256.;
  float z=sky?256.*dot(normalize(pos),-cameraWorld[2].xyz):eye(raw);
  float mpp=max(.000001,z/focalPixels);
  vec3 n=cross(dFdx(pos),dFdy(pos));
  vec3 viewNormal=sky?normalize(pos):normalize(pos-cameraWorld[3].xyz);
  if(dot(n,n)<1.e-18||length(dFdx(pos))>mpp*12.||length(dFdy(pos))>mpp*12.)n=viewNormal;
  n=normalize(n);vec3 a=abs(n);
  vec3 axis=a.x>a.y&&a.x>a.z?vec3(1,0,0):a.y>a.z?vec3(0,1,0):vec3(0,0,1);
  vec3 u=axis.yzx,v=axis.zxy;
  float brushRadius=radius,paintStrength=strength;
  #ifdef HOT_AIR_FINISH
   float heat=hotSightline(uvScreen);
   brushRadius+=max(0.,10.*displayPixel-radius)*heat;
   paintStrength+=max(0.,.60-strength)*heat;
  #endif
  float level=log2(max(.000001,brushRadius*mpp*mix(.74,1.35,smoothstep(3.,130.,z))));
  float cell=exp2(floor(level));
  vec3 fine=layer(pos,n,u,v,axis,cell,mpp,sky,base.rgb);
  vec3 broad=layer(pos,n,u,v,axis,2.*cell,mpp,sky,base.rgb);
  vec3 result=mix(base.rgb,mix(fine,broad,smoothstep(0.,1.,fract(level))),paintStrength);
  #ifdef ISLAND_FINISH
   float edge=occlusionEdge(eye(raw));
   if(edge>0.){
    vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
    vec3 crossColor=texture2D(sourceImage,uvScreen+x).rgb+texture2D(sourceImage,uvScreen-x).rgb
     +texture2D(sourceImage,uvScreen+y).rgb+texture2D(sourceImage,uvScreen-y).rgb;
    // A compact reconstruction for subpixel edges before the selected
    // final antialiasing pass. Keep most of a one-pixel strand intact.
    vec3 contour=texture2D(sourceImage,uvScreen).rgb*.72+.07*crossColor;
    result=mix(result,contour,edge*.86);
   }
  #endif
  gl_FragColor=vec4(result,base.a);
 }`;
const present=`varying vec2 uvScreen;uniform sampler2D image,depthMap;
 void main(){gl_FragDepth=texture2D(depthMap,uvScreen).r;gl_FragColor=texture2D(image,uvScreen);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`;

export class PainterlyFinish{
 constructor(island=false){
  this.camera=new T.Camera();this.size=new T.Vector2();
  this.tri=new T.BufferGeometry();
  this.tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const u=this.u={pixel:{value:new T.Vector2()},clipPlanes:{value:new T.Vector2()}};
  for(const k of ['image','structure','sourceImage','depthMap','strength','radius','focalPixels','inverseProjection','cameraWorld','worldToClip'])u[k]={value:null};
  u.worldToClip.value=new T.Matrix4();
  const pass=(name,fragmentShader,opts={})=>{
   const mesh=new T.Mesh(this.tri,new T.ShaderMaterial({name,uniforms:u,vertexShader,fragmentShader,defines:island?{ISLAND_FINISH:1}:{},
    blending:T.NoBlending,depthTest:false,depthWrite:false,toneMapped:false,...opts}));
   mesh.frustumCulled=false;return mesh;
  };
  this.tensor=pass('Brush orientation',tensor);this.smooth=pass('Anisotropic smoothing',smooth);
  this.kuwahara=pass('Kuwahara quadrants',kuwahara);this.paint=pass('Depth-guided brush strokes',paint);
  this.present=pass('Present scene color and depth',present,{toneMapped:true,depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth});
 }
 begin(renderer){
  const {x,y}=renderer.getDrawingBufferSize(this.size);
  this.frame??=new T.WebGLRenderTarget(x,y,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
   depthTexture:new T.DepthTexture(x,y,T.UnsignedIntType)});
  this.frame.setSize(x,y);renderer.setRenderTarget(this.frame);
 }
 presentScene(renderer,camera){
  this.u.image.value=this.frame.texture;this.u.depthMap.value=this.frame.depthTexture;
  renderer.render(this.present,camera);
 }
 draw(renderer,camera,s,depth,hotPaths=null){
  const brushing=!!(s.brush||hotPaths)&&!!depth;
  if(renderer.getRenderTarget()||!(s.anisotropy||s.kuwahara||brushing))return;
  const {x:w,y:h}=renderer.getDrawingBufferSize(this.size),u=this.u,ratio=renderer.getPixelRatio();
  if(this.image?.image.width!==w||this.image.image.height!==h){
   this.image?.dispose();this.image=new T.FramebufferTexture(w,h);
   this.image.minFilter=this.image.magFilter=T.LinearFilter;
  }
  renderer.copyFramebufferToTexture(this.image);u.pixel.value.set(1/w,1/h);
  const clear=renderer.autoClear;renderer.autoClear=false;let input=this.image,slot=0;
  const run=(pass,amount,radius,last)=>{
   u.strength.value=amount/100;u.radius.value=radius*ratio;u.image.value=input;
   let output=null;
   if(!last){this.buffers??=[];output=this.buffers[slot]??=new T.WebGLRenderTarget(w,h,{depthBuffer:false});
    slot=1-slot;output.setSize(w,h);}
   renderer.setRenderTarget(output);renderer.render(pass,this.camera);if(output)input=output.texture;
  };
  try{
   if(s.anisotropy||brushing){
    this.flow??=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
    this.flow.setSize(Math.ceil(w/2),Math.ceil(h/2));u.image.value=input;
    renderer.setRenderTarget(this.flow);renderer.render(this.tensor,this.camera);u.structure.value=this.flow.texture;
   }
   if(s.anisotropy)run(this.smooth,s.anisotropy,s.flowRadius,!s.kuwahara&&!brushing);
   if(s.kuwahara)run(this.kuwahara,s.kuwahara,s.sectorRadius,!brushing);
   if(brushing){
    bindHotSightline(this.paint,hotPaths,camera,depth,ratio);
    u.sourceImage.value=this.image;u.depthMap.value=depth;u.clipPlanes.value.set(camera.near,camera.far);
    u.inverseProjection.value=camera.projectionMatrixInverse;u.cameraWorld.value=camera.matrixWorld;
    u.worldToClip.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    u.focalPixels.value=.5*h*camera.projectionMatrix.elements[5];
    run(this.paint,s.brush,s.brushSize,true);
   }
  }finally{renderer.setRenderTarget(null);renderer.autoClear=clear;}
 }
 dispose(){
  for(const mesh of [this.tensor,this.smooth,this.kuwahara,this.paint,this.present])mesh.material.dispose();
  this.tri.dispose();for(const t of [this.image,this.flow,this.frame,...this.buffers??[]])t?.dispose();
 }
}

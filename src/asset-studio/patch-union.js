import {thermalFinishGLSL} from './thermal-finish.js';
import {
 BufferGeometry, Camera, DataTexture, Float32BufferAttribute, FramebufferTexture,
 GLSL3, Mesh, NearestFilter, NoBlending, RedIntegerFormat, RGBAIntegerFormat, ShaderMaterial,
 UnsignedIntType, Vector2, WebGLRenderTarget
} from 'three';
import {ColorPatches} from './color-patches.js';

export const patchUnionControls=`<fieldset><legend>Color patch union</legend>
 <label>Smooth union radius <output id="studio-patch-radius-value"></output><input id="studio-patch-radius" type="range" min="0" max="88" step="1"></label>
 <label>Adjacent color tolerance <output id="studio-patch-tolerance-value"></output><input id="studio-patch-tolerance" type="range" min="0" max="64" step="1" value="12" title="Maximum difference in each display RGB channel between neighboring pixels"></label>
 <label><input type="checkbox" id="studio-patch-compare"> Compare union on right</label></fieldset>`;
export function bindPatchUnion($,initialRadius=0,initialTolerance=12){
 const settings={};
 for(const [key,initial,unit] of [['radius',initialRadius,' px'],['tolerance',initialTolerance,' / 255']]){
  const input=$('patch-'+key);input.value=initial;
  input.oninput=()=>{settings[key]=input.valueAsNumber;$('patch-'+key+'-value').textContent=input.value+unit;};
  input.oninput();
 }
 $('patch-compare').onchange=()=>{settings.compare=$('patch-compare').checked;};
 return settings;
}

const vertexShader='void main(){gl_Position=vec4(position,1.);}';
const expandRunsShader=`
 uniform highp usampler2D owners,runIds,runs;
 layout(location=0) out highp uvec4 row;
 uint owner(int x,int y){return texelFetch(owners,ivec2(x,y),0).r;}
 uint offset(int x,int p){return x>=0&&abs(x-p)<=120?uint(x-p+128):0u;}
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),sz=textureSize(owners,0);
  int i=int(texelFetch(runIds,p,0).r),x=p.x,y=p.y;
  uvec4 run=texelFetch(runs,ivec2(i%sz.x,i/sz.x),0);
  int l=int(run.y&65535u)-1,ll=int(run.y>>16u)-1;
  int r=int(run.z&65535u)-1,rr=int(run.z>>16u)-1;
  bool same=l>=0&&r>=0&&owner(l,y)==owner(r,y);
  bool left=l>=0&&(r<0||x-l<=r-x);
  int a=left?l:r,bl=left||same?ll:l,br=!left||same?rr:r;
  int b=bl>=0&&(br<0||x-bl<=br-x)?bl:br,alt=same?(left?r:l):-1;
  int x0=max(x-2,0),x1=min(x+2,sz.x-1),y0=max(y-2,0),y1=min(y+2,sz.y-1);
  int tl=int(owner(x0,y1)==run.x),tr=int(owner(x1,y1)==run.x);
  int lowLeft=int(owner(x0,y0)==run.x),lowRight=int(owner(x1,y0)==run.x);
  int nx=tr+lowRight-tl-lowLeft+int(owner(x1,y)==run.x)-int(owner(x0,y)==run.x);
  int ny=tr+tl-lowRight-lowLeft+int(owner(x,y1)==run.x)-int(owner(x,y0)==run.x);
  row=uvec4(run.x,a<0?0u:owner(a,y),uint(nx+3)|(uint(ny+3)<<3u),
   (run.w<<24u)|(offset(alt,x)<<16u)|(offset(b,x)<<8u)|offset(a,x));
 }`;

function integerTexture(data,w,h,rgba=false){
 const tex=new DataTexture(data,w,h,rgba?RGBAIntegerFormat:RedIntegerFormat,UnsignedIntType);
 tex.internalFormat=rgba?'RGBA32UI':'R32UI';tex.needsUpdate=true;return tex;
}

export const patchResolveShader=thermalFinishGLSL+`
 uniform sampler2D image;
 uniform highp usampler2D rows;
 uniform float radius,tolerance;uniform bool compare;
 struct Site{float d2;uint id;ivec2 delta;};
 float squaredDistance(ivec2 delta){
  // Distance to the actual face or corner of a unit pixel square.
  vec2 d=max(abs(vec2(delta))-.5,0.);return dot(d,d);
 }
 void offer(ivec2 delta,uint id,uint owner,inout Site a,inout Site b){
  if(id==0u||id==owner)return;
  float d2=squaredDistance(delta);
  if(d2<a.d2){
   if(id!=a.id)b=a;
   a=Site(d2,id,delta);
  }else if(id!=a.id&&d2<b.d2)b=Site(d2,id,delta);
 }
 int offsetAt(uint packedValue,uint bit){return int((packedValue>>bit)&255u)-128;}
 void gather(ivec2 p,int dy,uint owner,inout Site a,inout Site b){
  int y=p.y+dy;if(y<0||y>=textureSize(rows,0).y)return;
  uvec4 row=texelFetch(rows,ivec2(p.x,y),0);
  offer(ivec2(0,dy),row.x,owner,a,b);
  int dx=offsetAt(row.w,0u);if(dx!= -128)offer(ivec2(dx,dy),row.y,owner,a,b);
  dx=offsetAt(row.w,8u);if(dx!= -128)offer(ivec2(dx,dy),texelFetch(rows,ivec2(p.x+dx,y),0).x,owner,a,b);
 }
 float smoothMinimum(float a,float b,float k){
  float h=max(0.,1.-abs(a-b)/k);return min(a,b)-.25*k*h*h;
 }
 vec2 inward(uint code){
  vec2 n=vec2(int(code&7u)-3,int(code>>3u)-3);
  return n*inversesqrt(max(dot(n,n),.01));
 }
 void notchSite(ivec2 p,ivec2 delta,uint normalCode,Site first,vec2 firstNormal,inout Site second){
  float d2=squaredDistance(delta);
  if(d2>=second.d2)return;
  vec2 v=vec2(delta),chord=vec2(delta-first.delta),n=inward(normalCode);
  // On opposite sides of an inward corner the two normals point away
  // from one another across the gap. A convex or straight rim fails this
  // test, even when its rasterized contour has a one-pixel staircase.
  if(dot(n-firstNormal,chord)<=.56*length(chord)||dot(n,firstNormal)>.91||dot(n,v)<.13*length(v))return;
  ivec2 midpoint=p+ivec2(round(.5*vec2(first.delta+delta)));
  if(dot(n,firstNormal)>.4&&texelFetch(rows,midpoint,0).x==first.id){
   // A visible lobe can hide the normal foot of the other lobe. Walk a
   // few pixels along that contour and verify a chord through the gap.
   vec2 tangent=vec2(-n.y,n.x);
   ivec2 side=ivec2(round(tangent*sign(dot(tangent,chord))*min(6.,radius*.18)));
   delta+=side;
   ivec2 q=p+delta;
   if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,textureSize(rows,0))))return;
   midpoint=p+ivec2(round(.5*vec2(first.delta+delta)));
   if(texelFetch(rows,q,0).x!=first.id||texelFetch(rows,midpoint,0).x==first.id)return;
   d2=squaredDistance(delta);
   if(d2>=second.d2)return;
  }
  second=Site(d2,first.id,delta);
 }
 void notchRow(ivec2 p,int dy,Site first,vec2 firstNormal,inout Site second){
  int y=p.y+dy;if(y<0||y>=textureSize(rows,0).y)return;
  uvec4 row=texelFetch(rows,ivec2(p.x,y),0);
  if(row.x==first.id)notchSite(p,ivec2(0,dy),row.z,first,firstNormal,second);
  if(row.y==first.id){
   int dx=offsetAt(row.w,0u);
   if(dx!= -128)notchSite(p,ivec2(dx,dy),texelFetch(rows,ivec2(p.x+dx,y),0).z,first,firstNormal,second);
   dx=offsetAt(row.w,16u);
   if(dx!= -128)notchSite(p,ivec2(dx,dy),texelFetch(rows,ivec2(p.x+dx,y),0).z,first,firstNormal,second);
  }else{
   int dx=offsetAt(row.w,8u);
   if(dx!= -128){
    uvec4 candidate=texelFetch(rows,ivec2(p.x+dx,y),0);
    if(candidate.x==first.id)notchSite(p,ivec2(dx,dy),candidate.z,first,firstNormal,second);
   }
  }
 }
 uint sizeCode(ivec2 p){return texelFetch(rows,p,0).w>>24u;}
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  if(radius<=0.||(compare&&p.x<textureSize(rows,0).x/2))discard;
  uvec4 here=texelFetch(rows,p,0);
  uint receiver=here.x,receiverSize=here.w>>24u;
  float localRadius=radius;
  #ifdef HOT_AIR_FINISH
   localRadius=min(119.,radius+2.5*displayPixel*hotSightline(gl_FragCoord.xy/vec2(textureSize(rows,0))));
  #endif
  float k=min(localRadius,2.*sqrt(exp2(float(receiverSize)/8.)-1.));
  float possible=.25*k+.5;
  Site first=Site(1.e10,0u,ivec2(0)),second=first;
  gather(p,0,receiver,first,second);
  int j=1;
  // Establish the closest patch before spending time searching for a
  // partner. No polynomial union can move a boundary farther than k/4.
  for(;float(j)-.5<=min(possible,sqrt(first.d2));j++){
   gather(p,j,receiver,first,second);gather(p,-j,receiver,first,second);
  }
  if(first.d2>possible*possible)discard;
  uvec4 firstPixel=texelFetch(rows,p+first.delta,0);
  uint firstSize=firstPixel.w>>24u;

  k=min(k,2.*sqrt(exp2(float(firstSize)/8.)-1.));
  float firstD=sqrt(first.d2);
  if(firstD>.25*k+.5)discard;
  // Invert the smooth minimum at half coverage to bound the other site.
  float reach=min(k+1.,firstD+k-2.*sqrt(max(0.,k*(firstD-.5))));
  for(;float(j)-.5<=min(reach,sqrt(second.d2));j++){
   gather(p,j,receiver,first,second);gather(p,-j,receiver,first,second);
  }
  float field=1.e5;
  vec2 u=vec2(first.delta),v=vec2(second.delta);
  if(second.id!=0u&&dot(u,v)<.985*length(u)*length(v)){
   uint otherSize=sizeCode(p+second.delta);
   bool joins=receiverSize>=max(firstSize,otherSize);
   // A narrow gap can be smaller than both shapes it separates. Matching
   // pigments on opposing sides can close that gap in either color polarity.
   if(!joins&&dot(vec2(first.delta),vec2(second.delta))<=0.){
    vec3 difference=abs(texelFetch(image,p+first.delta,0).rgb-texelFetch(image,p+second.delta,0).rgb);
    joins=max(max(difference.r,difference.g),difference.b)<=tolerance;
   }
   if(joins){
    float pairK=min(k,2.*sqrt(exp2(float(otherSize)/8.)-1.));
    field=smoothMinimum(firstD,sqrt(second.d2),pairK);
   }
  }
  // Touching lobes share one ID. Use the direction of their visible
  // contours to recover the two sides of the reentrant corner.
  if(field>-.5&&receiverSize>=firstSize){
   Site branch=Site(1.e10,0u,ivec2(0));
   vec2 normal=inward(firstPixel.z);
   float fullReach=firstD+k-2.*sqrt(k*(firstD+.5));
   for(int dy=0;float(dy)-.5<=min(reach,sqrt(branch.d2));dy++){
    notchRow(p,dy,first,normal,branch);if(dy>0)notchRow(p,-dy,first,normal,branch);
    if(branch.d2<=fullReach*fullReach&&firstD+.5<.25*k)break;
   }
   if(branch.id!=0u)field=min(field,smoothMinimum(firstD,sqrt(branch.d2),k));
  }
  if(field>=.5)discard;
  float coverage=1.-smoothstep(-.5,.5,field);
  vec4 original=texelFetch(image,p,0),pigment=texelFetch(image,p+first.delta,0);
  // Only antialias the new zero contour. An occupied neck takes its nearest
  // source pigment and every untouched pixel stays in the original buffer.
  gl_FragColor=mix(original,pigment,coverage);
 }`;

export class PatchUnion {
 constructor(){
  this.patches=new ColorPatches();this.size=new Vector2();this.camera=new Camera();
  const tri=new BufferGeometry();
  tri.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.u={image:{value:null},rows:{value:null},radius:{value:18},tolerance:{value:0},compare:{value:false}};
  this.mesh=new Mesh(tri,new ShaderMaterial({name:'Connected patch SDF union',uniforms:this.u,
   vertexShader,fragmentShader:patchResolveShader,
   depthTest:false,depthWrite:false,blending:NoBlending,toneMapped:false}));
  this.prep={owners:{value:null},runIds:{value:null},runs:{value:null}};
  this.expandMesh=new Mesh(tri,new ShaderMaterial({name:'Color patch contour preparation',
   glslVersion:GLSL3,uniforms:this.prep,vertexShader,fragmentShader:expandRunsShader,
   depthTest:false,depthWrite:false,blending:NoBlending,toneMapped:false}));
  this.mesh.frustumCulled=this.expandMesh.frustumCulled=false;
 }
 draw(renderer,settings){
  if(!settings.radius||renderer.getRenderTarget())return;
  const {x:w,y:h}=renderer.getDrawingBufferSize(this.size);
  if(!w||!h)return;
  if(w!==this.patches.width||h!==this.patches.height){
   this.disposeBuffers();
   this.patches.resize(w,h);this.bytes=new Uint8Array(w*h*4);
   this.image=new FramebufferTexture(w,h);
   this.image.minFilter=this.image.magFilter=NearestFilter;
   this.target=new WebGLRenderTarget(w,h,{format:RGBAIntegerFormat,type:UnsignedIntType,internalFormat:'RGBA32UI',
    minFilter:NearestFilter,magFilter:NearestFilter,depthBuffer:false,stencilBuffer:false});
   renderer.setRenderTarget(this.target);
   const gl=renderer.getContext();
   this.gpuExpansion=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
   renderer.setRenderTarget(null);
   this.u.image.value=this.image;
   if(this.gpuExpansion){
    this.prep.owners.value=integerTexture(this.patches.labels,w,h);
    this.prep.runIds.value=integerTexture(this.patches.runIds,w,h);
    this.u.rows.value=this.target.texture;
   }else{this.target.dispose();this.target=null;}
  }
  const gl=renderer.getContext();
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,this.bytes);
  this.patches.build(this.bytes,w,h,settings.tolerance);
  renderer.copyFramebufferToTexture(this.image);
  const clear=renderer.autoClear;renderer.autoClear=false;
  try{
   if(this.gpuExpansion){
    const {owners,runIds,runs}=this.prep;
    owners.value.needsUpdate=runIds.value.needsUpdate=true;
    if(runs.value?.image.data!==this.patches.runData){
     runs.value?.dispose();runs.value=integerTexture(this.patches.runData,w,this.patches.runHeight,true);
    }
    runs.value.needsUpdate=true;
    renderer.setRenderTarget(this.target);
    renderer.render(this.expandMesh,this.camera);
    renderer.setRenderTarget(null);
   }else{
    const rows=this.patches.expand();
    this.fallback??=integerTexture(rows,w,h,true);
    this.fallback.needsUpdate=true;this.u.rows.value=this.fallback;
   }
   this.u.radius.value=Math.min(119,settings.radius*renderer.getPixelRatio());
   this.u.tolerance.value=(settings.tolerance+.01)/255;
   this.u.compare.value=!!settings.compare;
   renderer.render(this.mesh,this.camera);
  }finally{renderer.setRenderTarget(null);renderer.autoClear=clear;}
 }
 disposeBuffers(){
  for(const u of Object.values(this.prep)){u.value?.dispose();u.value=null;}
  this.image?.dispose();this.target?.dispose();this.fallback?.dispose();this.fallback=null;
 }
 dispose(){this.disposeBuffers();this.mesh.geometry.dispose();this.mesh.material.dispose();this.expandMesh.material.dispose();}
}

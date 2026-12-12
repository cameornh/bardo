// Each pixel is a vertex in a four-neighbor graph. Contract its connected
// components entirely in WebGL2. The older CPU union-find is the reference.
import * as T from 'three';
import {bindHotSightline} from './thermal-finish.js';
import {subpixelPatchShader} from './subpixel-patch-union.js';
import {patchResolveShader} from './patch-union.js';

const triangleVertex='void main(){gl_Position=vec4(position,1.);}';
const ints='layout(location=0) out highp uint result;';
const addressing=`
 uniform ivec2 dim;
 ivec2 coord(uint id){int i=int(id)-1;return ivec2(i%dim.x,i/dim.x);}
 uint idAt(ivec2 p){return uint(p.x+p.y*dim.x)+1u;}
 const ivec2 stepTo[4]=ivec2[4](ivec2(-1,0),ivec2(0,-1),ivec2(1,0),ivec2(0,1));
`;
const linksShader=addressing+ints+`
 uniform sampler2D image;uniform float tolerance;
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);vec3 color=texelFetch(image,p,0).rgb;result=0u;
  for(int i=0;i<4;i++){
   ivec2 q=p+stepTo[i];
   if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,dim)))continue;
   vec3 d=abs(color-texelFetch(image,q,0).rgb);
   if(max(max(d.x,d.y),d.z)<=tolerance)result|=1u<<uint(i);
  }
 }`;
const initShader=addressing+ints+`
 uniform highp usampler2D links;
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);uint mask=texelFetch(links,p,0).r;
  if((mask&2u)!=0u)p.y--;else if((mask&1u)!=0u)p.x--;result=idAt(p);}
`;
const scatterVertex=addressing+`
 uniform highp usampler2D owners,links,highPart;
 uniform int keyMode;flat out highp uint neighbor;
 void main(){
  ivec2 p=coord(uint(gl_VertexID)+1u);
  uint id=texelFetch(owners,p,0).r,mask=texelFetch(links,p,0).r;
  neighbor=0xffffffffu;
  for(int i=0;i<4;i++)if((mask&(1u<<uint(i)))!=0u){
   uint other=texelFetch(owners,p+stepTo[i],0).r;
   if(id!=other)neighbor=min(other,neighbor);
  }
  gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);
  if(neighbor==0xffffffffu)return;
  ivec2 dest=coord(id);uint key=neighbor-1u;
  if(keyMode==2&&((texelFetch(highPart,dest,0).r-1u)>>16u)!=(key>>16u))return;
  gl_Position=vec4((vec2(dest)+.5)/vec2(dim)*2.-1.,0.,1.);
 }`;
const scatterFragment=ints+`
 uniform int keyMode;flat in highp uint neighbor;
 void main(){uint key=neighbor-1u;
  if(keyMode==1)key>>=16u;else if(keyMode==2)key&=65535u;
  gl_FragDepth=float(key)/16777216.;result=neighbor;}
`;
const shortcutShader=addressing+ints+`
 uniform highp usampler2D parents;
 uniform bool mutual;
 uint nextId(uint i){return texelFetch(parents,coord(i),0).r;}
 void main(){
  uint here=idAt(ivec2(gl_FragCoord.xy)),previous=here,id=nextId(here);
  if(id==0u){result=0u;return;}
  for(int j=1;j<32;j++){
   uint next=nextId(id);
   if(next==0u||next==id)break;
   if(mutual&&next==previous){id=min(id,next);break;}
   previous=id;id=next;
  }
  result=id;
 }`;
const applyShader=addressing+ints+`
 uniform highp usampler2D owners,parents;
 void main(){uint id=texelFetch(owners,ivec2(gl_FragCoord.xy),0).r;
  uint parent=texelFetch(parents,coord(id),0).r;result=parent==0u?id:parent;}
`;
const countVertex=addressing+`
 uniform highp usampler2D owners;
 void main(){uint id=texelFetch(owners,coord(uint(gl_VertexID)+1u),0).r;
  gl_PointSize=1.;gl_Position=vec4((vec2(coord(id))+.5)/vec2(dim)*2.-1.,0.,1.);}
`;
const sortShader=addressing+ints+`
 uniform highp usampler2D owners,sorted;
 uniform int stride,span,sortWidth;
 uint readKey(int i){return texelFetch(sorted,ivec2(i%sortWidth,i/sortWidth),0).r;}
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);int i=p.x+p.y*sortWidth;
  if(stride==0){result=i<dim.x*dim.y?texelFetch(owners,coord(uint(i)+1u),0).r:0xffffffffu;return;}
  uint a=readKey(i),b=readKey(i^stride);
  result=((i&stride)==0)==((i&span)==0)?min(a,b):max(a,b);}
`;
const rowsShader=addressing+`
 uniform highp usampler2D owners,sorted;
 uniform sampler2D counts;
 uniform int sortWidth;
 layout(location=0) out highp uvec4 row;
 uint owner(ivec2 p){return texelFetch(owners,clamp(p,ivec2(0),dim-1),0).r;}
 int lowerBound(uint id){
  int lo=0,hi=dim.x*dim.y;
  while(lo<hi){int m=lo+(hi-lo)/2;uint a=texelFetch(sorted,ivec2(m%sortWidth,m/sortWidth),0).r;
   if(a<id)lo=m+1;else hi=m;}
  return lo;
 }
 // Only sites inside the resolve shader's representable footprint matter.
 ivec2 sites(ivec2 p,uint id,int dir){
  ivec2 hit=ivec2(0);uint first=0u;
  for(int j=1;j<=120;j++){
   int dx=dir*j;int x=p.x+dx;if(x<0||x>=dim.x)break;
   uint other=owner(ivec2(x,p.y));
   if(other!=id&&other!=first){
    if(first!=0u){hit.y=dx;break;}
    first=other;hit.x=dx;
   }
  }
  return hit;
 }
 int nearest(int a,int b){return a!=0&&(b==0||abs(a)<=abs(b))?a:b;}
 uint encode(int d){return d==0?0u:uint(d+128);}
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);uint id=owner(p);
  ivec2 l=sites(p,id,-1),r=sites(p,id,1);
  int a=nearest(l.x,r.x);uint first=a==0?0u:owner(p+ivec2(a,0));
  bool same=l.x!=0&&r.x!=0&&owner(p+ivec2(l.x,0))==owner(p+ivec2(r.x,0));
  int b=nearest(a==l.x||same?l.y:l.x,a==r.x||same?r.y:r.x);
  int alt=same?(a==l.x?r.x:l.x):0;
  int tl=int(owner(p+ivec2(-2,2))==id),tr=int(owner(p+ivec2(2,2))==id);
  int bl=int(owner(p+ivec2(-2,-2))==id),br=int(owner(p+ivec2(2,-2))==id);
  int nx=tr+br-tl-bl+int(owner(p+ivec2(2,0))==id)-int(owner(p-ivec2(2,0))==id);
  int ny=tr+tl-br-bl+int(owner(p+ivec2(0,2))==id)-int(owner(p-ivec2(0,2))==id);
  float area=sortWidth==0?texelFetch(counts,coord(id),0).r:float(lowerBound(id+1u)-lowerBound(id));
  uint size=uint(ceil(8.*log2(1.+area)-.00001));
  row=uvec4(id,first,uint(nx+3)|(uint(ny+3)<<3u),
   (size<<24u)|(encode(alt)<<16u)|(encode(b)<<8u)|encode(a));
 }`;

function target(w,h,format=T.RedIntegerFormat,type=T.UnsignedIntType,depthBuffer=false){
 return new T.WebGLRenderTarget(w,h,{format,type,depthBuffer,stencilBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
}
export class GpuPatchUnion{
 constructor(){
  this.camera=new T.Camera();this.size=new T.Vector2();
  this.geometry=new T.BufferGeometry();
  this.geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.pointGeometry=new T.BufferGeometry();
  const u=this.u={};
  for(const key of ['image','links','owners','parents','highPart','counts','sorted','rows','tolerance','keyMode','mutual','stride','span','sortWidth','radius','compare'])u[key]={value:null};
  u.dim={value:this.size};this.materials=[];
  const pass=(fragmentShader,vertexShader=triangleVertex,points=false,options={})=>{
   const mat=new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader,fragmentShader,uniforms:u,toneMapped:false,
    blending:T.NoBlending,depthTest:false,depthWrite:false,...options});
   this.materials.push(mat);
   const mesh=points?new T.Points(this.pointGeometry,mat):new T.Mesh(this.geometry,mat);
   mesh.frustumCulled=false;return mesh;
  };
  this.subpixel=pass(subpixelPatchShader);this.linkPass=pass(linksShader);this.init=pass(initShader);this.shortcut=pass(shortcutShader);
  this.hook=pass(scatterFragment,scatterVertex,true,{depthTest:true,depthWrite:true,depthFunc:T.LessDepth});
  this.apply=pass(applyShader);this.describe=pass(rowsShader);this.sort=pass(sortShader);
  this.count=pass('out highp vec4 tally;void main(){tally=vec4(1.);}',countVertex,true,{
   transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation});
  this.resolve=pass('out highp vec4 ink;\n'+patchResolveShader.replace('gl_FragColor','ink'));
 }
 resize(renderer,w,h){
  if(this.image?.image.width===w&&this.image?.image.height===h)return;
  this.freeTargets();this.targets=[];
  const make=(...args)=>{const t=target(...args);this.targets.push(t);return t;};
  this.image=new T.FramebufferTexture(w,h);this.image.minFilter=this.image.magFilter=T.NearestFilter;
  this.links=make(w,h,T.RedIntegerFormat,T.UnsignedByteType);this.owners=[make(w,h),make(w,h)];this.work=[make(w,h),make(w,h)];
  this.proposals=make(w,h,T.RedIntegerFormat,T.UnsignedIntType,true);
  this.high=w*h>8388608?make(w,h,T.RedIntegerFormat,T.UnsignedIntType,true):null;
  this.rowMap=make(w,h,T.RGBAIntegerFormat);
  this.floatCount=renderer.extensions.has('EXT_color_buffer_float')&&renderer.extensions.has('EXT_float_blend')&&w*h<=16777216;
  if(this.floatCount)this.area=make(w,h,T.RedFormat,T.FloatType);
  else{
   const width=2**Math.ceil(Math.log2(w)),height=2**Math.ceil(Math.log2(Math.ceil(w*h/width)));
   this.sortTargets=[make(width,height),make(width,height)];
  }
  this.pointGeometry.setDrawRange(0,w*h);
 }
 draw(renderer,settings,hotPaths=null,camera=null,depth=null){
  if(!settings.radius||renderer.getRenderTarget())return;
  const {x:w,y:h}=renderer.getDrawingBufferSize(this.size),n=w*h;
  const radius=Math.min(119,(settings.radiusAtEye?.()??settings.radius)*renderer.getPixelRatio());
  if(settings.localSubpixel&&radius<=1.5){
   if(this.smallImage?.image.width!==w||this.smallImage.image.height!==h){
    this.smallImage?.dispose();this.smallImage=new T.FramebufferTexture(w,h);
    this.smallImage.minFilter=this.smallImage.magFilter=T.NearestFilter;
   }
   bindHotSightline(this.subpixel,hotPaths,camera,depth,renderer.getPixelRatio());
   renderer.copyFramebufferToTexture(this.smallImage);
   this.u.image.value=this.smallImage;this.u.radius.value=radius;
   this.u.tolerance.value=(settings.tolerance+.01)/255;this.u.compare.value=!!settings.compare;
   const clear=renderer.autoClear;renderer.autoClear=false;
   try{renderer.render(this.subpixel,this.camera);}finally{renderer.autoClear=clear;}
   return;
  }
  bindHotSightline(this.resolve,hotPaths,camera,depth,renderer.getPixelRatio());
  this.resize(renderer,w,h);renderer.copyFramebufferToTexture(this.image);
  const u=this.u,gl=renderer.getContext(),clear=renderer.autoClear;
  const draw=(mesh,to)=>{renderer.setRenderTarget(to);renderer.render(mesh,this.camera);};
  const hook=(to,mode)=>{
   u.keyMode.value=mode;renderer.setRenderTarget(to);
   gl.clearBufferuiv(gl.COLOR,0,zero);renderer.state.buffers.depth.setMask(true);renderer.clearDepth();
   renderer.render(this.hook,this.camera);
  };
  // Every 32-pointer shortcut pass raises the covered path length by 32x.
  const compress=(input,limit,mutual)=>{
   let out=input;
   for(let reach=1,j=0;reach<Math.max(2,limit);reach*=32,j++){
    u.parents.value=out.texture;u.mutual.value=mutual&&j===0;
    out=this.work[out===this.work[0]?1:0];draw(this.shortcut,out);
   }
   return out;
  };
  try{
   renderer.autoClear=false;u.image.value=this.image;u.tolerance.value=(settings.tolerance+.01)/255;
   draw(this.linkPass,this.links);u.links.value=this.links.texture;
   draw(this.init,this.owners[0]);
   let owner=compress(this.owners[0],w+h,false);
   // Minimum-neighbor proposals form trees rooted in mutual pairs. Each
   // unsolved component at least doubles its minimum group size per round.
   // Preserve the initial labels while the two shortcut targets are reused.
   u.owners.value=owner.texture;u.parents.value=owner.texture;
   draw(this.apply,this.owners[0]);owner=this.owners[0];
   for(let bound=n;bound>1;bound=Math.floor(bound/2)){
    u.owners.value=owner.texture;u.highPart.value=this.links.texture;
    if(this.high){hook(this.high,1);u.highPart.value=this.high.texture;}
    hook(this.proposals,this.high?2:0);
    u.parents.value=compress(this.proposals,bound,true).texture;
    owner=this.owners[owner===this.owners[0]?1:0];draw(this.apply,owner);
   }
   this.ownerMap=owner;u.owners.value=owner.texture;
   if(this.floatCount){
    renderer.setRenderTarget(this.area);gl.clearBufferfv(gl.COLOR,0,zerosFloat);
    renderer.render(this.count,this.camera);u.counts.value=this.area.texture;u.sorted.value=owner.texture;u.sortWidth.value=0;
   }else{
    const [a,b]=this.sortTargets;let sorted=a;
    u.sortWidth.value=a.width;u.stride.value=0;u.sorted.value=owner.texture;draw(this.sort,a);
    for(let span=2;span<=a.width*a.height;span*=2){
     u.span.value=span;
     for(let stride=span/2;stride>=1;stride/=2){
      u.stride.value=stride;u.sorted.value=sorted.texture;sorted=sorted===a?b:a;draw(this.sort,sorted);
     }
    }
    u.sorted.value=sorted.texture;u.counts.value=this.image;
   }
   draw(this.describe,this.rowMap);u.rows.value=this.rowMap.texture;
   u.radius.value=radius;u.compare.value=!!settings.compare;
   draw(this.resolve,null);
  }finally{renderer.setRenderTarget(null);renderer.autoClear=clear;}
 }
 freeTargets(){for(const t of this.targets??[])t.dispose();this.image?.dispose();}
 dispose(){this.smallImage?.dispose();this.freeTargets();for(const m of this.materials)m.dispose();this.geometry.dispose();this.pointGeometry.dispose();}
}
const zero=new Uint32Array(4),zerosFloat=new Float32Array(4);

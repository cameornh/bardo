import {timberBands,wickingHeight} from './timber-weather.js';
export {wickingHeight};
import {DataTexture,FloatType,Matrix3,RGBAFormat,Vector3} from 'three';

// Each primitive contributes only within its projected splat. At a surface
// point q is the squared radius in that primitive's covariance frame. The
// squared falloff has zero derivative at the edge, including at a fork with
// three or more contributors. An isolated stroke retains q = 1.71.
export const propRadiusSquared=1.71;
const support=3.12;
export {support as timberSupportSquared};
// At the joint between two uniformly spaced sections each has axial
// coordinate 1/overlap. Invert their summed squared falloffs to put
// the visible isosurface at the measured radius of the shaft.
export function joinedRadiusScale(overlap){
 return 1/Math.sqrt(support-(support-propRadiusSquared)/Math.SQRT2-1/(overlap*overlap));
}
const width=256;
function atlas(height){
 const tex=new DataTexture(new Float32Array(width*height*4),width,height,RGBAFormat,FloatType);
 tex.needsUpdate=true;
 return tex;
}

function part(e,index){
 const axes=new Matrix3().set(e.ax,e.bx,e.nx,e.ay,e.by,e.ny,e.az,e.bz,e.nz);
 if(Math.abs(axes.determinant())<=1e-28)return null;
 const extent=(a,b,c)=>Math.sqrt(support*(a*a+b*b+c*c));
 return {index,e,axes,inverse:axes.clone().invert(),
  u:Math.hypot(e.ax,e.ay,e.az)*2.4,v:Math.hypot(e.bx,e.by,e.bz)*7,
  x:extent(e.ax,e.bx,e.nx),y:extent(e.ay,e.by,e.ny),z:extent(e.az,e.bz,e.nz)};
}

// Group by the actual post-fracture owner. Numeric ids repeat across tiles,
// and the two halves of a tear can be coincident, even after save/reload.
export class TimberJoins{
 constructor(){this.value=atlas(1);this.skins=[];}
 // One header and two RGBA texels per section. Channels run around
 // the wood in material order +B, +N, -B, -N. Only water and fixed
 // pigment are optical. Solution and remaining stock stay on the CPU.
 refresh(){
  const data=this.value.image.data;
  let dirty=false;
  for(const part of this.skins){
   const {skin,background,e,address}=part;
   if(background&&skin.revision!==background.revision)background.sample(e,skin);
   // A fitted LOD cluster has no single original frame. Filter the
   // source patches by area instead of rotating one child's stain.
   const patches=e.woodPatches;
   let revision=skin.revision,wet=0,fixed=0,area=0;
   if(patches){
    revision=0;
    for(const p of patches)revision+=p.revision;
   }
   if(part.revision===revision)continue;
   if(patches)for(const p of patches){
    for(let k=0;k<p.data.length;k+=3){
     area+=p.area;wet+=p.data[k]*p.area;fixed+=p.data[k+2]*p.area;
    }
   }
   for(let j=0;j<timberBands;j++)for(let f=0;f<4;f++){
    const dst=address*4+j*8+f,src=j*12+f*3;
    data[dst]=area?wet/area:skin.data[src];data[dst+4]=area?fixed/area:skin.data[src+2];
   }
   part.revision=revision;dirty=true;
  }
  if(dirty)this.value.needsUpdate=true;
 }
 dispose(){this.value.dispose();}
 upload(geometry,rows,eye,pixels,weather){
  this.skins.length=0;
  const groups=new Map();
  for(let i=0;i<rows.length;i++){
   const e=rows[i],g=e.anchor;
   if(!(g?.timber||g?.coral&&!e.polyp&&!e.twine)||e.maxRange<=0)continue;
   const d2=(e.cx-eye.x)**2+(e.cy-eye.y)**2+(e.cz-eye.z)**2;
   // Do not keep fading marks alive as an invisible blend partner.
   if(d2>(.70*e.maxRange)**2)continue;
   const radius2=e.bx*e.bx+e.by*e.by+e.bz*e.bz;
   if(pixels&&radius2*pixels*pixels<d2)continue;
   const p=part(e,i);
   if(!p)continue;
   if(!groups.has(g))groups.set(g,[]);
   groups.get(g).push(p);
  }
  const ids=geometry.attributes.propEco;
  const relative=new Matrix3(),offset=new Vector3();
  let used=0,data=this.value.image.data;
  const reserve=n=>{
   if(used+n<=data.length)return;
   const next=atlas(this.value.image.height*2);
   next.image.data.set(data);this.dispose();this.value=next;data=next.image.data;
  };
  for(const group of groups.values())for(const p of group){
   if(!p.e.anchor.timber)continue;
   p.skin=p.e.patina;
   if(!p.skin&&weather){p.background=weather;p.skin=weather.sample(p.e);}
   if(!p.skin)continue;
   const n=4+8*timberBands;
   reserve(n);
   p.address=1+used/4;
   data[used]=p.e.rough;data[used+1]=p.skin.u;data[used+2]=p.skin.v;
   this.skins.push(p);used+=n;
  }
  this.refresh();
  for(const group of groups.values())for(const a of group){
   const base=used;
   for(const b of group){
    if(a===b)continue;
    offset.set(a.e.cx-b.e.cx,a.e.cy-b.e.cy,a.e.cz-b.e.cz);
    if(Math.abs(offset.x)>a.x+b.x||Math.abs(offset.y)>a.y+b.y||Math.abs(offset.z)>a.z+b.z)continue;
    // Store a -> b in local coordinates. Translation, rotation and the
    // display contact shift cancel, even when far from the world origin.
    const m=relative.multiplyMatrices(b.inverse,a.axes).elements;
    offset.applyMatrix3(b.inverse);
    if(used===base)used+=4;
    reserve(20);
    for(let j=0;j<9;j++)data[used+j]=m[j];
    data[used+9]=offset.x;data[used+10]=offset.y;data[used+11]=offset.z;
    const pigment=1-.058*(b.e.char??0);
    data[used+12]=b.e.r*pigment;data[used+13]=b.e.g*pigment;data[used+14]=b.e.b*pigment;
    data[used+15]=b.address?-b.address:b.e.rough;
    data[used+16]=b.skin?.u??b.e.cx*.37;data[used+17]=b.skin?.v??b.e.cz*.37;
    data[used+18]=b.u;data[used+19]=b.v;
    used+=20;
   }
   if(used===base){
    if(!a.address)continue;
    reserve(4);used+=4;
   }
   data[base+1]=a.address??0;
   data[base]=(used-base-4)/20;
   // Positive tags above the blade coverage range are reserved for wood.
   ids.setY(a.index,base/4+2);
  }
  if(used)this.value.needsUpdate=true;
 }
}

// Instantaneous film in addition to retained pore water. Use pressure against
// gravity for a connected pore. The effective radii represent open grain
// and fine pores on the walls of a check, in metres.
export const timberSurfaceGLSL=radiusSquared=>/* glsl */`
 uniform highp sampler2D timberJoins;
 flat varying int vTimber;
 flat varying float woodBottom;
 float woodWetness(float y,float level,float checkDepth){
  float reach=mix(${wickingHeight(.00032)},${wickingHeight(.00006)},checkDepth);
  float fed=1.-smoothstep(-.01,.01,woodBottom-level);
  float height=y-level;
  return max(1.-smoothstep(-.01,.01,height),fed*(1.-smoothstep(0.,reach,height)));
 }
 vec4 woodData(int i){return texelFetch(timberJoins,ivec2(i%${width},i/${width}),0);}
 vec2 woodHistory(int addr,vec3 point){
  if(addr==0)return vec2(0.);
  float s=clamp((point.x*.5+.5)*${timberBands}.-.5,0.,${timberBands-1}.);
  int i=addr+2*min(int(s),${timberBands-2});
  float t=s-float((i-addr)/2);
  vec4 face=max(vec4(point.yz,-point.yz),vec4(0.));
  // A cut end sees all four sectors as the radial coordinate vanishes.
  face=face*face+vec4(.015);
  face/=dot(face,vec4(1.));
  return vec2(dot(face,mix(woodData(i),woodData(i+2),t)),
              dot(face,mix(woodData(i+1),woodData(i+3),t)));
 }
 mat3 woodFrame(int i,out vec3 shift){
  vec4 a=woodData(i),b=woodData(i+1),c=woodData(i+2);
  shift=c.yzw;
  return mat3(a.xyz,vec3(a.w,b.xy),vec3(b.zw,c.x));
 }
 const float woodLimit=${support};
 const float woodBand=woodLimit-${radiusSquared};
 // Along a ray each contribution is a clipped quadratic, squared. Retain
 // only neighbors intersecting this ray inside the current stroke's shell.
 float woodWeight(vec4 ray,float t){
  float d=t-ray.x;
  return max(0.,ray.y-ray.z*d*d);
 }
 float woodDensity(float t,float side,vec4 rays[8],int count){
  float own=max(0.,side-t*t),sum=own*own;
  for(int j=0;j<count;j++){
   float w=woodWeight(rays[j],t);
   sum+=w*w;
  }
  return sum;
 }
 bool timberSurface(vec3 closest,vec3 eye,float r2,inout float depth,inout vec3 tint,out vec3 gradient,inout vec3 grain,out vec2 history){
  float side=woodLimit-r2;
  if(side<=0.)return false;
  float hi=sqrt(side),lo=depth;
  int n=int(woodData(vTimber).x),count=0;
  vec4 rays[8];
  for(int i=0;i<n&&count<8;i++){
   int index=vTimber+1+i*5;
   vec3 shift;
   mat3 basis=woodFrame(index,shift);
   vec3 p=basis*closest+shift,d=basis*eye;
   float k=dot(d,d),peak=-dot(p,d)/max(k,1.e-12);
   vec3 q=p+d*peak;
   vec4 ray=vec4(peak,woodLimit-dot(q,q),k,float(index));
   if(woodWeight(ray,clamp(peak,lo,hi))>0.)rays[count++]=ray;
  }
  if(count==0)return false;
  float iso=woodBand*woodBand;
  // A neighboring splat already covers this entire entry point. Its
  // own projected footprint supplies the nearer side of the same union.
  if(woodDensity(hi,side,rays,count)>=iso)discard;
  if(r2>${radiusSquared}){
   if(woodDensity(lo,side,rays,count)<iso){
    // The new silhouette may lie between two grazing strokes.
    bool found=false;
    for(int i=0;i<count;i++){
     float t=clamp(rays[i].x,0.,hi);
     float mid=t*rays[i].z/(1.+rays[i].z);
     if(woodDensity(mid,side,rays,count)>=iso){lo=mid;found=true;break;}
     if(woodDensity(t,side,rays,count)>=iso){lo=t;found=true;break;}
    }
    if(!found)return false;
   }
  }else if(woodDensity(lo,side,rays,count)<=iso+.00001)return false;
  for(int i=0;i<9;i++){
   float t=.5*(lo+hi);
   if(woodDensity(t,side,rays,count)>=iso)lo=t;else hi=t;
  }
  depth=lo;
  vec3 point=closest+eye*depth;
  vec3 dx=dFdx(point),dy=dFdy(point);
  float total=side-depth*depth;
  gradient=point*total;
  tint*=total;
  grain*=total;
  history=woodHistory(int(woodData(vTimber).y),point)*total;
  for(int i=0;i<count;i++){
   float w=woodWeight(rays[i],depth);
   if(w<=0.)continue;
   int index=int(rays[i].w);
   vec3 shift;
   mat3 basis=woodFrame(index,shift);
   vec3 local=basis*point+shift;
   gradient+=w*(local*basis);
   vec4 pigment=woodData(index+3),uv=woodData(index+4);
   if(pigment.w<0.){
    int addr=int(-pigment.w);
    history+=w*woodHistory(addr,local);
    pigment.w=woodData(addr-1).x;
   }
   tint+=w*pigment.rgb;
   // Keep each branch's own grain direction, including around bends.
   float mark=textureGrad(grainMap,uv.xy+local.xy*uv.zw,(basis*dx).xy*uv.zw,(basis*dy).xy*uv.zw).a*2.-1.;
   grain+=w*vec3(mark,0.,pigment.w);
   total+=w;
  }
  tint/=total;
  grain/=total;history/=total;
  return true;
 }
`;

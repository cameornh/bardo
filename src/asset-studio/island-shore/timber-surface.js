import {waterDensity,wettingPressure} from './grain-bridges.js';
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
 constructor(){this.value=atlas(1);}
 dispose(){this.value.dispose();}
 upload(geometry,rows,eye,pixels){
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
    if(used+20>data.length){
     const next=atlas(this.value.image.height*2);
     next.image.data.set(data);this.dispose();this.value=next;data=next.image.data;
    }
    for(let j=0;j<9;j++)data[used+j]=m[j];
    data[used+9]=offset.x;data[used+10]=offset.y;data[used+11]=offset.z;
    const pigment=1-.058*(b.e.char??0);
    data[used+12]=b.e.r*pigment;data[used+13]=b.e.g*pigment;data[used+14]=b.e.b*pigment;
    data[used+15]=b.e.rough;
    data[used+16]=b.e.cx*.37;data[used+17]=b.e.cz*.37;
    data[used+18]=b.u;data[used+19]=b.v;
    used+=20;
   }
   if(used===base)continue;
   data[base]=(used-base-4)/20;
   // Positive tags above the blade coverage range are reserved for wood.
   ids.setY(a.index,base/4+2);
  }
  if(used)this.value.needsUpdate=true;
 }
}

// Optical equilibrium only. Use the reference wetting pressure against
// gravity for a connected pore. The effective radii represent open grain
// and fine pores on the walls of a check, in metres.
export const wickingHeight=radius=>wettingPressure(0,.62,radius)/(waterDensity*9.81);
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
 bool timberSurface(vec3 closest,vec3 eye,float r2,inout float depth,inout vec3 tint,out vec3 gradient,inout vec3 grain){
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
  for(int i=0;i<count;i++){
   float w=woodWeight(rays[i],depth);
   if(w<=0.)continue;
   int index=int(rays[i].w);
   vec3 shift;
   mat3 basis=woodFrame(index,shift);
   vec3 local=basis*point+shift;
   gradient+=w*(local*basis);
   vec4 pigment=woodData(index+3),uv=woodData(index+4);
   tint+=w*pigment.rgb;
   // Keep each branch's own grain direction, including around bends.
   float mark=textureGrad(grainMap,uv.xy+local.xy*uv.zw,(basis*dx).xy*uv.zw,(basis*dy).xy*uv.zw).a*2.-1.;
   grain+=w*vec3(mark,0.,pigment.w);
   total+=w;
  }
  tint/=total;
  grain/=total;
  return true;
 }
`;

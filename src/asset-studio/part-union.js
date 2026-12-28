import {projectionGLSL} from './vertex-wobble.js';
// Only the overlap of two padded part bounds can acquire new surface from a
// compact smooth union. Keep the regular material renderer outside that volume.
import * as T from 'three';
import {studioSpectralGLSL} from './spectral-studio-light.js';
import {finishIndex} from './spectral-optics.js';
import {sampleGridFast} from './sculpt-fast.js';
import {pigmentColor} from './surface-pigment.js';
import {solidOptics} from './material-reactions.js';
import {looseKind} from './loose-matter.js';

import {DEFAULT_PART_BLEND} from './model.js';
const tmp=new T.Vector3();
const boundsGeometry=new T.BoxGeometry(1,1,1);
const neutralVolume=new T.Data3DTexture(new Uint8Array([0,0,0,255]),1,1,1);
neutralVolume.needsUpdate=true;
const distanceShader=`
 uniform highp sampler3D fieldA,fieldB;
 uniform mat4 toA,toB;
 uniform vec3 originA,originB,spanA,spanB,low,high;
 uniform vec2 units;
 uniform vec4 primitiveA,primitiveB;
 uniform vec3 tintA,tintB;
 uniform float width;
 vec4 sampleField(highp sampler3D field,mat4 inversePose,vec3 origin,vec3 span,vec4 primitive,vec3 tint,float scale,vec3 p){
  vec3 local=(inversePose*vec4(p,1.)).xyz;
  if(primitive.w>0.){
   vec3 q=local-origin,r=primitive.xyz;
   if(primitive.w<1.5)return vec4(tint,(length(q/r)-1.)*min(r.x,min(r.y,r.z))*scale);
   vec3 edge=abs(q)-r;
   return vec4(tint,(length(max(edge,0.))+min(0.,max(edge.x,max(edge.y,edge.z))))*scale);
  }
  vec3 uv=(local-origin)/span;
  vec4 s=texture(field,clamp(uv,0.,1.));
  s.a=(s.a+length((uv-clamp(uv,0.,1.))*span))*scale;
  return s;
 }
 vec2 distances(vec3 p){
  return vec2(sampleField(fieldA,toA,originA,spanA,primitiveA,tintA,units.x,p).a,
              sampleField(fieldB,toB,originB,spanB,primitiveB,tintB,units.y,p).a);
 }
 float skin(vec2 d){
  float h=max(width-abs(d.x-d.y),0.)/width;
  return min(d.x,d.y)-.25*width*h*h;
 }`;

// Sample in local coordinates once per distinct sculpt. RGBA16F is linearly
// filterable in WebGL2 without a float-filtering extension. RGB preserves paint.
export function partField(part,materials){
 const box=new T.Box3();
 for(const s of part.stamps){
  if(s.mode!=='add')continue;
  const c=new T.Vector3(...s.position),r=new T.Vector3(...s.size);
  if(s.shape==='capsule')r.set(s.size[0],s.size[1]+s.size[0],s.size[0]);
  r.addScalar(s.blend*.25);
  box.expandByPoint(c.clone().sub(r));box.expandByPoint(c.add(r));
 }
 if(box.isEmpty())return null;
 const extent=box.getSize(new T.Vector3());
 const diameter=Math.min(extent.x,extent.y,extent.z);
 const strength=(part.partBlend??DEFAULT_PART_BLEND)*diameter;
 if(strength<=0)return null;
 const source=new Set(part.stamps.filter(s=>s.mode!=='subtract').map(s=>materials.get(s.materialId)));
 if([...source].some(m=>!m||m.phase!=='solid'||solidOptics(m)||looseKind(m)>0||m.opacity<.98))return null;
 const m=[...source][0],props=new T.Vector4(m.roughness,m.metallic,m.opacity,m.emission);
 const coat=new T.Vector2(finishIndex(m.structuralFinish),m.opticalScale??1);
 const mixed=[...source].some(other=>finishIndex(other.structuralFinish)!==coat.x ||
  (coat.x>0 && (other.opticalScale??1)!==coat.y));
 const first=part.stamps[0];
 if(part.stamps.length===1&&first.shape!=='capsule'){
  return {box,strength,tex:neutralVolume,origin:new T.Vector3(...first.position),span:new T.Vector3(1,1,1),
   primitive:new T.Vector4(...first.size,first.shape==='sphere'?1:2),color:pigmentColor(new T.Color(m.color),first.pigment),coat,retro:m.retroreflection??0,props};
 }
 const padding=strength*.5;
 const region=box.clone().expandByScalar(padding),size=region.getSize(new T.Vector3());
 const h=Math.max(size.x/40,size.y/40,size.z/40,diameter/24,.002);
 const dims=size.toArray().map(x=>Math.max(3,Math.ceil(x/h)+1));
 const count=dims[0]*dims[1]*dims[2];
 const sampled=sampleGridFast(part.stamps,{origin:region.min.toArray(),dims,count,h});
 const colors=part.stamps.map(s=>pigmentColor(new T.Color(materials.get(s.materialId)?.color??0xffffff),s.pigment));
 const data=new Uint16Array(count*4),half=T.DataUtils.toHalfFloat;
 const finishes=mixed?new Uint8Array(count*2):null;
 const layers=mixed?part.stamps.map(s=>materials.get(s.materialId)):null;
 for(let i=0;i<count;i++){
  const index=sampled[i*2+1];
  if(mixed){
   finishes[2*i]=finishIndex(layers[index]?.structuralFinish);
   finishes[2*i+1]=Math.round(255*((layers[index]?.opticalScale??1)-.65)/.75);
  }
  const c=colors[index],j=i*4;
  data[j]=half(c.r);data[j+1]=half(c.g);data[j+2]=half(c.b);data[j+3]=half(sampled[i*2]);
 }
 const tex=new T.Data3DTexture(data,...dims);
 tex.format=T.RGBAFormat;tex.type=T.HalfFloatType;
 tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 let finishMap;
 if(mixed){
  finishMap=new T.Data3DTexture(finishes,...dims);
  finishMap.format=T.RGFormat;finishMap.minFilter=finishMap.magFilter=T.NearestFilter;
  finishMap.unpackAlignment=1;finishMap.needsUpdate=true;
 }
 return {box,strength,tex,coat,finishMap,primitive:new T.Vector4(0,0,0,0),color:new T.Color(),origin:region.min.clone().addScalar(-.5*h),
  span:new T.Vector3(...dims).multiplyScalar(h),retro:m.retroreflection??0,props};
}

export class PartUnions{
 constructor(scene,shared,lighting,clipping){
  this.scene=scene;this.fields=new Map();this.pairs=[];this.groups=[];this.used=new Set();
  this.base=new T.ShaderMaterial({side:T.BackSide,uniforms:{...shared},
   vertexShader:projectionGLSL(shared)+'varying vec3 exitPoint;void main(){vec4 p=modelMatrix*vec4(position,1.);exitPoint=p.xyz;gl_Position=rasterClip(projectionMatrix*viewMatrix*p);}',
   fragmentShader:lighting+clipping+distanceShader+
    '\n#ifdef COATED_JOINT\n'+studioSpectralGLSL+`
     uniform vec2 coatA,coatB;uniform highp sampler3D finishesA,finishesB;
     vec3 layer(vec3 lit,vec2 coat,highp sampler3D volume,mat4 inversePose,vec3 origin,vec3 span,vec3 p,vec3 n,float sun){
      vec3 local=(inversePose*vec4(p,1.)).xyz;
      if(coat.x<0.){
       vec2 rg=texture(volume,clamp((local-origin)/span,0.,1.)).rg;
       coat=vec2(round(255.*rg.x),.65+.75*rg.y);
      }
      if(coat.x<.5)return lit;
      return coatSurface(lit,coat,local,p,n,normalize(inverse(mat3(inversePose))[0]),sun);
     }
    #endif
    `+`
    varying vec3 exitPoint;
    uniform mat4 projectionMatrix;uniform float retroA,retroB;uniform vec4 propsA,propsB;
    void main(){
     vec3 ray=normalize(exitPoint-cameraPosition);
     vec3 dir=mix(vec3(.0000001),ray,greaterThan(abs(ray),vec3(.0000001)));
     vec3 t0=(low-cameraPosition)/dir,t1=(high-cameraPosition)/dir;
     vec3 nearT=min(t0,t1),farT=max(t0,t1);
     float t=max(0.,max(nearT.x,max(nearT.y,nearT.z))),end=min(farT.x,min(farT.y,farT.z));
     float eps=max(.00004,width*.003);vec3 p;vec2 d;bool hit=false;
     for(int i=0;i<48;i++){
      if(t>end)break;
      p=cameraPosition+ray*t;d=distances(p);float sd=skin(d);
      if(sd<eps){hit=sd> -eps*2.&&abs(d.x-d.y)<width*.99;break;}
      t+=max(eps,sd*.95);
     }
     if(!hit||belowReflector(p))discard;
     vec2 e=vec2(eps*2.,0.);
     vec3 n=normalize(vec3(skin(distances(p+e.xyy))-skin(distances(p-e.xyy)),
      skin(distances(p+e.yxy))-skin(distances(p-e.yxy)),skin(distances(p+e.yyx))-skin(distances(p-e.yyx))));
     float a=clamp(.5+.5*(d.y-d.x)/width,0.,1.);
     vec3 color=mix(sampleField(fieldB,toB,originB,spanB,primitiveB,tintB,units.y,p).rgb,
      sampleField(fieldA,toA,originA,spanA,primitiveA,tintA,units.x,p).rgb,a);
     vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
     gl_FragDepth=.5+.5*clip.z/clip.w;
     vec3 lit=shadeRetro(color,n,p,mix(propsB,propsA,a),mix(retroB,retroA,a));
     #ifdef COATED_JOINT
      float sun=sampleSunShadow(p,n);
      lit=mix(layer(lit,coatB,finishesB,toB,originB,spanB,p,n,sun),layer(lit,coatA,finishesA,toA,originA,spanA,p,n,sun),a);
     #endif
     gl_FragColor=vec4(lit,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`});
 }
 clear(){
  for(const {mesh} of this.pairs){mesh.removeFromParent();mesh.material.dispose();}
  this.groups.length=0;this.pairs.length=0;this.used.clear();
 }
 prune(){
  for(const [key,field] of this.fields)if(!this.used.has(key)){if(field&&field.tex!==neutralVolume)field.tex.dispose();field?.finishMap?.dispose();this.fields.delete(key);}
 }
 add(asset,group,materials){
  if(asset.parts.length<2)return;
  const nodes=[];
  for(const p of asset.parts){
   const ids=[...new Set(p.stamps.map(s=>s.materialId))];
   const key=JSON.stringify([p.stamps,p.partBlend,ids.map(id=>materials.get(id))]);
   this.used.add(key);
   if(!this.fields.has(key))this.fields.set(key,partField(p,materials));
   const field=this.fields.get(key);if(!field)continue;
   const object=group.children.find(o=>o.userData.partId===p.id);
   if(object)nodes.push({field,object,index:nodes.length,world:new T.Box3(),inverse:new T.Matrix4(),partners:new Map()});
  }
  if(nodes.length<2)return;
  this.groups.push(nodes);
 }
 meshFor(a,b){
  const existing=a.partners.get(b);
  if(existing)return existing;
  const mat=new T.ShaderMaterial({side:T.BackSide,vertexShader:this.base.vertexShader,fragmentShader:this.base.fragmentShader});
   const coated=[a,b].some(({field})=>field.coat.x>0 || field.finishMap);
   if(coated)mat.defines={COATED_JOINT:1};
   mat.name='Studio blended part surface';
   mat.uniforms={...this.base.uniforms,low:{value:new T.Vector3()},high:{value:new T.Vector3()},units:{value:new T.Vector2()},width:{value:0}};
   for(const [suffix,node] of [['A',a],['B',b]]){
    if(coated){
     mat.uniforms['finishes'+suffix]={value:node.field.finishMap??neutralVolume};
     mat.uniforms['coat'+suffix]={value:node.field.finishMap?new T.Vector2(-1,1):node.field.coat};
    }
    for(const [name,value] of Object.entries({field:node.field.tex,origin:node.field.origin,span:node.field.span,retro:node.field.retro,props:node.field.props,primitive:node.field.primitive,tint:node.field.color,to:node.inverse}))
     mat.uniforms[name+suffix]={value};
   }
   const mesh=new T.Mesh(boundsGeometry,mat);mesh.visible=false;this.scene.add(mesh);
   this.pairs.push({a,b,mesh});a.partners.set(b,mesh);
   return mesh;
 }
 update(){
  for(const {mesh} of this.pairs)mesh.visible=false;
  for(const nodes of this.groups){
   if(!nodes[0].object.parent.visible)continue;
   for(const node of nodes){
    const m=node.object.matrixWorld,scale=tmp.setFromMatrixScale(m);
    node.scale=Math.min(scale.x,scale.y,scale.z);
    node.world.copy(node.field.box).applyMatrix4(m);node.inverse.copy(m).invert();
    node.margin=node.field.strength*node.scale*.5;
    node.left=node.world.min.x-node.margin;
   }
   nodes.sort((a,b)=>a.left-b.left);
   for(let i=0;i<nodes.length;i++){
    const a=nodes[i];if(!a.object.visible)continue;
    const right=a.world.max.x+a.margin;
    for(let j=i+1;j<nodes.length;j++){
     const b=nodes[j];if(b.left>=right)break;
     if(!b.object.visible)continue;
     // Harmonic mean of the two physical widths: either part can adjust the joint,
     // and a thin feather still limits how far a thick torso can reach.
     const k=4*a.margin*b.margin/(a.margin+b.margin);
     if(a.world.min.x>=b.world.max.x+k||b.world.min.x>=a.world.max.x+k||
        a.world.min.y>=b.world.max.y+k||b.world.min.y>=a.world.max.y+k||
        a.world.min.z>=b.world.max.z+k||b.world.min.z>=a.world.max.z+k)continue;
     const mesh=a.index<b.index?this.meshFor(a,b):this.meshFor(b,a);
     const u=mesh.material.uniforms;
     u.low.value.copy(a.world.min).max(b.world.min).addScalar(-k*.5);
     u.high.value.copy(a.world.max).min(b.world.max).addScalar(k*.5);
     mesh.scale.subVectors(u.high.value,u.low.value);
     mesh.visible=true;mesh.position.addVectors(u.low.value,u.high.value).multiplyScalar(.5);
     u.width.value=k;
     if(a.index<b.index)u.units.value.set(a.scale,b.scale);else u.units.value.set(b.scale,a.scale);
    }
   }
  }
 }
 dispose(){this.clear();this.prune();this.base.dispose();}
}

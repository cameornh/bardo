import {projectionGLSL,rayShiftGLSL} from './vertex-wobble.js';
import {studioSpectralGLSL} from './spectral-studio-light.js';
import {finishIndex} from './spectral-optics.js';
import {bindCurves} from './curve-tree.js';
import {curveProxy,pickVolume} from './curve-ray.js';
import {curveSurface,hitCurve} from './curve-stroke.js';
import * as T from 'three';
import {surfaceTufts} from './surface-tufts.js';
import {pigmentColor} from './surface-pigment.js';
import {markProfile,ribbonWidth,supportedMark} from './gaussian-marks.js';
import {reflectedSurfaceClip} from './wave-surface.js';
import {birdSounds} from './sound-synthesis.js';

const sections=10, lanes=[-1,0,1];
const projectLobe=` vec4 c=modelViewMatrix*vec4(center,1.);float z=max(.03,-c.z);
 vec3 jx=vec3(1.,0.,c.x/z)*(projectionMatrix[0][0]*viewport.x*.5/z);
 vec3 jy=vec3(0.,1.,c.y/z)*(projectionMatrix[1][1]*viewport.y*.5/z);
 vec3 px=vec3(dot(jx,A),dot(jx,B),dot(jx,C)),py=vec3(dot(jy,A),dot(jy,B),dot(jy,C));
 float a=dot(px,px)+.18,b=dot(px,py),d=dot(py,py)+.18;
 float mid=(a+d)*.5,delta=length(vec2((a-d)*.5,b)),theta=.5*atan(2.*b,a-d);
 vec2 u=vec2(cos(theta),sin(theta)),v=vec2(-u.y,u.x);
 uvG=position.xy*2.7;vec2 offset=u*sqrt(max(.1,mid+delta))*uvG.x+v*sqrt(max(.1,mid-delta))*uvG.y;
 vec4 clip=rasterClip(projectionMatrix*c);clip.xy+=offset*2./viewport*clip.w;
 gl_Position=c.z<-.03?clip:vec4(2.,2.,2.,1.);
`;
const vertex=`
attribute vec2 lobe,profile;attribute vec3 root,axis,markUp,tint;attribute vec4 style,props;attribute vec2 coat;attribute float swing,highlight,retro;
uniform vec2 viewport;
varying vec2 uvG;varying vec3 world,norm,base;varying vec4 finish;varying float extent,softDab;flat varying float vRetro;flat varying vec2 vCoat;varying vec3 coatPoint;flat varying vec3 coatAxis;
void main(){
 vRetro=retro;vCoat=coat;coatPoint=root;coatAxis=normalize(mat3(modelMatrix)*axis);
 float t=lobe.x, lane=lobe.y, len=style.x, kind=style.w;
 vec3 side=normalize(cross(axis,markUp));
 vec3 dir=axis*cos(swing)+markUp*sin(swing),up=normalize(cross(side,dir));
 if(kind>1.5){
  mat3 basis=mat3(dir,up,side);
  vec4 point=vec4(root+basis*position,1.);
  gl_Position=rasterClip(projectionMatrix*modelViewMatrix*point);
  world=(modelMatrix*point).xyz;
  norm=normalize(transpose(inverse(mat3(modelMatrix)))*basis*normal);
  base=mix(tint,vec3(.15,.72,.84),.45*highlight);
  finish=props;extent=0.;softDab=step(2.5,kind);
  uvG=vec2(softDab*lane*2.2,0.);
  return;
 }
 float form=mix(sin(3.14159*pow(t,profile.x)),1.-t,profile.y);
 float width=len*style.y*(.07+.93*max(0.,form));
 float rise=style.z*t*t*.48;
 vec3 center=root+len*(dir*t+up*rise)+width*(lane*.49*side+abs(lane)*.055*up);
 vec3 tangent=normalize(dir+up*(style.z*t*.96)),across=normalize(side+up*(lane*.11));
 vec3 n=normalize(cross(across,tangent));
 // The three axes are the square root of this lobe's 3D covariance.
 mat3 mv=mat3(modelViewMatrix);
 vec3 A=mv*tangent*(len*.086),B=mv*across*(width*.39),C=mv*n*(len*.012);
 softDab=step(.5,kind);
 if(softDab>.5){
  // A dab is one oriented volume. Its curvature bends the rest axis at the root.
  tangent=normalize(dir+up*(style.z*.48));n=normalize(cross(side,tangent));
  center=root+tangent*len*.5;
  A=mv*tangent*(len*.23);B=mv*side*(len*style.y*.46);C=mv*n*(len*style.y*.30);
 }
${projectLobe}
 extent=max(length(mv*tangent)*len*.18,length(mv*across)*width*.9);
 norm=normalize(transpose(inverse(mat3(modelMatrix)))*n);world=(modelMatrix*vec4(center,1.)).xyz;
 base=tint*(.72+.28*t+.08*(1.-abs(lane)));
 base=mix(base,vec3(.15,.72,.84),.45*highlight);finish=props;
}`;
function sectionMark(m,points=m.points){
 return ['analytic','volume'].includes(m.section)?{...m,points,section:'tube',flatten:0}:{...m,points};
}
function refreshSweep(g,mark,points){
 const surface=curveSurface(sectionMark(mark,points));
 if(mark.segments&&g.attributes.position.array.length!==surface.positions.length){
  g.dispose();
  g.setAttribute('position',new T.Float32BufferAttribute(surface.positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(surface.normals,3));
  g.setAttribute('lobe',new T.Float32BufferAttribute(surface.lobes,2));
  g.setIndex(surface.indices);
 }else if(mark.segments){
  g.index.array.set(surface.indices);
  g.index.needsUpdate=true;
 }
 const {position,normal}=g.attributes;
 position.array.set(surface.positions);normal.array.set(surface.normals);
 position.needsUpdate=normal.needsUpdate=true;
 const radius=Math.sqrt(3)*Math.max(...surface.positions.map(Math.abs));
 g.boundingSphere.center.fromArray(mark.root);g.boundingSphere.radius=radius;
 g.boundingSphere.getBoundingBox(g.boundingBox);
}
function geometry(records,materials){
 const g=new T.InstancedBufferGeometry(),positions=[],lobes=[],indices=[];
 const firstMark=records[0].mark,dab=firstMark.kind==='dab',count=dab?1:sections;
 if(firstMark.kind==='curve'){
  const surface=curveSurface(sectionMark(firstMark,records[0].points));
  positions.push(...surface.positions);lobes.push(...surface.lobes);indices.push(...surface.indices);
  g.setAttribute('normal',new T.Float32BufferAttribute(surface.normals,3));
 }else
 for(let i=0;i<count;i++)for(const lane of dab?[0]:lanes){
   const first=positions.length/3;
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){positions.push(x,y,0);lobes.push((i+.5)/count,lane);}
   indices.push(first,first+1,first+2,first,first+2,first+3);
 }
 g.setIndex(indices);g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('lobe',new T.Float32BufferAttribute(lobes,2));
 const add=(name,size,values)=>g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),size));
 const marks=records.map(r=>r.mark);
 for(const [name,key] of [['axis','axis'],['markUp','up'],['root','root']])add(name,3,marks.flatMap(m=>m[key]));
 add('profile',2,marks.flatMap(markProfile));
 add('style',4,marks.flatMap(m=>[m.length,m.width,m.curl,m.kind==='curve'?(m.section==='soft'?3:2):Number(m.kind==='dab')]));
 add('tint',3,marks.flatMap(m=>pigmentColor(new T.Color(materials.get(m.materialId).color),m.pigment).toArray()));
 add('coat',2,marks.flatMap(m=>{const f=materials.get(m.materialId);return [finishIndex(f.structuralFinish),f.opticalScale??1];}));
 add('retro',1,marks.map(m=>materials.get(m.materialId).retroreflection??0));
 add('props',4,marks.flatMap(m=>{const p=materials.get(m.materialId);return [p.roughness,p.metallic,p.opacity,p.emission];}));
 add('highlight',1,records.map(()=>0));
 add('swing',1,records.map(r=>r.angle||0));g.attributes.swing.setUsage(T.DynamicDrawUsage);
 g.instanceCount=marks.length;g.boundingBox=new T.Box3();
 for(const m of marks){
   const root=new T.Vector3(...m.root),radius=m.kind==='curve'?Math.max(...positions.map(Math.abs))*Math.sqrt(3):1.8*m.length;
   g.boundingBox.union(new T.Box3(root.clone().addScalar(-radius),root.addScalar(radius)));
 }
 g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
 return g;
}

function* strokeBatches(owned){
 const ribbons=[],dabs=[];
 for(const row of owned){
  if(row.mark.kind==='curve')yield [row];
  else if(row.mark.kind==='dab')dabs.push(row);
  else ribbons.push(row);
 }
 if(ribbons.length)yield ribbons;
 if(dabs.length)yield dabs;
}

  export class PaintedView{
   constructor(uniforms,lighting){
    this.lighting=lighting;this.scene=new T.Scene();this.batches=[];this.tufts=[];
    this.shadowMaterial=new T.ShaderMaterial({colorWrite:false,depthWrite:true,depthTest:true,side:T.DoubleSide,
     vertexShader:`
      attribute vec2 lobe,profile;attribute vec3 root,axis,markUp;attribute vec4 style;attribute float swing;
      varying vec2 vG;
      void main(){
       float t=lobe.x, lane=lobe.y, len=style.x, kind=style.w;
       vec3 side=normalize(cross(axis,markUp));
       vec3 dir=axis*cos(swing)+markUp*sin(swing),up=normalize(cross(side,dir));
       if(kind>1.5){
        vG=vec2(kind>2.5?lane*2.:0.,0.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(root+mat3(dir,up,side)*position,1.);
        return;
       }
       float form=mix(sin(3.14159*pow(t,profile.x)),1.-t,profile.y);
       float width=len*style.y*(.07+.93*max(0.,form));
       float rise=style.z*t*t*.48;
       vec3 center=root+len*(dir*t+up*rise)+width*(lane*.49*side+abs(lane)*.055*up);
       vec3 tangent=normalize(dir+up*(style.z*t*.96)),across=normalize(side+up*(lane*.11));
       vec3 A=tangent*(len*.086),B=across*(width*.39);
       if(step(.5,kind)>.5){
        tangent=normalize(dir+up*(style.z*.48));
        center=root+tangent*len*.5;
        A=tangent*(len*.23);B=side*(len*style.y*.46);
       }
       vG=position.xy*1.4;
       vec3 localP=center+A*vG.x+B*vG.y;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(localP,1.);
      }`,
     fragmentShader:'varying vec2 vG;void main(){if(dot(vG,vG)>1.5)discard;gl_FragColor=vec4(0.);}'
    });
    this.material=new T.ShaderMaterial({uniforms,vertexShader:projectionGLSL(uniforms,true)+vertex,fragmentShader:rayShiftGLSL(uniforms)+lighting+studioSpectralGLSL+reflectedSurfaceClip+`
   varying vec2 uvG;varying vec3 world,norm,base;varying vec4 finish;varying float extent,softDab;flat varying float vRetro;flat varying vec2 vCoat;varying vec3 coatPoint;flat varying vec3 coatAxis;
   uniform vec2 viewport;uniform mat4 projectionMatrix;
   void main(){float w=exp(-.5*dot(uvG,uvG));float aa=clamp(fwidth(w),.002,.022);
    if(w<.09-aa||belowReflector(world))discard;
    vec3 vc=(viewMatrix*vec4(world,1.)).xyz,nv=mat3(viewMatrix)*norm;
    vec3 ray=vec3((2.*gl_FragCoord.xy/viewport-1.-rasterDelta)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.);
    float den=dot(ray,nv),depth=-vc.z;
    if(abs(den)>.0001)depth=clamp(dot(vc,nv)/den,depth-extent,depth+extent);
    vec4 clip=projectionMatrix*vec4(ray*max(.03,depth),1.);gl_FragDepth=.5+.5*clip.z/clip.w;
    vec3 n=normalize(norm);
    vec3 lit=shadeRetro(base,n,world,finish,vRetro);
    // Diffuse light passes through thin blades. At grazing angles both faces
    // contribute, so neighboring lobes do not flip between light and dark.
    float grazing=1.-smoothstep(.02,.42,abs(dot(n,normalize(cameraPosition-world))));
    vec3 through=base*(.5*(env(n,1.)+env(-n,1.))+vec3(.49,.46,.4));
    lit=mix(lit,through,grazing*(1.-finish.y)*finish.x*.84);
    if(vCoat.x>.5)lit=coatSurface(lit,vCoat,coatPoint,world,n,coatAxis,sampleSunShadow(world,n));
    gl_FragColor=vec4(lit,finish.z*smoothstep(.09-aa,.09+aa,w)*mix(1.,w,softDab));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,transparent:true,depthWrite:true,side:T.DoubleSide,forceSinglePass:true});
  this.material.name='Studio painted Gaussian attachments';
 }
 budgetMaterial(){
  // Share the same projection, per-pixel depth, lighting and fog as paint.
  return new T.ShaderMaterial({uniforms:this.material.uniforms,fragmentShader:this.material.fragmentShader,
   transparent:true,depthWrite:true,side:T.DoubleSide,forceSinglePass:true,vertexShader:projectionGLSL(this.material.uniforms,true)+`
    attribute vec3 root,axis,sideAxis,markUp,tint;
    attribute vec4 props;attribute vec2 coat;attribute float retro;uniform vec2 viewport;
    varying vec2 uvG;varying vec3 world,norm,base;varying vec4 finish;varying float extent,softDab;flat varying float vRetro;flat varying vec2 vCoat;varying vec3 coatPoint;flat varying vec3 coatAxis;
    void main(){
     mat3 mv=mat3(modelViewMatrix);
     vec3 center=root,A=mv*axis,B=mv*sideAxis,C=mv*markUp;
     ${projectLobe}
     extent=max(length(A),length(B));softDab=0.;
     vec3 normalW=transpose(inverse(mat3(modelMatrix)))*markUp;
     norm=normalW/max(1e-10,length(normalW));world=(modelMatrix*vec4(center,1.)).xyz;
     base=tint;finish=props;vRetro=retro;vCoat=coat;coatPoint=root;coatAxis=normalize(mat3(modelMatrix)*axis);
    }`});
 }
 clear(){this.clearPreview();for(const b of this.batches){
  b.sweep.dispose();b.proxy?.geometry.dispose();b.proxy?.shader.dispose();
 }this.batches=[];for(const b of this.tufts)b.mesh.geometry.dispose();this.tufts=[];this.scene.clear();}
 rebuild(view,sim=null){
  this.clear();this.sim=sim;this.revision=sim?.paintedHinges?.revision;
  const materials=new Map(view.library.materials.map(m=>[m.id,m]));
  for(const [id,group] of view.groups){
   const asset=view.library.assets.find(a=>a.id===group.userData.assetId);
   for(const obj of group.children){
    const p=asset.parts.find(x=>x.id===obj.userData.partId);
    if(!p)continue;
    const tufts=surfaceTufts(p,view.surfaces?.get(asset.id+':'+p.id),materials);
    if(tufts.length){
     const mesh=new T.Mesh(geometry(tufts,materials),this.material);mesh.matrixAutoUpdate=false;
     this.tufts.push({mesh,obj,group});this.scene.add(mesh);
    }
    if(!p.marks?.length)continue;
    const records=sim?sim.paintedHinges.parts.get(id+':'+p.id)||[]:
      p.marks.filter(m=>supportedMark(p,m,materials)).map(mark=>({mark}));
    if(!sim)bindCurves(records);
    const owners=new Map();
    for(const r of records){if(r.hidden)continue;const key=r.owner||obj;if(!owners.has(key))owners.set(key,[]);owners.get(key).push(r);}
    for(const [owner,owned] of owners)for(const rows of strokeBatches(owned)){
     const row=rows[0],m=row.mark;
     // Reserve one display-only lower bill in the placed bird's own batch.
     // Its hinge follows the edited mark and the placed body's physics pose.
     const bill=view.birdCalls&&view.mode==='world'&&birdSounds.has(asset.fauna?.speciesId)
      ?rows.findIndex(r=>r.mark.id==='bill'&&r.mark.kind==='ribbon'):-1;
     const jaw=bill<0?null:rows[bill].mark;
     const sweep=geometry(jaw?[...rows,{mark:{...jaw,length:jaw.length*.94,width:jaw.width*.74}}]:rows,materials);
     sweep.instanceCount=rows.length;
     const proxy=['analytic','volume'].includes(m.section)&&!row.xpbd?.rod.edges.some(e=>e.cut)?curveProxy(m,materials.get(m.materialId),this.material.uniforms,this.lighting):null;
     proxy?.update(row.points);
     const mesh=new T.Mesh(proxy?.geometry??sweep,proxy?.shader??this.material);mesh.matrixAutoUpdate=false;
     this.batches.push({mesh,sweep,proxy,owner,rows,bill,id,part:p,assetId:asset.id});this.scene.add(mesh);
    }
   }
  }
  this.update(view,sim);this.highlightSelection();
 }
 update(view,sim){
  if(this.sim!==sim||this.revision!==sim?.paintedHinges?.revision)return this.rebuild(view,sim);
  for(const {mesh,obj,group} of this.tufts){
   mesh.visible=obj.visible&&group.visible;
   if(mesh.visible){obj.updateWorldMatrix(true,false);mesh.matrix.copy(obj.matrixWorld);mesh.matrixWorldNeedsUpdate=true;}
  }
  for(const b of this.batches){
   const {mesh,owner,rows,id,sweep,proxy}=b,row=rows[0];
   mesh.visible=view.groups.get(id)?.visible!==false;
   if(!mesh.visible)continue;
   if(!sim)owner.updateWorldMatrix(true,false);
   mesh.matrix.copy(row.fallen??row.detached??(sim?owner.matrix:owner.matrixWorld));mesh.matrixWorldNeedsUpdate=true;
   if(row.points){
    if(row.version!==b.version){
     if(proxy&&row.xpbd?.rod.edges.some(e=>e.cut)){
      proxy.geometry.dispose();proxy.shader.dispose();b.proxy=null;
      mesh.geometry=sweep;mesh.material=this.material;
     }
     refreshSweep(sweep,row.directors?{...row.mark,directors:row.directors,segments:row.xpbd?.rod.edges}:row.mark,row.points);b.proxy?.update(row.points);b.version=row.version;
    }
    continue;
   }
   const attr=mesh.geometry.attributes.swing;let dirty=false;
   const gape=b.bill>=0&&!rows[b.bill].fallen&&!rows[b.bill].detached?view.birdCalls.placedGape(id):0;
   for(let i=0;i<rows.length;i++){
    const v=Math.fround((rows[i].angle||0)+(i===b.bill ? .105*gape : 0));
    if(attr.array[i]!==v){attr.array[i]=v;dirty=true;}
   }
   if(b.bill>=0){
    sweep.instanceCount=rows.length+Number(gape>0);
    const lower=Math.fround((rows[b.bill].angle||0)-.49*gape);
    if(attr.array[rows.length]!==lower){attr.array[rows.length]=lower;dirty=true;}
   }
   if(dirty)attr.needsUpdate=true;
  }
 }
 setMarkSwings(instanceId,swings){
  if(!swings)return;
  for(const b of this.batches){
   if(b.id!==instanceId)continue;
   for(let i=0;i<b.rows.length;i++){
    const angle=swings[b.rows[i].mark.id];
    if(angle!==undefined)b.rows[i].angle=angle;
   }
  }
 }
 select(partId,markId){
  if(this.selectedPart===partId&&this.selectedMark===markId)return;
  this.selectedPart=partId;this.selectedMark=markId;this.highlightSelection();
 }
 highlightSelection(){
  for(const b of this.batches){
   const a=b.sweep.attributes.highlight;
   for(let i=0;i<b.rows.length;i++){
    const selected=Number(!this.sim&&b.id==='editor'&&b.part.id===this.selectedPart&&b.rows[i].mark.id===this.selectedMark);
    if(b.proxy)b.proxy.shader.uniforms.selectedStroke.value=selected;
    if(a.array[i]!==selected){a.array[i]=selected;a.needsUpdate=true;}
   }
  }
 }
 // Test against the curled ribbon in root space. Picking uses the same length,
 // width profile and current hinge angle as the GPU-drawn footprint.
 pick(ray,nearest=null){
  const inverse=new T.Matrix4(),local=new T.Ray();
  for(const b of this.batches){
   if(!b.mesh.visible||b.rows[0].fallen||b.rows[0].detached)continue;
   const matrix=b.mesh.matrix;local.copy(ray).applyMatrix4(inverse.copy(matrix).invert());
   if(!local.intersectsBox(b.mesh.geometry.boundingBox))continue;
   for(const {mark:m,angle=0,owner} of b.rows){
    const root=new T.Vector3(...m.root);
    if(m.kind!=='curve'&&local.distanceSqToPoint(root)>(1.8*m.length)**2)continue;
    const dir=new T.Vector3(...m.axis),up=new T.Vector3(...m.up),side=dir.clone().cross(up);
    dir.applyAxisAngle(side,angle);up.applyAxisAngle(side,angle);
    if(m.kind==='curve'){
     const hit=b.proxy?pickVolume(ray,b.mesh.geometry,matrix):hitCurve(ray,b.mesh.geometry,matrix,root,dir,up,side);
     if(hit&&(!nearest||hit.distance<nearest.distance))nearest={...hit,mark:m,materialId:m.materialId,partId:b.part.id,assetId:b.assetId,instanceId:b.id,bodyKey:owner?.key};
     continue;
    }
    if(m.kind==='dab'){
     const tangent=dir.clone().addScaledVector(up,.48*m.curl).normalize(),n=side.clone().cross(tangent);
     const center=root.clone().addScaledVector(tangent,m.length*.5);
     const ellipsoid=new T.Matrix4().makeBasis(tangent.clone().multiplyScalar(.50*m.length),
      side.clone().multiplyScalar(m.length*m.width),n.clone().multiplyScalar(.66*m.length*m.width)).setPosition(center);
     const sphereRay=local.clone().applyMatrix4(ellipsoid.clone().invert());
     const surface=sphereRay.intersectSphere(new T.Sphere(new T.Vector3(),1),new T.Vector3());
     if(surface){
      const world=matrix.clone().multiply(ellipsoid),point=surface.clone().applyMatrix4(world),distance=point.distanceTo(ray.origin);
      if(!nearest||distance<nearest.distance)nearest={point,distance,mark:m,materialId:m.materialId,normal:surface.applyNormalMatrix(new T.Matrix3().getNormalMatrix(world)),partId:b.part.id,assetId:b.assetId,instanceId:b.id,bodyKey:owner?.key};
     }
     continue;
    }
    const [bias,taper]=markProfile(m);
    for(let i=0;i<sections;i++){
     const t=(i+.5)/sections, tangent=dir.clone().addScaledVector(up,m.curl*t*.96).normalize(),n=side.clone().cross(tangent);
     const center=root.clone().addScaledVector(dir,m.length*t).addScaledVector(up,m.length*m.curl*t*t*.48);
     const den=n.dot(local.direction);if(Math.abs(den)<1e-7)continue;
     const s=n.dot(center.clone().sub(local.origin))/den;if(s<0)continue;
     const point=local.at(s,new T.Vector3()),d=point.clone().sub(center);
     const form=ribbonWidth(t,bias,taper);
     if(Math.abs(d.dot(side))>m.length*m.width*(.07+.93*form)*1.12||Math.abs(d.dot(tangent))>m.length*.09)continue;
     point.applyMatrix4(matrix);const distance=point.distanceTo(ray.origin);
     if(!nearest||distance<nearest.distance)nearest={point,distance,mark:m,materialId:m.materialId,normal:n.applyNormalMatrix(new T.Matrix3().getNormalMatrix(matrix)),partId:b.part.id,assetId:b.assetId,instanceId:b.id,bodyKey:owner?.key};
    }
   }
  }
  return nearest;
 }
 preview(marks,object,materials){
  if(!marks?.length){this.clearPreview();return;}
  if(marks[0].kind==='curve'||this.ghost?.geometry.instanceCount!==marks.length || this.ghostDab!==(marks[0].kind==='dab')){
   this.clearPreview();
   this.ghostDab=marks[0].kind==='dab';
   this.ghost=new T.Mesh(geometry(marks.map(mark=>({mark})),materials),this.material);
   this.ghost.frustumCulled=false;this.ghost.matrixAutoUpdate=false;this.scene.add(this.ghost);
  }else{
   const attr=this.ghost.geometry.attributes;
   marks.forEach((m,i)=>{
    attr.axis.setXYZ(i,...m.axis);attr.markUp.setXYZ(i,...m.up);
    attr.profile.setXY(i,...markProfile(m));
    attr.style.setXYZW(i,m.length,m.width,m.curl,Number(m.kind==='dab'));
   });
   for(const key of ['axis','markUp','style','profile'])attr[key].needsUpdate=true;
  }
  object.updateWorldMatrix(true,false);this.ghost.matrix.copy(object.matrixWorld);this.ghost.matrixWorldNeedsUpdate=true;
 }
 clearPreview(){if(this.ghost){this.ghost.removeFromParent();this.ghost.geometry.dispose();this.ghost=null;}}
  drawShadows(renderer,shadowCamera){
   if(!this.batches.length)return;
   let any=false;
   for(const b of this.batches)if(b.mesh.visible){b.mesh.geometry=b.sweep;b.mesh.material=this.shadowMaterial;any=true;}
   if(any)renderer.render(this.scene,shadowCamera);
   for(const b of this.batches){b.mesh.geometry=b.proxy?.geometry??b.sweep;b.mesh.material=b.proxy?.shader??this.material;}
  }
  dispose(){this.clearPreview();this.clear();this.material.dispose();this.shadowMaterial.dispose();}
 }

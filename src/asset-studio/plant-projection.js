import * as T from 'three';

// WebGL stores pose and conic in four textures. Native wgpu also caches shading.
// Only cache a single camera pass. A reflection has its own projection and size.
const writeRecord=`
 flat in vec4 centerBlend,axisSoft,widthRatio,conic;
 layout(location=1) out vec4 major;
 layout(location=2) out vec4 minorAxis;
 layout(location=3) out vec4 shape;
 void main(){
  gl_FragColor=centerBlend;
  major=axisSoft;
  minorAxis=widthRatio;
  shape=conic;
 }`;

export class PlantProjection {
 constructor(oit){
  this.scene=new T.Scene();
  this.records=new Map();
  this.uniforms=oit.uniforms;
  const u=this.uniforms;
  u.projectionSize={value:new T.Vector2()};
  u.projectionSpan={value:new T.Vector2()};
  this.fields=['projectedCenter','projectedAxis','projectedWidth','projectedShape'];
  for(const key of this.fields)u[key]={value:null};
  this.writers=oit.rangeMaterials.slice(0,2).map(mat=>new T.ShaderMaterial({
   uniforms:u,defines:{...mat.defines,WRITE_PROJECTION:1},vertexShader:mat.vertexShader,
   fragmentShader:writeRecord,depthWrite:false,depthTest:false,toneMapped:false
  }));
  const readers=materials=>materials.slice(0,2).map(m=>new T.ShaderMaterial({
   uniforms:u,defines:{...m.defines,READ_PROJECTION:1},vertexShader:m.vertexShader,
   fragmentShader:m.fragmentShader,transparent:true,depthTest:false,depthWrite:false,
   side:T.DoubleSide,forceSinglePass:true,toneMapped:false,blending:T.CustomBlending,
   blendEquation:m.blendEquation,blendSrc:m.blendSrc,blendDst:m.blendDst
  }));
  this.depth=readers(oit.rangeMaterials);
  this.color=readers(oit.layerMaterials);
 }

 register(mesh){
  const source=mesh.geometry;
  const g=new T.InstancedBufferGeometry();
  // Secondary leaf marks can be hidden by drawRange. Keep the original
  // vertex IDs so the primary and secondary index lists can share storage.
  const indices=[];
  for(let i=0;i<source.index.count;i+=6)indices.push(source.index.array[i]);
  g.setIndex(indices);
  const points=new T.Points(g,this.writers[mesh.userData.lod]);
  points.frustumCulled=false;
  const span=new T.Vector2(0,source.attributes.position.count/4);
  const bind=(renderer,scene,camera,geometry,material)=>{
   this.uniforms.projectionSpan.value.copy(span);
   material.uniformsNeedUpdate=true;
  };
  points.onBeforeRender=bind;
  this.scene.add(points);
  const record={points,span,bind,prior:mesh.onBeforeRender};
  this.records.set(mesh,record);
  return record;
 }

 prepare(renderer,camera,group,minimum=8192){
  for(const {points} of this.records.values())points.visible=false;
  let count=0;
  for(const mesh of group.children){
   if(!mesh.visible||mesh.userData.lod>=2)continue;
   const source=mesh.geometry;
   // Each stored conic is addressed by vertex ID / 4. Live switching
   // preserves swept leaves, which share vertices between sections.
   // Keep those mixed meshes on the ordinary two-pass shader.
   if(source.userData.curves||source.attributes.position.count%4||source.index.count%6||source.drawRange.start)continue;
   const {span,points}=this.records.get(mesh)??this.register(mesh);
   span.x=count;
   count+=span.y*source.instanceCount;
   const g=points.geometry;
   for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,attr);
   g.instanceCount=source.instanceCount;
   delete g._maxInstanceCount;
   g.setDrawRange(0,Math.min(source.drawRange.count,source.index.count)/6);
   points.visible=true;
  }
  this.eligible=count;
  if(!count||count<minimum||count>524288)return false;
  const height=2**Math.ceil(Math.log2(count/1024));
  if(!this.target){
   this.target=new T.WebGLRenderTarget(1024,height,{count:4,type:T.FloatType,depthBuffer:false,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  }else if(height>this.target.height)this.target.setSize(1024,height);
  const u=this.uniforms;
  u.projectionSize.value.set(1024,this.target.height);
  renderer.setRenderTarget(this.target);
  renderer.setClearColor(0,0);
  renderer.clear(true,false,false);
  renderer.render(this.scene,camera);
  this.fields.forEach((name,i)=>{u[name].value=this.target.textures[i];});
  this.passes=(this.passes??0)+1;
  this.count=count;
  return true;
 }

 bind(group,depth){
  for(const [mesh,record] of this.records){
   if(!record.points.visible||!mesh.visible||mesh.parent!==group)continue;
   mesh.material=(depth?this.depth:this.color)[mesh.userData.lod];
   mesh.onBeforeRender=record.bind;
  }
 }

 restore(){
  for(const [mesh,record] of this.records)mesh.onBeforeRender=record.prior;
 }

 dispose(){
  this.restore();
  for(const {points} of this.records.values()){
   // The original mesh owns the shared vertex attributes.
   points.geometry.attributes={};
   points.geometry.dispose();
  }
  this.records.clear();
  this.target?.dispose();
  for(const mat of [...this.writers,...this.depth,...this.color])mat.dispose();
 }
}

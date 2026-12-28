import {flightFragment} from './coastal-flight.js';
import {airPathGLSL} from './coastal-clouds.js';
import * as THREE from 'three';
import {CoastalHeat,coastalRefractionGLSL} from './coastal-heat.js';
import {BED_SIDE,submergedEye,planktonPigment,columnGLSL,updateWaterColumn} from './coastal-water-column.js';
import {medium,sceneProjection} from './water-optics.js';

export class WaterCapture{
 constructor(uniforms,lighting){
  this.source=new THREE.WebGLRenderTarget(1,1);
  this.source.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  this.mirror=new THREE.WebGLRenderTarget(1,1);
  this.bulk=new THREE.WebGLRenderTarget(1,1);this.bulk.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  this.camera=new THREE.PerspectiveCamera();
  this.lastCamera=new THREE.Matrix4();this.lastProjection=new THREE.Matrix4();this.nextReflection=-Infinity;this.frame=0;this.mirrorFrame=-2;this.direction=new THREE.Vector3();this.clearColor=new THREE.Color();
  this.u=uniforms;this.bounds=new THREE.Box3();this.partBounds=new THREE.Box3();
  Object.assign(uniforms,{
   columnPigment:{value:0},columnState:{value:new THREE.Vector4()},columnBed:{value:new Float32Array(BED_SIDE**2)},columnOrigin:{value:new THREE.Vector2()},
   columnFlux:{value:null},columnFluxOrigin:{value:new THREE.Vector2()},columnFocus:{value:0},
   boundsMin:{value:new THREE.Vector3()},boundsMax:{value:new THREE.Vector3()},skyColor:{value:new THREE.Color()},bulkDepth:{value:this.bulk.depthTexture},bulkColor:{value:this.bulk.texture},
   sceneColor:{value:this.source.texture},sceneDepth:{value:this.source.depthTexture},
   mirrorColor:{value:this.mirror.texture},mirrorVP:{value:new THREE.Matrix4()},
   viewport:{value:new THREE.Vector2()},inverseProjection:{value:new THREE.Matrix4()},
   submerged:{value:0},finiteBed:{value:false},absorption:{value:0},scattering:{value:.05},ior:{value:1.333},opacity:{value:.45},
   opticsWaterSide:{value:0},opticsHasBulk:{value:false},hasOpticsBounce:{value:false},forceOpticsFallback:{value:false},
   bounceColor:{value:null},bounceDepth:{value:null}
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.copy=new THREE.Mesh(geometry,new THREE.ShaderMaterial({uniforms,depthFunc:THREE.AlwaysDepth,
   vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:lighting+medium+`uniform float submerged;uniform sampler2D bulkDepth,bulkColor;
   #ifdef COASTAL_SUBMERGED
   ${columnGLSL}
   #endif
   #ifdef COASTAL_HEAT
   ${coastalRefractionGLSL}
   ${airPathGLSL}
   uniform vec3 marineHorizon;
   #endif
   void main(){vec2 uv=gl_FragCoord.xy/viewport;
    #if defined(COASTAL_HEAT) && !defined(COMPOSITE_HEAT)
    uv=coastalHeatUv(uv);
    #endif
    float d=texture2D(sceneDepth,uv).r;
    vec3 c=texture2D(sceneColor,uv).rgb;
    #ifndef COASTAL_SUBMERGED
    if(submerged>.5)c=inWater(c,length(viewPoint(uv,d)));
    #endif
    float wd=texture2D(bulkDepth,uv).r;if(wd<d){c=texture2D(bulkColor,uv).rgb;d=wd;}
    #ifdef COASTAL_SUBMERGED
    vec3 v=viewPoint(uv,d),ray=normalize(v)*mat3(viewMatrix);
    vec3 mid=cameraPosition+ray*(.5*min(waterReach,length(v)));
    c=coastalSightPath(c,cameraPosition,ray,length(v),env(vec3(0,1,0),1.),sunColor,sunDirection,cloudBeam(mid));
    #endif
    #ifdef COASTAL_HEAT
    if(d<1.){
     vec3 v=viewPoint(uv,d);float path=length(v)*.001;
     vec3 ray=normalize(v)*mat3(viewMatrix);
     vec4 air=marinePath(cameraPosition*.001,ray,min(55.,path),marineHorizon,sunDirection,sunColor);
     c=c*air.a+air.rgb;
    }
    #endif
    gl_FragDepth=d;gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`}));
  this.wetCopy=this.copy.material;
  this.dryCopy=new THREE.ShaderMaterial({uniforms,depthFunc:THREE.AlwaysDepth,
   vertexShader:this.wetCopy.vertexShader,fragmentShader:`uniform vec2 viewport;uniform sampler2D sceneDepth,sceneColor;
   void main(){vec2 uv=gl_FragCoord.xy/viewport;gl_FragDepth=texture2D(sceneDepth,uv).r;
    gl_FragColor=vec4(texture2D(sceneColor,uv).rgb,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  this.copy.frustumCulled=false;this.copyScene=new THREE.Scene();this.copyScene.add(this.copy);
  this.copyDepthMat=new THREE.ShaderMaterial({
   uniforms:{copyColor:{value:null},copyDepth:{value:null}},
   depthTest:true,depthFunc:THREE.AlwaysDepth,depthWrite:true,blending:THREE.NoBlending,toneMapped:false,
   vertexShader:this.wetCopy.vertexShader,
   fragmentShader:`uniform sampler2D copyColor,copyDepth;
   void main(){ivec2 p=ivec2(gl_FragCoord.xy);gl_FragDepth=texelFetch(copyDepth,p,0).r;gl_FragColor=texelFetch(copyColor,p,0);}`
  });
  this.copyDepthMesh=new THREE.Mesh(geometry,this.copyDepthMat);this.copyDepthMesh.frustumCulled=false;
  this.copyDepthScene=new THREE.Scene();this.copyDepthScene.add(this.copyDepthMesh);
 }
 preserveSkyHighlights(renderer){
  if(!renderer.extensions.has('EXT_color_buffer_float'))return;
  for(const target of [this.source,this.mirror]){
   if(target.texture.type===THREE.HalfFloatType)continue;
   target.dispose();
   target.texture.type=THREE.HalfFloatType;
   target.texture.needsUpdate=true;
  }
 }
 _ensureTarget(key,w,h,preferFloat=true){
  if(!this[key]){
   const type=preferFloat&&this.hasFloatBuffer?THREE.HalfFloatType:THREE.UnsignedByteType;
   this[key]=new THREE.WebGLRenderTarget(w,h,{type,depthTexture:new THREE.DepthTexture(w,h,THREE.UnsignedIntType)});
  }else if(this[key].width!==w||this[key].height!==h){
   this[key].setSize(w,h);
  }
  return this[key];
 }
 _copyWithDepth(r,camera,fromTarget,toTarget){
  const mu=this.copyDepthMat.uniforms;
  mu.copyColor.value=fromTarget.texture;mu.copyDepth.value=fromTarget.depthTexture;
  const prevAutoClear=r.autoClear;
  r.setRenderTarget(toTarget);r.autoClear=true;r.render(this.copyDepthScene,camera);
  r.autoClear=prevAutoClear;
  mu.copyColor.value=null;mu.copyDepth.value=null;
 }
 prepareHeat(view){
  if(!view.garden||submergedEye(view,view.camera.position))return null;
  const now=view.studioClock?.visualSeconds??performance.now()*.001;
  this.heat??=new CoastalHeat(!!view.spectralOptics,!!view.islandShore);
  this.heat.update(view,now);
  return this.heat.paths.hasHot?this.heat.paths.hotTexture:null;
 }
 render(view,mirrorOnly=false){
  const {renderer:r,camera,sea}=view,u=this.u;
  this.hasFloatBuffer??=r.extensions.has('EXT_color_buffer_float');
  camera.updateMatrixWorld();r.getDrawingBufferSize(u.viewport.value);
  const {x:w,y:h}=u.viewport.value;
  const resized=this.mirror.width!==Math.ceil(w*.5)||this.mirror.height!==Math.ceil(h*.5);
  if(!mirrorOnly){this.source.setSize(w,h);this.bulk.setSize(sea?w:1,sea?h:1);}
  this.mirror.setSize(Math.max(1,Math.ceil(w*.5)),Math.max(1,Math.ceil(h*.5)));
  u.inverseProjection.value.copy(camera.projectionMatrixInverse);
  u.finiteBed.value=!!view.garden;
  u.submerged.value=Number(submergedEye(view,camera.position));
  u.columnPigment.value=planktonPigment(view.garden?.ecology?.resources?.phytoplankton);
  u.columnState.value.set(sea?.seaLevel??0,sea?.organicLoad??0,.85+.095*Math.min(22,sea?.speed??0),0);
  if(sea&&view.garden)updateWaterColumn(u,view.activePhysics?.sandTerrain??view.sand,camera.position);
  if(view.garden&&u.submerged.value){
   u.columnState.value.w=1;
   const caustics=view.garden.sunCaustics.uniforms;
   u.columnFlux.value=caustics.shoreLight.value;u.columnFluxOrigin.value.copy(caustics.causticOrigin.value);
   u.columnFocus.value=caustics.causticDaylight.value;
  }
  // Only trace transmission where the refracted ray can reach authored geometry.
  // Sparse infinite ocean otherwise has a constant-cost deep-water solution.
  this.bounds.makeEmpty();view.assetScene.updateMatrixWorld(true);
  if(sea)for(const group of view.groups.values()){
   if(!group.visible)continue;
   for(const part of group.children)for(const surface of part.children){
    if(!part.visible||!surface.visible)continue;
    if(surface.userData.implicit){this.partBounds.min.setScalar(-1);this.partBounds.max.setScalar(1);}
    else if(surface.geometry?.boundingBox)this.partBounds.copy(surface.geometry.boundingBox);
    else continue;
    this.bounds.union(this.partBounds.applyMatrix4(surface.matrixWorld));
   }
  }
  if(sea)for(const {pieces} of view.sectionView?.meshes.values()||[])for(const mesh of pieces.values()){
   if(mesh.visible&&mesh.geometry.boundingBox)this.bounds.union(this.partBounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
  }
  if(sea)for(const batch of view.paintView?.batches||[]){
   this.bounds.union(this.partBounds.copy(batch.mesh.geometry.boundingBox).applyMatrix4(batch.mesh.matrix));
  }
  // Authored proxies stay in place when loose material is released. Include its
  // moving world bounds so the transmission path still sees the sinking sand.
  if(sea&&view.activePhysics)for(const mesh of view.matterView.meshes.values()){
   if(mesh.visible&&mesh.layers.isEnabled(0)){
    this.partBounds.min.setScalar(-1);this.partBounds.max.setScalar(1);
    this.bounds.union(this.partBounds.applyMatrix4(mesh.matrixWorld));
   }
  }
  if(view.garden){this.bounds.expandByPoint(this.partBounds.min.set(camera.position.x-12000,-12,camera.position.z-12000));
   this.bounds.expandByPoint(this.partBounds.max.set(camera.position.x+12000,8,camera.position.z+12000));}
  if(this.bounds.isEmpty()){u.boundsMin.value.setScalar(1);u.boundsMax.value.setScalar(-1);}
  else{this.bounds.expandByScalar(.08);u.boundsMin.value.copy(this.bounds.min);u.boundsMax.value.copy(this.bounds.max);}
  if(view.garden){
   u.marineSky.value=view.garden.clouds.sky.texture;
   u.moonDir.value.copy(view.garden.skyUniforms.moonDir.value);
   u.moonParams.value.copy(view.garden.skyUniforms.moonParams.value);
   u.marineSun.value.copy(view.garden.skyUniforms.sunDirection.value);
   u.marineFlash.value=view.garden.clouds.uniforms.marineFlash.value;
   u.cloudBelow.value=view.garden.clouds.uniforms.cloudBelow.value;
   u.marineSkyShift.value.copy(view.garden.clouds.uniforms.marineSkyShift.value);
   u.marineZenith.value.copy(view.garden.skyUniforms.skyZenith.value);
   u.marineHorizon.value.copy(view.garden.skyUniforms.skyHorizon.value);
  }
  const output=r.getRenderTarget(),alpha=r.getClearAlpha();r.getClearColor(this.clearColor);
  u.skyColor.value.copy(view.garden&&view.uniforms.hazeColor?view.uniforms.hazeColor.value:this.clearColor);
  // Wave slopes distort the reflection every presentation.
  const changed=resized||this.lastSea!==sea||!camera.matrixWorld.equals(this.lastCamera)||!camera.projectionMatrix.equals(this.lastProjection);
  this.frame++;
  const waterDatum=sea?.seaLevel||0;
  // The reflection shader projects into the saved mirror VP. Small camera
  // changes can reuse that capture until the next scheduled refresh.
  const previous=this.lastCamera.elements,current=camera.matrixWorld.elements;
  const lampChanged=this.lastLamp!==view.headlamp;
  this.lastLamp=view.headlamp;
  const refreshNow=lampChanged||changed&&(!view.balancedBeach||!view.garden||resized||this.lastSea!==sea||
   !camera.projectionMatrix.equals(this.lastProjection)||
   Math.hypot(current[12]-previous[12],current[13]-previous[13],current[14]-previous[14])>.16||
   Math.hypot(current[8]-previous[8],current[9]-previous[9],current[10]-previous[10])>.025);
  if((sea||mirrorOnly||view.groundSurface.metallic>.02||view.frozenOptics.size>view.opticalParts.length||view.hasNonPolishedOptics)&&!u.submerged.value&&(refreshNow||this.nextReflection===-Infinity||
   (this.frame-this.mirrorFrame>=2&&performance.now()>=this.nextReflection))){
   this.mirrorFrame=this.frame;
   this.lastSea=sea;this.lastCamera.copy(camera.matrixWorld);this.lastProjection.copy(camera.projectionMatrix);
   const beachHz=view.reflectionHz??(view.balancedBeach?8:12);
   const mirrorInterval=view.garden?(view.activePhysics?1000/beachHz:250):1000/24;
   this.nextReflection=performance.now()+mirrorInterval;
   const c=this.camera;c.projectionMatrix.copy(camera.projectionMatrix);c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
   c.position.copy(camera.position);c.position.y=2*waterDatum-camera.position.y;
   camera.getWorldDirection(this.direction);this.direction.y*=-1;
   c.up.set(0,1,0).applyQuaternion(camera.quaternion);c.up.y*=-1;
   c.lookAt(this.direction.add(c.position));c.updateMatrixWorld();
   u.mirrorVP.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
   if(view.garden&&!this.mirror.depthTexture){
    this.mirror.dispose();this.mirror.depthTexture=new THREE.DepthTexture(this.mirror.width,this.mirror.height,THREE.UnsignedIntType);
   }
   u.marineMirrorDepth.value=this.mirror.depthTexture;
   r.setRenderTarget(this.mirror);r.setClearColor(0,0);
   view.uniforms.viewport.value.set(this.mirror.width,this.mirror.height);
   view.uniforms.cameraWorld.value=c.matrixWorld;
   view.uniforms.clipFloor.value=waterDatum-.012;u.clipWaves.value=!!sea;
   const patch=view.groundEdits?.patch,hadPatch=patch?.visible;if(patch)patch.visible=false;
   const propsMesh=view.garden?.props?.mesh,hadProps=propsMesh?.visible;if(propsMesh)propsMesh.visible=false;
   const propsSoft=view.garden?.props?.softMesh,hadPropsSoft=propsSoft?.visible;if(propsSoft)propsSoft.visible=false;
   const faunaMesh=view.garden?.fauna?.mesh,hadFauna=faunaMesh?.visible;if(faunaMesh)faunaMesh.visible=false;
   const faunaSoft=view.garden?.fauna?.softMesh,hadFaunaSoft=faunaSoft?.visible;if(faunaSoft)faunaSoft.visible=false;
   const floor=view.ground.visible;view.ground.visible=!!view.garden;
   // Even an untaken metallic branch must not bind the current render target.
   u.mirrorColor.value=null;
   view.drawObjects(c);view.garden?.reeds.draw(r,c,1,false,null,true);
   if(view.visibleLiquid&&sea){
    u.forceOpticsFallback.value=true;u.opticsWaterSide.value=1;
    const mask=c.layers.mask;c.layers.set(1);
    try{r.render(view.assetScene,c);}
    finally{c.layers.mask=mask;u.forceOpticsFallback.value=false;u.opticsWaterSide.value=0;}
   }
   u.mirrorColor.value=this.mirror.texture;view.ground.visible=floor;if(patch)patch.visible=hadPatch;if(propsMesh)propsMesh.visible=hadProps;if(propsSoft)propsSoft.visible=hadPropsSoft;if(faunaMesh)faunaMesh.visible=hadFauna;if(faunaSoft)faunaSoft.visible=hadFaunaSoft;
  }
  r.setClearColor(this.clearColor,alpha);r.setRenderTarget(mirrorOnly?output:this.source);
  view.uniforms.viewport.value.copy(u.viewport.value);
  view.uniforms.cameraWorld.value=camera.matrixWorld;
  view.uniforms.clipFloor.value=-1e10;u.clipWaves.value=false;
  if(mirrorOnly)return;
  const fauna=view.garden?.fauna;
  const deferred=fauna?.waterSkin&&fauna.softMesh.visible&&(u.submerged.value||fauna.hasWalls);
  // Reuse the optics scratch target after its previous readers finish.
  // Copy only when a folded volume is in the visible draw stream.
  const wallBackground=target=>{
   if(!deferred||!fauna.hasWalls)return null;
   const bg=this._ensureTarget('opticsBg',w,h);
   this._copyWithDepth(r,camera,target,bg);
   r.setRenderTarget(target);
   return bg;
  };
  if(deferred)fauna.softMesh.visible=false;
  try{view.drawObjects(camera);}
  finally{if(deferred)fauna.softMesh.visible=true;}
  if(!u.submerged.value){
   if(deferred){
    const clear=r.autoClear;
    r.autoClear=false;
    try{fauna.drawSkin(r,camera,u,wallBackground(this.source));}
    finally{r.autoClear=clear;}
   }
   fauna?.drawAggregates?.(r,camera,u);
  }
  view.garden?.reeds.draw(r,camera,u.submerged.value?1:-1);
  const ocean=view.oceanView;
  const dryPolished=!sea&&!view.garden&&!view.nonPolishedLiquid;
  if(sea&&view.visibleLiquid){
   const bg=this._ensureTarget('opticsBg',w,h,!!view.islandShore);
   this._copyWithDepth(r,camera,this.source,bg);
   u.sceneColor.value=bg.texture;u.sceneDepth.value=bg.depthTexture;
   u.opticsHasBulk.value=false;u.hasOpticsBounce.value=false;
   u.opticsWaterSide.value=u.submerged.value?1:-1;
   r.setRenderTarget(this.source);r.autoClear=false;
   const mask=camera.layers.mask;camera.layers.set(1);
   try{r.render(view.scene,camera);r.render(view.assetScene,camera);}
   finally{camera.layers.mask=mask;u.opticsWaterSide.value=0;u.sceneColor.value=this.source.texture;u.sceneDepth.value=this.source.depthTexture;}
  }
  if(!dryPolished){
   r.setRenderTarget(this.bulk);ocean.parcels.mesh.visible=false;
   r.autoClear=true;if(sea)r.render(view.waterScene,camera);else r.clear();ocean.parcels.mesh.visible=!!sea;
  }
  this.copy.material=dryPolished?this.dryCopy:this.wetCopy;
  if(view.garden&&u.submerged.value){
   this.submergedCopy??=new THREE.ShaderMaterial({name:'Coastal underwater light transport',uniforms:u,defines:{COASTAL_SUBMERGED:1},
    depthFunc:THREE.AlwaysDepth,vertexShader:this.wetCopy.vertexShader,fragmentShader:this.wetCopy.fragmentShader});
   this.copy.material=this.submergedCopy;
  }
  if(view.garden&&!u.submerged.value){
   u.marineAir=view.garden.clouds.uniforms.marineAir;
   if(!view.spectralOptics||!this.heat)this.prepareHeat(view);
   if(!this.heatCopy){
    u.seaMirage={value:0};u.mirageShore={value:new THREE.Vector3()};u.uThermalPaths={value:this.heat.paths.texture};u.uHeatTime={value:0};
    this.heatCopy=new THREE.ShaderMaterial({name:'Coastal air refraction',uniforms:u,defines:{COASTAL_HEAT:1,...(view.spectralOptics?{ISLAND_REFRACTION:1}:{}),...(view.islandShore?{COMPOSITE_HEAT:1}:{})},
     depthFunc:THREE.AlwaysDepth,vertexShader:this.wetCopy.vertexShader,fragmentShader:this.wetCopy.fragmentShader});
   }
   const now=view.studioClock?.visualSeconds??performance.now()*.001;
   const column=view.garden.clouds.column,climate=view.garden.airClimate?.climate;
   const weather=view.garden.weather?.mode==='steady'?null:view.garden.weather;
   const airTemp=weather?.targetAirTemp??climate?.airTemperature;
   u.seaMirage.value=view.spectralOptics&&column&&climate?THREE.MathUtils.smoothstep(column.sst-airTemp,.5,5)
    *(1-THREE.MathUtils.smoothstep(weather?.windSpeed??climate.prevailingWindSpeed,3,10))
    *(1-view.garden.clouds.uniforms.marineFlash.value)
    *(1-THREE.MathUtils.smoothstep(camera.position.y-column.seaLevel,3,16))
    *(1-THREE.MathUtils.smoothstep(view.garden.land.shoreDistance(camera.position.x,camera.position.z),0,40)):0;
   if(u.seaMirage.value>.001){
    const {x,z}=camera.position,land=view.garden.land,d=land.shoreDistance(x,z);
    u.mirageShore.value.set((land.shoreDistance(x+5,z)-d)/5,(land.shoreDistance(x,z+5)-d)/5,d);
   }
   u.uHeatTime.value=now;
   this.copy.material=this.heatCopy;
  }
  // The reeds sample the actual opaque and parcel depth in their overlap
  // pass. Keep that depth accessible when the destination is the canvas.
  if(view.garden&&!this.gardenBase){
   const type=this.hasFloatBuffer?THREE.HalfFloatType:THREE.UnsignedByteType;
   this.gardenBase=new THREE.WebGLRenderTarget(w,h,{type,depthTexture:new THREE.DepthTexture(w,h,THREE.UnsignedIntType)});
  }
  if(view.garden)this.gardenBase.setSize(w,h);
  r.setRenderTarget(view.garden?this.gardenBase:output);r.autoClear=true;r.render(this.copyScene,camera);r.autoClear=false;
  if(sea&&(ocean.parcels.mesh.count||ocean.parcels.vessels.surfaces.size)){
   ocean.mesh.visible=false;r.render(view.waterScene,camera);ocean.mesh.visible=true;
  }
  // Composite near-side reeds and optics in true per-pixel depth order:
  // when glass/mirrors are visible in the beach, resolve near-side reeds into
  // opticsSource first so optics reflect/refract plants, then draw optics into
  // gardenBase so foreground plants accurately occlude glass/mirrors behind them.
  if(view.garden){
   const nearSide=u.submerged.value?-1:1;
   if(view.visibleLiquid){
    const ow=Math.max(1,Math.ceil(w*.5)),oh=Math.max(1,Math.ceil(h*.5));
    const src=this._ensureTarget('opticsSource',ow,oh,true);
    const useBounce=(view.polished?.visibleCount??0)>=2;
    const mask=camera.layers.mask;
    try{
     view.uniforms.viewport.value.set(ow,oh);
     u.viewport.value.set(ow,oh);
     r.setRenderTarget(src);
     view.garden.reeds.draw(r,camera,nearSide,!!u.submerged.value,this.gardenBase,true,true);
     u.sceneColor.value=src.texture;u.sceneDepth.value=src.depthTexture;
     u.opticsHasBulk.value=false;
     u.opticsWaterSide.value=sea?(u.submerged.value?-1:1):0;
     camera.layers.set(1);
     if(useBounce){
      const bounce=this._ensureTarget('opticsBounce',ow,oh,true);
      this._copyWithDepth(r,camera,src,bounce);
      r.setRenderTarget(bounce);r.autoClear=false;
      u.hasOpticsBounce.value=false;
      if(!dryPolished)r.render(view.scene,camera);
      r.render(view.assetScene,camera);
      u.bounceColor.value=bounce.texture;u.bounceDepth.value=bounce.depthTexture;u.hasOpticsBounce.value=true;
     }else{
      u.hasOpticsBounce.value=false;
     }
     view.uniforms.viewport.value.set(w,h);
     u.viewport.value.set(w,h);
     r.setRenderTarget(this.gardenBase);r.autoClear=false;
     if(!dryPolished)r.render(view.scene,camera);
     r.render(view.assetScene,camera);
    }finally{
     camera.layers.mask=mask;
     view.uniforms.viewport.value.set(w,h);
     u.viewport.value.set(w,h);
     u.opticsWaterSide.value=0;u.opticsHasBulk.value=false;u.hasOpticsBounce.value=false;
     u.bounceColor.value=null;u.bounceDepth.value=null;
     u.sceneColor.value=this.source.texture;u.sceneDepth.value=this.source.depthTexture;
    }
   }
   // Depth-test against the resolved bed and water surface. Blending before
   // the sight-path pass would attenuate a nearby floc at the seabed's depth.
   if(u.submerged.value)fauna?.drawAggregates?.(r,camera,u,wallBackground(this.gardenBase));
   const clouds=view.garden.clouds,column=clouds.column;
   const flight=!u.submerged.value&&column&&(view.headlamp||
    (column.cover>0&&camera.position.y-column.seaLevel>=1000*column.base));
   // The near vegetation and optical layers have their own depth resolve.
   // Bend the complete sightline once, after that resolve, including depth.
   const refract=view.islandShore&&!u.submerged.value&&(u.seaMirage.value>.001||this.heat.paths.data.some(v=>v>0));
   const image=refract?this._ensureTarget('airTarget',w,h):output;
   const target=flight?this._ensureTarget('flightTarget',w,h):image;
   r.setRenderTarget(target);
   view.garden.reeds.draw(r,camera,nearSide,!!u.submerged.value,this.gardenBase);
   if(sea)r.render(ocean.effectsScene,camera);
   if(flight){
    if(!this.flightCopy)this.flightCopy=new THREE.ShaderMaterial({
     name:'Cloud sight paths',defines:{...(view.beachDetail?{ISLAND_TWILIGHT:1}:{}),...(view.beachDetail&&view.spectralOptics?{ISLAND_PHOTOMETEORS:1}:{})},depthFunc:THREE.AlwaysDepth,blending:THREE.NoBlending,
     uniforms:{...clouds.u,viewport:u.viewport,inverseProjection:u.inverseProjection,studioHeadlamp:u.studioHeadlamp,
      image:{value:target.texture},depthMap:{value:target.depthTexture}},
     vertexShader:this.wetCopy.vertexShader,fragmentShader:flightFragment});
    this.copy.material=this.flightCopy;
    r.setRenderTarget(image);r.render(this.copyScene,camera);
   }
   if(refract){
    if(!this.airCopy){
     const depth={value:image.depthTexture};
     this.airCopy=new THREE.ShaderMaterial({
      name:'Refracted coast',defines:{COMPOSITE_HEAT:1,ISLAND_REFRACTION:1},
      depthFunc:THREE.AlwaysDepth,depthWrite:true,blending:THREE.NoBlending,
      uniforms:{...u,sceneColor:{value:image.texture},sceneDepth:depth,bulkDepth:depth},
      vertexShader:this.wetCopy.vertexShader,
      fragmentShader:sceneProjection+`uniform sampler2D bulkDepth;`+coastalRefractionGLSL+`
       void main(){
        vec2 uv=coastalHeatUv(gl_FragCoord.xy/viewport);
        gl_FragColor=texture2D(sceneColor,uv);
        gl_FragDepth=texture2D(sceneDepth,uv).r;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
     });
    }
    this.copy.material=this.airCopy;
    r.setRenderTarget(output);r.render(this.copyScene,camera);
   }
  }else{
   if(sea)r.render(ocean.effectsScene,camera);
   if(view.visibleLiquid){
    u.opticsHasBulk.value=!dryPolished&&!!sea;
    u.opticsWaterSide.value=sea?(u.submerged.value?-1:1):0;
    const useBounce=(view.polished?.visibleCount??0)>=2;
    const mask=camera.layers.mask;camera.layers.set(1);
    try{
     if(useBounce){
      const bounce=this._ensureTarget('opticsBounce',w,h,true);
      if(dryPolished){
       this._copyWithDepth(r,camera,this.source,bounce);
      }else{
       r.setRenderTarget(bounce);r.autoClear=true;r.render(this.copyScene,camera);r.autoClear=false;
      }
      r.setRenderTarget(bounce);r.autoClear=false;
      u.hasOpticsBounce.value=false;
      if(!dryPolished)r.render(view.scene,camera);
      r.render(view.assetScene,camera);
      u.bounceColor.value=bounce.texture;u.bounceDepth.value=bounce.depthTexture;u.hasOpticsBounce.value=true;
     }
     r.setRenderTarget(output);r.autoClear=false;
     if(!dryPolished)r.render(view.scene,camera);
     r.render(view.assetScene,camera);
    }finally{
     camera.layers.mask=mask;
     u.opticsWaterSide.value=0;u.opticsHasBulk.value=false;u.hasOpticsBounce.value=false;
     u.bounceColor.value=null;u.bounceDepth.value=null;
    }
   }
  }
 }
 dispose(){this.flightTarget?.dispose();this.flightCopy?.dispose();this.submergedCopy?.dispose();this.airCopy?.dispose();this.airTarget?.dispose();this.heat?.dispose();this.heatCopy?.dispose();this.opticsBg?.dispose();this.opticsSource?.dispose();this.opticsBounce?.dispose();this.copyDepthMat?.dispose();this.gardenBase?.dispose();this.source.dispose();this.mirror.dispose();this.bulk.dispose();this.copy.geometry.dispose();this.wetCopy.dispose();this.dryCopy.dispose();}
}

import {galleryShader,galleryUniforms,surveyGalleries} from './gallery-view.js';
import {frondMaterial,setFrondDensity} from './pelagic-drift.js';
import {projectionGLSL} from './vertex-wobble.js';
import {leafHabitat} from './coastal-leaf-life.js';
import {submergedCoverGLSL} from './submerged-cover.js';
import {islandGrid} from './island-shore/terrain-grid.js';
import {packedHeightGLSL,AeolianView,islandGroundVertex,islandTerrainGLSL} from './island-shore/aeolian-view.js';
import {displacementGLSL,sandReliefShader} from './ground-surface.js';
import {bindReef} from './island-shore/reef-feeding.js';
import {CoastalStars} from './coastal-stars.js';
import {UpperSky} from './upper-sky.js';
import {coastalGroundAxis,sampleSandPchip,PATCH_SUBDIVISIONS} from './coastal-ground-contact.js';
import {CoastalCloudVolume,aerialVeilGLSL,cloudShadowGLSL,cloudSkyGLSL} from './coastal-clouds.js';
import * as T from 'three';
import {plantedCrowns,wetlandGLSL,coastalFieldsGLSL} from './wetland.js';
import {reedFamily,instancedReed} from './reed-stand.js';
import {WetlandReeds,ecoFloraGLSL} from './wetland-reeds.js';
import {CoastalPropsView} from './coastal-props.js';
import {CoastalEcologySim} from './coastal-ecology.js';
import {CoastalFaunaView} from './coastal-fauna.js';
import {CoastalWeatherSim, CoastalWeatherView} from './coastal-weather.js';
import {SeaSprayView} from './sea-spray-view.js';
import {CoastalCaustics,coastalCausticReceiver} from './coastal-caustics.js';
import {coastalSedimentGLSL} from './coastal-sediment.js';
import {reflectedSurfaceClip} from './wave-surface.js';
import {bindWetlandSurfaceUniforms} from './wetland-surface.js';
import {CELL} from './ground-tools.js';
import {SAND_SIDE,SAND_METRES} from './wind-sand.js';
import {coastalSkyMaterial,climateAtmosphere,DEFAULT_COASTAL_CLIMATE} from './coastal-climate.js';

export function buildSandPatchGeometry(sandTerrain){
 const g=new T.BufferGeometry();
 if(!sandTerrain?.version)return g;
 const quadSet=new Set();
 const quads=[];
 const addQuad=(qi,qj)=>{
  const k=qi+','+qj;
  if(quadSet.has(k))return;
  quadSet.add(k);
  quads.push([qi,qj]);
 };
 if(sandTerrain.tiles?.size){
  for(const [key,tile] of sandTerrain.tiles){
   if(!tile?.heights)continue;
   const tz=tile.tz??(typeof key==='number'?Math.round(key/33554432):Number(key.split(',')[1]));
   const tx=tile.tx??(typeof key==='number'?key-tz*33554432:Number(key.split(',')[0]));
   const baseI=tx*SAND_SIDE,baseJ=tz*SAND_SIDE,heights=tile.heights;
   for(let lj=0;lj<SAND_SIDE;lj++){
    const rowOff=lj*SAND_SIDE,gj=baseJ+lj;
    for(let li=0;li<SAND_SIDE;li++){
     if(Math.abs(heights[rowOff+li])<=0.00015)continue;
     const gi=baseI+li;
     for(let dq=-2;dq<=1;dq++)for(let dp=-2;dp<=1;dp++)addQuad(gi+dp,gj+dq);
    }
   }
  }
 }else{
  const scan=(map)=>{
   if(!map)return;
   for(const [i,j] of map.values()){
    if(Math.abs(sandTerrain.node(i,j))<=0.00015)continue;
    for(let dq=-2;dq<=1;dq++)for(let dp=-2;dp<=1;dp++)addQuad(i+dp,j+dq);
   }
  };
  scan(sandTerrain.mobile);
  scan(sandTerrain.active);
 }
 if(!quads.length)return g;

 const SUB=PATCH_SUBDIVISIONS;
 const vertMap=new Map();
 const positions=[];
 const indices=[];
 const vertIdx=(si,sj)=>{
  const k=si+','+sj;
  let id=vertMap.get(k);
  if(id===undefined){
   id=positions.length/3;
   vertMap.set(k,id);
   const qi=Math.floor(si/SUB),qj=Math.floor(sj/SUB);
   const fx=(si-qi*SUB)/SUB,fz=(sj-qj*SUB)/SUB;
   const x=(si/SUB)*CELL,z=(sj/SUB)*CELL;
   positions.push(x,sampleSandPchip(sandTerrain,qi,qj,fx,fz),z);
  }
  return id;
 };
 for(const [qi,qj] of quads){
  const bx=qi*SUB,bz=qj*SUB;
  for(let sz=0;sz<SUB;sz++)for(let sx=0;sx<SUB;sx++){
   const v00=vertIdx(bx+sx,bz+sz);
   const v10=vertIdx(bx+sx+1,bz+sz);
   const v01=vertIdx(bx+sx,bz+sz+1);
   const v11=vertIdx(bx+sx+1,bz+sz+1);
   indices.push(v00,v01,v10,v10,v01,v11);
  }
 }
 g.setIndex(indices);
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 return g;
}

export const COASTAL_OVERLAY_MODES = {
 natural: 0,
 moisture: 1,
 saltSpray: 2,
 windExposure: 3,
 sandMobility: 4,
 salinity: 5,
 nutrients: 6,
 primaryProd: 7
};

// Each axis is a nested world-space lattice. Adjacent strips share their
// actual vertices, including at changes of spacing and across the origin.
export function groundGrid(){
 const axis=coastalGroundAxis;
 const positions=[],steps=[],indices=[],n=axis.length;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  positions.push(axis[i].offset,0,axis[j].offset);steps.push(axis[i].step,axis[j].step);
  const k=j*n+i;
  if(i+1<n&&j+1<n)indices.push(k,k+n,k+1,k+1,k+n,k+n+1);
 }
 const g=new T.BufferGeometry();g.setIndex(indices);
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('gridStep',new T.Float32BufferAttribute(steps,2));return g;
}

const habitat=`
 varying float standCover;
 varying vec4 vCoastalA,vCoastalB;
 vec3 coastalFieldRamp(float t){
  vec3 c0=vec3(.12,.22,.62),c1=vec3(.14,.68,.62),c2=vec3(.88,.76,.22),c3=vec3(.85,.20,.14);
  t=clamp(t,0.,1.);
  if(t<.34)return mix(c0,c1,t/.34);
  if(t<.68)return mix(c1,c2,(t-.34)/.34);
  return mix(c2,c3,(t-.68)/.32);
 }`;

// A loose volume has its own transform and moisture. Everything else,
// including the sediment atlas, runup field, lighting and caustics, comes
// from the active beach. Never displace it by the terrain edits below it.
export function beachSandSurface(terrain,deposit=false){
 const material=new T.ShaderMaterial({
  uniforms:{...terrain.uniforms,pileWet:{value:-1}},
  defines:{...terrain.defines,SHORE_VOLUME:1,GROUND_PATCH:1},
  transparent:deposit,side:deposit?T.FrontSide:T.DoubleSide,
  vertexShader:projectionGLSL(terrain.uniforms)+wetlandGLSL+coastalFieldsGLSL+habitat+`
   attribute float layerDepth;
   varying vec3 worldPosition;
   varying vec4 pileSurface;
   varying vec2 duneSlope,editSlope;
   void main(){
    worldPosition=(modelMatrix*vec4(position,1.)).xyz;
    vec3 n=normalize(transpose(inverse(mat3(modelMatrix)))*normal);
    pileSurface=vec4(n,layerDepth);
    duneSlope=editSlope=vec2(0.);
    standCover=0.;
    CoastalField cf=sampleCoastalField(worldPosition.xz,worldPosition.y,length(n.xz));
    vCoastalA=vec4(cf.moisture,cf.salinity,cf.windExposure,cf.saltSpray);
    vCoastalB=vec4(cf.sandMobility,cf.organicMatter,cf.rosemaryInhibition,cf.d);
    gl_Position=rasterClip(projectionMatrix*viewMatrix*vec4(worldPosition,1.));
   }`,
  fragmentShader:'uniform float pileWet; varying vec4 pileSurface;\n'+terrain.fragmentShader
   .replace('gl_FragColor=vec4(groundColor,1.);','gl_FragColor=vec4(groundColor,smoothstep(.0006,.012,pileSurface.w));')
 });
 material.defaultAttributeValues.layerDepth=[1];
 return material;
}

// The sun and point lights see a small part of the camera-centred coastal grid.
// Store its original triangles in concentric rings so a shadow camera can issue
// one bounded draw. Heights, winding and the normal colour mesh are shared.
export class CoastalShadowGrid {
 constructor(grid,material){
  this.corner=new T.Vector3();
  if(grid.userData.rings){
   this.rings=grid.userData.rings;
   const g=new T.BufferGeometry();
   g.setAttribute('position',grid.getAttribute('position'));
   g.setAttribute('gridStep',grid.getAttribute('gridStep'));
   g.setIndex(grid.index);
   this.mesh=new T.Mesh(g,material);this.mesh.frustumCulled=false;
   return;
  }
  const pos=grid.getAttribute('position'),step=grid.getAttribute('gridStep');
  const side=Math.sqrt(pos.count),mid=(side-1)/2,indices=new grid.index.array.constructor(grid.index.count);
  this.extents=[];
  let next=0;
  const quad=(x,z)=>{
   const k=z*side+x;
   indices[next++]=k;indices[next++]=k+side;indices[next++]=k+1;
   indices[next++]=k+1;indices[next++]=k+side;indices[next++]=k+side+1;
  };
  for(let ring=1;ring<=mid;ring++){
   const lo=mid-ring,hi=mid+ring;
   for(let x=lo;x<hi;x++){quad(x,lo);quad(x,hi-1);}
   for(let z=lo+1;z<hi-1;z++){quad(lo,z);quad(hi-1,z);}
   // smoothstep(fract(x)) - fract(x) never exceeds 0.097 in magnitude.
   this.extents.push(pos.getX(hi)-.125*step.getX(hi));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',pos);g.setAttribute('gridStep',step);
  g.setIndex(new T.BufferAttribute(indices,1));
  this.mesh=new T.Mesh(g,material);
  this.mesh.frustumCulled=false;
 }
 fit(camera,eye){
  let radius=0;
  for(let z=-1;z<=1;z+=2)for(let y=-1;y<=1;y+=2)for(let x=-1;x<=1;x+=2){
   const p=this.corner.set(x,y,z).unproject(camera);
   radius=Math.max(radius,Math.abs(p.x-eye.x),Math.abs(p.z-eye.y));
  }
  if(this.rings){
   const r=this.rings.find(r=>r.extent>=radius)??this.rings.at(-1);
   this.mesh.geometry.setDrawRange(0,r.count);
   return;
  }
  let rings=1;
  while(rings<this.extents.length && this.extents[rings-1]<=radius)rings++;
  this.mesh.geometry.setDrawRange(0,24*rings*rings);
 }
 dispose(){this.mesh.geometry.dispose();}
}

const lattice=`attribute vec2 gridStep;
 uniform vec2 landEye;vec2 landPoint(){vec2 cell=landEye/gridStep;return (floor(cell)+smoothstep(vec2(0.),vec2(1.),fract(cell)))*gridStep+position.xz;}`;

export class WetlandView{
 constructor(view,lighting){
  this.view=view;this.geometry=view.islandShore?islandGrid():groundGrid();
  const oceanU=view.oceanView?.uniforms;
  const slopeFallback=()=>{
   if(!this._fallbackSlopeTex){
    const tex=new T.DataTexture(new Uint8Array([128,128,128,128]),1,1);
    tex.needsUpdate=true;
    this._fallbackSlopeTex=tex;
   }
   return {value:this._fallbackSlopeTex};
  };
  this.uniforms={
   ...view.groundMaterial.uniforms,
   ...Object.fromEntries(['height0','height1','height2','bandMix','rings','ringCount','ringAttenuation','clipWaves','clipHeights','clipFloor','seaLevel','coastalWater'].map(k=>[k,view.uniforms[k]])),
   ...Object.fromEntries(['slope0','slope1','slope2'].map(k=>[k,oceanU?.[k]??slopeFallback()])),
   survey:{value:new T.Vector2()},coastProfile:{value:new T.Vector4()},barrierRunup:{value:0},
   landEye:{value:new T.Vector2()},
   coastalClimateA:{value:new T.Vector4(0,0.44,0.42,1)},
   coastalClimateB:{value:new T.Vector4(1.2,0.422618,0.906308,1)},
   coastalOverlay:{value:0},
   ecoStateA:{value:new T.Vector4(0.82,1,1,1)},
   ecoStateB:{value:new T.Vector4(0,0,0,1)},
   weatherA:{value:new T.Vector4(0,0,0,1)},
   hazeDensity:view.uniforms.hazeDensity??{value:1},
   sandPatchActive:{value:false}
  };
  this.sunCaustics=new CoastalCaustics(this.uniforms);
  Object.assign(this.uniforms,this.sunCaustics.uniforms);
  this.skyUniforms={
   sunDirection:{value:new T.Vector3()},sunColor:{value:new T.Color()},
   hazeColor:view.uniforms.hazeColor,
   skyZenith:{value:new T.Color(0.16,0.42,0.80)},
   skyHorizon:{value:new T.Color(0.58,0.76,0.85)},
   cloudCover:{value:0.15},
   equatorToSky:{value:new T.Matrix3()},
   cloudDrift:{value:new T.Vector2()},
   stormParams:{value:new T.Vector4()},
   moonDir:{value:new T.Vector3(0,1,0)},
   moonParams:{value:new T.Vector4()},
   lightningDir:{value:new T.Vector3(0,1,0)},
   lightningFlash:{value:0}
  };
  this.clouds=new CoastalCloudVolume(view.renderer,this.skyUniforms,view.uniforms);
  if(view.spectralOptics)this.clouds.enablePhotometeors({spectralBeam:true});
  Object.assign(this.skyUniforms,this.clouds.uniforms);
  Object.assign(this.uniforms,this.clouds.uniforms,{marineHorizon:this.skyUniforms.skyHorizon, marineZenith:this.skyUniforms.skyZenith});
  this.sky=new T.Mesh(new T.SphereGeometry(4000,32,16),coastalSkyMaterial(this.skyUniforms));
  if(view.spectralOptics){
   this.sky.material.defines.DIFFRACTING_SKY=1;
   this.sky.material.uniforms.upperDecks=this.clouds.u.upperDecks;
  }
  if(view.beachDetail){
   this.clouds.skyMaterial.defines.ISLAND_TWILIGHT=1;
   this.sky.material.defines={...this.sky.material.defines,ISLAND_HORIZON:1};
   if(view.oceanView?.uniforms?.islandHorizon)view.oceanView.uniforms.islandHorizon.value=true;
  }
  this.starlight=new CoastalStars(this.sky,this.skyUniforms,view.spectralOptics,!!view.upperSky);
  if(view.upperSky)this.upperSky=new UpperSky(this.sky.material,view.upperSky);
  this.sky.renderOrder=-1000;
  if(view.islandShore){
   // Draw at clear depth after opaque terrain. The depth test can reject
   // covered pixels before running the atmospheric and celestial shaders.
   this.sky.renderOrder=1000;
   this.sky.material.defines.ISLAND_BACKGROUND=1;
   this.sky.material.depthTest=true;
   for(const points of [this.starlight.stars,this.starlight.planets]){
    points.renderOrder=1001;
    points.material.depthTest=true;
    points.material.defines.ISLAND_BACKGROUND=1;
   }
  }
  this.sky.frustumCulled=false;
  this.sky.visible=false;
  view.scene.add(this.sky);

  const bed=view.groundMaterial;
  const sandGradD=(SAND_METRES/SAND_SIDE*0.5).toFixed(5);
  // The first dig reuses the already linked coastal shader.
  // The two geometries differ only in where the local displacement comes from.
  const sharedPatch=view.islandShore;
  const makeTerrainMaterial=(isPatch)=>new T.ShaderMaterial({uniforms:this.uniforms,defines:{COASTAL_GROUND:1,...(view.beachDetail?{ISLAND_HORIZON:1}:{})},
   ...(isPatch?{polygonOffset:true,polygonOffsetFactor:1.0,polygonOffsetUnits:1.0}:{}),
   vertexShader:(isPatch?'#define SAND_PATCH\n':'')+wetlandGLSL+coastalFieldsGLSL+habitat+(isPatch?'':lattice)+'uniform int coastalOverlay;uniform bool clipWaves;uniform vec2 clipHeights;varying vec2 duneSlope;\n'+bed.vertexShader
    .replace('worldPosition=(modelMatrix*vec4(position,1.)).xyz;',isPatch
     ? `vec2 p0=position.xz;
     float hBase=landHeight(p0);
     float pFade=1.-smoothstep(25.,65.,length(cameraPosition.xz-p0));
     float h=hBase+(granular?(sandHeight(p0)+position.y)*pFade:0.);
     worldPosition=vec3(p0.x,h,p0.y);
     vec4 vPos=viewMatrix*vec4(worldPosition,1.);
     float vPad=4.;
     bool offScreen=(-vPos.z<-vPad)||(abs(vPos.x)>(max(0.,-vPos.z)+vPad)/projectionMatrix[0][0]+vPad);
     if((clipWaves&&h<clipHeights.x-.5)||offScreen){
      duneSlope=vec2(0.);
      vCoastalA=vec4(1.,1.,1.,0.);
      vCoastalB=vec4(0.,0.,0.,0.);
     }else{
      duneSlope=vec2(hBase-landHeight(p0+vec2(.3,0)),hBase-landHeight(p0+vec2(0,.3)))/.3;
      if(coastalOverlay==0&&h<coastalClimateA.x-.6){
       vCoastalA=vec4(1.,1.,1.,0.);
       vCoastalB=vec4(0.,0.,0.,landShoreDist(p0));
      }else{
       CoastalField cf=sampleCoastalField(p0,h,length(duneSlope));
       vCoastalA=vec4(cf.moisture,cf.salinity,cf.windExposure,cf.saltSpray);
       vCoastalB=vec4(cf.sandMobility,cf.organicMatter,cf.rosemaryInhibition,cf.d);
      }
     }
     standCover=0.;`
     : `vec2 p0=landPoint();float h=landHeight(p0);
     float flatten=smoothstep(500.,1400.,abs(cameraPosition.y))*smoothstep(1100.,2800.,length(p0-landEye));
     #ifdef ISLAND_HORIZON
      // Sample the distant bed on a reference plane. The fragment stage
      // writes the actual surveyed height back to the depth buffer.
      flatten=smoothstep(55.,240.,cameraPosition.y)*smoothstep(300.,850.,length(p0-landEye));
     #endif
     worldPosition=vec3(p0.x,h*(1.-flatten),p0.y);
     vec4 vPos=viewMatrix*vec4(worldPosition,1.);
     float vPad=max(gridStep.x,gridStep.y)*2.5+8.;
     bool offScreen=(-vPos.z<-vPad)||(abs(vPos.x)>(max(0.,-vPos.z)+vPad)/projectionMatrix[0][0]+vPad);
     if((clipWaves&&h<clipHeights.x-.5)||offScreen){
      duneSlope=vec2(0.);
      vCoastalA=vec4(1.,1.,1.,0.);
      vCoastalB=vec4(0.,0.,0.,0.);
     }else{
      duneSlope=vec2(h-landHeight(p0+vec2(.3,0)),h-landHeight(p0+vec2(0,.3)))/.3;
      if(coastalOverlay==0&&h<coastalClimateA.x-.6){
       vCoastalA=vec4(1.,1.,1.,0.);
       vCoastalB=vec4(0.,0.,0.,landShoreDist(p0));
      }else{
       CoastalField cf=sampleCoastalField(p0,h,length(duneSlope));
       vCoastalA=vec4(cf.moisture,cf.salinity,cf.windExposure,cf.saltSpray);
       vCoastalB=vec4(cf.sandMobility,cf.organicMatter,cf.rosemaryInhibition,cf.d);
      }
     }
     standCover=0.;`)
    .replace('if(granular){',isPatch?'if(false){':'if(granular){'),
   fragmentShader:(isPatch?'#define SAND_PATCH\n':'')+wetlandGLSL+submergedCoverGLSL+reflectedSurfaceClip+cloudShadowGLSL+cloudSkyGLSL+aerialVeilGLSL+'uniform vec3 marineHorizon,marineZenith;\n'+coastalCausticReceiver+coastalSedimentGLSL+habitat+'varying vec2 duneSlope;\nuniform vec4 coastalClimateA,coastalClimateB,ecoStateA,ecoStateB,weatherA;\nuniform int coastalOverlay;\nuniform float hazeDensity;\nuniform bool sandPatchActive;\n'+(view.beachDetail?'uniform vec4 ecoFloraA,ecoFloraB;\n'+ecoFloraGLSL:'')+bed.fragmentShader
    .replace('pigmentFlecks(p,vec3(0,1,0),fleckAmount,base);','')
    .replace(`if(granular){\n   const float d=${sandGradD};\n   float fade=1.-smoothstep(25.,65.,length(cameraPosition.xz-p.xz));\n   vec2 sSlope=vec2(sandHeight(p.xz-vec2(d,0))-sandHeight(p.xz+vec2(d,0)),sandHeight(p.xz-vec2(0,d))-sandHeight(p.xz+vec2(0,d)))/(2.*d);\n   vec2 lSlope=localSurface(p.xz).yz;\n   n=normalize(vec3((sSlope.x+lSlope.x)*fade,1.,(sSlope.y+lSlope.y)*fade));\n  }`,`vec2 sSlope=vec2(0.);float fade=0.;
  if(granular){
   fade=1.-smoothstep(25.,65.,length(cameraPosition.xz-p.xz));
   if(fade>.001){
    const float d=${sandGradD};
    sSlope=vec2(sandHeight(p.xz-vec2(d,0))-sandHeight(p.xz+vec2(d,0)),sandHeight(p.xz-vec2(0,d))-sandHeight(p.xz+vec2(0,d)))/(2.*d);
    vec2 lSlope=localSurface(p.xz).yz;
    n=normalize(vec3(lSlope.x*fade,1.,lSlope.y*fade));
   }
  }`)
    .replace('float lift=grainSurface(p,vec3(0,1,0),grain,n,base,cameraPosition-p);gl_FragDepth=reliefDepth(gl_FragCoord.z,p,prior,lift,projectionMatrix);',
     `float lift=0.;${isPatch?'gl_FragDepth=localEdited(p.xz,0)?gl_FragCoord.z:min(1.,gl_FragCoord.z+.0006*(1.-gl_FragCoord.z));':'gl_FragDepth=gl_FragCoord.z;'}`)
    .replace('vec3 prior=n;',`vec2 bedDx=dFdx(p.xz),bedDy=dFdy(p.xz);
     float span=clamp(max(length(bedDx),length(bedDy)),0.0001,200.);
     #ifdef SHORE_VOLUME
      if(pileSurface.w<.0006)discard;
      float farMix=0.;
     #else
      ${isPatch?'if(!granular)discard;':'if(sandPatchActive&&granular&&localEdited(p.xz,0))discard;'}
      float farMix=${isPatch?'0.':'smoothstep(72.,180.,length(p.xz-cameraPosition.xz))'};
     #endif
     if(clipWaves&&belowReflector(p))discard;
     float h=p.y;vec2 slope=duneSlope;
     if(farMix>0.&&!clipWaves){
      float exact=landHeight(p.xz),dx=clamp(span,.35,5.);
      slope=mix(slope,vec2(exact-landHeight(p.xz+vec2(dx,0)),exact-landHeight(p.xz+vec2(0,dx)))/dx,farMix);
      h=mix(h,exact,farMix);
     }
     float cfMoisture=vCoastalA.x,cfSalinity=vCoastalA.y,cfWindExposure=vCoastalA.z,cfSaltSpray=vCoastalA.w;
     float cfSandMobility=vCoastalB.x,cfOrganicMatter=vCoastalB.y,cfRosemaryInhibition=vCoastalB.z;
     vec3 prior=n;`)
    .replace('vec3 prior=n;',`
    float camDist=length(cameraPosition-p);
    #ifdef SHORE_VOLUME
     n=normalize(pileSurface.xyz);
     sSlope=vec2(0.);
    #else
     n=normalize(vec3(slope.x+n.x/n.y,1.,slope.y+n.z/n.y));
    #endif
    vec3 bedNormal=n;
    // Porous beach-sand van Genuchten (1980) capillary retention + wave-runup swash margin
    float dShore=vCoastalB.w;
    #ifdef ISLAND_HORIZON
     if(farMix>.0)dShore=mix(dShore,landShoreDist(p.xz),farMix);
    #endif
    float tideFactor=max(.74+.26*exp(-max(0.,dShore)/24.),smoothstep(225.,270.,dShore));
    float localWT=coastalClimateA.x*tideFactor+coastalClimateA.y*(1.-exp(-max(0.,dShore)/42.));
    float swashMargin=.22*exp(-max(0.,dShore)/14.);
    float psi=max(0.,h-max(coastalClimateA.x*tideFactor+swashMargin,localWT));
    float alphaVG=1.65/max(.15,coastalClimateA.z);
    vec2 wSand=p.xz+survey;
    float Se=h<=coastalClimateA.x*tideFactor+.02?1.:pow(1.+pow(max(1e-6,alphaVG*psi),3.2),-.6875);
    #ifdef SHORE_VOLUME
     if(pileWet>=0.)Se=pileWet;
    #endif
    float rainWet=clamp(weatherA.x,0.,1.);
    float rainPatch=rainWet>.002?(.82+.18*landNoise(wSand*.18)):0.;
    float SeEff=max(Se,rainWet*rainPatch*.88);
    // Gentle dry-only wind-drift wave bed contribution (never applied to submerged seafloor/swash)
    float sMod=fade*.18*smoothstep(.05,.45,cfSandMobility)*(1.-SeEff*.90)/(1.+camDist*.045);
    n=normalize(n+vec3(sSlope.x,0.,sSlope.y)*sMod);
    shadeCoastalSediment(grainMap,wSand,p.y,bedDx,bedDy,span,coastalClimateB.yz,dShore,
                        coastalClimateA.x*tideFactor-h,SeEff,cfSandMobility,grain,fleckAmount,base,n);
    float beachCover=1.,zoneD=dShore;
    float coastAlong=dot(wSand,vec2(.906308,-.422618));
    if(coastProfile.x>0. && dShore>0. && dShore<165.)zoneD=duneCoordinate(dShore,backshoreExtension(coastAlong));
    if(coastProfile.x>0. && dShore>=0. && dShore<70.){
     float along=dot(wSand,vec2(.906308,-.422618)),extra=backshoreExtension(along);
     beachCover=smoothstep(18.+extra,27.+extra,dShore);
     if(dShore>10. && dShore<24.+extra){
      float younger=strandTrace(along,dShore,extra,false),older=strandTrace(along,dShore,extra,true);
      // Fine organic and mineral lag shows through patches of wind-blown quartz.
      float uncovered=smoothstep(.14,.82,landNoise(vec2(along*.34,dShore*1.7)));
      float edgeShift=.4*(uncovered-.5);
      float innerEdge=coastBell((dShore-strandCenter(along,extra,false)+.42+edgeShift)/.24);
      float outerEdge=coastBell((dShore-strandCenter(along,extra,true)+.65+edgeShift)/.32);
      float resolved=1.-smoothstep(.38,2.2,span);
      float lag=younger*(.55+.7*innerEdge)+older*(.4+.85*outerEdge);
      base*=mix(vec3(1.),vec3(.48,.38,.30),clamp(resolved*(.38+.62*uncovered)*lag,0.,1.));
     }
    }
    if(barrierRunup>0. && dShore>-94. && dShore<323.){
     vec4 facies=barrierFacies(coastAlong,dShore,backshoreExtension(coastAlong));
     float cap=moundSurface(coastAlong,dot(wSand,vec2(.422618,.906308)));
     float fill=cap> -5.?max(0.,cap-naturalBed(p.xz)):0.;
     beachCover*=(1.-facies.x)*(1.-smoothstep(.035,.47,facies.w+fill));
     base=mix(base,vec3(.87,.82,.71),.48*smoothstep(.015,.37,facies.w));
     #ifdef SAND_PATCH
      if(localEdited(p.xz,0)){
       float excavated=naturalBed(p.xz)-p.y-facies.w-facies.y*(1.-facies.x);
       float marsh=smoothstep(75.,232.,dShore);
       float peatTop=.30+2.5*(1.-marsh)+.18*(1.+sin(coastAlong/47.))+(facies.x>.6?.13+.06*cos(coastAlong/19.):0.);
       float mudTop=peatTop+(marsh>.12?.12+.53*marsh:0.);
       if(excavated>=peatTop && excavated<mudTop)base=vec3(.17,.12,.076);
       if(excavated>=mudTop && excavated<mudTop+.78+.47*marsh)base=vec3(.32,.33,.29);
      }
     #endif
    }
    // Twomey / Lekner-Dorf internal-reflection wet sand darkening (groundwater capillary + storm rain wetting)
    float flooded=smoothstep(.03,.38,coastalClimateA.x*tideFactor-h);
    base*=mix(vec3(1.),mix(vec3(.47,.43,.36),vec3(.65,.66,.59),flooded),pow(SeEff,.78)*.88);
    float seepFilm=max(smoothstep(.70,.96,Se),smoothstep(.42,.95,rainWet*rainPatch)*.55);
    // Organic humus accumulation in sheltered wet swales and scrub litter
    base=mix(base,vec3(.24,.23,.16),cfOrganicMatter*.42);
    if(barrierRunup>0. && h<-.22 && h>-3.4){
     float occupancy=meadowCover(wSand,dShore,-h,length(slope),coastAlong);
     float leafArea=occupancy*clamp(ecoStateB.w,0.,1.42);
     float leafVariation=landNoise(wSand*1.43)-.5;
     float screening=1.-exp(-(1.5+1.35*smoothstep(1.5,5.5,camDist))*leafArea*(1.+.65*leafVariation));
     base=mix(base,vec3(.028,.083,.034)*(1.+leafVariation*.46),screening);
    }
    float marshCover=0.;
    if(barrierRunup>0. && dShore>24. && h>-.40 && camDist>18.){
     // Unresolved stems and leaf litter under a clonal stand. Near the
     // observer individual blades supply their own shade and occlusion.
     float spread=smoothstep(.21,.55,.72*landNoise(wSand/15.)+.28*landNoise(wSand/4.));
     // Reconstruct the low marsh even when the vertex grid spans an
     // entire creek. A saline bank supports cordgrass after reeds drop out.
     float damp=smoothstep(.52,.77,max(cfMoisture,Se*.87));
     float tidal=smoothstep(.13,.43,cfSalinity);
     float marsh=smoothstep(-.38,mix(-.16,.015,tidal),h)*(1.-smoothstep(.31,.62,h))*damp;
     marsh*=1.-smoothstep(.14,.44,length(slope));
     marshCover=marsh*spread*(1.-.85*cfRosemaryInhibition);
     float below=smoothstep(48.,74.,dShore)*smoothstep(.28,1.,h)*(1.-smoothstep(.06,.36,cfSandMobility));
     float closed=spread*max(marsh,below*.74)*(1.-.85*cfRosemaryInhibition)*beachCover;
     vec3 floorTint=mix(vec3(.088,.125,.042),vec3(.163,.193,.052),marsh);
     base=mix(base,floorTint,closed*smoothstep(18.,85.,camDist)*(.64+.31*landNoise(wSand/1.8)));
    }
    // Bleached white quartz sand in allelopathic Florida rosemary balds
    base=mix(base,vec3(.93,.90,.83),cfRosemaryInhibition*.34*(1.-Se*.8));
    // Resolve leaf area between stand samples as clusters replace individual
    // crowns. Earlier snapshots use the original horizon crossover.
    float remote=barrierRunup>0.?smoothstep(72.,265.,camDist):smoothstep(420.,980.,camDist);
    if(remote>.001){
     vec2 wCoord=p.xz+survey;
     float wA=dot(wCoord,coastalClimateB.yz),wC=-wCoord.x*coastalClimateB.z+wCoord.y*coastalClimateB.y;
     float farPatch=smoothstep(.16,.80,.62*landNoise(vec2(wA/24.+3.7,wC/18.-5.1))+.38*landNoise(vec2(wA/8.5-7.3,wC/6.5+11.4)));
     float reedCover=smoothstep(-.48,-.05,h)*(1.-smoothstep(.15,.65,h))*smoothstep(.45,.82,cfMoisture)*(1.-smoothstep(.35,.65,cfSalinity))*(.55+.75*farPatch);
     reedCover=max(reedCover,marshCover);
     float foreduneCover=smoothstep(16.,22.,zoneD)*smoothstep(.45,1.25,h)*(1.-smoothstep(4.5,6.2,h))*smoothstep(.12,.55,cfSaltSpray)*(1.-cfRosemaryInhibition*.8)*(.35+1.15*farPatch);
     float scrubCover=smoothstep(48.,64.,zoneD)*smoothstep(.65,1.55,h)*(1.-smoothstep(.18,.52,cfSandMobility))*(1.-smoothstep(.25,.52,cfSaltSpray))*(.70+.85*farPatch);
     #ifdef ISLAND_HORIZON
      // Sparse ground-grid vertices straddle entire dune belts at altitude.
      // Reconstruct cover from the local shoreline and elevation instead.
      float dryBelt=smoothstep(.08,.8,h-localWT);
      float island=smoothstep(11.,24.,zoneD)*(1.-smoothstep(235.,270.,dShore));
      float woodland=smoothstep(48.,91.,zoneD)*dryBelt*island;
      float marsh=(1.-dryBelt)*smoothstep(-.40,.02,h-localWT)*island;
      reedCover=max(reedCover,marsh*(.7+.6*farPatch));
      foreduneCover=max(foreduneCover,island*dryBelt*(1.-woodland)*(.28+.82*farPatch));
      scrubCover=max(scrubCover,woodland*(.95+.46*farPatch));
     #endif
     vec3 guildTint=(vec3(.15,.20,.08)*reedCover+vec3(.34,.36,.18)*foreduneCover+vec3(.12,.20,.10)*scrubCover)/max(.001,reedCover+foreduneCover+scrubCover);
     #ifdef ISLAND_HORIZON
     guildTint=applyEcoFlora((vec3(.11,.19,.05)*reedCover+vec3(.24,.29,.10)*foreduneCover+vec3(.045,.105,.04)*scrubCover)/max(.001,reedCover+foreduneCover+scrubCover),p);
     #else
     float herbRem=clamp((reedCover+foreduneCover)/max(.001,reedCover+foreduneCover+scrubCover),0.,1.);
     guildTint=mix(guildTint,guildTint*vec3(1.18,.95,.82),clamp(ecoStateB.x,0.,1.)*herbRem*.45);
     vec3 strawRem=vec3(dot(guildTint,vec3(.38,.44,.18)))*vec3(1.18,1.04,.72);
     guildTint=mix(guildTint,strawRem,clamp(ecoStateB.y,0.,1.)*herbRem*.52);
     guildTint=mix(guildTint,guildTint*vec3(.92,1.10,.94),clamp(ecoStateB.z,0.,1.)*herbRem*.28);
     #endif
     float canopyTex=landNoise(wCoord/3.5);
     float totalCover=clamp((reedCover*.78+foreduneCover*.56+scrubCover*.88)*smoothstep(.14,.70,landNoise(wCoord/9.))*(.74+.42*canopyTex),0.,1.);
     #ifdef ISLAND_HORIZON
      totalCover=max(totalCover,clamp((.78*reedCover+.48*foreduneCover+scrubCover)*(.73+.27*canopyTex),0.,1.));
     #endif
     totalCover*=beachCover;
     base=mix(base,guildTint*(.82+.34*canopyTex),totalCover*.90*remote);
     float canopyBump=(landNoise(wCoord/2.4+vec2(.4,.0))-landNoise(wCoord/2.4-vec2(.4,.0)));
     float canopyBumpZ=(landNoise(wCoord/2.4+vec2(.0,.4))-landNoise(wCoord/2.4-vec2(.0,.4)));
     n=normalize(n+vec3(canopyBump,0.,canopyBumpZ)*(.45*remote*totalCover));
    }
    vec3 prior=n;`)
    .replace('vec2 finish=groundFinish(p.xz);',`if(farMix>0.){
      vec3 ray=p-cameraPosition;float delta=0.;
      if(abs(ray.y)>.06)delta=clamp((h-p.y)/ray.y,-.05,.12);
      vec3 at=mix(vec3(p.x,h,p.z),p+delta*ray,smoothstep(500.,1400.,abs(cameraPosition.y)));
      #ifdef ISLAND_HORIZON
       at=mix(at,p+delta*ray,smoothstep(55.,240.,cameraPosition.y));
      #endif
      vec4 d=projectionMatrix*viewMatrix*vec4(at,1.);
      gl_FragDepth=clamp(.5+.5*d.z/d.w,0.,1.);
     }
     #ifdef SHORE_VOLUME
      vec2 finish=vec2(0.);
     #else
      vec2 finish=groundFinish(p.xz);
     #endif
    `)
    .replace('props.x=mix(props.x,min(props.x,.13),wet*.84);',`
     props.x=mix(props.x,min(props.x,.13),wet*.84);
     props.x=mix(props.x,.09,seepFilm*.92);`)
    .replace('vec3 lit=shadeRetro(base,n,p,props,retro);',`
     float sunVis=sampleSunShadow(p,n);
     #ifdef ISLAND_HORIZON
      // The height field has one exterior. A ripple normal can cross
      // the horizon at a crest without exposing the underside of the bed.
      vec3 towardEye=normalize(cameraPosition-p);
      n=normalize(n-towardEye*min(0.,dot(n,towardEye)-.001));
      vec3 lit=shadeCoating(base,n,p,props,sunVis,0.,retro);
     #else
      vec3 lit=shadeCoating(base,faceforward(n,p-cameraPosition,n),p,props,sunVis,0.,retro);
     #endif
     if(!clipWaves&&sunVis>.001){
      float focus=submergedSunlight(p,span);
      lit+=base*sunColor*(max(-.65,focus*1.36)*clamp(.78+.4*ecoStateA.x,.65,1.12)*sunVis*max(0.,dot(n,normalize(sunDirection)))*(1.-props.y));
     }
     vec3 vDir=normalize(cameraPosition-p);
     float fWet=.02+.98*pow(1.-max(0.,dot(n,vDir)),5.);
     float wetFilm=max(seepFilm,wet);
     if(wetFilm>.005){
      // Flooded grains receive transmitted light from the water renderer.
      // Only an exposed film has an air/water interface here.
      wetFilm*=smoothstep(-.018,.04,h-elevation(p.xz));
      // Water left in grain depressions smooths the grain normals but
      // follows the slope of the beach. Damp porous sand stays diffuse.
      float film=smoothstep(.76,1.,wetFilm);
      vec3 surface=normalize(mix(n,bedNormal,film*.64));
      vec3 reflected=reflect(-vDir,surface);
      vec3 sky=marineSkyRadiance(reflected,mix(props.x+.08*(1.-wetFilm),.11,film),marineHorizon,marineZenith);
      float shine=.02+.98*pow(1.-clamp(dot(surface,vDir),0.,1.),4.);
      lit=mix(lit,sky,wetFilm*mix(fWet,shine,film));
     }`)
    .replace('vec3 groundColor=mix(lit,hazeColor,1.-exp(-length(cameraPosition-p)*.003));',`
     if(coastalOverlay>0){
      float cfNutrients=clamp((smoothstep(5.5,13.5,dShore)*(1.-smoothstep(14.5,28.,dShore))*.55*ecoStateA.y+cfOrganicMatter*.90*mix(ecoStateA.y,ecoStateA.z,smoothstep(32.,58.,dShore)))*(1.-.80*cfRosemaryInhibition),0.,1.);
      float cfProd=clamp((h<coastalClimateA.x-.15?smoothstep(-34.,-3.,dShore)*.85*clamp(ecoStateB.w,.2,1.4):smoothstep(12.,22.,dShore)*(1.-cfRosemaryInhibition*.85)*.78*ecoStateA.w*mix(cfMoisture*1.4+.25,1.,.4)),0.,1.);
      float v=coastalOverlay==1?cfMoisture:coastalOverlay==2?clamp(cfSaltSpray/1.3,0.,1.):coastalOverlay==3?clamp((cfWindExposure-.28)/1.3,0.,1.):coastalOverlay==4?clamp(cfSandMobility/1.4,0.,1.):coastalOverlay==6?cfNutrients:coastalOverlay==7?cfProd:cfSalinity;
      float contour=1.-smoothstep(.015,.045,abs(fract(h*2.)-.5));
      lit=mix(lit,coastalFieldRamp(v)*(.85-.32*contour),.82);
     }
     #ifdef ISLAND_HORIZON
      lit=mix(lit,hazeColor,aerialVeil(camDist,hazeDensity));
     #endif
     vec3 groundColor=lit;`)});
  this.terrain=makeTerrainMaterial(false);
  this.shadowGrid=view.shadows?new CoastalShadowGrid(this.geometry,view.shadows.terrainShadowMat):null;
  if(sharedPatch){
   const mat=this.terrain;
   this.sandSurface=deposit=>beachSandSurface(mat,deposit);
   Object.assign(this.uniforms,galleryUniforms());
   this.aeolian=new AeolianView(this.uniforms,sharedPatch.cpu?null:view.renderer);
   const packedBed=displacementGLSL+packedHeightGLSL;
   if(view.shadows){
    const caster=view.shadows.terrainShadowMat,patch=view.shadows.sandPatchShadowMat;
    caster.vertexShader=patch.vertexShader=wetlandGLSL+packedBed+islandTerrainGLSL+
     'void main(){gl_Position=projectionMatrix*viewMatrix*vec4(islandPoint(),1.);}';
    caster.uniforms=this.uniforms;
    patch.uniforms={...this.uniforms,shorePatch:{value:true}};
    patch.defaultAttributeValues.gridStep=[1,1];
    caster.needsUpdate=patch.needsUpdate=true;
   }
   mat.uniforms.shorePatch={value:false};
   mat.vertexShader=projectionGLSL(this.uniforms)+wetlandGLSL+coastalFieldsGLSL+habitat+packedBed+islandGroundVertex;
   mat.fragmentShader='uniform bool shorePatch;uniform vec2 bedHeading;\n'+mat.fragmentShader
    .replace(sandReliefShader,packedBed)
    .replaceAll('coastalClimateB.yz','bedHeading')
    .replace('coastalClimateB.z+wCoord.y*coastalClimateB.y','bedHeading.y+wCoord.y*bedHeading.x')
    .replace('if(sandPatchActive&&granular&&localEdited(p.xz,0))discard;',
     'if(shorePatch?!granular:(sandPatchActive&&granular&&localEdited(p.xz,0)))discard;')
    .replace('float lift=0.;gl_FragDepth=gl_FragCoord.z;',
     'float lift=0.;gl_FragDepth=shorePatch&&!localEdited(p.xz,0)?min(1.,gl_FragCoord.z+.0006*(1.-gl_FragCoord.z)):gl_FragCoord.z;')
    .replace('float farMix=smoothstep(72.,','float farMix=shorePatch?0.:smoothstep(72.,')
    .replace(/#ifdef SAND_PATCH([\s\S]*?)#endif/,'if(shorePatch){$1}');
   mat.fragmentShader=galleryShader(mat.fragmentShader);
   this.sandPatchTerrain=new T.ShaderMaterial({uniforms:{...mat.uniforms,shorePatch:{value:true}},
    vertexShader:mat.vertexShader,fragmentShader:mat.fragmentShader,defines:{...mat.defines},
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
   this.sandPatchTerrain.defaultAttributeValues.gridStep=[1,1];
  }else this.sandPatchTerrain=makeTerrainMaterial(true);
  this.sandPatch=new T.Mesh(new T.BufferGeometry(),this.sandPatchTerrain);
  this.sandPatch.frustumCulled=false;
  this.sandPatch.visible=false;
  this._sandPatchVersion=-1;
  view.scene.add(this.sandPatch);
  this.reeds=new WetlandReeds(view,lighting);
  if(view.beachDetail){
   this.uniforms.ecoFloraA=this.reeds.uniforms.ecoFloraA;
   this.uniforms.ecoFloraB=this.reeds.uniforms.ecoFloraB;
  }
  this.props=new CoastalPropsView(view,lighting+coastalCausticReceiver);
  Object.assign(this.props.uniforms,this.sunCaustics.uniforms);
  this.ecology=new CoastalEcologySim({briefSquid:!!view.spectralOptics,barrierWildlife:!!view.spectralOptics,sketchWildlife:!!view.sketchWildlife,shoreGels:!!view.islandShore,naturalOrigins:!!view.islandShore});
  this.props.ecology=this.ecology;
  this.weather=new CoastalWeatherSim(2187,{evolvingClouds:!!view.beachDetail,electricity:view.stormElectricity});
  this.fauna=new CoastalFaunaView(view,lighting+coastalCausticReceiver);
  Object.assign(this.fauna.uniforms,this.sunCaustics.uniforms);
  this.weatherView=new CoastalWeatherView(view.oceanView?.effectsScene??view.scene,view.oceanView?.uniforms??view.uniforms,this.uniforms,lighting,view.stormElectricity);
  if(view.stormElectricity){
   this.weatherView.uniforms.viewport=view.uniforms.viewport;
   this.sky.material.defines.STORM_ELECTRICITY=1;
   for(const key of ['cloudLayer','cloudNoise','cloudDriftKm','sheetCoverage','upperDecks'])
    this.sky.material.uniforms[key]=this.clouds.u[key];
   this.sky.material.uniforms.channelEnds={value:[new T.Vector3(),new T.Vector3()]};
  }
  if(view.windDrivenSpray&&view.oceanView){
   const ocean=view.oceanView;
   ocean.effects.windSpray??=new SeaSprayView(ocean.effectsScene,ocean.uniforms,lighting,this.clouds.u.rainOptics?this.clouds.u:null);
  }
  bindWetlandSurfaceUniforms(this.reeds.uniforms,this.uniforms);
  bindWetlandSurfaceUniforms(this.props.uniforms,this.uniforms);
  bindWetlandSurfaceUniforms(this.fauna.uniforms,this.uniforms);
  this.calendarHours=null;
  this.fauna.groundContact=this.props.contact;
  this.fauna.sim.movingGrainNear=(a,land,sea,time)=>this.props.movingGrainNear(a,land,sea,time);
  this.fauna.sim.assignSupport=(a,land,tiles)=>this.props.assignSupport(a,land,tiles);
  view.oceanView?.effects?.setCoastalPigment(view.uniforms.grainMap);
  this._lastSimClock=undefined;
  this._faunaSeed=undefined;
 }

 setOverlay(mode='natural'){
  this.uniforms.coastalOverlay.value=COASTAL_OVERLAY_MODES[mode]??0;
 }

 setClimate(climate=DEFAULT_COASTAL_CLIMATE,atm=null,weather=null){
  const a=atm??climateAtmosphere(climate,null,weather);
  const c=a.climate,h=a.hydrology;
  this.airClimate=a;
  const solarY=this.view.oceanView.uniforms.coastalSolarY;
  if(solarY)solarY.value=a.solar.sunDirection[1];
  this.skyUniforms.sunDirection.value.fromArray(a.solar.sunDirection);
  this.skyUniforms.sunColor.value.setRGB(...a.sunColor);
  this.heatSunlight=Math.min(1,a.solar.globalWm2/850);
  const rad=c.prevailingWindHeading*Math.PI/180;
  this.uniforms.coastalClimateA.value.set(c.seaLevelOffset,h.lensHeight,h.capillaryFringe,h.saltScale);
  this.uniforms.coastalClimateB.value.set(h.moistureIndex,Math.cos(rad),Math.sin(rad),h.sandScale);
  this.skyUniforms.skyZenith.value.setRGB(...a.skyZenith);
  this.skyUniforms.skyHorizon.value.setRGB(...a.skyHorizon);
  this.skyUniforms.cloudCover.value=weather?.cloudCover??c.cloudCover;
  this.skyUniforms.stormParams.value.set(
   weather?.stormDarkness??0,
   weather?.fogDensity??0,
   weather?.rainIntensity??0,
   weather?.eyeClarity??0
  );
  if(a.lunar?.moonDirection){
   this.skyUniforms.moonDir.value.set(...a.lunar.moonDirection);
   this.skyUniforms.moonParams.value.set(a.lunar.illumination,a.lunar.phase,a.nightVis??0,0);
  }
  this.starlight.update(c,a);
  this.skyUniforms.lightningDir.value.set(...(weather?.lightningDir??[0,1,0]));
  this.skyUniforms.lightningFlash.value=weather?.lightningFlash??0;
 }

 configure(land,library){
  this.land=land;bindReef(this.ecology,land);this.uniforms.survey.value.set(land.x,land.z);
  this.uniforms.barrierRunup.value=land.barrierRunup??0;
  this.uniforms.coastProfile.value.fromArray(land.coastProfile??[0,0,0,0]);
  const climate=library.world.climate??land.climate;
  this.setClimate(climate,climateAtmosphere(climate,land.sandMaterial,this.weather),this.weather);
  land.regionalPalms=!!this.view.islandShore;
  land.varyPlantTraits=!!this.view.islandShore;
  const assets=reedFamily(library,land.regionalPalms);
  const placed=library.world.instances.filter(i=>assets.some(a=>instancedReed(a)&&a.id===i.assetId));
  this.reeds.configure(assets,library.materials,placed);
  for(const s of this.reeds.placed){
   const y=land.height(s.x,s.z);
   if(land.varyPlantTraits)s.leafSite=leafHabitat(assets[s.variant]?.speciesId,land.environment(s.x,s.z,y));
   s.bedY=y;
   s.slopeX=(land.height(s.x+0.4,s.z)-y)/0.4;
   s.slopeZ=(land.height(s.x,s.z+0.4)-y)/0.4;
  }
  this.props.crownsForTile=(tx,tz,habitat=land)=>plantedCrowns(habitat,tx,tz,assets,this.reeds.placed);
  this.fauna.sim.marshCrowns=this.props.crownsForTile;
  this.fauna.sim.marshAssets=assets;
  this.fauna.sim.marshPlaced=this.reeds.placed;
  this.props.configure(land);
  const tissue=this.view.islandShore?library.materials.find(m=>m.id===frondMaterial)?.density:undefined;
  if(this._faunaSeed!==land.seed){
   if(this.view.islandShore){
    const wind=library.world.wind;
    this.weather.reset(land.seed,this.weather.mode,climate,wind);
    this.view.islandShore.establishEcology(this.ecology,land.seed,climate,wind,this.weather,undefined,tissue);
    this.reeds.succession=this.ecology.succession;
    land.surfaceWetness=this.weather.surfaceWetness;
    land.sandMobilityMultiplier=this.ecology.sandMobilityMultiplier();
   }else{
    this.ecology.reset(land.seed,climate);
    this.weather.reset(land.seed,this.weather.mode);
   }
   this.fauna.configure(land,this.ecology);
   this._lastSimClock=undefined;
   this._faunaSeed=land.seed;
  }
  if(this.view.islandShore)setFrondDensity(this.ecology.origins?.rafts.field,tissue);
  this.fauna.syncPlaced(library,land);
  this.bindPlantGroups();
 }

 bindPlantGroups(){
  for(const i of this.reeds.instances){
   const group=this.view.groups.get(i.id);
   if(group)group.visible=false;
  }
 }

 syncPlacedFauna(library){
  if(this.land)this.fauna.syncPlaced(library,this.land);
 }

 disturbFauna(x,y,z,kind='vibration',intensity=1,radius=4.5,vx=0,vz=0){
  return this.fauna.sim.emitStimulus(x,y,z,kind,intensity,radius,vx,0,vz);
 }

 updateSandPatch(sandTerrain,granular){
  if(this.view.islandShore)return this.view.islandShore.patch.update(this,granular?sandTerrain:null);
  if(!granular||!sandTerrain?.version){
   if(this.sandPatch.visible)this.sandPatch.visible=false;
   this.uniforms.sandPatchActive.value=false;
   if(this._sandPatchVersion!==-1){
    this._sandPatchVersion=-1;
    this.sandPatch.geometry.dispose();
    this.sandPatch.geometry=new T.BufferGeometry();
   }
   return;
  }
  if(sandTerrain.version!==this._sandPatchVersion){
   this._sandPatchVersion=sandTerrain.version;
   const nextGeo=buildSandPatchGeometry(sandTerrain);
   this.sandPatch.geometry.dispose();
   this.sandPatch.geometry=nextGeo;
  }
  const hasGeo=Boolean(this.sandPatch.geometry.index?.count);
  this.sandPatch.visible=hasGeo;
  this.uniforms.sandPatchActive.value=hasGeo;
 }

 onGroundDisturb(ev,physics=null){
  if(!ev||!this.land)return;
  const st=physics?.sandTerrain||null;
  this.props.disturb?.(ev,this.land,st);
  this.reeds.disturb?.(ev,this.land,st);
  const intens=ev.kind==='impulse'?Math.min(1.6,0.55+(ev.force||0)/3500):0.85;
  const seaDatum=this.view?.sea?.seaLevel??this.land.climate?.seaLevelOffset??0;
  const isWater=ev.point.y<seaDatum+0.25;
  const radius=Math.max(4.5,(ev.reach||1.4)*2.2);
  if(physics?.shore&&physics.islandClock?.decisions?.queueDisturbance?.(
   [ev.point.x,ev.point.y,ev.point.z,isWater?'splash':'vibration',intens,radius],isWater?'water':'sand'))return;
  this.fauna.sim.beforeWorldEdit?.('ground disturbance');
  this.ecology.recordDisturbance(isWater?'water':'sand',intens);
  this.disturbFauna(ev.point.x,ev.point.y,ev.point.z,isWater?'splash':'vibration',intens,radius);
 }

 resetDisturbances(){
  this.props.resetDisturbances?.();
  this.reeds.resetDisturbances?.();
  this.updateSandPatch(null,false);
 }

 update(view,wind,time){
  const near=Math.max(.03,(Math.abs(view.camera.position.y)-9)*.012);
  if(view.camera.near!==near){view.camera.near=near;view.camera.updateProjectionMatrix();}
  this.uniforms.landEye.value.set(view.camera.position.x,view.camera.position.z);
  this.aeolian?.update(view.sand,view.camera.position,this.land);
  const paused=view.studioClock?.paused;
  const simClock=paused&&this._lastSimClock!=null?this._lastSimClock:(view.sea?.time??view.activePhysics?.time??(typeof performance!=='undefined'?performance.now()*.001:time));
  const rawDt=simClock-(this._lastSimClock??simClock);
  this._lastSimClock=simClock;
  const dt=Math.max(0,Math.min(view.activePhysics?.islandClock ? .25 : .08,rawDt));
  const w=this.weather;
  if(w.mode==='steady'&&rawDt>0){
   const angle=(wind?.heading??this.land.climate.prevailingWindHeading)*Math.PI/180;
   w.advect(rawDt,Math.cos(angle)*(wind?.speed??0),Math.sin(angle)*(wind?.speed??0));
  }
  this.clouds.update(this.land,this.airClimate,wind,this.weather,simClock,view.camera.position,view.sea?.seaLevel,this.calendarHours!==null);
  this.reeds.uniforms.marineAir.value.copy(this.clouds.uniforms.marineAir.value);
  if(!paused&&!w.storm&&w.mode==='steady'&&(w.bolts.length||w.flashes.length||w.pendingThunder.length||w.surfaceWetness>0.001||(view.islandShore&&w.needsWaterStep(this.land.climate)))){
   w.step(dt,this.land.climate,wind,1);
  }
  this.starlight.u.seconds.value=simClock;
  this.upperSky?.update(this,simClock,wind,view.camera.position);
  this.skyUniforms.cloudDrift.value.set(w.cloudDriftX,w.cloudDriftZ);
  const flash=w.storm?.frame?.light??w.lightningFlash;
  if(w.storm?.frame){
   this.skyUniforms.lightningDir.value.copy(w.storm.frame.direction);
   this.sky.material.uniforms.channelEnds.value=w.storm.frame.ends;
  }
  else this.skyUniforms.lightningDir.value.set(...w.lightningDir);
  this.skyUniforms.lightningFlash.value=flash;
  this.uniforms.weatherA.value.set(w.surfaceWetness,w.fogDensity,w.rainIntensity,flash);
  view.applyLightningFlash?.(flash);
  this.upperSky?.lighting.addTo(view.uniforms.environment.value);
  if(!paused)for(const ev of w.drainThunderEvents()){
   const sound=this.fauna.sim.emitStimulus(ev.x,ev.y,ev.z,'thunder',ev.intensity,ev.radius,0,0,0,1.35);
   if(sound&&ev.speed)sound.waveSpeed=ev.speed;
  }
  this.land.surfaceWetness=w.surfaceWetness;
  const sandTerrain=view.activePhysics?.sandTerrain||null;
  this.updateSandPatch(sandTerrain,!!view.groundMaterial.uniforms.granular?.value);
  this.reeds.update(this.land,view.camera,wind,time,view,dt,sandTerrain);
  if(!paused){
   this.ecology.setCanopyState(this.reeds.avgCanopyIntact??1.0);
   this.ecology.liveCalendar=true;
   if(this.calendarHours===null){
    if(!view.activePhysics?.islandClock)this.ecology.advanceRealSeconds(dt,this.land.climate,wind,w);
   }
   else {
    if(this.calendarHours>0)this.fauna.sim.beforeWorldEdit?.('calendar');
    this.ecology.step(this.calendarHours,this.land.climate,wind,w,{endHour:this.duneEndHour});
    this.calendarHours=0;
   }
  }
  this.props.update(this.land,view.camera,dt,sandTerrain);
  const ecoU=this.ecology.renderUniforms();
  this.uniforms.ecoStateA.value.set(ecoU.waterClarity,ecoU.duneNutrients,ecoU.swaleNutrients,ecoU.duneVigor);
  this.uniforms.ecoStateB.value.set(ecoU.autumnFlush,ecoU.winterDormancy,ecoU.springFlush,ecoU.seagrassScale);
  this.reeds.succession=this.ecology.succession;
  this.reeds.uniforms.leafNutrients.value.set(ecoU.duneNutrients,ecoU.swaleNutrients);
  this.reeds.uniforms.ecoFloraA.value.set(ecoU.duneVigor,ecoU.swaleVigor,ecoU.saltBurn,ecoU.waterStress);
  this.reeds.uniforms.ecoFloraB.value.set(ecoU.springFlush,ecoU.summerPeak,ecoU.autumnFlush,ecoU.winterDormancy);
  this.props.uniforms.ecoProps.value.set(ecoU.wrackScale,ecoU.seagrassScale,ecoU.algaeScale,ecoU.wrackSupply);
  this.land.sandMobilityMultiplier=this.ecology.sandMobilityMultiplier();
  if(view.sea?.coastal)view.sea.coastal.ecoWater=[ecoU.turbidity,ecoU.swaleEutrophy,ecoU.plankton,ecoU.swaleDO];
  if(view.oceanView?.uniforms?.weatherWater)view.oceanView.uniforms.weatherWater.value.set(w.rainIntensity,w.weatherClock,w.fogDensity,flash);
  if(!paused&&!view.activePhysics?.islandClock)this.fauna.sim.stimuli.setPlayer(view.firstPerson?view.camera.position:null,dt);
  this.fauna.update(this.land,view.camera,wind,view.sea,dt,this.ecology,view.activePhysics,w,paused);
  this.fauna.animatePlaced(view,this.land,view.sea,wind);
  if(this.uniforms.burrowCount)surveyGalleries(this.uniforms,this.fauna.sim,view.camera.position,
   this.sectionSubject??view.followAnimal?.subject);
  // A stroke since the terrain survey only invalidates the packed columns.
  if(this.aeolian?.survey.columnsVersion!==this.uniforms.sedimentGrid?.value.version)
   this.aeolian?.survey.update(this.land,view.camera.position);
  this.weatherView?.update(w,view.camera,this.land,view.sea?.seaLevel??this.land.climate?.seaLevelOffset??0,view.oceanView?.uniforms?.submerged?.value??0);
 }

 dispose(){
  this.weatherView?.dispose();
  this.clouds.dispose();
  this.sunCaustics.dispose();
  this.starlight.dispose();
  this.sky.removeFromParent();
  this.sky.geometry.dispose();
  this.sky.material.dispose();
  this.shadowGrid?.dispose();
  this.aeolian?.dispose();
  this._fallbackSlopeTex?.dispose();
  this.geometry.dispose();
  this.uniforms.sedimentGrid?.value.dispose();
  this.terrain.dispose();
  this.sandPatch.removeFromParent();
  this.sandPatch.geometry.dispose();
  this.sandPatchTerrain.dispose();
  this.reeds.dispose();
  this.props.dispose();
  this.fauna.dispose();
 }
}

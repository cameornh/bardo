import {establishEcology} from './ecology-history.js';
import {MAX_RIMS} from './bearing-view.js';
import {MAX_CONTACTS} from './bed-pores.js';
import {establishCrescents} from '../sketch-fauna/shingle.js';
import {gels} from './gels.js';
import {RockView} from './rock-view.js';
import {restingWater} from './resting-water.js';
import {PoolView,coupleMaterial,coupleLight} from './pool-view.js';
import {FaceMomentum} from './face-momentum.js';
import {ShoreCoupling,refreshStormRoots} from './coupling.js';
import {SwashHistory} from './swash-history.js';
import {Vector2,Mesh} from 'three';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as ix,INLAND_DIR_Z as iz} from '../coastal-climate.js';
import {makeTexture} from '../../shoreline/props.js';
import {createFilm} from './swash.js';
import {attachFinish,attachStoneFinish,markStones} from './finish.js';
import {HeldGrains} from './handful.js';
import {updateMounds,faunaContact} from './support.js';
import {SurfBands} from './bands.js';
import {EditPatch} from './patch.js';

export function waterline(land,datum){
 const d=-land.shoreDistance(0,0);
 let low=d-32,high=d+32;
 for(let k=0;k<16;k++){
  const t=(low+high)/2;
  if(land.height(t*ix,t*iz)<datum)low=t;else high=t;
 }
 return new Vector2(ix*high,iz*high);
}

export class IslandShore{
 constructor(view,select,cpu){
  this.establishEcology=establishEcology;
  this.refreshStormRoots=refreshStormRoots;
  this.view=view;this.markStones=markStones;this.updateMounds=updateMounds;this.grains=new HeldGrains(view);this.patch=new EditPatch();
  this.cpu=cpu;
  this.film=createFilm(view.renderer,cpu);
  this.history=new SwashHistory(this.film);
  this.bands=new SurfBands();
  this.rocks=new RockView(view);
  this.uniforms={rimCount:{value:0},sandRims:{value:new Float32Array(MAX_RIMS*4)},
   poreCount:{value:0},poreDraw:{value:new Float32Array(MAX_CONTACTS*4)},
   rockPlanes:this.rocks.facets,stoneStrokes:{value:this.rocks.texture},surfBands:{value:this.bands.texture},runupField:{value:null},
   shoreMinerals:{value:makeTexture()},shoreAmount:{value:1}};
  this.local=new PoolView(this.uniforms,view.renderer);
  this.attached=new WeakSet();
  this.select=select;
  select.prepend(new Option('Swash detail','swash'),new Option('Quicksand · flood shoal','quicksand'),new Option('Driftwood','timber'),
   new Option('Wrack mat','wrack-mat'),new Option('Coquina shelf','coquina'),
   new Option('High coquina ledges','coquina-high'),new Option('Low coquina pavement','coquina-flat'),
   ...Object.entries(gels).map(([id,g])=>new Option(g.label,id)));
  const label=document.createElement('label'),toggle=document.createElement('input');
  toggle.type='checkbox';toggle.checked=true;
  toggle.onchange=()=>{this.uniforms.shoreAmount.value=Number(toggle.checked);};
  label.append(toggle,' Shoreline finish');
  const info=document.createElement('small');
  info.textContent='Wind bed, pools, stones and gels · CPU · Swash · '+this.film.label;
  this.diagnostics=info;
  this.seep=document.createElement('div');
  this.seep.hidden=true;
  select.closest('label').after(label,info);
  view.canvas.closest('.studio-viewport').querySelector('.studio-readouts').prepend(this.seep);
 }
 connect(sim){
  if(!sim.pondSea||!sim.sandTerrain)return;
  // The first grab can start play and run before the first rendered frame.
  // Publish the same live world to the picker, the hands and the solver now.
  this.view.activePhysics=sim;
  sim.shore=new ShoreCoupling(sim);
  sim.shore.pools.momentum=new FaceMomentum();
  sim.shore.props=this.view.garden?.props;
  const land=sim.sandTerrain.base.landscape;
  if(land){
   const p=waterline(land,sim.pondSea.seaLevel);
   sim.shore.startStones(land,p.x,p.y);
   sim.shore.advanceFilm=()=>{
    this.uniforms.runupField.value=this.history.advance(sim.pondSea,land,sim.sand,sim.sandTerrain,this.view.camera,this.view.canvas.height);
   };
   establishCrescents(this.view.garden?.fauna?.sim,sim.shore.stones);
  }
  this.prepareSand(sim.groundMaterial);
 }
 prepareSand(material){
  const {renderer,matterView,camera,scene,oceanView,shadows}=this.view;
  if(this.warmSand||!renderer||!oceanView?.capture?.source)return;
  // The handheld surface goes into the *linear* ocean capture. Compiling
  // against the default framebuffer warms a different program (sRGB and
  // tone mapping). Retain the material so drops can't evict that program.
  const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
  const mesh=new Mesh(undefined,matterView.material(material,false,.1));
  this.warmSand=mesh.material;
  try{
   renderer.setRenderTarget(oceanView.capture.source);
   for(const mat of [this.warmSand,shadows?.plainShadowMat,shadows?.sandPatchShadowMat]){
    if(!mat)continue;
    mesh.material=mat;
    renderer.compile(mesh,camera,scene);
   }
  }finally{
   renderer.setRenderTarget(target,face,mip);
   mesh.geometry.dispose();
  }
 }
 locate(land,datum){
  if(this.land===land&&this.barrierRevision===land.barrierRevision)return;
  this.land=land;this.barrierRevision=land.barrierRevision;
  if(this.diagnostics)this.diagnostics.textContent='Wind bed, pools, stones and gels · CPU · Ground survey · '+
   (this.view.garden?.aeolian?.survey.renderer?'WebGL 2':'CPU')+' · Swash · '+this.film.label;
  this.home=waterline(land,datum);
 }
 pose(land,datum){
  this.locate(land,datum);
  const {x,y:z}=this.home;
  return {position:[x+2.17*ix+2.35*ax,datum+1.55,z+2.17*iz+2.35*az],
   target:[x+.48*ix,datum+.05,z+.48*iz]};
 }
 reportBearing(soil){
  const {camera,firstPerson,sea}=this.view;
  const here=this.select.value==='quicksand';
  if(!firstPerson&&!here){this.seep.hidden=true;return;}
  const {x,y,z}=camera.position;
  const bed=soil?.sim.sandTerrain.height(x,z);
  const c=soil?.column(x,z,bed,sea.height(x,z));
  this.seep.hidden=!here&&!c;
  const cm=v=>Math.round(100*v)+' cm';
  const readout=!soil?'Enable First person to load the sand underfoot.':
   !c?'No saturated loose layer underfoot.':
   'Loose sand '+cm(c.depth)+' · Water supports '+Math.round(100*c.fraction)+'% of grain weight'+
   (firstPerson?' · Sunk '+cm(Math.max(0,bed+1.62-y)):'');
  if(this.seep.textContent!==readout)this.seep.textContent=readout;
 }
 update(){
  const {garden,sea,oceanView,sand,activePhysics}=this.view;
  this.locate(garden.land,sea.seaLevel);
  this.reportBearing(activePhysics?.shore?.soil);
  this.bands.update(oceanView.bands);
  this.rocks.update(sea.stones?.motion?.rocks);
  sea.restingWater=restingWater(garden.land);
  this.local.update(sea.pools,this.view.camera.position,sea.restingWater);
  this.uniforms.rimCount.value=activePhysics?.shore?.soil?.pack(this.uniforms.sandRims.value,this.view.camera.position)??0;
  this.uniforms.poreCount.value=activePhysics?.shore?.bedPores?.pack(this.uniforms.poreDraw.value)??0;
  const sun=garden.sunCaustics;
  if(sun.grid&&!this.attached.has(sun.grid.material)){
   coupleLight(sun.grid.material);this.attached.add(sun.grid.material);
  }
  for(const m of [sun.base,sun.crest])if(m&&!this.attached.has(m.material)){
   coupleMaterial(m.material,this.uniforms);this.attached.add(m.material);
  }
  if(garden.fauna.groundContact===garden.props.contact)
   garden.fauna.groundContact=faunaContact(garden.props.contact);
  for(const mat of [garden.terrain,garden.sandPatchTerrain,oceanView.mesh.material,oceanView.breakingGrid.mesh.material]){
   if(this.attached.has(mat))continue;
   attachFinish(mat,this.uniforms,mat!==garden.terrain&&mat!==garden.sandPatchTerrain);
   coupleMaterial(mat,this.uniforms);
   this.attached.add(mat);
  }
  for(const mat of [garden.props.renderMat,garden.props.softMaterial]){
   if(this.attached.has(mat))continue;
   attachStoneFinish(mat,this.uniforms);
   this.attached.add(mat);
  }
  this.uniforms.runupField.value=this.history.advance(sea,garden.land,sand,activePhysics?.sandTerrain,this.view.camera,this.view.canvas.height);
 }
 dispose(){
  this.seep.remove();this.rocks.dispose();this.warmSand?.dispose();this.local?.tex.dispose();this.grains.update(null);this.film.dispose();this.bands.texture.dispose();this.uniforms.shoreMinerals.value.dispose();
 }
}

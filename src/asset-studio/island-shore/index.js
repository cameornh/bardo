import {MAX_CONTACTS} from './bed-pores.js';
import {establishCrescents} from '../sketch-fauna/shingle.js';
import {gels} from './gels.js';
import {RockView} from './rock-view.js';
import {PoolView,coupleMaterial,coupleLight} from './pool-view.js';
import {ShoreCoupling,refreshStormRoots} from './coupling.js';
import {solidBed} from './structure.js';
import {Vector2,Mesh} from 'three';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as ix,INLAND_DIR_Z as iz} from '../coastal-climate.js';
import {makeTexture} from '../../shoreline/props.js';
import {createFilm,SIDE,SURVEY,EXTENT,HZ} from './swash.js';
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
  this.refreshStormRoots=refreshStormRoots;
  this.view=view;this.markStones=markStones;this.updateMounds=updateMounds;this.grains=new HeldGrains(view);this.patch=new EditPatch();
  this.cpu=cpu;
  this.film=createFilm(view.renderer,cpu);
  this.bands=new SurfBands();
  this.rocks=new RockView(view);
  this.uniforms={poreCount:{value:0},poreDraw:{value:new Float32Array(MAX_CONTACTS*4)},
   rockPlanes:this.rocks.facets,stoneStrokes:{value:this.rocks.texture},surfBands:{value:this.bands.texture},runupField:{value:null},runupCenter:{value:new Vector2()},
   shoreMinerals:{value:makeTexture()},shoreAmount:{value:1}};
  this.local=new PoolView(this.uniforms,view.renderer);
  this.attached=new WeakSet();
  select.prepend(new Option('Swash detail','swash'),new Option('Driftwood','timber'),
   new Option('Wrack mat','wrack-mat'),new Option('Coquina shelf','coquina'),
   ...Object.entries(gels).map(([id,g])=>new Option(g.label,id)));
  const label=document.createElement('label'),toggle=document.createElement('input');
  toggle.type='checkbox';toggle.checked=true;
  toggle.onchange=()=>{this.uniforms.shoreAmount.value=Number(toggle.checked);};
  label.append(toggle,' Shoreline finish');
  const info=document.createElement('small');
  info.textContent='Wind bed, pools, stones and gels · CPU · Swash · '+this.film.label;
  this.diagnostics=info;
  select.closest('label').after(label,info);
 }
 connect(sim){
  if(!sim.pondSea||!sim.sandTerrain)return;
  sim.shore=new ShoreCoupling(sim);
  sim.shore.props=this.view.garden?.props;
  const land=sim.sandTerrain.base.landscape;
  if(land){
   const p=waterline(land,sim.pondSea.seaLevel);
   sim.shore.startStones(land,p.x,p.y);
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
  this.center(land,this.home.x,this.home.y);
  this.tick=undefined;
 }
 center(land,x,z){
  // 2 m is an integer shift on both the survey and fine lattices.
  this.uniforms.runupCenter.value.set(2*Math.round(x/2),2*Math.round(z/2));
  this.heights=new Float32Array(SURVEY*SURVEY);
  this.survey((k,x,z)=>{this.heights[k]=land.height(x,z);});
 }
 survey(callback){
  const {x,y:z}=this.uniforms.runupCenter.value;
  for(let j=0;j<SURVEY;j++)for(let i=0;i<SURVEY;i++)
   callback(i+j*SURVEY,x+(i/(SURVEY-1)-.5)*EXTENT,z+(j/(SURVEY-1)-.5)*EXTENT);
 }
 pose(land,datum){
  this.locate(land,datum);
  const {x,y:z}=this.home;
  return {position:[x+2.17*ix+2.35*ax,datum+1.55,z+2.17*iz+2.35*az],
   target:[x+.48*ix,datum+.05,z+.48*iz]};
 }
 update(){
  const {garden,sea,oceanView,sand,activePhysics}=this.view;
  this.locate(garden.land,sea.seaLevel);
  this.bands.update(oceanView.bands);
  this.rocks.update(sea.stones?.motion?.rocks);
  this.local.update(sea.pools,this.view.camera.position);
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
  const tick=Math.floor(sea.time*HZ);
  if(tick===this.tick&&sea===this.sea)return;
  const reset=this.tick===undefined||tick<this.tick||sea!==this.sea||tick-this.tick>HZ;
  if(reset)this.film.reset();
  const focus=sea.pools?.wetFocus??{x:this.home.x,z:this.home.y};
  const origin=this.uniforms.runupCenter.value;
  const x0=origin.x,z0=origin.y;
  if(Math.hypot(focus.x-x0,focus.z-z0)>5)this.center(garden.land,focus.x,focus.z);
  const dx=(origin.x-x0)*SIDE/EXTENT,dz=(origin.y-z0)*SIDE/EXTENT;
  const field=this.film.forcing.image.data,st=activePhysics?.sandTerrain;
  this.survey((k,x,z)=>{
   const floor=this.heights[k]+(sand?.driftHeight(x,z)??0)+(st?.version?st.offset(x,z):0);
   field[4*k]=solidBed(st,x,z,floor);
   field[4*k+1]=sea.height(x,z);
  });
  const steps=reset?1:tick-this.tick;
  for(let i=0;i<steps;i++)this.uniforms.runupField.value=this.film.step(i?0:dx,i?0:dz);
  this.tick=tick;this.sea=sea;
 }
 dispose(){
  this.rocks.dispose();this.warmSand?.dispose();this.local?.tex.dispose();this.grains.update(null);this.film.dispose();this.bands.texture.dispose();this.uniforms.shoreMinerals.value.dispose();
 }
}

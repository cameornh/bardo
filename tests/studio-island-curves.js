import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';
import {coastalStudy,usesCoastalCurves} from '../src/asset-studio/coastal-curves.js';

const $=id=>document.getElementById(id),panel=$('study'),out=$('readout');
const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const live=new URLSearchParams(location.search).get('live')==='1';
if(live)out.textContent='Nearby grasses, rushes and railroad vines. Drag to orbit, scroll to zoom.';
if(live)$('mode').querySelector('[value="hybrid"]').replaceWith(new Option('Coastal ribbons and tubes','coastal'));
let view,draws=0,items=[],playing=false,gl;
async function wait(n){
 const target=draws+n,start=performance.now();
 while(draws<target){
  if(view?.failed||gl?.isContextLost()||performance.now()-start>25000)throw Error('Playback stopped');
  await next();
 }
}
function switchMode(mode){
 const study=coastalStudy(mode),reeds=view.garden.reeds;
 for(const {mesh,asset,cache} of items){
  if(!cache.has(mode)){
   const g=crownGeometry(asset,view.library.materials,0,study);
   // Match the live scene's effective draw policy, including templates
   // whose core sibling shares its draw counts with the full geometry.
   const base=cache.get('original').userData;
   if(mesh.userData.lod0Core||(mode!=='coastal'&&base.fullIndexCount===base.primaryIndexCount)){
    g.userData.fullIndexCount=g.userData.primaryIndexCount;
    g.setDrawRange(0,g.userData.primaryIndexCount);
   }
   cache.set(mode,g);
  }
  const g=cache.get(mode),prior=mesh.geometry;
  if(prior===g)continue;
  for(const [key,attr] of Object.entries(prior.attributes))if(attr.isInstancedBufferAttribute)g.setAttribute(key,attr);
  g.instanceCount=prior.instanceCount;delete g._maxInstanceCount;
  mesh.geometry=g;
 }
 reeds.signature=undefined;
 $('mode').value=mode;
}
function stats(){
 let plants=0,triangles=0,vertices=0;
 for(const {mesh} of items){
  if(mesh.parent!==view.garden.reeds.group)throw Error('Plant templates changed');
  const g=mesh.geometry,n=mesh.visible?g.instanceCount:0;
  plants+=n;triangles+=n*Math.min(g.index.count,g.drawRange.count)/3;
  vertices+=n*g.attributes.position.count;
 }
 return {plants,triangles,vertices};
}
let wide;
function focus(){
 const key=$('place').value,{camera,controls}=view;
 camera.position.copy(wide.eye);controls.target.copy(wide.target);
 if(key!=='wide'){
  const p=wide[key];
  if(!p)throw Error('No nearby '+key+' for this seed');
  controls.target.set(p.x,p.y+p.h,p.z);
  camera.position.copy(controls.target).addScaledVector(wide.dir,key==='sea-oats'?1.48:.48);
  if(key==='railroad-vine')camera.position.y+=.77;
 }
 controls.update();
}
function framePlants(){
 const {camera,controls}=view;
 wide={eye:camera.position.clone(),target:controls.target.clone(),dir:camera.position.clone().sub(controls.target).normalize()};
 for(const {mesh,asset} of items){
  const {site,growthPose}=mesh.geometry.attributes,id=asset.speciesId;
  if(!mesh.visible)continue;
  for(let i=0;i<mesh.geometry.instanceCount;i++){
   const x=site.getX(i),y=site.getY(i),z=site.getZ(i),h=(id==='sea-oats'?.56:.12)*growthPose.getX(i);
   const d=Math.hypot(x-wide.target.x,z-wide.target.z);
   if(!wide[id]||wide[id].d>d)wide[id]={x,y,z,d,h};
  }
 }
 for(const option of $('place').options)option.disabled=!wide[option.value]&&option.value!=='wide';
 $('place').value=wide['sea-oats']?'sea-oats':'wide';focus();
}
function play(on){
 if(playing!==on)$('studio-play').click();
 playing=on;$('play').textContent=on?'Pause':'Play';
}
// Copy the current drawing buffer synchronously after each ordinary draw.
// No parallel renderers, extra graphics contexts or readbacks during timing.
let capture=null;
async function compare(){
 const wasPlaying=playing,before=$('mode').value;
 const controls=panel.querySelectorAll('select,button');
 controls.forEach(c=>c.disabled=true);
 view.controls.enabled=false;
 try{
  play(false);
  const grid=$('stills');grid.replaceChildren();
  for(const option of $('mode').options){
   switchMode(option.value);
   out.textContent='Capturing '+option.text+'…';
   await wait(2);
   const figure=document.createElement('figure'),label=document.createElement('figcaption');
   const canvas=document.createElement('canvas');
   canvas.width=gl.drawingBufferWidth;canvas.height=gl.drawingBufferHeight;
   label.textContent=option.text;
   capture=canvas;
   await wait(1);
   figure.append(label,canvas);grid.append(figure);
  }
  out.textContent='Four stills below the live view. Select a mode above to inspect it in motion.';
 }finally{
  capture=null;switchMode(before);play(wasPlaying);view.controls.enabled=true;
  controls.forEach(c=>c.disabled=false);
 }
}
async function measure(){
 const before=$('mode').value,wasPlaying=playing;
 const controls=panel.querySelectorAll('select,button');
 controls.forEach(c=>c.disabled=true);
 view.controls.enabled=false;
 const modes=[...$('mode').options].map(o=>o.value),rows=[];
 try{
  out.textContent='Preparing physics…';
  play(true);
  const deadline=performance.now()+30000;
  while(!view.activePhysics&&performance.now()<deadline)await wait(1);
  await wait(28);
  if(!view.activePhysics)throw Error('No physics clock');
  for(const mode of [...modes,...modes.slice().reverse()]){
   switchMode(mode);
   out.textContent='Timing '+mode+' · '+(rows.length+1)+'/8 · keep this tab visible';
   await wait(6);
   const t=performance.now(),start=draws,sim=view.activePhysics.time;
   await wait(16);
   const seconds=(performance.now()-t)/1000;
   if(document.hidden||gl.getError()!==gl.NO_ERROR)throw Error('Interrupted run');
   if(!(view.activePhysics.time>sim)||!stats().plants)throw Error('Inactive physics or no nearby test plants');
   rows.push({mode,frames:draws-start,seconds,sim:view.activePhysics.time-sim,...stats()});
  }
  const lines=modes.map(mode=>{
   const pair=rows.filter(r=>r.mode===mode),sum=k=>pair.reduce((a,r)=>a+r[k],0);
   const fps=sum('frames')/sum('seconds'),speed=sum('sim')/sum('seconds');
   return mode.padEnd(9)+' '+fps.toFixed(2)+' FPS · '+speed.toFixed(2)+'× · '+Math.round(sum('triangles')/2)+' triangles · '+pair.map(r=>(r.frames/r.seconds).toFixed(1)).join(' / ');
  });
  out.textContent='Timing complete. Last column shows FPS in each run.';
  $('results').textContent=$('place').selectedOptions[0].text+' · '+gl.drawingBufferWidth+' × '+gl.drawingBufferHeight+' · '+rows[0].plants+' near plants · two 16-frame runs, forward and reverse\n'+lines.join('\n')+'\nFull scene · GPU drawing, CPU physics · triangles for test plants only';
 }finally{
  play(wasPlaying);switchMode(before);view.controls.enabled=true;controls.forEach(c=>c.disabled=false);
 }
}
$('load').onclick=async()=>{
 $('load').disabled=true;out.textContent='Preparing Shell Island…';
 const original=StudioView.prototype.draw;
 StudioView.prototype.draw=function(){
  view=this;
  if(this.garden?.reeds&&items[0]?.mesh.parent!==this.garden.reeds.group){
   items=[];
   const reeds=this.garden.reeds;
   for(const mesh of reeds.group.children){
    const asset=reeds.assets[mesh.userData.variant];
    if(mesh.userData.lod===0&&(live?usesCoastalCurves(asset):['sea-oats','railroad-vine'].includes(asset?.speciesId)))
     items.push({mesh,asset,cache:new Map([['original',mesh.geometry]])});
   }
   if(items.length&&!reeds.transparency.vertex.startsWith('#define CURVE_STUDY'))reeds.transparency.vertex='#define CURVE_STUDY 1\n'+reeds.transparency.vertex;
   // Cached conics assume four vertices per primitive. Use direct projection for all four modes.
   reeds.transparency.shareProjection=false;
   if(items.length&&$('mode')?.value&&$('mode').value!=='original')switchMode($('mode').value);
  }
  original.call(this);draws++;
  if(capture){
   capture.getContext('2d').drawImage(this.renderer.domElement,0,0);
   capture=null;
  }
 };
 try{
  await startStudioApp(undefined,{testId:'wetland',curves:false});
  document.body.prepend(panel);
  const select=$('studio-transect');select.value='foredune';select.dispatchEvent(new Event('change'));
  await wait(4);gl=view.renderer.getContext();
  if(!items.length)throw Error('No eligible plant templates');
  framePlants();
  $('tools').hidden=false;$('load').hidden=true;
  $('mode').onchange=()=>{switchMode($('mode').value);out.textContent=stats().plants+' nearby plants · '+stats().vertices+' template vertices across instances';};
  $('place').onchange=focus;
  $('play').onclick=()=>play(!playing);
  const grid=document.createElement('section');grid.id='stills';document.body.append(grid);
  $('compare').onclick=()=>compare().catch(e=>out.textContent=e.message);
  $('run').onclick=()=>measure().catch(e=>out.textContent=e.message);
  out.textContent='Drag to orbit, scroll to zoom. Timing runs the full scene with physics.';
 }catch(e){document.body.prepend(panel);out.textContent=e.stack;}
};

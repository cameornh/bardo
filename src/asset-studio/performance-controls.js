import {setAntialias} from './beach-antialias.js';
import {FireCurrent} from './fire-current.js';
import {FaceMomentum} from './island-shore/face-momentum.js';
import {staggered} from './island-shore/centered-transport.js';

// Keep the existing fieldset (including hidden/disabled state and identity).
// Only move its contents, so listeners and any open subgroups survive refresh.
export function collapseControls(aside){
 aside.classList.add('studio-sections');
 for(const d of aside.querySelectorAll('details[open]'))d.removeAttribute('open');
 for(const field of aside.querySelectorAll('fieldset')){
  const title=field.querySelector(':scope > legend');
  if(!title)continue;
  const doc=field.ownerDocument,d=doc.createElement('details'),summary=doc.createElement('summary');
  if(title.id)summary.id=title.id;
  summary.append(...title.childNodes);
  title.remove();
  d.append(summary,...field.childNodes);
  field.classList.add('studio-section');
  field.append(d);
 }
}

const slider=(key,label,min,max,step)=>`<label>${label} <output for="studio-perf-${key}"></output>
 <input id="studio-perf-${key}" type="range" min="${min}" max="${max}" step="${step}"></label>`;
export const performanceControls=`<fieldset id="studio-performance"><legend>Performance experiments</legend>
 <label>Anti-aliasing<select id="studio-perf-aa">
  <option value="off">Off</option>
  <option value="fxaa">FXAA · fast edge smoothing</option>
  <option value="smaa">SMAA 1× · edge patterns</option>
  <option value="ssaa">SSAA 4× · four samples per pixel</option>
 </select></label>
 <small>SSAA doubles the render width and height. Lower Resolution under Rendering if needed.</small>
 <label>Shore water solver<select id="studio-perf-water">
  <option value="shared">Shared face momentum</option>
  <option value="centered">Centered transport</option>
  <option value="original">Original upwind transport</option>
 </select></label>
 <label>Vegetation depth<select id="studio-perf-plants">
  <option value="compact">Compact depth bands</option>
  <option value="full">Full depth range</option>
  <option value="shared">Full range · reuse projection</option>
 </select></label>
 <small id="studio-perf-projection">Projection reuse applies to eligible foliage batches.</small>
 ${slider('mirror','Reflections during play',1,30,1)}
 ${slider('foam','Ambient foam range',4,37,1)}
 ${slider('publication','Wildlife update batch',125,375,125)}
 <small>Longer batches save work but can delay visible movement. Decisions run at the same rate.</small>
 ${slider('sweeps','Wet sand solver passes',4,48,4)}
 <label class="studio-check"><input id="studio-perf-settle" type="checkbox"> Stop when sand forces converge</label>
 <label class="studio-check"><input id="studio-perf-fire" type="checkbox"> Resolve local fire circulation</label>
 <small>Water, sand and fire settings can change the outcome of a running simulation. Fewer passes can soften sand.</small>
 <button id="studio-perf-reset" type="button">Restore performance defaults</button>
</fieldset>`;

export function applySimulationOptions(sim,options){
 if(!sim)return;
 const {water,fire,publication,settle,sweeps}=options;
 const pools=sim.shore?.pools;
 if(pools){
  const transport=water==='centered'?staggered:undefined;
  const momentum=water==='shared'?(pools.momentum??new FaceMomentum()):undefined;
  pools.setTransport(momentum,transport);
 }
 const material=sim.materialWorld,plume=material?.plume;
 if(plume){
  if(fire)plume.patch??=new FireCurrent(material.air);
  else if(plume.patch){plume.patch.retire();plume.patch=null;}
 }
 const grains=sim.matter?.capillary;
 if(grains){grains.convergence=settle;grains.maxSweeps=sweeps;}
 const decisions=sim.islandClock?.decisions;
 if(decisions)decisions.publicationMs=publication;
}

export function bindPerformance($,view,params){
 const panel=$('performance');
 const defaults={aa:'off',water:'shared',plants:'compact',mirror:view.balancedBeach?8:12,foam:37,
  publication:250,sweeps:32,settle:true,fire:true};
 const units={mirror:' Hz',foam:' m',publication:' ms',sweeps:''};
 const options={...defaults};
 // Only override the depth pass. Changing compactMidrange here would
 // also change LOD fitting for animals, props and newly built foliage.
 let previous=0;
 function read(){
  const reeds=view.garden?.reeds?.transparency;
  if(!reeds)return;
  const total=reeds.projection?.passes??0;
  const used=total>previous;
  previous=total;
  $('perf-plants').disabled=!!reeds.bytes;
  const status=reeds.bytes?'This device uses the depth texture fallback.'
   :options.plants==='compact'?'Use fixed bands where plants can be drawn without a depth pass.'
   :options.plants==='full'?'Recompute the projection for each pass.'
   :used?'Reusing projection · '+reeds.projection.count.toLocaleString()+' splats in the last batch.'
   :reeds.projection?.eligible>524288?'Batch exceeds the projection buffer. Using two passes.'
   :'No eligible plant splats in the last interval. Curved leaves stay on two passes.';
  if($('perf-projection').textContent!==status)$('perf-projection').textContent=status;
 }
 function apply(sim=view.activePhysics){
  const reeds=view.garden?.reeds?.transparency;
  if(reeds){
   reeds.compactDepth=options.plants==='compact';
   // Allow an explicit A/B test on small views too. The benchmark's
   // 8,192-splat cutoff still applies outside these live controls.
   reeds.projectionMinimum=1;
   reeds.shareProjection=options.plants==='shared';
  }
  read();
  setAntialias(view,options.aa);
  view.reflectionHz=options.mirror;
  view.islandShore.history.ambientRange=options.foam;
  applySimulationOptions(sim,options);
 }
 function update(){
  for(const key of Object.keys(options)){
   const item=$('perf-'+key);
   if(item.type==='range'){
    options[key]=item.valueAsNumber;
    item.parentElement.querySelector('output').textContent=item.value+units[key];
   }else options[key]=item.type==='checkbox'?item.checked:item.value;
  }
  apply();
 }
 function set(values){
  for(const [key,value] of Object.entries(values)){
   const item=$('perf-'+key);
   if(item.type==='checkbox')item.checked=value;
   else item.value=value;
  }
  update();
 }
 panel.addEventListener('input',update);
 $('perf-reset').onclick=()=>set(defaults);
 set({...defaults,plants:params.get('plants')==='shared'?'shared':'compact',fire:params.get('fire')!=='legacy'});
 return {apply,read};
}

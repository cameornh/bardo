import {emitters} from './fire-spectrum.js';
import {activeMass,heat,addWater} from './material-reactions.js';
import {nearbyFuel} from './lightning-heat.js';

// Reproducible heat pulse on a real dune crown. Never create a substitute
// fuel, dry the patch, force a flame or change the weather for this test.
export function duneFuel(sim){
 const land=sim.sand.landscape,w=sim.materialWorld;
 for(const [i,j] of [[-5,1],[-4,1],[-3,1],[-2,1],[-1,1],[0,1],[1,1],[2,1]]){
  for(const p of land.crowns(i,j,sim.stand.assets)){
   if(p.speciesId!=='sea-oats'||land.environment(p.x,p.z).moisture>=.08)continue;
   const key='crown/'+p.id;
   if(sim.stand.active.has(p.id)||!sim.stand.eligible(p))continue;
   const q=nearbyFuel(sim,p.x,p.z).find(s=>s.key===key);
   if(!q)continue;
   const site=w.fire.admit(q);
   if(site?.fuel>.4&&!site.burning)return site;
  }
 }
}

export function fireControls(view,$,notice,start){
 $('flash-scrub').parentElement.insertAdjacentHTML('afterend',`<div class="studio-row">
 <button id="studio-fire-btn" title="Move to a dune and heat one grass crown by 900 kJ/kg">Test dune fire</button>
 <button id="studio-fire-wet" disabled title="Add water to the hot material within two metres of the test">Douse patch</button></div>
 <label title="Preview trace emission on this test crown only. Leaves the material library and burn rate unchanged.">Dune fire sample<select id="studio-fire-sample"></select></label>
 <output id="studio-fire-report" class="studio-field-readout"></output>`);
 const wet=$('fire-wet'),report=$('fire-report');
 let site,owner,last;
 const sample=$('fire-sample');
 for(const [id,name] of Object.entries(emitters))sample.add(new Option(id==='auto'?'Use fuel properties':name,id));
 sample.onchange=()=>{if(site)site.flameSample=sample.value;};
 $('fire-btn').onclick=async()=>{
  const sim=await start();
  if(!sim?.materialWorld?.lightning)return notice('Resume the world and physics before testing fire.');
  const s=duneFuel(sim);
  if(!s)return notice('No available sea oats in the test dunes.');
  const w=sim.materialWorld;
  if(site)delete site.flameSample;
  owner=w;site=w.probe=s;s.flameSample=sample.value;
  heat(s,activeMass(s)*900000);
  const p=s.position;
  if(!$('walk').checked){
   view.controls.target.set(p.x,p.y+.26,p.z);
   view.camera.position.set(p.x-.7,p.y+.74,p.z+.85);
   view.controls.update();
  }
  notice('Dune heat pulse · 900 kJ/kg. Wet grass may resist ignition.');
 };
 wet.onclick=async()=>{
  const sim=await start();
  if(!owner||owner!==sim?.materialWorld)return notice('Resume physics to douse the patch.');
  delete site.flameSample;
  let kg=0;
  for(const s of new Set([site,...owner.nodes])){
   if(s.material.fuelEnergy>0&&s.position.distanceToSquared(site.position)<4)
    kg+=addWater(s,2*s.area);
  }
  notice('Dune patch absorbed '+kg.toFixed(2)+' kg of water.');
 };
 return {update(sim){
  const w=sim?.materialWorld;
  if(owner!==w){site=owner=null;}
  if(wet.disabled===!!site)wet.disabled=!site;
  if(last===w?.version)return;
  last=w?.version;
  const f=w?.fire?.snapshot();
  const text=f&&(site||f.sources||f.launched)?
   'Flame '+f.flameKW.toFixed(1)+' kW · glow '+f.glowKW.toFixed(1)+' kW\n'+
   'Smoke '+f.smokeGps.toFixed(2)+' g/s · '+f.brands+' hot embers · '+f.landed+' landed\n'+
   (site?.spectrum?'Estimated gas '+Math.round(site.spectrum.kelvin)+' K · surface '+Math.round(site.t)+' K\n':'')+
   'CPU combustion · GPU plume rendering'+
   (f.plumeSpacing?'\nLocal flow · '+(100*f.plumeSpacing).toFixed(1)+' cm cells':'')+
   (w.air.currents?.volumes.length?'\nCPU air · '+w.air.currents.volumes.map(v=>v.h*100+' cm').join(' + ')+' cells':''):'';
  if(report.textContent!==text)report.textContent=text;
 }};
}

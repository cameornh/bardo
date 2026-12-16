import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {Ray,Vector3} from 'three';
import {activeMass,heat,addWater} from '../src/asset-studio/material-reactions.js';
import {duneFuel} from '../src/asset-studio/fire-controls.js';
import {REED_TILE} from '../src/asset-studio/wetland.js';

const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const results=document.getElementById('results'),write=s=>results.textContent+=s+'\n';
document.getElementById('start').onclick=async function(){
 this.disabled=true;
 if(new URLSearchParams(location.search).get('test')!=='wetland'){location.search='?test=wetland';return;}
 let view;
 const draw=StudioView.prototype.draw;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp();document.body.prepend(results);
  for(let i=0;i<120&&!view;i++)await frame();
  await document.getElementById('studio-play').onclick();
  for(let i=0;i<120&&!view.activePhysics;i++)await frame();
  const {camera,garden,renderer}=view,{land,props}=garden,sim=view.activePhysics;
  const {stones}=sim.shore;
  function aim(p,eye){
   camera.position.copy(p).add(eye);view.controls.target.copy(p);view.controls.update();
  }
  function photo(label){
   draw.call(view);
   const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
   image.src=renderer.domElement.toDataURL();image.alt=caption.textContent=label;
   figure.append(image,caption);document.body.append(figure);
  }
  const origin=land.transectViewpoints().beach.target;
  for(const id of ['shell-glue','wrack-gel','slick-film']){
   const vp=props.strandView(land,origin,id);
   if(!vp)throw Error('Missing '+id);
   const [x,y,z]=vp.target;
   sim.shore.trackShore(x,z,1);
   camera.position.set(...vp.position);view.controls.target.set(...vp.target);view.controls.update();
   photo(id);
   const row=props.gelRows.find(({source:e})=>e.gel===id&&Math.hypot(e.cx-x,e.cz-z)<.002);
   if(!row)throw Error('Missing gel draw row for '+id);
   const g=row.load.group,b=stones.body(g);
   const grip=sim.sphereGrip={bounded:true,forceLimit:1650,target:new Vector3(x,y,z),mass:g.mass,
    carrier:{position:new Vector3(x,y,z),velocity:new Vector3()}};
   const ray=new Ray(camera.position.clone(),new Vector3(x,y+(g.shift??0),z).sub(camera.position).normalize());
   const hit=props.pick(ray,null,true);
   if(hit?.propGroup!==g)throw Error('Gel pick mismatch '+id+' vs '+hit?.materialId);
   grip.target.copy(hit.point);grip.carrier.position.copy(hit.point);
   props.beginGrab(hit.point,.027,hit.propGroup);
   if(!b?.held)throw Error('Missed '+id);
   const up=grip.carrier.position;
   for(let k=0;k<4;k++){up.y+=.04;props.moveGrab(up);stones.advance(1/24);}
   write(id+' · '+g.gelSource+' · '+g.mass.toFixed(2)+' kg · raised '+(b.floor-y).toFixed(2)+' m');
   props.endGrab();sim.sphereGrip=null;
   if(b.held||!(b.lift>.05))throw Error('Release failed '+id);
  }
  const w=sim.materialWorld,site=duneFuel(sim);
  if(!site)throw Error('Missing dry dune crown');
  write('Original wind '+sim.wind.speed+' m/s');
  sim.wind.speed=1.65;
  heat(site,activeMass(site)*900000);
  const p=site.position,plume=w.fire.plume;
  const advance=n=>{for(let j=0;j<n;j++){sim.time+=.025;w.step(sim,.025);}};
  const report=()=>{
   const stats=w.fire.snapshot();
   write([plume.time,stats.flameKW,stats.glowKW,stats.smokeGps,stats.brands,plume.ash.grains.length,plume.ash.grains.filter(a=>a.rest).length].map(x=>x.toFixed(2)).join(' '));
  };
  const focus=(h,eye)=>aim(p.clone().add(new Vector3(0,h,0)),new Vector3(...eye));
  write('Seconds, flame kW, glow kW, smoke g/s, brands, ash, settled ash');
  advance(46);report();
  focus(.21,[-.69,.42,.91]);photo('Dune grass ignition');
  advance(97);report();
  focus(.41,[.76,.17,.94]);photo('Rising smoke and firebrands');
  advance(183);report();
  focus(.14,[.51,.08,.48]);photo('Glowing fuel and ash');
  advance(480);report();
  sim.wind.speed=7;advance(60);report();
  focus(.21,[.78,.45,.66]);photo('Wind-driven flame');
  const brand=plume.brands.list.find(b=>!b.rest&&b.t>550);
  if(!brand)throw Error('No moving ember');
  {
   const pt=new Vector3(brand.x,brand.y,brand.z);
   write('Ember at '+brand.t.toFixed(0)+' K, '+pt.distanceTo(p).toFixed(2)+' m from crown');
   aim(pt,new Vector3(.09,.061,.07));photo('A windborne firebrand');
  }
  advance(538);report();
  for(const s of new Set([site,...w.nodes])){
   if(s.material.fuelEnergy>0&&s.position.distanceToSquared(p)<4)addWater(s,2*s.area);
  }
  advance(146);report();
  if(!plume.ash.grains.some(a=>a.rest)||site.flameW)throw Error('Missing ash after dousing');
  const settled=plume.ash.grains.filter(a=>a.rest);
  const offset=g=>Math.abs(g.x-p.x-.19)+Math.abs(g.z-p.z-.06);
  const ash=settled.reduce((a,b)=>offset(a)<offset(b)?a:b);
  const patch=new Vector3(ash.x,ash.y,ash.z);
  aim(patch,new Vector3(.21,.39,.12));photo('Ash after dousing');
  const vp=props.strandView(land,origin,'timber');
  camera.position.set(...vp.position);view.controls.target.set(...vp.target);view.controls.update();draw.call(view);
  const [x,,z]=vp.target,key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
  const tile=props._loadTile(key,land,sim.sandTerrain),g=tile.groups.find(a=>Math.hypot(a.x-x,a.z-z)<.001);
  const e=tile.ellipsoids[g.indices[0]],len=Math.hypot(e.ax,e.az),r=.043,packets=[];
  for(let i=-3;i<=3;i++){
   const x=e.cx+i*e.ax*2.3*r/len,z=e.cz+i*e.az*2.3*r/len;
   packets.push({position:new Vector3(x,e.cy+.36,z),radius:r,volume:4*Math.PI*r**3/3});
  }
  const pile=sim.matter.addPackets(sim,'timber-load',sim.groundMaterial,packets,true,undefined,true);
  pile.wet=pile.surfaceMoisture=.38;
  for(const p of packets)p.shoreWet=.38;
  for(let i=0;i<135;i++)sim.step();
  view.applyPhysics(sim);
  if(!packets.some(p=>p.strandFace))throw Error('Lost sand from log');
  write(packets.filter(p=>p.strandFace).length+' grains on wood');
  aim(new Vector3(e.cx,e.cy+.08,e.cz),new Vector3(.46,.63,.58));
  photo('Settled sand on driftwood');
  if(renderer.getContext().getError())throw Error('WebGL error');
  write('Complete');
 }catch(e){write(e.stack);}
 finally{
  document.body.prepend(results);window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
 }
};

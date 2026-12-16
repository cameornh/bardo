import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {Vector3} from 'three';
import {rockTop,solidVolume} from '../src/asset-studio/island-shore/rock-shape.js';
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
  const {stones}=sim.shore,rocks=stones.motion.rocks;
  function aim(p,eye){
   camera.position.copy(p).add(eye);view.controls.target.copy(p);view.controls.update();
  }
  function photo(label){
   draw.call(view);
   const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
   image.src=renderer.domElement.toDataURL();image.alt=caption.textContent=label;
   figure.append(image,caption);document.body.append(figure);
  }
  const vp=props.strandView(land,land.transectViewpoints().beach.target,'coquina');
  const [x,,z]=vp.target,key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
  aim(new Vector3(...vp.target),new Vector3(1.7,1.8,1.5));draw.call(view);
  sim.shore.trackShore(x,z,3);
  const tile=props.tiles.get(key);
  const shelf=rocks.shelves.find(s=>s.key===key);
  const blocks=shelf.lobes.map(l=>tile.ellipsoids[l.i]),caps=blocks.map(rockTop);
  const top=(x,z)=>Math.max(...caps.map(c=>c.height(x,z)));
  const l=blocks.reduce((a,b)=>top(a.cx,a.cz)>top(b.cx,b.cz)?a:b);
  const focus=new Vector3(l.cx,top(l.cx,l.cz),l.cz);
  const onRock=(dx,dz)=>{
   const p=focus.clone().add(new Vector3(dx,0,dz));
   p.y=top(p.x,p.z)-.012;
   if(!Number.isFinite(p.y))throw Error('Stroke outside shelf');
   return p;
  };
  const shelfMass=blocks[0].anchor.mass;
  const volume=()=>blocks.reduce((v,e)=>v+solidVolume(e),0);
  const before=volume();
  const tool=tile.groups.find(g=>g.grain?.stone?.startsWith('pebble')&&g.indices.length);
  if(!tool)throw Error('Missing hard pebble');
  const s=stones.body(tool);
  const pose=props.grainPose(tool,tile,land,sim.sandTerrain),e=tile.ellipsoids[tool.indices[0]];
  const from=new Vector3(e.cx+pose.dx,e.cy+pose.dy+(tool.shift??0),e.cz+pose.dz),grip=sim.sphereGrip={bounded:true,target:from.clone(),mass:tool.mass,
   forceLimit:1650,carrier:{position:from.clone(),velocity:new Vector3()}};
  props.beginGrab(from,.009,tool);
  if(!s.held)throw Error('Missed pebble');
  // Script just the hand target. Use the generated shelf, live contacts,
  // material-space scratch data, prop renderer and normal post stack.
  const tick=()=>stones.advance(1/24);
  function move(p){grip.carrier.position.copy(p);props.moveGrab(p);tick();}
  move(from.clone().setY(focus.y+.65));
  move(onRock(-.095,0).add(new Vector3(0,.35,0)));
  for(let i=6;i>=1;i--)move(onRock(-.095,0).add(new Vector3(0,.045*i,0)));
  aim(focus,new Vector3(.06,.47,.27));photo('Before contact');
  for(let i=0;i<=10;i++)move(onRock((i-5)*.019,.009*i-.045));
  for(let i=0;i<=3;i++)move(onRock(.095-.063*i,.045+.004*i));
  write(rocks.marks.revision+' stroke updates, '+rocks.flashes.length+' spark particles');
  if(!rocks.marks.revision)throw Error('No abrasion');
  photo('Rubbing a pebble across the shelf');
  if(!rocks.flashes.length||!s.held||!shelf.lobes.some(l=>tile.ellipsoids[l.i].scratch!=null))
   throw Error('Missing shelf scratches or flashes from the dry pebble');
  move(focus.clone().add(new Vector3(0,.38,.55)));props.endGrab();sim.sphereGrip=null;
  for(let i=0;i<6;i++)tick();
  photo('After lifting the pebble');
  const block=tile.groups.find(g=>g.grain?.stone==='coquina-rock'&&g.grain.length>.35);
  const b=stones.body(block);
  b.px=focus.x;b.pz=focus.z;b.floor=stones.bed(b.px,b.pz);
  b.lift=focus.y+.45-b.floor;b.i=undefined;b.vy=-5;b.dropped=true;
  aim(focus.clone().add(new Vector3(0,.19,0)),new Vector3(.61,.71,1.12));
  for(let i=0;i<6&&stones.body(block)===b;i++)tick();
  if(stones.body(block)===b)throw Error('No fracture');
  for(let i=0;i<5;i++)tick();
  photo('After impact');
  const cuts=props.cuts.get(key).filter(c=>c.rock);
  write(cuts.filter(c=>c.parts).length+' block fracture, '+cuts.filter(c=>c.flake).length+' shelf flake detached');
  if(!cuts.some(c=>c.flake))throw Error('No flake detached');
  const after=volume(),removed=cuts.reduce((m,c)=>m+(c.flake?.mass??0),0);
  if(!(after<before)||Math.abs(shelfMass-blocks[0].anchor.mass-removed)>1e-6)throw Error('Shelf budget mismatch');
  write(removed.toFixed(2)+' kg detached · '+((before-after)*1000).toFixed(2)+' litres removed');
  for(let i=0;i<36;i++)tick();
  aim(new Vector3(...vp.target),new Vector3(1.7,1.8,1.5));photo('Jointed shelf and apron');
  // Aim a pair of actual loose stones above a generated crown. Leave
  // weather, moisture, heat and the combustion clock in control of ignition.
  const w=sim.materialWorld,site=duneFuel(sim);
  if(!site)throw Error('Missing dry dune crown');
  const p=site.position;
  const pair=[...stones.local.values()].filter(r=>r.stone?.startsWith('pebble')&&!r.held)
   .sort((a,b)=>a.invMass-b.invMass).slice(0,2);
  const initial=rocks.sparks.landedJ,fuel=site.fuel;
  for(const [i,r] of pair.entries()){
   const side=i?1:-1;
   r.px=p.x+side*(r.radius+.04);r.pz=p.z;
   r.floor=stones.bed(r.px,r.pz);r.i=undefined;
   r.lift=p.y+.15-r.floor-.5*r.thickness;
   r.speed=6;r.vx=-side*r.speed;r.vz=r.vy=0;r.dropped=true;
  }
  for(let i=0;i<12;i++)tick();
  const landed=rocks.sparks.landedJ-initial;
  write((1000*landed).toFixed(1)+' mJ reached fine fuel · '+(1000*(site.sparkJ??0)).toFixed(1)+' mJ on target · '+(100*site.water/site.mass).toFixed(1)+'% moisture');
  if(!(landed>0))throw Error('Sparks missed the grass');
  for(let i=0;i<720;i++){
   sim.time+=.025;w.step(sim,.025);
   if(site.flameW>62000)break;
  }
  write(site.material.id+' · '+site.flameW.toFixed(1)+' W of flame');
  if(!(site.flameW>0&&site.fuel<fuel))throw Error('Grass did not ignite');
  aim(p.clone().add(new Vector3(0,.27,0)),new Vector3(-.76,.53,.94));
  photo('Dune grass after the strike');
  if(renderer.getContext().getError())throw Error('WebGL error');
  write('Complete');
 }catch(e){write(e.stack);}
 finally{
  document.body.prepend(results);window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
 }
};

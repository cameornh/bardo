import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {Vector3} from 'three';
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
  const top=l=>l.origin.y+Math.hypot(...l.axes.map((a,i)=>a.y*l.radii[i]));
  const l=shelf.lobes.reduce((a,b)=>top(a)>top(b)?a:b);
  const focus=l.origin.clone();
  for(let i=0;i<3;i++)focus.addScaledVector(l.axes[i],l.axes[i].y*l.radii[i]**2/(top(l)-l.origin.y));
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
  move(focus.clone().add(new Vector3(-.14,.35,0)));
  for(let i=6;i>=1;i--)move(focus.clone().add(new Vector3(-.14,.045*i,0)));
  aim(focus,new Vector3(.06,.47,.27));photo('Before contact');
  for(let i=0;i<=10;i++)move(focus.clone().add(new Vector3((i-5)*.026,-.018,.016*i-.08)));
  for(let i=0;i<=5;i++)move(focus.clone().add(new Vector3(.13-.044*i,-.023,.08+.003*i)));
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
  if(renderer.getContext().getError())throw Error('WebGL error');
  write('Complete');
 }catch(e){write(e.stack);}
 finally{
  document.body.prepend(results);window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
 }
};

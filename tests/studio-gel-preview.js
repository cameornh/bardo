import {posedLobe} from '../src/asset-studio/island-shore/prop-contact.js';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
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
  const {stones}=sim.shore;
  sim.beachHands??=new BeachHands(sim,garden,sim.shore.sea);
  function aim(p,eye){
   camera.position.copy(p).add(eye);view.controls.target.copy(p);view.controls.update();
  }
  function photo(label){
   draw.call(view);
   const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
   image.src=renderer.domElement.toDataURL('image/webp',.94);image.alt=caption.textContent=label;
   figure.append(image,caption);document.body.append(figure);
  }
  const origin=land.transectViewpoints().beach.target;
  // Drive the two normal prop grips at fixed separation increments so
  // a slow browser and a fast one see the same loading history.
  for(const id of ['shell-glue','wrack-gel','slick-film']){
   const vp=props.strandView(land,origin,id);
   const [x,,z]=vp.target;
   sim.shore.trackShore(x,z,1);
   const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
   camera.position.set(...vp.position);view.controls.target.set(...vp.target);view.controls.update();
   stones.advance(1/24);draw.call(view);
   const tile=props._loadTile(key,land,sim.sandTerrain);
   const center=tile.groups.find(g=>g.matCenter&&Math.hypot(g.x-x,g.z-z)<.001);
   const mat=tile.groups.filter(g=>g.grain?.matKey===center.grain.matKey);
   const bodies=mat.map(g=>stones.body(g));
   function pinch(g,side){
    sim.beachHands.select(side);
    const e=posedLobe(tile.ellipsoids[g.indices[0]],g.shift??0,{});
    const point=new Vector3(e.cx,e.cy,e.cz);
    const grip=sim.sphereGrip={bounded:true,forceLimit:1650,mass:g.mass,target:point.clone(),
     carrier:{position:point.clone(),velocity:new Vector3()}};
    props.beginGrab(point,.027,g);
    if(!stones.body(g).held)throw Error('Missed '+id+' with hand '+side);
    return grip;
   }
   const brace=pinch(mat.at(-1),0),hand=pinch(mat[0],1);
   const start=hand.target.clone(),across=start.clone().sub(brace.target).setY(0).normalize();
   const direction=across.clone().multiplyScalar(.46).setY(.89);
   const eye=new Vector3(-across.z,.39,across.x);
   const seams=bodies[0].mat.edges;
   let torn=false,taut=false,peak=0;
   for(let i=1;i<=84;i++){
    const pull=i*.014;
    hand.target.copy(start).addScaledVector(direction,pull);
    hand.carrier.position.copy(hand.target);
    props.moveGrab(hand.target);stones.advance(1/24);
    const distance=hand.target.distanceTo(brace.target);
    const mid=hand.target.clone().lerp(brace.target,.5);
    const broken=seams.some(e=>e.broken);
    const lift=Math.max(...bodies.filter(b=>!b.held).map(b=>b.lift));
    peak=Math.max(peak,lift);
    if(!taut&&!broken&&lift>.012&&pull>=({'shell-glue':.31,'wrack-gel':.19,'slick-film':.07})[id]){
     aim(mid,eye.clone().multiplyScalar(Math.max(.31,distance*1.18)));
     photo(id+' under tension');
     taut=true;
    }
    if(broken){
     write(id+' · first tear at '+pull.toFixed(3)+' m · peak indirect lift '+peak.toFixed(3)+' m');
     for(let j=0;j<4;j++)stones.advance(1/24);
     aim(mid,eye.clone().multiplyScalar(Math.max(.31,distance*1.18)));
     photo(id+' after tearing');
     torn=true;break;
    }
   }
   for(const side of [1,0]){
    sim.beachHands.select(side);
    props.endGrab();sim.sphereGrip=null;
   }
   if(!taut||!torn)throw Error('Missing stretch or tear for '+id);
  }
  if(renderer.getContext().getError())throw Error('WebGL error');
  write('Complete');
 }catch(e){write(e.stack);}
 finally{
  document.body.prepend(results);window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
 }
};

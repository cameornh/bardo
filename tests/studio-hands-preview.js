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
  const {camera,canvas,garden,renderer}=view,{land,props}=garden,sim=view.activePhysics;
  function photo(label){
   draw.call(view);
   const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
   image.src=renderer.domElement.toDataURL();image.alt=caption.textContent=label;
   figure.append(image,caption);document.body.append(figure);
  }
  const step=n=>{for(let i=0;i<n;i++)sim.step();view.applyPhysics(sim);};
  const sample=kind=>{
   const vp=props.strandView(land,land.transectViewpoints().beach.target,kind);
   const [x,,z]=vp.target;
   const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
   const tile=props._loadTile(key,land,sim.sandTerrain);
   const g=tile.groups.find(a=>Math.hypot(a.x-x,a.z-z)<.001);
   camera.position.set(...vp.position);view.controls.target.set(...vp.target);view.controls.update();
   draw.call(view);
   return {g,rows:g.indices.map(i=>tile.ellipsoids[i])};
  };
  // Synthetic pointer ids cannot request native capture. Leave the actual
  // scene ray, material selection, hand events and physics untouched.
  canvas.setPointerCapture=()=>{};
  const slider=document.getElementById('studio-grab-radius');
  slider.value=.08;slider.oninput();
  function pointer(type,p){
   const rect=canvas.getBoundingClientRect(),v=p.clone().project(camera);
   const event=new PointerEvent(type,{bubbles:true,cancelable:true,button:type==='pointermove'?-1:0,
    isPrimary:true,pointerId:1,buttons:type==='pointerdown'?1:0,
    clientX:rect.left+(1+v.x)*rect.width/2,clientY:rect.top+(1-v.y)*rect.height/2});
   canvas.dispatchEvent(event);
  }
  const click=p=>{pointer('pointerdown',p);pointer('pointerup',p);};
  const shift=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'ShiftLeft',key:'Shift',shiftKey:down}));
  const {g:initial,rows}=sample('timber');
  const center=e=>new Vector3(e.cx,e.cy,e.cz);
  const first=rows[0],last=rows.reduce((a,b)=>center(a).distanceTo(center(first))>center(b).distanceTo(center(first))?a:b);
  await frame();photo('Idle hands');
  click(center(first));
  const g=props.hand?.find(h=>h.st.wood&&h.st.g.x===initial.x&&h.st.g.z===initial.z)?.st.g;
  if(!g)throw Error('First hand missed timber');
  const start=sim.sphereGrip.target.clone();
  pointer('pointermove',start.clone().add(new Vector3(0,.42,0)));
  await frame();step(55);await frame();draw.call(view);
  const saved=sim.sphereGrip.target.clone();
  const end=g.manual.tile.ellipsoids[g.indices[rows.indexOf(last)]];
  shift(true);click(center(end));
  if(!g.manual?.span)throw Error('Second hand missed timber');
  const target=sim.sphereGrip.target.clone();
  pointer('pointermove',target.clone().add(new Vector3(0,.24,0)));
  await frame();step(35);await frame();photo('Two grips on one log');
  if(!sim.beachHands.parked.sphereGrip.target.equals(saved))throw Error('Parked hand moved');
  if(view.handIndicator.children.filter(d=>d.visible).length!==4)throw Error('Missing hand markers');
  click(target);shift(false);step(5);
  if(!g.manual?.held)throw Error('Releasing one dropped both');
  click(saved);step(10);
  if(g.manual?.held)throw Error('Still held');
  write('Two contacts, parked target fixed, four markers and independent release');
  const wrack=sample('wrack-mat');
  const tip=center(wrack.rows.reduce((a,b)=>a.cy>b.cy?a:b));
  click(tip);
  const item=props.hand?.find(h=>h.st.drape);
  if(!item)throw Error('Wrack missed');
  const grab=sim.sphereGrip.target.clone();
  for(let i=1;i<=14;i++){
   pointer('pointermove',grab.clone().add(new Vector3(0,i*.044,0)));await frame();step(6);
  }
  step(30);shift(true);view.controls.target.y+=.32;camera.position.y+=.32;view.controls.update();await frame();photo('Single pinch with hanging ends');
  const heights=item.st.drape.nodes.map(n=>n.p.y);
  write('Vertical spread '+(Math.max(...heights)-Math.min(...heights)).toFixed(3)+' m');
  shift(false);click(tip);
  if(renderer.getContext().getError())throw Error('WebGL error');
  write('Complete');
 }catch(e){write(e.stack);}
 finally{
  document.body.prepend(results);window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
 }
};

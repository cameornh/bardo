import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {physicalGrip} from '../src/asset-studio/physical-hand.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {Vector3} from 'three';
import {REED_TILE} from '../src/asset-studio/wetland.js';

const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
document.getElementById('start').onclick=async function(){
 this.disabled=true;
 if(new URLSearchParams(location.search).get('test')!=='wetland'){location.search='?test=wetland';return;}
 const draw=StudioView.prototype.draw;
 const report=document.getElementById('results'),write=s=>report.textContent+=s+'\n';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp();document.body.prepend(report);
  for(let i=0;i<120&&!view;i++)await frame();
  const {camera,garden,renderer}=view,land=garden.land;
  const pose=(position,target)=>{
   camera.position.set(...position);view.controls.target.set(...target);view.controls.update();
  };
  const photo=label=>{
   draw.call(view);
   const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
   image.src=renderer.domElement.toDataURL();image.alt=caption.textContent=label;
   figure.append(image,caption);document.body.append(figure);
  };

  await document.getElementById('studio-play').onclick();
  for(let i=0;i<120&&!view.activePhysics;i++)await frame();
  const sim=view.activePhysics,props=garden.props;
  const step=n=>{for(let i=0;i<n;i++)sim.step();view.applyPhysics(sim);};
  function choose(kind){
   const vp=props.strandView(land,land.transectViewpoints().beach.target,kind);
   pose(vp.position,vp.target);photo(kind);
   const [x,,z]=vp.target;
   const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
   const tile=props._loadTile(key,land,sim.sandTerrain);
   const g=tile.groups.find(a=>Math.hypot(a.x-x,a.z-z)<.001);
   if(!g)throw Error('Missing '+kind);
   return {tile,g,key,rows:g.indices.map(i=>tile.ellipsoids[i])};
  }
  function pull(sample,e,distance){
   const {g,tile,key}=sample;
   const p=props.grainPose(g,tile,land,sim.sandTerrain);
   const point=new Vector3(e.cx+(p?.dx??0),e.cy+(p?.dy??0),e.cz+(p?.dz??0));
   const r=.05,before=props.cuts.get(key)?.length??0;
   physicalGrip(sim,point,r,{});
   props.beginGrab(point,r,g);
   const grip=sim.sphereGrip,item=props.hand.find(a=>a.st.g===g);
   if(!item)throw Error('Missed '+key+':'+g.id);
   grip.mass+=props.hand.reduce((sum,a)=>sum+a.st.g.mass,0);
   grip.carrier={position:point.clone(),velocity:new Vector3(),move:q=>props.moveGrab(q),
    floor:q=>item.st.wood?props.woodFloor(item.st,q,item.offset,sim):-Infinity};
   write('Grip '+key+':'+g.id+' · '+grip.mass.toFixed(2)+' kg · '+(item.pin?Math.round(item.pin.retention)+' N retained':(props.links?.length??0)+' links'));
   step(8);
   if((props.cuts.get(key)?.length??0)!==before)throw Error('Spontaneous fracture');
   grip.target.y+=distance;step(22);
   photo(g.timber?'Lifted wood fragment':'Pulled wrack');
   if(item.st.g===g)throw Error('No fracture after pull');
   props.endGrab();dropBodies(sim);
  }
  choose('coquina');
  const wood=choose('timber'),e=wood.rows[0];
  const r=.065,packets=[],len=Math.hypot(e.ax,e.az);
  for(let j=0;j<3;j++)for(let k=-1;k<=1;k++)for(let i=-3;i<=3;i++){
   const x=e.cx+(i*e.ax-k*e.az)*2*r/len,z=e.cz+(i*e.az+k*e.ax)*2*r/len;
   packets.push({position:new Vector3(x,e.cy+.36+2*r*j,z),radius:r,volume:4*Math.PI*r**3/3});
  }
  const pile=sim.matter.addPackets(sim,'timber-load',sim.groundMaterial,packets,true,undefined,true);
  pile.wet=pile.surfaceMoisture=.75;
  for(const p of packets)p.shoreWet=.75;
  step(165);
  photo('Deposited sand on timber');
  const supported=packets.filter(p=>p.strandSeat!=null).length;
  write(supported+' grains on the wood');
  if(!supported)throw Error('No load on timber');
  const arm=a=>Math.hypot(a.cx-e.cx,a.cz-e.cz);
  pull(wood,wood.rows.reduce((a,b)=>arm(a)>arm(b)?a:b),1.4);
  const wrack=choose('wrack-mat');
  pull(wrack,wrack.rows[0],.56);
  const gl=renderer.getContext().getError();
  if(gl)throw Error('Renderer error '+gl);
  write('Complete');
 }catch(e){write(e.stack);}
 finally{
  document.body.prepend(report);
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
 }
};

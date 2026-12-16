import {layWall} from './shore-wall-fixture.js';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {waterline} from '../src/asset-studio/island-shore/index.js';
import {INLAND_DIR_X as ix,INLAND_DIR_Z as iz} from '../src/asset-studio/coastal-climate.js';

import * as T from 'three';
import {PoolView,poolField} from '../src/asset-studio/island-shore/pool-view.js';
import {physicalGrip} from '../src/asset-studio/physical-hand.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {heldMass} from '../src/asset-studio/sound-work.js';
import {moveChunk,releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {Pools,project} from '../src/asset-studio/island-shore/pools.js';

// Compare the exact GLSL used by the displaced ocean mesh against the
// CPU sampler across a negative coordinate, half-cells and an open face.
function compareSurface(renderer){
 const u={},display=new PoolView(u,renderer),p=new Pools({openHeight:()=>.2},()=>0);
 p.activate(0,0);
 for(const c of p.cells.values()){
  if(c.x>0)c.bed=.24;
  c.d=.35+.24*Math.sin(4*c.x+7*c.z);project(c);
 }
 display.update(p,{x:0,z:0});
 const target=new T.WebGLRenderTarget(128,1,{depthBuffer:false});
 const scene=new T.Scene(),camera=new T.Camera();
 const m=new T.ShaderMaterial({uniforms:u,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:poolField+`
   void main(){
    vec4 h=poolAt(vec2((gl_FragCoord.x-64.)/48.,-.042));
    float v=floor((h.x+.2*(1.-h.a))*65535.+.5);
    gl_FragColor=vec4(floor(v/256.),mod(v,256.),0.,255.)/255.;
   }`});
 const plane=new T.PlaneGeometry(2,2),mesh=new T.Mesh(plane,m);
 mesh.frustumCulled=false;scene.add(mesh);
 const old=renderer.getRenderTarget(),bytes=new Uint8Array(128*4);
 renderer.setRenderTarget(target);renderer.render(scene,camera);
 renderer.readRenderTargetPixels(target,0,0,128,1,bytes);renderer.setRenderTarget(old);
 target.dispose();display.tex.dispose();m.dispose();plane.dispose();
 let err=0;
 for(let i=0;i<128;i++)err=Math.max(err,Math.abs(p.surface((i+.5-64)/48,-.042,.2)-(bytes[4*i]*256+bytes[4*i+1])/65535));
 return err;
}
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
  const {camera,garden,sea,renderer,islandShore}=view,land=garden.land;
  const pose=(position,target)=>{
   camera.position.set(...position);view.controls.target.set(...target);view.controls.update();
  };
  const photo=label=>{
   draw.call(view);
   const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
   image.src=renderer.domElement.toDataURL();image.alt=caption.textContent=label;
   figure.append(image,caption);document.body.append(figure);
  };
  const menu=document.getElementById('studio-test');
  if(!islandShore||menu.value!=='wetland'||[...menu.options].filter(o=>o.text.includes('Shell Island Beach')).length!==1)
   throw Error('Expected one live Shell Island Beach');
  write(islandShore.film.label);
  const error=compareSurface(renderer);
  write('Pool projection max error (16-bit readback) '+error.toFixed(6)+' m');
  if(error>.001)throw Error('Pool surface diverged');
  const p=waterline(land,sea.seaLevel),x=p.x-5*ix,z=p.y-5*iz;
  pose([x+1.15,sea.seaLevel+1.95,z+1.3],[x,sea.seaLevel,z]);
  sea.setWind(0,0,0);sea.sampleTime(0);
  draw.call(view);
  const field=garden.sunCaustics,read=()=>{
   const target=field.light,bytes=new Uint8Array(target.width*target.height*4);
   renderer.readRenderTargetPixels(target,0,0,target.width,target.height,bytes);
   return bytes;
  };
  photo('Before contact');const before=read();
  sea.ripple(x,z,.058,false,3);sea.ripples.at(-1).t=-.23;
  photo('Interaction ring');const after=read();
  let change=0;
  for(let i=0;i<before.length;i+=4)if(Math.abs(before[i]-after[i])>2)change++;
  write('Changed light samples '+change);
  const vp=land.transectViewpoints().foredune;
  pose(vp.position,vp.target);
  const wind=document.getElementById('studio-wind-speed');
  const setWind=s=>{wind.value=s;wind.oninput();wind.onchange();};
  let missing=false;
  const shoot=label=>{
   photo(label);
   let n=0;
   for(const m of garden.reeds.group.children)if(m.visible&&!m.userData.horizon)n+=m.geometry.instanceCount;
   write(label+' · '+n+' near instances · '+garden.reeds.visible?.length+' roots · eye '+camera.position.toArray().map(x=>x.toFixed(1))+' · LOD '+view.beachDetail.distance+' · tide '+sea.seaLevel+' · intact '+garden.reeds.avgCanopyIntact);
   if(!n)missing=true;
  };
  setWind(6.8);shoot('Dune before gust');
  // Use real sites and the viewport picker, not a fabricated hit on a
  // collider. A branch can be higher than the former four-metre radius.
  function checkPine(stage){
   const sim=view.activePhysics;
   const scrub=land.transectViewpoints().scrub;
   pose(scrub.position,scrub.target);
   draw.call(view);
   const pine=garden.reeds.assets.findIndex(a=>a.id==='example-sand-pine');
   const trees=garden.reeds.visible.filter(s=>s.variant===pine).sort((a,b)=>
    Math.hypot(a.x-scrub.target[0],a.z-scrub.target[2])-Math.hypot(b.x-scrub.target[0],b.z-scrub.target[2]));
   if(!trees.length)throw Error('No sand pine in scrub');
   const tree=trees[0],trunk=garden.reeds.assets[pine].parts[0];
   const mid=new T.Vector3(0,trunk.stamps[0].size[1],0).applyMatrix4(sim.stand.pose(tree,trunk,new T.Matrix4()));
   const rect=view.canvas.getBoundingClientRect(),center={clientX:rect.left+rect.width*.5,clientY:rect.top+rect.height*.5};
   let hit;
   for(const dx of [1.1,-1.1,0]){
    pose([mid.x+dx,mid.y+.2,mid.z+1.8],mid.toArray());
    draw.call(view);
    hit=view.pick(center,{optimized:true,grab:true});
    if(hit?.reedSite?.id===tree.id)break;
   }
   if(hit?.reedSite?.id!==tree.id){
    photo('Missed pine target');
    throw Error('Pine ray missed · '+(hit?.assetName??hit?.propLabel??hit?.materialId));
   }
   physicalGrip(sim,hit.point,.08,hit);
   if(!sim.sphereGrip.items.some(i=>i.record?.instance?.id===tree.id))throw Error('Pine grip missed');
   photo('Coastal sand pine · '+hit.partId+' · '+stage);
   write('Grabbed '+hit.assetName+' · '+hit.partId+' at 8 cm radius · '+stage);
   dropBodies(sim);
  }
  await document.getElementById('studio-play').onclick();
  for(let i=0;i<120&&!view.activePhysics;i++)await frame();
  checkPine('before surge');
  pose(vp.position,vp.target);
  setWind(100);shoot('Storm preview');
  for(let k=0;k<70;k++){
   await frame();
   if(view.activePhysics?.time>1.3)break;
  }
  pose(vp.position,vp.target);shoot('Dune at '+wind.value+' m/s');
  const t=vp.target;
  pose([t[0]-80,t[1]+72,t[2]+24],[t[0]+60,t[1],t[2]-24]);
  for(let i=0;i<12;i++){draw.call(view);await frame();}
  shoot('Aerial at maximum wind');
  // Reproduce the shoreline with a real withdrawal, transport and pour.
  setWind(6.8);
  const pools=sea.pools,at=waterline(land,sea.seaLevel),y=sea.seaLevel;
  const src=new T.Vector3(at.x-2*ix,y-.12,at.y-2*iz);
  src.y=sea.height(src.x,src.z)-.12;
  if(sea.liftSphere(src,.22)){
   const target=new T.Vector3(at.x+.38*ix,y+.28,at.y+.38*iz);
   const volume=pools.transit;
   sea.moveLift(target);
   sea.moveLift(target); // Release at rest after transporting the water.
   sea.release();
   for(let j=0;j<160&&pools.transit>1e-9;j++)view.activePhysics.step();
   if(!(volume>0)||Math.abs(pools.returned-volume)>1e-8)throw Error('Incomplete return to the beach');
   for(let j=0;j<24;j++)view.activePhysics.step();
   pose([at.x+2.1*ix+1.3,y+1.96,at.y+2.1*iz],[at.x,y,at.y]);
   photo('Waterline after pour');
   write('Returned '+(pools.returned*1000).toFixed(1)+' L · active columns '+pools.cells.size);
  }else throw Error('No water collected in surf');
  const sim=view.activePhysics,sand=new T.Vector3(at.x+ix*.5,0,at.y+iz*.5);
  sand.y=sim.matter.groundHeight(sim,sand.x,sand.z);
  const radius=Number(document.getElementById('studio-grab-radius').value);
  const t0=performance.now();
  physicalGrip(sim,sand,radius,{});
  grabBulkMaterials(sim,sea,sand,radius);
  const held=sim.heldChunk,g=sim.sphereGrip;
  if(!held?.handful)throw Error('Missing handheld surface');
  g.mass+=heldMass(sim,sea,null,1000)-g.items.reduce((m,i)=>m+i.body.mass(),0);
  write('Scoop '+Math.round(g.mass)+' kg in '+(performance.now()-t0).toFixed(1)+' ms');
  const hand=sand.clone();hand.y+=.72;
  g.target.copy(hand);moveChunk(sim,hand);
  const step=n=>{for(let j=0;j<n;j++)sim.step();view.applyPhysics(sim);};
  step(85);
  const q=held.body.translation(),look=new T.Vector3(q.x,q.y-.1,q.z);
  pose([q.x+.7,q.y+.22,q.z+.82],look.toArray());
  const surface=view.matterView.meshes.get('handful:'+held.key);
  if(!surface?.geometry.drawRange.count||Math.abs(q.y-hand.y)>.05)throw Error('Sand failed to clear ground');
  photo('Held sand · '+held.handful.packets.length+' parcels');
  dropBodies(sim);releaseChunk(sim);sea.release();step(5);
  photo('Same sand after release');
  step(95);
  pose([sand.x+1.25,sand.y+.94,sand.z+1.34],sand.toArray());
  photo('Settled sand and wave contact');
  write('Pool upload '+(islandShore.local.active.value?islandShore.local.tex.image.data.byteLength:0)+' bytes · '+(islandShore.local.linear?'linear':'manual')+' sampling');
  const fauna=garden.fauna;
  const active=fauna.sim.agents.filter(a=>a.emerged&&a.visibility>.15&&a.alive!==false&&a.len>.04&&!a.sessile);
  const actor=active.find(a=>a.speciesId==='ghost-crab')??active[0];
  if(!actor)throw Error('No active animal to check');
  const handPoint=new T.Vector3(actor.x,actor.y,actor.z);
  fauna.beginGrab(handPoint,.05);
  const grip={mass:1},coupling=view.activePhysics.shore,attempt=new T.Vector3(30,0,0);
  coupling.grabAnimals(grip,fauna.hand);
  if(!grip.struggle)throw Error('No grip for '+actor.speciesId+' · held '+fauna.hand?.length+' · emerged '+actor.emerged+' · size '+actor.len+' · mass '+fauna.hand?.[0]?.mass);
  grip.struggle(attempt,{velocity:new T.Vector3()},1/120);
  fauna.moveGrab(handPoint);
  const opposed=attempt.x<30&&actor.carried&&actor.fear===1;
  const lift=handPoint.clone();
  lift.y=Math.max(actor.y+.8,sea.seaLevel+1.25);
  fauna.moveGrab(lift);
  const reach=Math.max(.14,actor.len*2.2);
  pose([actor.x+reach,actor.y+reach*.6,actor.z+reach*1.5],[actor.x,actor.y,actor.z]);
  photo('Held '+actor.commonName);
  const rect=view.canvas.getBoundingClientRect();
  const hit=view.pick({clientX:rect.left+rect.width*.5,clientY:rect.top+rect.height*.5},{optimized:true,grab:true});
  if(hit?.animal!==actor)throw Error('Hand ray missed held '+actor.commonName);
  fauna.moveGrab(handPoint);
  coupling.releaseAnimals();fauna.endGrab();
  if(!opposed||actor.carried||!(actor.vx<0&&actor.alertStage===2))throw Error('Wildlife grip response missing');
  write(actor.commonName+' resisted and fled on release');

  const wall=waterline(land,sea.seaLevel-.04);
  // At the offset transect the local foreshore may be much lower
  // than at the original dig. Find the actual run-up edge again.
  let wx,wz,nearestLevel=Infinity;
  for(let i=-80;i<=80;i++){
   const u=wall.x+4*iz+.1*i*ix,v=wall.y-4*ix+.1*i*iz;
   const d=Math.abs(sim.sandTerrain.height(u,v)-sea.seaLevel-.025);
   if(d<nearestLevel){wx=u;wz=v;nearestLevel=d;}
  }
  layWall(sim,wx,wz);
  step(165);
  const dam=sea.pools.get(wx,wz);
  if(!dam?.finite)throw Error('Settled wall has no hydraulic footprint');
  write('Wet sand wall · local bed rise '+(dam.bed-sim.sandTerrain.height(dam.x,dam.z)).toFixed(3)+' m');
  pose([wx+ix*2.4+iz*1.5,dam.bed+1.45,wz+iz*2.4-ix*1.5],[wx,dam.bed-.1,wz]);
  photo('Wet courses across the swash');
  checkPine('after surge');
  // Follow a real loose stone through the same pickup and release as the
  // live beach. Draw from the same viewpoint so travel is easy to compare.
  const stones=sea.stones,props=garden.props;
  const rock=[...stones.local.values()].filter(s=>s.stone&&s.tile&&!s.held&&s.floor>sea.height(s.px,s.pz))
   .sort((a,b)=>b.length-a.length)[0];
  if(!rock)throw Error('No exposed stone');
  const tile=props._loadTile(rock.tile,land,sim.sandTerrain);
  const group=tile.groups.find(g=>stones.body(g)===rock);
  const origin=new T.Vector3(rock.px,rock.floor+rock.lift+.5*rock.thickness,rock.pz);
  const target=origin.clone().add(new T.Vector3(.38*iz,0,-.38*ix));
  pose([target.x+ix*1.2,target.y+1.1,target.z+iz*1.2],target.toArray());
  photo('Loose stone before pickup');
  props.beginGrab(origin,rock.radius,group);
  if(!rock.held)throw Error('Missed loose stone');
  props.moveGrab(origin.clone().add(new T.Vector3(0,.32,0)));
  for(const {st} of props.hand){st.vx=1.35*iz;st.vy=.36;st.vz=-1.35*ix;}
  props.endGrab();
  for(let i=0;i<30;i++)sim.step();
  const lateral=(rock.px-origin.x)*iz-(rock.pz-origin.z)*ix;
  write('Stone thrown alongshore · '+lateral.toFixed(3)+' m · '+stones.local.size+' tracked pieces');
  if(!(lateral>.15)||rock.held)throw Error('No free transport after release');
  photo('Same stone after a sideways throw');
  const gl=renderer.getContext().getError();
  write('Physics '+view.activePhysics?.time.toFixed(2)+' s · GL '+gl);
  if(gl)throw Error('Renderer error '+gl);
  if(missing)throw Error('All near vegetation missing');
  if(!change||!view.activePhysics?.shore)throw Error('Missing light response or beach coupling');
  write('Complete');
 }catch(e){write(e.stack);}
 finally{
  document.body.prepend(report);
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
 }
};

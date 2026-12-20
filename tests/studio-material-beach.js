import {materialShadow} from '../src/experiments/material-shadow.js';
import {startStudioApp} from '../src/asset-studio/main.js';
import {Vector3} from 'three';
import {driftwoodRig} from '../src/experiments/driftwood-rig.js';
import {StudioView,studioSurfaceLighting} from '../src/asset-studio/view.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {RodMaterialStudy,studyNames} from '../src/experiments/rod-material-study.js';
import {materialDisplay,updateMaterialDisplay} from '../src/experiments/rod-material-display.js';

const url=new URL(location.href),kind=url.searchParams.get('fixture')||'cord';
url.searchParams.set('test','wetland');if(!url.searchParams.has('seed'))url.searchParams.set('seed','2187');
history.replaceState(null,'',url);
let active,study,display,panel,lastPhysicsTime,frames=null;
function attach(view,sim){
  study=new RodMaterialStudy(kind==='branch'?'cord':Object.hasOwn(studyNames,kind)?kind:'cord');
  const [x,z]=worldAtShore(view.garden.land,28,45),y=sim.sandTerrain.height(x,z);
  if(study.kind==='cord'&&kind!=='branch'){
    study.world.rods.clear();study.branch=null;
    study.rig=driftwoodRig(sim,new Vector3(x,y,z));study.rod=study.rig.rod;study.world.rods.add(study.rod);
  }
  if(!study.rig)for(const rod of study.world.rods){
    for(const p of [...rod.p,...rod.prev])p.set(p.x+x,p.y+y,p.z+z);
    sim.addRod(rod);
    if(rod===study.branch){
      const p=rod.p[0],R=sim.R;
      const post=sim.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.x,p.y-.575,p.z));
      sim.world.createCollider(R.ColliderDesc.cylinder(.575,.055),post);
    }
    if(rod===study.rod)rod.prepare=(_,dt)=>{study.time=sim.time;study.updateTip(dt);};
  }
  if(study.body){
    const b=study.body;
    for(const p of [b.rest,b.positions,b.previous])for(let i=0;i<p.length;i+=3){p[i]+=x;p[i+1]+=y;p[i+2]+=z;}
    const floor=(px,pz)=>sim.sandTerrain.height(px,pz);
    sim.addFabric(b,study.descriptor.triangles,{
     material:study.kind==='slime'?undefined:study.descriptor.material,
     onCut:triangles=>{
      study.descriptor.triangles=triangles;
      display.shadow.dispose();display.shadow=materialShadow(study);view.deformableCasters=display.shadow.scene;
     },begin:dt=>{
      study.time=sim.time;study.updateFold(dt,sim.time,x);b.begin(dt,{gravity:-sim.world.gravity.y,damping:study.squeeze?28:study.crumpled?9:.5});
    },finish:dt=>{if(study.crumpled)b.collide(null,dt,sim.fabrics.contacts.skin,[],floor);b.finish(dt);}});
  }
  display=materialDisplay(view.camera,{uniforms:view.uniforms,lighting:studioSurfaceLighting});
  display.shadow=materialShadow(study);view.deformableCasters=display.shadow.scene;
  const mesh=display.scene.children[0];view.scene.add(mesh);mesh.userData.temporaryStudy=true;
  if(study.rig){
    view.controls.target.set(x,y+.15,z);view.camera.position.set(x+.62,y+.65,z+.94);
  }else{
    const target=study.kind==='slime'?.30:.85;
    view.controls.target.set(x,y+target,z);view.camera.position.set(x+1.12,y+target+.73,z+2.25);
  }
  view.controls.update();
  lastPhysicsTime=undefined;
}
function release(){if(study?.rig&&active?.sim.world)study.rig.remove();if(display){display.shadow.dispose();if(active)active.view.deformableCasters=null;display.geometry.dispose();display.material.dispose();display=null;}if(active?.mesh)active.mesh.removeFromParent();active=null;study=null;}
const draw=StudioView.prototype.draw;
StudioView.prototype.draw=function(...args){
  const sim=this.activePhysics;
  if(sim!==active?.sim){
    release();if(sim){attach(this,sim);active={sim,view:this,mesh:this.scene.children.find(o=>o.userData.temporaryStudy)};}
  }
  if(panel)panel.querySelector('#release-supports').disabled=!study?.hasSupports;
  if(display){
    display.shadow.scene.visible=active.mesh.visible;
    if(active.mesh.visible&&lastPhysicsTime!==sim.time){
      updateMaterialDisplay(display,this.camera,study);display.shadow.update();lastPhysicsTime=sim.time;
    }
  }
  const result=draw.apply(this,args);frames?.push(performance.now());return result;
};
await startStudioApp();
panel=document.createElement('fieldset');
panel.innerHTML='<legend>Deformable material transect</legend><label>Fixture <select></select></label><button type="button">Apply load</button><button type="button" id="crumple" hidden>Crumple and release</button><button type="button" id="release-supports" disabled>Release supports</button><label id="hitch-label" hidden><input type="checkbox" id="hitch" checked> Hitch riding turn</label><small id="drag-info"></small><button type="button" id="measure-visible">Measure drawing cost</button><output id="visible-result"></output>';
const select=panel.querySelector('select');
for(const [id,name] of Object.entries(studyNames))select.add(new Option(id==='cord'?'Weighted cord over loose driftwood':name,id));
select.add(new Option('Cord over a supported branch','branch'));
select.value=kind;select.onchange=()=>{url.searchParams.set('fixture',select.value);location.assign(url);};
panel.querySelector('button').onclick=()=>study?.excite();
panel.querySelector('#hitch-label').hidden=kind!=='cord';
panel.querySelector('#hitch').onchange=e=>{if(study?.rig){study.rod.ties=[];if(e.target.checked)study.rod.tie(4,17,.018);}};
if(kind==='cord'){
  panel.querySelector('#drag-info').textContent='Hold left to aim at the cord, weight or wood. Release to grab, then click to drop. Release the hitch to let the turn slip free.';
}
panel.querySelector('#crumple').hidden=!['paper','foil'].includes(kind);
panel.querySelector('#release-supports').onclick=()=>study?.releaseSupports();
panel.querySelector('#crumple').onclick=()=>study?.crumple();
document.querySelector('#asset-studio aside').prepend(panel);
const lod=document.querySelector('#studio-lod');lod.value=200;lod.dispatchEvent(new Event('input'));
document.querySelector('#studio-play').click();
window.addEventListener('pagehide',()=>{StudioView.prototype.draw=draw;release();},{once:true});

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function measureVisible(){
  const current=active;
  if(!current||frames)throw Error('Start the beach physics and keep the fixture in view');
  const button=panel.querySelector('#measure-visible'),out=panel.querySelector('#visible-result');
  const rows=[];button.disabled=true;let hidden=document.hidden;
  const check=()=>{hidden||=document.hidden;};document.addEventListener('visibilitychange',check);
  try{
    for(const visible of [false,true]){
      current.mesh.visible=visible;out.textContent=visible?'Measuring visible fixture…':'Measuring with drawing off…';
      await sleep(3000);const clk=current.sim.time,start=performance.now();frames=[];
      await sleep(7500);const end=performance.now(),n=frames.length,times=[start,...frames,end];
      const gaps=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);frames=null;
      if(hidden)throw Error('The beach tab was hidden during the sample');
      if(current!==active)throw Error('The beach fixture was reset during the sample');
      if(current.sim.time===clk)throw Error('The beach physics clock stopped during the sample');
      rows.push({visible,width:current.view.canvas.width,height:current.view.canvas.height,fps:n*1000/(end-start),p95ms:gaps[Math.ceil(.95*gaps.length)-1],physics:(current.sim.time-clk)*1000/(end-start)});
    }
    out.dataset.samples=JSON.stringify(rows);out.textContent=rows.map(r=>(r.visible?'Visible':'Hidden')+' · '+r.fps.toFixed(1)+' FPS · '+r.physics.toFixed(2)+'×').join(' / ');return rows;
  }finally{frames=null;current.mesh.visible=true;button.disabled=false;document.removeEventListener('visibilitychange',check);}
}
panel.querySelector('#measure-visible').onclick=()=>measureVisible().catch(e=>panel.querySelector('#visible-result').textContent=e.message);

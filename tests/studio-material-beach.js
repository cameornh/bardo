import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {RodMaterialStudy,studyNames} from '../src/experiments/rod-material-study.js';
import {materialDisplay,updateMaterialDisplay} from '../src/experiments/rod-material-display.js';

const url=new URL(location.href),kind=url.searchParams.get('fixture')||'cord';
url.searchParams.set('test','wetland');if(!url.searchParams.has('seed'))url.searchParams.set('seed','2187');
history.replaceState(null,'',url);
let active,study,display,panel,lastPhysicsTime,frames=null;
function attach(view,sim){
  study=new RodMaterialStudy(Object.hasOwn(studyNames,kind)?kind:'cord');
  const [x,z]=worldAtShore(view.garden.land,28,45),y=sim.sandTerrain.height(x,z);
  for(const rod of study.world.rods){
    for(const p of [...rod.p,...rod.prev])p.set(p.x+x,p.y+y,p.z+z);
    sim.addRod(rod);
    if(rod===study.rod)rod.prepare=(_,dt)=>{study.time=sim.time;study.updateTip(dt);};
  }
  if(study.body){
    const b=study.body;
    for(const p of [b.rest,b.positions,b.previous])for(let i=0;i<p.length;i+=3){p[i]+=x;p[i+1]+=y;p[i+2]+=z;}
    sim.addFabric(b,study.descriptor.triangles,{begin:dt=>{
      study.time=sim.time;study.updateFold(dt,sim.time,x);b.begin(dt,{gravity:-sim.world.gravity.y,damping:.5});
    }});
  }
  display=materialDisplay(view.camera);
  const mesh=display.scene.children[0];view.scene.add(mesh);mesh.userData.temporaryStudy=true;
  view.controls.target.set(x,y+.85,z);view.camera.position.set(x+1.12,y+1.58,z+2.25);view.controls.update();
  lastPhysicsTime=undefined;
}
function release(){if(display){display.geometry.dispose();display.material.dispose();display=null;}if(active?.mesh)active.mesh.removeFromParent();active=null;study=null;}
const draw=StudioView.prototype.draw;
StudioView.prototype.draw=function(...args){
  const sim=this.activePhysics;
  if(sim!==active?.sim){
    release();if(sim){attach(this,sim);active={sim,view:this,mesh:this.scene.children.find(o=>o.userData.temporaryStudy)};}
  }
  if(display){
    this.renderer.getDrawingBufferSize(display.uniforms.uResolution.value);
    if(active.mesh.visible&&(lastPhysicsTime!==sim.time||!active.camera||!this.camera.matrixWorld.equals(active.camera))){
      updateMaterialDisplay(display,this.camera,study);lastPhysicsTime=sim.time;active.camera=this.camera.matrixWorld.clone();
    }
  }
  const result=draw.apply(this,args);frames?.push(performance.now());return result;
};
await startStudioApp();
panel=document.createElement('fieldset');
panel.innerHTML='<legend>Deformable material transect</legend><label>Fixture <select></select></label><button type="button">Apply load</button><button type="button" id="measure-visible">Measure drawing cost</button><output id="visible-result"></output>';
const select=panel.querySelector('select');
for(const [id,name] of Object.entries(studyNames))select.add(new Option(name,id));
select.value=kind;select.onchange=()=>{url.searchParams.set('fixture',select.value);location.assign(url);};
panel.querySelector('button').onclick=()=>study?.excite();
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

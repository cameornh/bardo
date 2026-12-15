import {bindGrabGesture,handReach} from '../src/asset-studio/grab-gesture.js';
import {advancePhysicalGrip,fixtureDepth,softGrip} from '../src/asset-studio/physical-hand.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {FabricContacts} from '../src/fabric-contact.js';
import {compareSheetOutline} from '../src/experiments/sheet-silhouette.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RodMaterialStudy,studyNames} from '../src/experiments/rod-material-study.js';
import {materialDisplay,updateMaterialDisplay} from '../src/experiments/rod-material-display.js';
import {measureRodStrains} from '../src/experiments/rod-strain-audit.js';

const el=id=>document.getElementById(id),canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true}),camera=new T.PerspectiveCamera(37,1,.025,20),controls=new OrbitControls(camera,canvas);
const splats=materialDisplay(camera);
renderer.setClearColor(0x263739);
const backdrop=new T.Scene(),grid=new T.GridHelper(4,20,0x607774,0x415554);backdrop.add(grid);
renderer.autoClear=false;
let study,paused=false,debt=0,previous=0;
let simulation,held,radius=.08,followDrop=false;
const caster=new T.Raycaster(),mouse=new T.Vector2();
const view={camera,canvas,ray(e){
  const rect=canvas.getBoundingClientRect();mouse.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
  camera.updateMatrixWorld();caster.setFromCamera(mouse,camera);return caster.ray;
},pick(){return null;}};
const hand=bindGrabGesture(view,{
  enabled:()=>!paused,primary:()=>true,
  canAim:e=>fixtureDepth(simulation,view.ray(e),handReach,4/(camera.projectionMatrix.elements[5]*canvas.clientHeight))<handReach,
  simulation:()=>simulation,radius:()=>radius,setRadius:r=>{radius=r;},
  acquire:(gesture,p)=>{if(softGrip(simulation,p,radius))held=gesture;else hand.clear();},
  release:()=>{held=null;dropBodies(simulation);}
});
const action={vine:'Twist tip 90°',cord:'Pull weight',spring:'Pull spring',paper:'Fold and release',foil:'Fold and release',slime:'Bounce',fabric:'Lift fabric',hair:'Sweep hair',fur:'Brush fur'};
for(const [id,name] of Object.entries(studyNames))el('kind').add(new Option(name,id));
const initial=new URL(location.href).searchParams.get('fixture');
el('kind').value=Object.hasOwn(studyNames,initial)?initial:'vine';
function reset(){
  held=null;followDrop=false;hand.clear();
  const k=el('kind').value;
  el('beach').href='./studio-material-beach.html?fixture='+k;
  study=new RodMaterialStudy(k,{friction:+el('friction').value});debt=0;
  const contacts=study.surfaceContacts??new FabricContacts(.003);
  if(study.body&&!study.surfaceContacts)contacts.add(study.body,study.descriptor.triangles);
  simulation={paintedHinges:{rodWorld:study.world},fabrics:{contacts,objects:new Set([study.body])},world:{gravity:new T.Vector3(0,study.world.gravity,0)}};
  el('outline').hidden=el('crumple').hidden=!study.body?.folds;el('outline-result').textContent='';el('excite').textContent=action[k];el('contact').style.display=k==='cord'?'flex':'none';el('mu').textContent=el('friction').value;
  const y=k==='slime'?.52:k==='cord'?.9:k==='spring'?1:k==='fur'?1.3:k==='fabric'?.85:1.04;
  controls.target.set(0,y,k==='vine'?.2:0);const zoom=k==='fur'?.52:k==='hair'?.74:.9;camera.position.set(.95*zoom,y+.53*zoom,1.66*zoom);controls.update();
}
el('kind').onchange=el('reset').onclick=reset;el('friction').oninput=reset;el('excite').onclick=()=>{
  if(study.crumpled){const rise=1.04-controls.target.y;controls.target.y+=rise;camera.position.y+=rise;}
  study.excite();
};
el('release-supports').onclick=()=>{study.releaseSupports();followDrop=true;};
el('crumple').onclick=()=>study.crumple();
el('pause').onclick=()=>{paused=!paused;hand.clear();held=null;dropBodies(simulation);debt=0;el('pause').textContent=paused?'Resume':'Pause';};
reset();
function frame(stamp){
  requestAnimationFrame(frame);if(stamp-previous<1000/60-.4)return;
  const dt=Math.min(.1,(stamp-previous)/1000);previous=stamp;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(canvas.width!==width||canvas.height!==height){renderer.setSize(width,height,false);splats.uniforms.uResolution.value.set(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();}
  if(!paused){debt+=dt;while(debt>=1/60){
    if(held){view.ray(held).at(held.distance,simulation.sphereGrip.target);advancePhysicalGrip(simulation,1/60);}
    study.step();debt-=1/60;}}
  if((study.crumpled||followDrop)&&!hand.active){
    let height=0,count=0;
    if(study.body){for(let i=1;i<study.body.positions.length;i+=3){height+=study.body.positions[i];count++;}}
    else for(const r of study.world.rods)for(const p of r.p){height+=p.y;count++;}
    const y=height/count;
    const offset=(y-controls.target.y)*(-Math.expm1(-8*dt));
    controls.target.y+=offset;camera.position.y+=offset;
  }
  el('release-supports').disabled=!study.hasSupports;
  controls.update();updateMaterialDisplay(splats,camera,study);renderer.clear();renderer.render(backdrop,camera);splats.render(renderer,camera);
  if(hand.active){hand.draw();renderer.render(view.handIndicator,camera);}
  const r=study.rod,b=study.body;
  let detail=r?'Peak segment stretch '+(100*study.peakStretch).toFixed(1)+'%':'';
  if(study.kind==='vine')detail+=' · tip joint twist '+T.MathUtils.radToDeg(r.twistAt(r.joints.length-1)).toFixed(1)+'°';
  if(study.branch)detail+=' · cord travel over branch '+(study.slip*100).toFixed(1)+' cm';
  if(b?.volume)detail='Peak volume error '+(study.peakVolumeError*100).toFixed(1)+'%';
  if(b?.folds)detail='Largest retained crease '+Math.round(Math.max(...b.folds.map(f=>Math.abs(f.rest)))*180/Math.PI)+'°';
  el('status').textContent='CPU XPBD · '+detail;
}
requestAnimationFrame(frame);
export async function audit(){
  const records=[];
  for(const kind of ['vine','cord','spring']){
    const s=new RodMaterialStudy(kind);s.excite();
    for(let f=0;f<120;f++){
      s.step();for(const r of s.world.rods)r.edges.forEach((e,i)=>records.push(...r.p[i].toArray(),e.len,...r.p[i+1].toArray(),0));
    }
  }
  const result=await measureRodStrains(new Float32Array(records));el('audit-status').textContent=result.backend+' · '+result.samples+' segment samples'+(result.maxDifference===null?'':' · max strain difference '+result.maxDifference.toExponential(2));
  return result;
}
el('audit').onclick=async()=>{el('audit').disabled=true;try{await audit();}catch(e){el('audit-status').textContent=e.message;}finally{el('audit').disabled=false;}};

el('outline').onclick=()=>{
  updateMaterialDisplay(splats,camera,study);
  const sample=compareSheetOutline(renderer,camera,splats,study),out=el('outline-result');
  out.dataset.sample=JSON.stringify(sample);
  out.textContent=sample.outside+' pixels outside · '+sample.missing+' missing of '+sample.area+' sheet pixels';
};

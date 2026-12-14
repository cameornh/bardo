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
const action={vine:'Twist tip 90°',cord:'Pull weight',spring:'Pull spring',paper:'Fold and release',foil:'Fold and release',slime:'Bounce'};
for(const [id,name] of Object.entries(studyNames))el('kind').add(new Option(name,id));
const initial=new URL(location.href).searchParams.get('fixture');
el('kind').value=Object.hasOwn(studyNames,initial)?initial:'vine';
function reset(){
  const k=el('kind').value;
  el('beach').href='./studio-material-beach.html?fixture='+k;
  study=new RodMaterialStudy(k,{friction:+el('friction').value});debt=0;
  el('excite').textContent=action[k];el('contact').style.display=k==='cord'?'flex':'none';el('mu').textContent=el('friction').value;
  const y=k==='slime'?.52:k==='cord'?.9:k==='spring'?1:1.04;
  controls.target.set(0,y,k==='vine'?.2:0);camera.position.set(.95,y+.53,1.66);controls.update();
}
el('kind').onchange=el('reset').onclick=reset;el('friction').oninput=reset;el('excite').onclick=()=>study.excite();
el('pause').onclick=()=>{paused=!paused;debt=0;el('pause').textContent=paused?'Resume':'Pause';};
reset();
function frame(stamp){
  requestAnimationFrame(frame);if(stamp-previous<1000/60-.4)return;
  const dt=Math.min(.1,(stamp-previous)/1000);previous=stamp;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(canvas.width!==width||canvas.height!==height){renderer.setSize(width,height,false);splats.uniforms.uResolution.value.set(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();}
  if(!paused){debt+=dt;while(debt>=1/60){study.step();debt-=1/60;}}
  controls.update();updateMaterialDisplay(splats,camera,study);renderer.clear();renderer.render(backdrop,camera);splats.render(renderer,camera);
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

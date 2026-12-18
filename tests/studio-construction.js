import * as T from 'three';
import {handShift} from '../src/asset-studio/island-shore/hand-controls.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {CordBench,cordStock,cordHz} from '../src/experiments/construction/cord.js';
import {threadCord} from '../src/experiments/construction/threading.js';
import {cordSurface} from '../src/experiments/construction/cord-surface.js';
import {materialDisplay} from '../src/experiments/rod-material-display.js';
import {measureRodStrains} from '../src/experiments/rod-strain-audit.js';

const el=id=>document.getElementById(id),canvas=el('view');
const camera=new T.PerspectiveCamera(36,1,.008,18);
const renderer=new T.WebGLRenderer({canvas,antialias:true});
const controls=new OrbitControls(camera,canvas),display=materialDisplay(camera);
controls.mouseButtons={LEFT:null,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.ROTATE};
controls.maxPolarAngle=1.42;
controls.minDistance=.12;controls.maxDistance=6;
renderer.autoClear=false;
renderer.setClearColor(0x243943);
const table=new T.Scene(),markers=new T.Scene();
const grid=new T.GridHelper(8,80,0x3c5357,0x334a53);
grid.material.transparent=true;grid.material.opacity=.48;
table.add(grid);
const dots=[0xffb969,0x73deef].map(color=>{
  const dot=new T.Mesh(new T.SphereGeometry(.015,20,14),new T.MeshBasicMaterial({color}));
  markers.add(dot);return dot;
});
// Ground contact shadows widen and fade as material is lifted.
const shadow=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.NormalBlending,
  vertexShader:'varying vec2 at; varying float opacity; void main(){at=uv-.5; opacity=instanceColor.r;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 at; varying float opacity; void main(){gl_FragColor=vec4(.025,.07,.09,opacity*exp(-18.*dot(at,at)));}'
}),256);
shadow.frustumCulled=false;table.add(shadow);
const matrix=new T.Matrix4(),color=new T.Color();
function shadows(r){
  shadow.count=r.edges.length*3;
  for(let i=0;i<shadow.count;i++){
    const j=Math.floor(i/3),p=r.p[j].clone().lerp(r.p[j+1],(i%3+.5)/3);
    const w=.048+.7*p.y;
    shadow.setMatrixAt(i,matrix.makeScale(w,1,w).setPosition(p.x+.18*p.y,.0002,p.z-.1*p.y));
    shadow.setColorAt(i,color.setScalar(.18*(.058/w)**2));
  }
  shadow.instanceMatrix.needsUpdate=shadow.instanceColor.needsUpdate=true;
}
let bench,replay,saved,paused=false,active=0,peak=0,previous=0,balance=0,samples=[],curved=true;
function fit(){
  controls.target.set(0,.035,0);
  const zoom=Math.max(.85,2.23/camera.aspect);
  camera.position.set(0,1.37*zoom,.96*zoom);
  controls.update();
}
function takeOver(){
  replay=null;el('manual').disabled=true;el('stage').textContent='Manual';
}
function pause(value){
  paused=value;el('pause').textContent=paused?'Resume':'Pause';balance=0;
}
function reset(loop=true){
  curved=loop;
  bench=new CordBench({points:cordStock(loop),friction:+el('mu').value});
  takeOver();pause(false);samples=[];peak=0;
  el('result').value='';
  el('stage').textContent=loop?'Loose crossing':'Straight cord';
}
function play(through,withdraw=false){
  reset();fit();replay=threadCord(bench,through,withdraw);
  el('manual').disabled=false;
}
el('thread').onclick=()=>play(true);
el('miss').onclick=()=>play(false);
el('back').onclick=()=>play(true,true);
el('reset').onclick=()=>reset();
el('straight').onclick=()=>reset(false);
el('manual').onclick=takeOver;
el('drop').onclick=()=>{takeOver();bench.release(0);bench.release(1);};
el('pause').onclick=()=>pause(!paused);
el('camera').onclick=fit;
el('focus').onclick=()=>{
  const center=bench.rod.p[34];
  camera.position.sub(controls.target).setLength(.50).add(center);
  controls.target.copy(center);controls.update();
};
el('mu').oninput=()=>{bench.rod.friction=+el('mu').value;el('coeff').value=bench.rod.friction.toFixed(2);};
el('save').onclick=()=>{
  saved={curved,pose:bench.save(),mu:bench.rod.friction};
  el('restore').disabled=false;
};
el('restore').onclick=()=>{
  el('mu').value=saved.mu;el('mu').oninput();reset(saved.curved);
  bench.restore(saved.pose);pause(true);el('stage').value='Restored · manual';
};
const raycaster=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0));
const offset=[new T.Vector3(),new T.Vector3()];
function ray(e){
  const rect=canvas.getBoundingClientRect();
  raycaster.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
  return raycaster.ray;
}
function onTable(e,h){
  plane.constant=-h;
  return ray(e).intersectPlane(plane,new T.Vector3());
}
// Rebase pointer movement at each hand switch, so a stationary grip never
// jumps to the other hand's position. Scroll only changes vertical reach.
let rebase=true;
function select(hand){if(active!==hand){active=hand;rebase=true;}}
let joined=false,borrowed=false;
const shift=handShift(on=>{
  joined=on;
  if(on)borrowed=!bench.hands[active]&&!!bench.hands[1-active];
  if(borrowed)select(1-active);
  if(!on)borrowed=false;
},()=>{},()=>select(1-active));
window.addEventListener('keydown',shift.change);
window.addEventListener('keyup',shift.change);
window.addEventListener('blur',shift.reset);
function moveHand(p){
  const other=bench.hands[1-active];
  if(joined&&other)other.goal.add(p.clone().sub(bench.hands[active].goal));
  bench.move(active,p);
}
controls.addEventListener('change',()=>{rebase=true;});
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  shift.use();
  takeOver();
  if(bench.hands[active]){bench.release(active);return;}
  const g=bench.pick(ray(e),Math.max(.012,camera.position.distanceTo(controls.target)*4/canvas.clientHeight));
  if(g){bench.pinch(active,g.index,g.t);rebase=true;}
});
canvas.addEventListener('pointermove',e=>{
  const g=bench.hands[active];
  if(!g||replay||e.buttons&6)return;
  const p=onTable(e,g.goal.y);
  if(!p)return;
  if(rebase){offset[active].subVectors(g.goal,p);rebase=false;}
  if(e.movementX||e.movementY)shift.use();
  moveHand(p.add(offset[active]));
});
canvas.addEventListener('wheel',e=>{
  const g=bench.hands[active];
  if(!g||replay)return;
  e.stopImmediatePropagation();e.preventDefault();
  shift.use();
  moveHand(g.goal.clone().setY(T.MathUtils.clamp(g.goal.y-e.deltaY*(e.deltaMode ? .018 : .00075),.011,.95)));
  rebase=true;
},{capture:true,passive:false});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
async function audit(){
  if(!samples.length)return;
  const audited=bench;
  el('audit').disabled=true;
  try{
    const records=new Float32Array(samples.length*bench.rod.edges.length*8);
    samples.forEach((s,i)=>records.set(s,i*s.length));
    let result;
    try{result=await measureRodStrains(records);}
    catch(error){
      if(/disagrees/.test(error.message))throw error;
      result=await measureRodStrains(records,null);
    }
    if(audited!==bench)return;
    el('result').value=result.backend+' · '+result.samples+' segments'+(result.maxDifference===null?'':' · max CPU difference '+result.maxDifference.toExponential(2));
  }catch(error){el('result').value=error.message;}
  finally{el('audit').disabled=false;}
}
el('audit').onclick=audit;
function tick(){
  if(replay){
    const frame=replay.next();
    if(frame.done){takeOver();el('stage').value='Released';audit();}
    else el('stage').value=frame.value;
  }
  bench.step();
  const r=bench.rod;
  const sample=bench.ticks%4===0?new Float32Array(8*r.edges.length):null;
  for(const [i,e] of r.edges.entries()){
    peak=Math.max(peak,r.p[i].distanceTo(r.p[i+1])/e.len-1);
    if(sample){r.p[i].toArray(sample,8*i);sample[i*8+3]=e.len;r.p[i+1].toArray(sample,8*i+4);}
  }
  if(sample){samples.push(sample);if(samples.length>360)samples.shift();}
}
function render(now){
  requestAnimationFrame(render);
  if(now-previous<1000/60-.3)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(canvas.width!==w||canvas.height!==h){
    renderer.setSize(w,h,false);display.uniforms.uResolution.value.set(w,h);
    camera.aspect=w/h;camera.updateProjectionMatrix();if(!previous)fit();
  }
  if(!paused&&previous){
    balance+=Math.min(.1,(now-previous)/1000)*cordHz;
    while(balance>=1){tick();balance--;}
  }
  previous=now;
  controls.update();shadows(bench.rod);
  cordSurface(display,bench.rod);
  dots.forEach((dot,i)=>{
    const g=bench.hands[i];dot.visible=!!g;
    if(g)dot.position.copy(bench.point(g));
  });
  renderer.clear();renderer.render(table,camera);display.render(renderer,camera);renderer.render(markers,camera);
  el('hands').value=bench.hands.map((g,i)=>(!replay&&i===active?'● ':'')+(i?'Left':'Right')+(g?' held':' free')).join('   ·   ');
  el('force').value=bench.tension.toFixed(2)+' N';
  el('time').value=(bench.ticks/cordHz).toFixed(1)+' s';
  el('span').value=bench.span.toFixed(3)+' m';
  el('strain').value=(peak*100).toFixed(1)+'%';
}
reset();requestAnimationFrame(render);

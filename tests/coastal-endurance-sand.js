import {simulationAllowance} from '../src/sand-lab/simulation-clock.js';
import * as THREE from 'three';
import {LiveSandLab} from '../src/rtx-sand-lab/live-lab.js';
import {LiveWaterRenderer} from '../src/rtx-sand-lab/live-renderer.js';
import {configureRTXLab,rendererInfo} from '../src/rtx-sand-lab/profile.js';
import {installRTXGraphicsGuard} from '../src/rtx-sand-lab/graphics.js';
import {installRTXShaderCompatibility} from '../src/rtx-sand-lab/shader-compatibility.js';
import {liveProgramConstants} from '../src/rtx-sand-lab/shader-dependencies.js';
import {installProgramSpecialization} from '../src/sand-lab/program-specialization.js';
import {prepareShaderJobs,firstFrameShaderJobs,createShaderExercise} from '../src/rtx-sand-lab/shader-startup.js';
import {installParticleVisibility} from '../src/rtx-sand-lab/particle-visibility.js';
import {MotionDetail} from '../src/lod.js';
import {SeaFoam} from '../src/sand-lab/sea-foam.js';
import {FrameCompletion} from '../src/rtx-sand-lab/frame-completion.js';
import {densityKernelReady} from '../src/sand-lab/native-density.js';
import {neighborKernelReady} from '../src/sand-lab/native-neighbors.js';
import {QUAD_VERTEX} from '../src/shaders.js';

import {transferKernelReady} from '../src/rtx-sand-lab/fields/native-transfer.js';
import {transportKernelReady} from '../src/rtx-sand-lab/fields/native-transport.js';
import {pressureKernelReady} from '../src/rtx-sand-lab/fields/native-pressure.js';

const yieldFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
window.runCheck(async ({ready,sample,fail,stage})=>{
 let r,guard,lab;
 r=new THREE.WebGLRenderer({canvas:document.querySelector('#view'),antialias:false,preserveDrawingBuffer:true});r.setSize(384,216,false);r.autoClear=false;
 guard=installRTXGraphicsGuard(r,fail);const completion=new FrameCompletion(r,{onFailure:e=>guard.stop(e)});installRTXShaderCompatibility(r,{declaredOnly:true,boundedLoops:true,reachableOnly:true});
 lab=new LiveSandLab(r,{boulders:true,physicalResolution:true,bulkFields:true});configureRTXLab(lab,rendererInfo(r));lab.resolutions.ocean=1;lab.configure('ocean');lab.enabled=true;lab.paused=true;lab.wind=24;lab.reactiveWaves=true;lab.tidesEnabled=true;lab.lunarCycle=false;lab.seaFoam=new SeaFoam(r);lab.wetting.cameraEnabled=false;
 const camera=new THREE.PerspectiveCamera(55,384/216,.025,150);camera.position.set(4.8,4,4.4);camera.lookAt(0,.65,0);camera.updateMatrixWorld();
 const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.FloatType,depthBuffer:false}),field={renderer:r,camera,target,resolution:new THREE.Vector2(384,216),motion:new MotionDetail(),minPixelSigma:2,uniforms:{uView:{value:0},uSHDegree:{value:3}},water:{uniforms:{uWaterRoughness:{value:.14},uTurbidity:{value:0}}}};
 for(const name of ['beach','grass','grains','soft','optics','lightTest'])field[name]={count:0};
 const draw=new LiveWaterRenderer(field,lab);draw.fixedLoadScale=1;installParticleVisibility(draw);
 installProgramSpecialization(r,()=>true,{warmObjects:false,prepareCompile:true,filterConstants:liveProgramConstants});guard.label(lab,'simulation');guard.label(draw,'render');
 const material=new THREE.ShaderMaterial({name:'throughput-display',glslVersion:THREE.GLSL3,vertexShader:QUAD_VERTEX,fragmentShader:'precision highp float;uniform sampler2D image;in vec2 vUv;out vec4 color;void main(){vec3 c=texture(image,vUv).rgb;color=vec4(pow(max(c,vec3(0))/(1.+max(c,vec3(0))),vec3(1./2.2)),1);}',uniforms:{image:{value:target.texture}},depthTest:false,depthWrite:false}),screen=new THREE.Scene();screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material));
 await Promise.all([transferKernelReady,densityKernelReady,neighborKernelReady,transportKernelReady,pressureKernelReady]);
 const exercise=createShaderExercise(r,completion);try{await prepareShaderJobs(r,[...firstFrameShaderJobs(draw),{name:'throughput-display',scene:screen,camera:draw.quadCamera,target:null}],{exercise,timeoutMs:15000,before:async name=>{stage(name);await yieldFrame();}});}finally{exercise.dispose();}
 async function frame(){await completion.run(()=>{draw.render({dt:lab.timestep,adaptive:true});r.setRenderTarget(null);r.render(screen,draw.quadCamera);},{cpuWork:()=>lab.cpuFrameStep?.compute()});lab.cpuFrameStep?.publish();guard.assertHealthy();}
 await frame();
 lab.paused=false;
 lab.deferFieldSolve=true;
 lab.rain.rate=150;
 let tick=0,last=performance.now(),grabs=0,carves=0,held=[];
 async function advance(){
  await yieldFrame();
  const now=performance.now();
  lab.accumulator=simulationAllowance(lab.accumulator,(now-last)/1000,1,lab.timestep).time;
  lab.lastAdvance=last=now;
  lab.startAsyncStep();
  if(!lab.cpuFrameStep?.pending)await lab.asyncPending;
  guard.assertHealthy();
  if(lab.pipelineError)throw Error(lab.pipelineError);
  await frame();
 }
 stage('Warming up Sand Lab');
 for(let j=0;j<4;j++)await advance();
 let phase=ready(r,lab.time,{render:'WebGL2',physics:lab.bulkFields.stats.backend,resolution:lab.resolution});
 while(phase){
  const {name,lap,frames}=phase;
  lab.rain.enabled=name==='rain & objects';
  lab.wind=name==='wind'?24:6;
  lab.day=name==='underwater & moon'?1:14;
  lab.lunarDay=(lap*5)%29.53;
  if(lab.rain.enabled&&lap<=6){
   lab.objectRadius=.3;
   lab.spawn(lap%2?'glass':'rock',[-2+lap*.6,3,2],[0,-1,0],'sphere');
  }
  for(let j=0;j<frames;j++){
   const angle=.45+.45*Math.sin((tick++%(4*frames))*Math.PI/(2*frames));
   if(name==='underwater & moon'){
    camera.position.set(0,-.5,-2);camera.lookAt(Math.sin(angle),.3,-3);
   }else{
    camera.position.set(6*Math.sin(angle),4,6*Math.cos(angle));camera.lookAt(0,.65,0);
   }
   camera.updateMatrixWorld();
   if(name==='edit'){
    const bed=lab.sand,x=-3.5+((lap*7+Math.floor(j/4))%20)*.35,z=2.6+.4*Math.sin(lap);
    if(j%4===0){
     held=bed.extract([x,bed.height(x,z),z],.18,[0,0,0],true);
     if(!held.length)throw Error('Empty grab');
     for(const p of held){p.position[0]+=.24;p.position[1]+=.35;}
     grabs++;
    }else if(j%4===1){
     for(const p of held)p.held=false;
     held=[];
    }else if(j%4===2){
     if(bed.carve([x,bed.height(x,z),z],.12)>0)carves++;
    }
    bed.editPolicy.maintain(bed);bed.update();
   }
   await advance();
   const next=sample(lab.time,{water:lab.count,fine:lab.detail.count,rain:lab.rain.drops.length,
    objects:lab.balls.length,parcels:lab.sand.parcels.length,shapes:lab.sandRenderParcels.length,
    cached:lab.distanceCache?.entries.size??0,grabs,carves});
   if(next!==true){phase=next;break;}
  }
 }
});

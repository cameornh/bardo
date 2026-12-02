import {Color,Mesh} from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {StudioView} from '../src/asset-studio/view.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 const errors=[],swatches=[];let view,probe;
 results.id='results';
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;!view&&i<120;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {garden,camera,renderer,controls}=view,{fauna,props,land}=garden;
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  const capture=label=>{
   const img=new Image(),fig=document.createElement('figure'),caption=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();img.alt=caption.textContent=label;fig.append(img,caption);results.append(fig);
  };
  // Pause the residents in reproducible articulated poses, keeping the entire beach lighting path.
  const gull=fauna.sim.agents.find(a=>a.speciesId==='laughing-gull'&&!a.downy);
  fauna.sim.step=()=>{};
  Object.assign(gull,{airborne:true,emerged:true,visibility:1,y:Math.max(gull.y,land.height(gull.x,gull.z)+4),yaw:0,roll:0,pitch:0,headYaw:0});
  for(const flap of [-.75,0,.75]){
   Object.assign(gull.bipedRig,{wingFlap:flap,wingOuterFlap:flap*.9,neckPitch:0});
   camera.position.set(gull.x+.19,gull.y+.12,gull.z+.98);
   controls.target.set(gull.x,gull.y,gull.z);controls.update();draw.call(view);capture('Wing stroke '+flap);
  }
  const items=[];
  for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++)items.push(...coastalPropsForTile(land,x,z).items);
  let support;
  for(const stone of items.filter(it=>it.materialId==='coquina-rock'&&it.y>.12).sort((a,b)=>b.r-a.r)){
   gull.roostX=stone.x;gull.roostZ=stone.z;gull.perch=null;
   props.assignSupport(gull,land,new Map());
   if(gull.perch?.material==='coquina-rock'&&gull.perch.radius>.06){support=gull.perch.read();break;}
  }
  if(!support)throw Error('No exposed coquina perch in the transect');
  Object.assign(gull,{x:support.x,y:support.y+.24,z:support.z,energy:.97,fatigue:.96,fear:0,
   state:'landing',airborne:true,brood:null,hasNest:false,waterRestX:undefined});
  const shore={land,sea:view.sea,seaLevel:land.climate?.seaLevelOffset??0,windSpd:0,windX:0,windZ:0,alongWorldFn:()=>0,
   waterHeightAtFn:(sea,land,x,z)=>sea.height(x,z),worldAtShoreFn:()=>[support.x,support.z]};
  for(let i=0;i<20;i++)updateAgentAI(gull,1/30,{...shore,time:i/30});
  const groundY=gull.y+gull.perch.displayOffset();
  camera.position.set(gull.x+.15,groundY+.06,gull.z+.86);
  controls.target.set(gull.x,groundY-.06,gull.z);controls.update();draw.call(view);capture('Resting on a coquina rock');
  const soleGaps=gull.bipedRig.legs.map(leg=>leg.footY-.004-support.height(leg.footX,leg.footZ));
  const perched=gull.onPerch&&soleGaps.every(gap=>Math.abs(gap)<.002);
  const wood=items.filter(it=>it.materialId==='driftwood'&&it.r>.65&&!it.source).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
  for(const d of [1.6,3.2]){
   camera.position.set(wood.x+.6*d,wood.y+.30,wood.z+d);
   controls.target.set(wood.x,wood.y,wood.z);controls.update();draw.call(view);capture('Stranded timber at '+d+' m');
  }

  // Isolate one rounded, tilted section under fixed light. The camera passes
  // through grazing incidence on its upper axis without crossing the timber.
  const geom=props.mesh.geometry.clone(),attr=geom.attributes;
  geom.instanceCount=1;probe=new Mesh(geom,props.renderMat);probe.frustumCulled=false;
  attr.propCenter.setXYZW(0,0,1,0,100);attr.bedShift.setX(0,0);
  attr.propAxisA.setXYZ(0,.6,0,0);attr.propAxisB.setXYZ(0,0,.012,.12);attr.propAxisC.setXYZ(0,0,.12,-.012);
  attr.propColor.setXYZW(0,.32,.22,.13,.9);attr.benthicStroke.setXYZW(0,0,.012,.12,-2.23);
  const clear=new Color();renderer.getClearColor(clear);
  renderer.setClearColor(0x101010);props.uniforms.shadowParams.value.x=0;
  const c=document.createElement('canvas');c.width=renderer.domElement.width;c.height=renderer.domElement.height;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  for(const distance of [1.25,1.5,1.8,2.2,3,4]){
   camera.position.set(0,1.16,distance);camera.lookAt(0,1,0);camera.updateMatrixWorld();
   renderer.clear();renderer.render(probe,camera);
   ctx.drawImage(renderer.domElement,0,0);const pixels=ctx.getImageData(Math.floor(c.width/2)-2,Math.floor(c.height/2)-2,5,5).data;
   const mean=[0,0,0];for(let i=0;i<pixels.length;i+=4)for(let j=0;j<3;j++)mean[j]+=pixels[i+j]/25;
   swatches.push(mean.map(Math.round));
  }
  renderer.setClearColor(clear);
  const jump=Math.max(...swatches.slice(1).flatMap((row,i)=>row.map((v,j)=>Math.abs(v-swatches[i][j]))));
  report.textContent=JSON.stringify({pass:perched&&jump<22&&swatches[0][0]>35&&!errors.length&&!renderer.getContext().isContextLost(),perch:gull.stateLabel,soleGaps,woodSwatches:swatches,largestChannelStep:jump,errors,contextLost:renderer.getContext().isContextLost()},null,2);
 }catch(error){report.textContent=String(error.stack??error);}
 finally{probe?.geometry.dispose();window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;results.append(report);document.body.append(results);}
};

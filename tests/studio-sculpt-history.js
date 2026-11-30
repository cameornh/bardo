import {Baker} from '../src/asset-studio/baker.js';
import {editStamp,sculptFixture,sculptSpacing} from './studio-incremental-fixture.js';

const run=document.querySelector('#run'),out=document.querySelector('#result');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const median=rows=>rows.toSorted((a,b)=>a-b)[Math.floor(rows.length/2)];
run.onclick=async()=>{
 run.disabled=play.disabled=true;const baker=new Baker(t=>out.textContent=t,{incremental:true});
 try{
  await baker.init();const gpu=!!baker.gpu,rows=[];
  for(const history of [32,192]){
   const marks=sculptFixture();while(marks.length<history)marks.push(editStamp(marks.length));
   const key='edit-fixture',cached={key,incremental:true,retainField:true,gpuIncremental:true};
   const full={key:'reference',incremental:false};
   await baker.bake(marks,sculptSpacing,gpu,true,cached);
   const latency=[[],[]];
   for(let i=0;i<7;i++){
    marks.push(editStamp(history+i));const surfaces=[];
    for(const which of (i%2?[1,0]:[0,1])){
     const start=performance.now();
     surfaces[which]=await baker.bake(marks,sculptSpacing,gpu,true,which?cached:full);
     if(gpu&&!baker.gpu)throw Error('GPU lost during comparison');
     latency[which].push(performance.now()-start);
     if(gpu&&which&&baker.gpu.lastSample.evaluatedStamps!==1)throw Error('History was replayed');
    }
    if(!equal(...surfaces))throw Error('Cached output differs from full bake');
   }
   // An undo and a changed prefix both require a fresh field.
   marks.splice(-3);marks[0].blend+=.02;
   if(!equal(await baker.bake(marks,sculptSpacing,gpu,true,cached),await baker.bake(marks,sculptSpacing,gpu,true,full)))throw Error('Rebuild differs after undo');
   rows.push({history,fullMedianMs:median(latency[0]),cachedMedianMs:median(latency[1]),edits:7});
   out.textContent=JSON.stringify(rows);
  }
  out.textContent=JSON.stringify({pass:true,backend:baker.backend,validation:baker.validation,rows},null,2);
 }catch(e){out.textContent='Failed: '+e.message;}finally{baker.dispose();run.disabled=play.disabled=false;}
};

const play=document.querySelector('#play');
play.onclick=async()=>{
 run.disabled=play.disabled=true;
 let view,physics;
 try{
  const [{StudioView},{StudioPhysics},{seedLibrary,stamp,transform},{bakeFast},{FrameCompletion}]=await Promise.all([
   import('../src/asset-studio/view.js'),import('../src/asset-studio/physics.js'),
   import('../src/asset-studio/model.js'),import('../src/asset-studio/sculpt-fast.js'),
   import('../src/rtx-sand-lab/frame-completion.js')
  ]);
  view=new StudioView(document.querySelector('canvas'),()=>{},()=>{},{liveStudio:true});
  view.resizeObserver.disconnect();view.renderer.setPixelRatio(1);view.renderer.setSize(480,300,false);
  view.camera.aspect=1.6;view.camera.updateProjectionMatrix();view.uniforms.viewport.value.set(480,300);
  view.controls.target.set(0,.8,0);view.camera.position.set(3.5,2.7,4.2);view.controls.update();
  const completion=new FrameCompletion(view.renderer),rows=[];
  const library=seedLibrary(),asset=library.assets[0],part=asset.parts[0];
  library.assets=[asset];library.world.groundMaterialId='stone';
  library.world.instances=[{id:'preview',assetId:asset.id,transform:transform()}];
  let reference;
  const frame=()=>completion.run(()=>{view.applyPhysics(physics);view.draw();});
  const next=()=>new Promise(requestAnimationFrame);
  for(const history of [32,192,192,32]){
   const marks=sculptFixture();
   // Repeated same-colour dabs keep the finished shape and palette identical.
   const paint=stamp('sphere','paint',[.25,1,.95],[.2,.2,.2],'clay');
   while(marks.length<history)marks.push(structuredClone(paint));
   part.stamps=marks;asset.spacing=sculptSpacing;
   const surface=bakeFast(marks,sculptSpacing);
   if(reference&&!equal(reference,surface))throw Error('Finished surfaces differ');
   reference=surface;
   view.setSurface(asset.id+':'+part.id,surface,library.materials,marks);view.rebuild(library,'world');
   physics?.dispose();physics=await StudioPhysics.create(library,'world');
   for(let i=0;i<8;i++){await next();physics.advance(1/60);await frame();}
   const start=performance.now();let previous=start,simulated=0;
   for(let i=0;i<36;i++){
    await next();const now=performance.now();simulated+=physics.advance((now-previous)/1000);
    previous=now;await frame();
   }
   const elapsed=(performance.now()-start)/1000;
   rows.push({history,fps:36/elapsed,realtime:simulated/elapsed,samples:surface.positions.length/3});
   out.textContent=JSON.stringify(rows);
  }
  out.textContent=JSON.stringify({pass:true,rows},null,2);
 }catch(e){out.textContent='Failed: '+e.message;}finally{physics?.dispose();view?.dispose();run.disabled=play.disabled=false;}
};

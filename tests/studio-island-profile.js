import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));

document.querySelector('#start').onclick=()=>checkPlayback(true);
document.querySelector('#full').onclick=()=>checkPlayback(false);

async function checkPlayback(compact){
 document.documentElement.classList.toggle('compact',compact);
 for(const button of document.querySelectorAll('button'))button.disabled=true;
 let view,draws=0;
 const errors=new Set(),report=document.createElement('pre');
 const original=StudioView.prototype.draw,logError=console.error;
 console.error=(...args)=>{errors.add(args.join(' ').slice(0,1800));logError(...args);};
 StudioView.prototype.draw=function(){view=this;original.call(view);draws++;};
 try{
  await startStudioApp(undefined,{testId:'wetland'});
  document.body.append(report);
  const gl=document.querySelector('canvas').getContext('webgl2');
  async function waitDraws(count){
   const target=draws+count,deadline=performance.now()+45000;
   while(draws<target){
    if(gl.isContextLost()||performance.now()>deadline)throw Error('Beach playback stalled');
    await nextFrame();
   }
  }
  document.querySelector('#studio-play').click();
  for(let i=0;i<600&&!view?.activePhysics;i++)await nextFrame();
  if(!view?.activePhysics)throw Error('Beach physics failed to start');
  const samples=[];
  const wildlife=view.garden.fauna.sim,stepWildlife=wildlife.step;
  let wildlifeMs=0;
  wildlife.step=function(...args){
   const start=performance.now();
   try{return stepWildlife.apply(this,args);}finally{wildlifeMs+=performance.now()-start;}
  };
  // Bound the query pool. Read only completed samples after the measured interval.
  const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2'),r=view.renderer,render=r.render;
  let measuring=false,qs=[],times={};
  const p=view.activePhysics;
  for(const [name,obj,method] of [['physics',p,'advance'],['wind',p.stand?.windWorld,'step'],['materials',p.materialWorld,'step'],['sand',p.sand,'advance'],['terrain',p.sandTerrain,'advance'],['dunes',p.dunes,'update'],['sea',p.pondSea,'advance']]){
   if(!obj)continue;
   const fn=obj[method];obj[method]=function(...args){const t=performance.now();try{return fn.apply(this,args)}finally{times[name]=(times[name]||0)+performance.now()-t;}};
  }
  r.render=function(scene,camera){
   if(!measuring||!timer||qs.length>=160)return render.call(this,scene,camera);
   const cap=view.oceanView.capture,t=this.getRenderTarget();
   const key=Object.keys(cap).find(k=>cap[k]===t&&t)??(t?'other':'screen');
   const reeds=view.garden.reeds;
   let label;
   if(scene===reeds.group){
    const pass=camera.isOrthographicCamera?'shadow':camera===cap.camera?'mirror':reeds.uniforms.reedWaterSide.value<0?'submerged':'above';
    const depth=scene.children.find(m=>m.visible)?.material.defines.REED_RANGE_ONLY;
    label='plants '+pass+(depth?' depth':' color');
   }else{
    const name=scene===view.scene?'land':scene===view.assetScene?'assets':scene===view.waterScene?'sea':scene.children[0]?.material?.name||'other';
    label=key+' '+name;
   }
   const q=gl.createQuery();
   if(!q)return render.call(this,scene,camera);
   gl.beginQuery(timer.TIME_ELAPSED_EXT,q);qs.push([label,q]);
   try{return render.call(this,scene,camera)}finally{gl.endQuery(timer.TIME_ELAPSED_EXT);}
  };
  for(const preset of ['overview','wildlife']){
   const select=document.querySelector('#studio-transect');
   select.value=preset;select.dispatchEvent(new Event('change'));
   await waitDraws(12);
   gl.finish();
   wildlifeMs=0;times={};qs=[];measuring=true;
   const start=performance.now(),t=view.activePhysics.time,animalStart=wildlife.time,first=draws;
   await waitDraws(16);measuring=false;
   gl.finish();
   const seconds=(performance.now()-start)/1000;
   samples.push({reason:p.stand.workerError??p.stand.windWorld.workerError,worker:p.diagnostics().windBackend,animals:(wildlife.time-animalStart)/seconds,lag:p.steps-p.stand.windWorld.steps,preset,wildlifeMsPerFrame:wildlifeMs/(draws-first),fps:(draws-first)/seconds,physics:(view.activePhysics.time-t)/seconds,glError:gl.getError()});
   const queries=p.islandClock?.perception;
   samples.at(-1).perception=queries?{backend:'Rust/WASM',batches:queries.batches}:{backend:'JS'};
   const gpu={},disjoint=timer&&gl.getParameter(timer.GPU_DISJOINT_EXT);
   for(const [k,q] of qs){if(!disjoint&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){
    const v=gpu[k]??=[0,0];v[0]++;v[1]+=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
   }gl.deleteQuery(q);}
   for(const v of Object.values(gpu))v[1]=+(v[1]/v[0]).toFixed(2);
   for(const k of Object.keys(times))times[k]=+(times[k]/(draws-first)).toFixed(2);
   Object.assign(samples.at(-1),{gpuCountAndMeanMs:timer?gpu:null,cpuMsPerFrame:{...times},disjoint,errors:[...errors],contextLost:gl.isContextLost()});
   report.textContent=JSON.stringify(samples,null,2);
  }
 }catch(e){document.body.append(report);report.textContent=String(e)+'\n'+[...errors].join('\n');}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=original;console.error=logError;}
}

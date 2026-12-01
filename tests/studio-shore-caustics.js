import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

function pixels(renderer,target){
 const result=new Uint8Array(target.width*target.height*4);
 renderer.readRenderTargetPixels(target,0,0,target.width,target.height,result);
 return result;
}

// Compare the same terrain draw, in the same pose, with and without focused
// sunlight. Independently classify wet pixels using the final ocean depth pass.
document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const original=StudioView.prototype.draw;
 let view,mask,quad;
 const report=document.createElement('pre'),rows=[],photos=[];
 const errors=[],log=console.error;
 console.error=(...args)=>{errors.push(args.join(' ').slice(0,1000));log(...args);};
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland'});
  for(let i=0;i<120&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  if(!view?.garden)throw Error('Coastal scene unavailable');
  const {renderer:r,camera,sea,garden}=view,capture=view.oceanView.capture;
  const point=garden.land.transectViewpoints().nearshore.target;
  const gl=r.getContext(),scene=new T.Scene();
  quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms:{waterDepth:{value:capture.bulk.depthTexture}},
   vertexShader:'void main(){gl_Position=vec4(position.xy,0,1);}',
   fragmentShader:'uniform sampler2D waterDepth;void main(){gl_FragColor=vec4(vec3(float(texelFetch(waterDepth,ivec2(gl_FragCoord.xy),0).r<1.)),1.);}'
  }));
  quad.frustumCulled=false;scene.add(quad);
  // Look down across the shoreface, about eight metres seaward of the bank.
  const x=point[0]+2,z=point[2]+4;
  camera.position.set(x,14,z+.01);view.controls.target.set(x,0,z);view.controls.update();
  let highWet,lastWave,retreated=0,waveRetreat=0;
  for(const [name,level,speed,time] of [
   ['calm',.05,0,0],['advance',.32,12,1.2],['retreat',-.52,12,1.2],
   ['return',.32,12,1.2],['wave',.32,12,3.8],['backwash',.32,12,1.2]
  ]){
   sea.setWind(speed,28);sea.seaLevel=level;sea.sampleTime(time);
   original.call(view);
   const before=pixels(r,capture.source),field=garden.sunCaustics;
   if(!field.light)throw Error('Sunlit caustic grid unavailable');
   const flux=pixels(r,field.light);
   let sum=0,count=0,low=Infinity,high=0;
   for(let j=140;j<220;j++)for(let i=140;i<220;i++){
    const f=flux[(j*field.light.width+i)*4]/51;
    low=Math.min(low,f);high=Math.max(high,f);sum+=f;count++;
   }
   mask??=new T.WebGLRenderTarget(capture.bulk.width,capture.bulk.height,{depthBuffer:false});
   r.autoClear=true;r.setRenderTarget(mask);r.render(scene,camera);
   const wet=pixels(r,mask),daylight=field.uniforms.causticDaylight.value;
   field.uniforms.causticDaylight.value=0;r.setRenderTarget(capture.source);view.drawObjects(camera);
   const after=pixels(r,capture.source);field.uniforms.causticDaylight.value=daylight;
   r.setRenderTarget(null);
   let dryPixels=0,litDry=0,litWet=0,wetPixels=0;
   for(let i=0;i<before.length;i+=4){
    const change=Math.max(...[0,1,2].map(c=>Math.abs(before[i+c]-after[i+c])));
    if(wet[i]){wetPixels++;if(change>1)litWet++;}
    else{dryPixels++;if(change>1)litDry++;if(name==='retreat'&&highWet?.[i])retreated++;if((name==='wave'||name==='backwash')&&lastWave?.[i])waveRetreat++;}
   }
   if(name==='advance')highWet=wet;
   if(name==='return'||name==='wave')lastWave=wet;
   rows.push({name,wetPixels,dryPixels,litWet,litDry,fluxMin:low,fluxMax:high,meanFlux:sum/count});
   if(name==='advance'||name==='retreat'){
    original.call(view);
    const photo=new Image();photo.src=r.domElement.toDataURL();photo.alt=name;photos.push(photo);
   }
  }
  // Inspect the bed through the medium as well as from above.
  camera.position.set(point[0],sea.height(point[0],point[2])-.18,point[2]);
  view.controls.target.set(point[0]-.6,camera.position.y-.48,point[2]-1.5);
  view.controls.update();original.call(view);
  const underwater=!!view.oceanView.uniforms.submerged.value;
  const photo=new Image();photo.src=r.domElement.toDataURL();photo.alt='submerged sand';photos.push(photo);
  const [calm,advance,retreat]=rows;
  const error=gl.getError();
  const pass=rows.every(s=>s.litDry===0)&&underwater&&waveRetreat>100&&retreated>200&&advance.litWet>100&&retreat.litWet>100&&
   Math.abs(calm.meanFlux-1)<.015&&advance.fluxMax>1.08&&advance.fluxMin<.95&&
   !errors.length&&!error&&!gl.isContextLost();
  report.textContent=JSON.stringify({pass,retreated,waveRetreat,underwater,rows,error,contextLost:gl.isContextLost(),errors},null,2);
 }catch(e){report.textContent=String(e)+'\n'+errors.join('\n');}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=original;console.error=log;
  mask?.dispose();quad?.material.dispose();quad?.geometry.dispose();document.body.append(report,...photos);
 }
};

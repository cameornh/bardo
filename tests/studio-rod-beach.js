import {installRodLoad} from '../src/experiments/rod-fixtures.js';
const url=new URL(location.href),trial=url.searchParams.get('trial');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Cameras from the previous two-sheet beach benchmark, seed 2187.
const views={
  wildlife:[[-1.3186905,3.4425455,-53.1901562],[-1.8021507,3.0667789,-51.9879804]],
  foredune:[[-2.770224,6.3555136,-29.602804],[-8.45236,4.3555136,-18.12616]],
  swale:[[10.297955,2,7.886834],[3.380944,.15,7.250464]],
  nearshore:[[-19.1368346,-.9178347,-71.647984],[-18.997676,-1.062316,-70.743831]]
};
async function runBeach(){
  const [{startStudioApp},{StudioView}]=await Promise.all([import('../src/asset-studio/main.js'),import('../src/asset-studio/view.js')]);
  let view,frames=null,rig;
  const draw=StudioView.prototype.draw;
  StudioView.prototype.draw=function(...args){view=this;const result=draw.apply(this,args);frames?.push(performance.now());return result;};
  url.searchParams.set('test','wetland');url.searchParams.set('seed','2187');history.replaceState(null,'',url);
  try{
    await startStudioApp();
    const control=k=>document.getElementById('studio-'+k);
    for(const [k,n] of [['lod',200],['resolution',85]]){control(k).value=n;control(k).dispatchEvent(new Event('input'));}
    control('play').click();
    const deadline=performance.now()+100000;
    while(!view?.activePhysics){if(performance.now()>deadline)throw Error('Beach physics startup timed out');await sleep(80);}
    const physics=view.activePhysics;
    if(trial==='loaded')rig=installRodLoad(physics);
    const rows=[],gl=view.renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info');
    for(const [key,[eye,look]] of Object.entries(views)){
      control('transect').value=key;control('transect').dispatchEvent(new Event('change'));
      view.camera.position.fromArray(eye);view.controls.target.fromArray(look);view.controls.update();
      await sleep(3000);
      let hidden=document.hidden;
      const visibility=()=>{hidden||=document.hidden;};document.addEventListener('visibilitychange',visibility);
      const clock=physics.time,ticks=physics.paintedHinges.rodWorld?.ticks??0,start=performance.now();frames=[];
      await sleep(7500);
      const stop=performance.now(),elapsed=(stop-start)/1000,times=[start,...frames,stop];
      document.removeEventListener('visibilitychange',visibility);
      if(hidden||view.failed)throw Error('Interrupted measurement or graphics context lost');
      const gaps=times.slice(1).map((x,i)=>x-times[i]).sort((a,b)=>a-b);
      const row={trial,view:key,fps:frames.length/elapsed,p95ms:gaps[Math.ceil(.95*gaps.length)-1],
        physics:(physics.time-clock)/elapsed,rodSpeed:rig?((physics.paintedHinges.rodWorld.ticks-ticks)/physics.paintedHinges.rodWorld.hz)/elapsed:null,
        rigidContacts:rig?physics.paintedHinges.rodWorld.rigidContacts?.count:0,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,gpu:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};
      frames=null;rows.push(row);parent.postMessage({row},location.origin);
    }
    if(rig?.rods.some(r=>!Number.isFinite(r.maxStrain())))throw Error('Non-finite rod pose');
    return rows;
  }finally{if(rig)rig.remove();StudioView.prototype.draw=draw;window.dispatchEvent(new Event('pagehide'));}
}
async function measure(){
  const button=document.querySelector('#run'),out=document.querySelector('#results');button.disabled=true;out.textContent='';
  const rows=[];
  try{
    for(const name of ['baseline','loaded']){
      const iframe=document.createElement('iframe');const address=new URL(location.href);address.searchParams.set('trial',name);
      await new Promise((resolve,reject)=>{
        function finish(error){window.removeEventListener('message',onMessage);clearTimeout(timer);iframe.remove();error?reject(Error(error)):resolve();}
        function onMessage({source,origin,data}){
          if(origin!==location.origin||source!==iframe.contentWindow)return;
          if(data.error)finish(data.error);
          if(data.row){const r=data.row;rows.push(r);out.textContent+=name+' · '+r.view+' · '+r.fps.toFixed(1)+' FPS · p95 '+r.p95ms.toFixed(1)+' ms · '+r.physics.toFixed(2)+'× physics\n';}
          if(data.done)finish();
        }
        const timer=setTimeout(()=>finish('Beach trial timed out'),210000);
        window.addEventListener('message',onMessage);iframe.src=address;document.body.append(iframe);
      });
    }
    return rows;
  }finally{button.disabled=false;}
}
if(trial&&parent!==window)runBeach().then(()=>parent.postMessage({done:true},location.origin)).catch(e=>parent.postMessage({error:e.message},location.origin));
else document.querySelector('#run').onclick=()=>measure().catch(e=>document.querySelector('#results').append(e.message));
export {measure};

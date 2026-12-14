const frame=()=>new Promise(r=>requestAnimationFrame(r));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const result=document.getElementById('result');
const url=new URL(location.href);
const backend=url.searchParams.get('solver');

async function beachTrial(backend){
  const cameras=JSON.parse(url.searchParams.get('cameras')??'{}');
  const [{startStudioApp},{StudioView},{setupTrial}]=await Promise.all([
    import('../src/asset-studio/main.js'),import('../src/asset-studio/view.js'),import('./nedo-benchmark.js')]);
  const draw=StudioView.prototype.draw,rows=[];
  let device,trial,attached,view,origin,pending,submitted=0,completed=0,samples,error;
  let hiddenDuringSample=false,clothMs=null;
  const recordCloth=ms=>clothMs?.push(ms);
  const visibilityChanged=()=>{if(samples && document.hidden) hiddenDuringSample=true;};
  document.addEventListener('visibilitychange',visibilityChanged);
  try{
    if(backend==='webgpu'){
      const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
      if(!adapter) throw Error('No WebGPU adapter for the beach load comparison.');
      device=await adapter.requestDevice();
      device.addEventListener('uncapturederror',e=>{error=e.error;});
    }
    trial=await setupTrial('Layered fabric',backend,device,'reduced');
    StudioView.prototype.draw=function(...args){
      view=this;
      const value=draw.apply(this,args);
      const clock=this.activePhysics?.time;
      if(clock!==undefined && origin!==undefined){
        // Serve the actual elapsed beach time with bounded queue depth. Keep
        // debt, and measure completed fixture time separately if it falls behind.
        const due=Math.min(6,Math.floor((clock-origin)*60+1e-6)-submitted);
        if(attached) completed=attached.completed();
        else if(!pending && due>0 && !error){
          for(let j=0;j<due;j++){
            const start=performance.now();trial.step(submitted++);
            if(!device)recordCloth(performance.now()-start);
          }
          if(device) pending=trial.flush().then(()=>{completed=submitted;}).catch(e=>{error=e;}).finally(()=>{pending=null;});
          else completed=submitted;
        }
        if(samples) samples.push([performance.now(),clock,completed]);
      }
      return value;
    };
    url.searchParams.set('test','wetland');url.searchParams.set('seed','2187');history.replaceState(null,'',url);
    await startStudioApp();
    const control=id=>document.getElementById('studio-'+id);
    for(const [key,value] of [['lod',200],['resolution',85]]){
      control(key).value=value;control(key).dispatchEvent(new Event('input'));
    }
    control('play').click();
    const deadline=performance.now()+90000;
    while(!view?.activePhysics){if(performance.now()>deadline) throw Error('Beach physics did not start');await frame();}
    attached=trial.attachToBeach?.(view.activePhysics,recordCloth);
    origin=view.activePhysics.time;
    for(const key of ['wildlife','foredune','swale','nearshore']){
      control('transect').value=key;control('transect').dispatchEvent(new Event('change'));
      // Wildlife presets choose a moving animal. Reuse the baseline's camera
      // transform so all three solvers draw the same stretch of coastline.
      const match=cameras[key];
      if(match){
        view.camera.position.fromArray(match.position);view.controls.target.fromArray(match.target);view.controls.update();
      }
      const camera={position:view.camera.position.toArray(),target:view.controls.target.toArray()};
      await sleep(3000);
      const a=[performance.now(),view.activePhysics.time,completed];
      hiddenDuringSample=document.hidden;
      clothMs=[];samples=[];await sleep(7500);
      const b=[performance.now(),view.activePhysics.time,completed];
      const records=samples,costs=clothMs;samples=clothMs=null;
      if(hiddenDuringSample || document.hidden) throw Error('Timing was interrupted while the beach was hidden. Keep the benchmark visible for the full run.');
      if(error) throw error;
      if(view.failed) throw Error('Beach renderer lost its context');
      // Include the window boundaries. A GPU stall can consume most of a
      // window before its first draw or after its last one.
      const seconds=(b[0]-a[0])/1000;
      const times=[a[0],...records.map(r=>r[0]),b[0]];
      const intervals=times.slice(1).map((t,i)=>t-times[i]).sort((x,y)=>x-y);
      const round=n=>+n.toFixed(3);
      costs.sort((a,b)=>a-b);
      const row={view:key,backend,camera,clothCpuP95:costs.length?round(costs[Math.ceil(.95*costs.length)-1]):null,
        clothCpuMsPerSecond:costs.length?round(costs.reduce((sum,ms)=>sum+ms,0)/seconds):null,fps:round(records.length/seconds),p95:round(intervals[Math.ceil(.95*intervals.length)-1]),
        maxInterval:round(intervals.at(-1)),seconds:round(seconds),
        beachSpeed:round((b[1]-a[1])/seconds),fabricSpeed:round((b[2]-a[2])/(60*seconds)),frames:records.length,
        width:view.canvas.width,height:view.canvas.height};
      rows.push(row);parent.postMessage({progress:row},location.origin);
    }
    await pending;
    const positions=await trial.read();
    if(error || positions.some(p=>!p.every(Number.isFinite))) throw Error(error?.message??'Invalid final fabric pose');
    return rows;
  } finally {
    document.removeEventListener('visibilitychange',visibilityChanged);
    attached?.detach();
    StudioView.prototype.draw=draw;window.dispatchEvent(new Event('pagehide'));
    await pending;trial?.dispose();device?.destroy();
  }
}
async function freshTrial(solver,cameras){
  const iframe=document.createElement('iframe');
  const child=new URL(location.href);child.searchParams.set('solver',solver);
  if(cameras) child.searchParams.set('cameras',JSON.stringify(cameras));
  return new Promise((resolve,reject)=>{
    const finish=(fn,v)=>{clearTimeout(timer);window.removeEventListener('message',handle);iframe.remove();fn(v);};
    const handle=event=>{
      if(event.origin!==location.origin || event.source!==iframe.contentWindow)return;
      if(event.data.progress){
        const r=event.data.progress,tr=document.querySelector('tbody').insertRow();
        for(const v of [r.view,r.backend==='xpbd'?'XPBD · vertex':r.backend==='xpbd-layer'?'XPBD · layer':'NeDO WebGPU',r.fps.toFixed(1),
          r.p95.toFixed(1),r.beachSpeed.toFixed(2)+'×',r.fabricSpeed.toFixed(2)+'×']) tr.insertCell().textContent=v;
      }
      if(event.data.rows) finish(resolve,event.data.rows);
      if(event.data.error) finish(reject,Error(event.data.error));
    };
    const timer=setTimeout(()=>finish(reject,Error(solver+' beach run timed out')),210000);
    window.addEventListener('message',handle);iframe.src=child;document.body.append(iframe);
  });
}
export async function measure(){
  document.querySelector('#run').disabled=true;document.querySelector('tbody').replaceChildren();
  try{
    result.textContent='Running Bardo XPBD…';const a=await freshTrial('xpbd');
    const cameras=Object.fromEntries(a.map(r=>[r.view,r.camera]));
    result.textContent='Running XPBD layer contact…';const layers=await freshTrial('xpbd-layer',cameras);
    result.textContent='Running NeDO WebGPU…';const b=await freshTrial('webgpu',cameras);
    result.textContent='Complete';return [...a,...layers,...b];
  }
  catch(error){result.textContent+=error.message;throw error;}
  finally{document.querySelector('#run').disabled=false;}
}
if(backend && parent!==window){
  document.body.replaceChildren();
  beachTrial(backend).then(rows=>parent.postMessage({rows},location.origin)).catch(e=>parent.postMessage({error:e.message},location.origin));
}else document.querySelector('#run').onclick=()=>measure().catch(()=>{});

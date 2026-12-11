import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
function changed(a,b){
 let pixels=0;
 for(let i=0;i<a.length;i+=4){
  if(Math.abs(a[i]-b[i])>8||Math.abs(a[i+1]-b[i+1])>8||Math.abs(a[i+2]-b[i+2])>8)pixels++;
 }
 return pixels;
}

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 let view,n=0;
 const draw=StudioView.prototype.draw;
 const report=document.createElement('div');report.id='report';
 StudioView.prototype.draw=function(){view=this;draw.call(this);n++};
 const wait=async f=>{const end=performance.now()+45000;while(!f()){if(performance.now()>end)throw Error('timeout');await new Promise(requestAnimationFrame);}};
 const frames=async k=>{const m=n+k;await wait(()=>n>=m)};
 try{
  await startStudioApp(undefined,{testId:'wetland'});
  document.body.append(report);
  await wait(()=>view?.garden);
  const {camera,controls,garden,renderer}=view;
  const r=garden.reeds,params=new URLSearchParams(location.search);
  view.beachDetail.automatic=false;
  view.beachDetail.distance=Math.max(25,Math.min(500,Number(params.get('distance'))||40));
  camera.position.set(-8,9,-18);controls.target.set(18,2,29);controls.update();
  const wind=document.querySelector('#studio-wind-speed');
  wind.value=Number(params.get('wind'))||9;
  wind.dispatchEvent(new Event('input',{bubbles:true}));
  const samples=[];
  const capture=label=>{
   draw.call(view);
   const img=new Image();img.src=renderer.domElement.toDataURL();
   const canvas=document.createElement('canvas');
   canvas.width=renderer.domElement.width;canvas.height=renderer.domElement.height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   function read(){
    ctx.drawImage(renderer.domElement,0,0);
    return ctx.getImageData(0,0,canvas.width,canvas.height).data;
   }
   const on=read(),update=garden.update;
   const reduced=r.group.children.filter(m=>m.visible&&m.userData.lod===2);
   // Compare the same instant with the reduced layer hidden, then
   // with only its wind binding disabled. Never step physics between draws.
   let off,motion=0;
   const saved=new Map();
   try{
    garden.update=()=>{};
    for(const m of reduced)m.visible=false;
    draw.call(view);off=read();
    if(label==='Later'){
     for(const m of reduced){
      m.visible=true;
      const g=m.geometry,skin=g.attributes.skin;
      saved.set(g,skin);
      const rest=skin.clone();
      for(let i=0;i<g.instanceCount;i++)rest.setZ(i,0);
      g.setAttribute('skin',rest);
     }
     draw.call(view);motion=changed(on,read());
    }
   }finally{
    for(const m of reduced)m.visible=true;
    for(const [g,skin] of saved)g.setAttribute('skin',skin);
    garden.update=update;
    draw.call(view);
   }
   const pixels=changed(on,off);
   let bound=0,total=0;
   for(const {geometry:g} of reduced){
    total+=g.instanceCount;
    for(let j=0;j<g.instanceCount;j++){
     const pose=g.attributes.skin.getZ(j);
     if(pose!==0)bound++;
     if(!Number.isInteger(pose)||Math.abs(pose)>r.poses.image.height)throw Error('Invalid pose row');
    }
   }
   const gl=renderer.getContext();
   if(gl.isContextLost()||gl.getError())throw Error('WebGL error');
   samples.push({pixels,bound,motion});
   if(label==='Later')report.append(motion+' pixels changed by wind poses\n');
   img.alt=label;
   report.append(label+' · '+pixels+' visible pixels · '+bound+' of '+total+' splats linked to poses\n',img);
  };
  await frames(14);capture('Before');
  document.querySelector('#studio-play').click();
  await wait(()=>view.activePhysics?.time>.1);capture('Moving');
  await frames(18);capture('Later');
  document.querySelector('#studio-play').click();await frames(3);capture('Paused');
  const pass=samples[0].pixels>100&&samples[2].motion>0&&samples.slice(1).every(s=>s.pixels>.92*samples[0].pixels&&s.bound>0);
  report.append('Done · '+(pass?'PASS':'FAIL')+' · WebGL2 · '+view.beachDetail.distance+'% LOD · '+wind.value+' m/s');

 }catch(e){document.body.append(report);report.append(String(e.stack||e));}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;}
};

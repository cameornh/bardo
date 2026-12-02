import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {transform} from '../src/asset-studio/model.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw, gallery=document.createElement('section'), result=document.createElement('pre');
 gallery.id='captures';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {land,reeds}=view.garden,{renderer,controls,camera}=view;
  const errors=[],counts=[];
  renderer.debug.onShaderError=(gl,program,vs,fs)=>errors.push(gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs),gl.getProgramInfoLog(program));
  function capture(label,position,target,variant){
   camera.position.set(...position);controls.target.set(...target);controls.update();
   reeds.prevCamPos=null;reeds.smoothSpeed=0;
   draw.call(view);
   const img=new Image(),caption=document.createElement('figcaption'),figure=document.createElement('figure');
   img.src=renderer.domElement.toDataURL();img.alt=caption.textContent=label;figure.append(img,caption);gallery.append(figure);
   if(variant!==undefined)counts.push(reeds.group.children.filter(m=>m.userData.variant===variant&&m.visible&&m.userData.lod===0).reduce((n,m)=>n+m.geometry.instanceCount,0));
  }
  const views=land.transectViewpoints(),wild=land.palmView(reeds.assets,views.scrub.target);
  if(wild)capture('Naturally generated maritime hammock',wild.position,wild.target);
  // Co-locate comparison specimens along a clear strip, outside the saved library.
  const specimens=['saw-palmetto','cabbage-palm','dwarf-palmetto','needle-palm','cabbage-palm-young'];
  const catalog=[...reeds.assets],placed=[...reeds.instances],shots=[];
  for(const [i,name] of specimens.entries()){
   const asset=view.library.assets.find(a=>a.id==='example-'+name);
   if(!catalog.includes(asset))catalog.push(asset);
   const [bx,,bz]=views.beach.target;
   const x=bx+ALONG_DIR_X*(i+1)*15,z=bz+ALONG_DIR_Z*(i+1)*15;
   const y=land.height(x,z),t=transform();t.position=[x,y,z];
   placed.push({id:'survey-'+name,assetId:asset.id,transform:t});
   const tall=name==='cabbage-palm',distance=tall?14.8:4.25, height=tall?4.3:.96;
   shots.push([asset.name,[x+ALONG_DIR_X*distance,y+height+(tall?.9:1.10),z+ALONG_DIR_Z*distance],[x,y+height,z],catalog.indexOf(asset)]);
  }
  reeds.configure(catalog,view.library.materials,placed);
  for(const shot of shots)capture(...shot);
  const gl=renderer.getContext();
  result.textContent=JSON.stringify({pass:!!wild&&counts.every(n=>n>0)&&!errors.length&&!gl.isContextLost()&&!gl.getError(),visibleNearInstances:counts,errors},null,2);
 }catch(error){result.textContent=String(error.stack??error);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;document.body.append(result,gallery);}
};

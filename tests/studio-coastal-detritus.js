import {WebGLRenderTarget,Color} from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,report=document.createElement('pre'),captures=document.createElement('div');
 captures.id='captures';
 const errors=[];
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {land,reeds,props}=view.garden;
  view.renderer.debug.onShaderError=(gl,program,vs,fs)=>errors.push(gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs),gl.getProgramInfoLog(program));
  const image=document.createElement('canvas'),ctx=image.getContext('2d',{willReadFrequently:true});
  function capture(label,site,dx,dy,dz,targetHeight=0){
   view.camera.position.set(site.x+dx,Math.max(site.y+dy,land.height(site.x+dx,site.z+dz)+.12),site.z+dz);
   view.controls.target.set(site.x,site.y+targetHeight,site.z);view.controls.update();draw.call(view);draw.call(view);
   const canvas=view.renderer.domElement;image.width=canvas.width;image.height=canvas.height;ctx.drawImage(canvas,0,0);
   const figure=document.createElement('figure'),caption=document.createElement('figcaption'),img=new Image();
   img.src=image.toDataURL();img.alt=caption.textContent=label;figure.append(img,caption);captures.append(figure);
   return ctx.getImageData(0,0,image.width,image.height).data;
  }
  const items=[],sites=[];
  for(let z=-4;z<=5;z++)for(let x=-4;x<=5;x++){
   sites.push(...land.crowns(x,z,reeds.assets));
   items.push(...coastalPropsForTile(land,x,z,props.crownsForTile).items.filter(it=>it.source||it.materialId==='driftwood'));
  }
  const nearest=(arr,predicate)=>arr.filter(predicate).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
  const grass=nearest(sites,s=>s.speciesId==='sea-oats'&&s.y>1&&items.some(i=>i.source===s.speciesId&&Math.hypot(i.x-s.x,i.z-s.z)<.5));
  const coverage=reeds.uniforms.rootDustAmount.value;
  reeds.uniforms.rootDustAmount.value=0;
  const old=capture('Sea oats before dusting',grass,.32,.19,.45,.085);
  reeds.uniforms.rootDustAmount.value=coverage;
  const newPixels=capture('Sea oats with sand on the lower stems',grass,.32,.19,.45,.085);
  function difference(a,b){
   let changed=0;
   for(let i=0;i<a.length;i+=4)if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>=4)changed++;
   return changed;
  }
  const changed=difference(old,newPixels);
  const wood=nearest(items,i=>i.materialId==='driftwood'&&!i.source&&i.r>.8&&i.y>.5);
  props.uniforms.rootDustAmount.value=0;
  const bareWood=capture('Driftwood before dusting',wood,.81,.56,.98,.07);
  props.uniforms.rootDustAmount.value=1;
  const coatedWood=capture('Driftwood with blown sand',wood,.81,.56,.98,.07);
  const changedWood=difference(bareWood,coatedWood);
  const strand=items.filter(i=>i.source==='strandline');
  const wrack=strand.map(i=>({site:i,count:strand.filter(j=>Math.hypot(i.x-j.x,i.z-j.z)<.65).length}))
   .sort((a,b)=>b.count-a.count)[0].site;
  capture('Washed-up seaweed and seagrass',wrack,.36,.52,.60);
  const log=nearest(items,i=>i.label==='Fallen tree');
  capture('Fallen tree in the backdune',log,2.9,2.5,3.1);
  const leaves=nearest(items,i=>i.source==='sand-live-oak');
  capture('Litter beneath a scrub oak',leaves,.36,.46,.58);
  // Draw the actual streamed vegetation in isolation so the final image
  // comparison cannot attribute the same nearby plant to several LODs.
  const {renderer,camera}=view;
  camera.position.set(grass.x-3,grass.y+1.8,grass.z-7);
  view.controls.target.set(grass.x+20,grass.y+1.6,grass.z+45);
  view.controls.update();draw.call(view);
  const visible=reeds.group.children.filter(mesh=>mesh.visible);
  const target=new WebGLRenderTarget(image.width,image.height,{depthBuffer:false});
  const previousTarget=renderer.getRenderTarget(),clearColor=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha();
  const lodPixels=[];
  function vegetationFrame(dust){
   reeds.uniforms.rootDustAmount.value=dust;
   renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();
   reeds.draw(renderer,camera,0);
   const pixels=new Uint8Array(4*target.width*target.height);
   renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);
   return pixels;
  }
  try{
   for(let lod=0;lod<4;lod++){
    for(const m of visible)m.visible=m.userData.lod===lod;
    const bare=vegetationFrame(0),coated=vegetationFrame(coverage);
    lodPixels.push(difference(bare,coated));
   }
  }finally{
   for(const m of visible)m.visible=true;
   renderer.setRenderTarget(previousTarget);renderer.setClearColor(clearColor,alpha);target.dispose();
   reeds.uniforms.rootDustAmount.value=coverage;
  }
  const gl=view.renderer.getContext();
  report.textContent=JSON.stringify({pass:changed>10&&changedWood>10&&lodPixels.every(n=>n>0)&&!errors.length&&!gl.isContextLost()&&gl.getError()===0,
   changedPixelsByVegetationLOD:lodPixels,changedStemViewPixels:changed,changedDriftwoodViewPixels:changedWood,viewport:[image.width,image.height],shaderErrors:errors,contextLost:gl.isContextLost()},null,2);
 }catch(error){report.textContent=String(error.stack??error);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;document.body.append(report,captures);}
};

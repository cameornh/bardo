import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {ScreenBlend} from '../src/asset-studio/screen-blend.js';
import {blendPixel} from './studio-screen-blend-reference.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw, pass=new ScreenBlend(), frames=document.createElement('section'), results=[];
 frames.id='frames';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(r=>requestAnimationFrame(r));
  const {renderer,camera,controls,garden}=view, gl=renderer.getContext(), points=garden.land.transectViewpoints();
  const errors=[];
  renderer.debug.onShaderError=(g,p,v,f)=>errors.push(g.getShaderInfoLog(v),g.getShaderInfoLog(f),g.getProgramInfoLog(p));
  const settings={strength:.9,radius:4,compare:false};
  function read(){
   const data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
   gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);
   return data;
  }
  function image(label){
   const img=new Image();img.alt=label;img.src=renderer.domElement.toDataURL();return img;
  }
  for(const key of ['nearshore','foredune']){
   const site=points[key];
   camera.position.fromArray(site.position);controls.target.fromArray(site.target);controls.update();
   draw.call(view);
   const before=read(), original=image('Original');
   pass.draw(renderer,settings);
   const after=read(), painted=image('Blended');
   const figure=document.createElement('figure'),caption=document.createElement('figcaption');
   caption.textContent=site.label+' · original / blended';figure.append(caption,original,painted);frames.append(figure);
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   let maxError=0,changed=0;
   for(let i=0;i<before.length;i+=4){
    if(Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]))>=4)changed++;
   }
   for(let y=0;y<h;y+=13)for(let x=0;x<w;x+=13){
    const expected=blendPixel(before,w,h,x,y,settings.radius*renderer.getPixelRatio(),settings.strength);
    for(let c=0;c<3;c++)maxError=Math.max(maxError,Math.abs(after[4*(y*w+x)+c]-expected[c]));
   }
   // Use the same exact presented frame on the untouched side of the live wipe.
   pass.draw(renderer,{...settings,compare:true});
   const split=read();
   let leftDifference=0;
   for(let y=0;y<h;y++)for(let x=0;x<Math.floor(w/2);x++)for(let c=0;c<3;c++){
    const i=4*(y*w+x)+c;leftDifference=Math.max(leftDifference,Math.abs(split[i]-after[i]));
   }
   results.push({view:key,changedPixels:changed,maxChannelError:maxError,leftDifference});
  }
  const ok=results.every(r=>r.changedPixels>100&&r.leftDifference===0&&r.maxChannelError<=3);
  const report=document.createElement('pre');report.textContent=JSON.stringify({pass:ok&&!errors.length&&!gl.isContextLost()&&gl.getError()===0,results,errors},null,2);
  frames.append(report);
 }catch(e){frames.append(String(e.stack??e));}
 finally{pass.dispose();window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;document.body.append(frames);}
};

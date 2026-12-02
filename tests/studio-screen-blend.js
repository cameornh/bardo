import {Color,Vector2} from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {ScreenBlend} from '../src/asset-studio/screen-blend.js';
import {blendPixel,colorPixel} from './studio-screen-blend-reference.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw, pass=new ScreenBlend(), frames=document.createElement('section'), results=[];
 frames.id='frames';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(r=>requestAnimationFrame(r));
  view.blendSettings=null; // Capture the unprocessed scene before each explicit comparison pass.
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
   caption.textContent=site.label+' · original / contour blend';figure.append(caption,original,painted);frames.append(figure);
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   let maxError=0,changed=0;
   for(let i=0;i<before.length;i+=4){
    if(Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]))>=4)changed++;
   }
   for(let y=0;y<h;y+=13)for(let x=0;x<w;x+=13){
    const expected=blendPixel(before,w,h,x,y,settings.radius*renderer.getPixelRatio(),settings.strength,renderer.getPixelRatio());
    for(let c=0;c<3;c++)maxError=Math.max(maxError,Math.abs(after[4*(y*w+x)+c]-expected[c]));
   }
   // Use the same exact presented frame on the untouched side of the live wipe.
   pass.draw(renderer,{...settings,compare:true});
   const split=read();
   let leftDifference=0;
   for(let y=0;y<h;y++)for(let x=0;x<Math.floor(w/2);x++)for(let c=0;c<3;c++){
    const i=4*(y*w+x)+c;leftDifference=Math.max(leftDifference,Math.abs(split[i]-after[i]));
   }
   draw.call(view);
   const enhancedOriginal=image('Original');
   pass.draw(renderer,{strength:2.4,radius:8,rounding:1.65,wander:.7,joining:.85,pigment:.58,pigmentRadius:5,saturation:1.12,warmth:.18});
   const enhanced=document.createElement('figure'),enhancedCaption=document.createElement('figcaption');
   enhancedCaption.textContent=site.label+' · original / stronger contours and mixed pigment';
   enhanced.append(enhancedCaption,enhancedOriginal,image('Extended contours and color finish'));frames.append(enhanced);
   results.push({view:key,changedPixels:changed,maxChannelError:maxError,leftDifference});
  }
  // A small swatch at native pixel density makes a one-pixel outline change
  // visible at ordinary browser zoom, and tests a concave and convex corner.
  const oldSize=renderer.getSize(new Vector2()),oldRatio=renderer.getPixelRatio();
  const oldColor=renderer.getClearColor(new Color()),oldAlpha=renderer.getClearAlpha();
  let swatchPass=false,joinPass=false,colorPass=false,joinStats,colorStats;
  try{
   renderer.setPixelRatio(1);renderer.setSize(152,84,false);
   renderer.setScissorTest(true);
   const rect=(x,y,w,h,color)=>{
    renderer.setScissor(x,y,w,h);renderer.setClearColor(color,1);renderer.clearColor();
   };
   rect(0,0,152,84,0xecdfc5);
   rect(16,16,119,48,0x385558);
   rect(49,48,82,16,0xecdfc5);
   rect(81,48,54,23,0x385558);
   for(let i=0;i<27;i++)rect(22+i*4,22+(i*7)%15,1,1,0x89aaa3);
   rect(18,73,54,1,0x385558);
   renderer.setScissorTest(false);
   const before=read(),original=image('Original angular contour');
   pass.draw(renderer,{strength:1,radius:7,compare:false});
   const after=read(),altered=image('Reshaped contour');
   let changed=0,interiorError=0;
   for(let y=0;y<84;y++)for(let x=0;x<152;x++){
    const i=4*(152*y+x),diff=Math.abs(before[i]-after[i]);
    if(diff>=8)changed++;
    if(y>=22&&y<=36&&x>=22&&x<=128)interiorError=Math.max(interiorError,diff);
   }
   swatchPass=changed>100&&interiorError===0;
   const figure=document.createElement('figure'),caption=document.createElement('figcaption');
   figure.className='swatch';caption.textContent='Corner and notch close-up · original / contour blend';
   figure.append(caption,original,altered);frames.prepend(figure);
   function paintGap(){
    renderer.setScissorTest(true);
    rect(0,0,152,84,0xecdfc5);
    for(const cx of [58,95])for(let y=-16;y<=16;y++){
     const dx=Math.floor(Math.sqrt(16*16-y*y));
     rect(cx-dx,41+y,2*dx+1,1,0x385558);
    }
    rect(32,10,82,1,0x385558);
    renderer.setScissorTest(false);
   }
   function pair(label,first,second){
    const fig=document.createElement('figure'),cap=document.createElement('figcaption');
    cap.textContent=label;fig.className='swatch';fig.append(cap,first,second);frames.prepend(fig);
   }
   paintGap();const gapOriginal=image('Separate strokes'),gap=read();
   const join={strength:2.5,radius:12,rounding:0,wander:0,joining:1};
   pass.draw(renderer,join);const welded=read();
   let filled=0,thinError=0,openCorePixels=0;
   for(let y=32;y<=50;y++)for(let x=72;x<=80;x++){
    const i=4*(y*152+x);if(gap[i]-welded[i]>80)filled++;
   }
   for(let x=42;x<102;x++){const i=4*(10*152+x);thinError=Math.max(thinError,Math.abs(gap[i]-welded[i]));}
   for(let y=39;y<=43;y++)for(let x=58;x<=95;x++)if(welded[4*(y*152+x)]>115)openCorePixels++;
   joinPass=filled>=8&&thinError===0&&openCorePixels===0;joinStats={filled,thinError,openCorePixels};
   pair('Two nearby strokes and an isolated hairline · original / joined',gapOriginal,image('Joined strokes'));

   renderer.setScissorTest(true);rect(0,0,152,84,0xdb7957);rect(76,0,76,84,0x36aeb5);
   for(let x=0;x<152;x+=9)rect(x,15,2,12,0x253435);
   rect(6,60,9,5,0x000000);rect(15,60,9,5,0xffffff);renderer.setScissorTest(false);
   const base=read(),gradeOriginal=image('Original pigments');
   const grade={pigment:1,pigmentRadius:9,saturation:1.22,warmth:-.30};
   pass.draw(renderer,grade);const graded=read();
   let maxColorError=0,maxLumaError=0;
   for(let y=1;y<83;y+=2)for(let x=1;x<151;x+=2){
    const i=4*(y*152+x),expected=colorPixel(base,152,84,x,y,grade);
    let dy=0;
    for(let c=0;c<3;c++){
     maxColorError=Math.max(maxColorError,Math.abs(graded[i+c]-expected[c]));
     dy+=(graded[i+c]-base[i+c])*[.2126,.7152,.0722][c];
    }
    maxLumaError=Math.max(maxLumaError,Math.abs(dy));
   }
   const hueReach=graded[4*(42*152+60)]-graded[4*(42*152+75)];
   colorPass=maxColorError<=2&&maxLumaError<=1&&hueReach>10;
   colorStats={maxColorError,maxLumaError,hueReach};
   pair('Neighbor color mix and grading · original / finished',gradeOriginal,image('Mixed pigments'));
  }finally{
   renderer.setScissorTest(false);renderer.setClearColor(oldColor,oldAlpha);
   renderer.setPixelRatio(oldRatio);renderer.setSize(oldSize.x,oldSize.y,false);
  }
  const ok=results.every(r=>r.changedPixels>100&&r.leftDifference===0&&r.maxChannelError<=3);
  const report=document.createElement('pre');report.textContent=JSON.stringify({pass:ok&&swatchPass&&joinPass&&colorPass&&!errors.length&&!gl.isContextLost()&&gl.getError()===0,results,swatchPass,joinStats,colorStats,errors},null,2);
  frames.append(report);
 }catch(e){frames.append(String(e.stack??e));}
 finally{pass.dispose();window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;document.body.append(frames);}
};

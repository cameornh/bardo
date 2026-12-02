import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {driftOffsetX,driftOffsetZ} from '../src/asset-studio/coastal-drift.js';
import {launchGrain} from '../src/asset-studio/wind-sand.js';
import {wetlandGLSL} from '../src/asset-studio/wetland.js';
import {coastalSedimentGLSL} from '../src/asset-studio/coastal-sediment.js';

function correlation(a,b,channel){
 let x=0,y=0,xx=0,yy=0,xy=0;
 const count=a.length/4;
 for(let i=channel;i<a.length;i+=4){
  x+=a[i];y+=b[i];xx+=a[i]*a[i];yy+=b[i]*b[i];xy+=a[i]*b[i];
 }
 return (xy-x*y/count)/Math.sqrt((xx-x*x/count)*(yy-y*y/count));
}

// Red reproduces the former pigment projection. Green and blue measure pigment
// and relief with the production mapping at the same world points and shifts.
function checkRepetition(view){
 const r=view.renderer,side=256,rt=new T.WebGLRenderTarget(side,side,{depthBuffer:false});
 const uniforms={scaleCheck:{value:0},atlas:view.uniforms.grainMap,shift:{value:new T.Vector2()},pitch:{value:view.groundMaterial.uniforms.grain.value.z*.17}};
 const mat=new T.ShaderMaterial({uniforms,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:wetlandGLSL+coastalSedimentGLSL+`
   uniform vec2 shift;uniform sampler2D atlas;uniform float pitch;uniform int scaleCheck;
   void main(){
    if(scaleCheck==2){
     vec2 p=gl_FragCoord.xy*.15+shift,delta=coastalBedPoint(p)-p;
     vec2 code=floor((delta/18.+.5)*65535.+.5);
     gl_FragColor=vec4(floor(code.x/256.),mod(code.x,256.),floor(code.y/256.),mod(code.y,256.))/255.;
     return;
    }
    if(scaleCheck==1){
     vec2 p=gl_FragCoord.xy*.15+shift,wind=vec2(.422618,.906308);
     // Compare both habitats on level ground so a dune or shoreline gradient
     // cannot hide a repeat in the sediment itself.
     vec3 dry=vec3(.5),wet=dry,n=vec3(0,1,0);
     shadeCoastalSediment(atlas,p,vec2(.15,0),vec2(0,.15),.15,wind,12.,-.6,.16,.85,vec3(1.,0.,1.),.6,dry,n);
     shadeCoastalSediment(atlas,p,vec2(.15,0),vec2(0,.15),.15,wind,6.,-.1,.87,.85,vec3(1.,0.,1.),.6,wet,n);
     gl_FragColor=vec4(.5+4.*(dry.r-.5),.5+4.*(wet.r-.5),0.,1.);
     return;
    }
    vec2 world=vec2(117.53,-284.76)+gl_FragCoord.xy/64.+shift;
    vec2 old=vec2(dot(world,vec2(-.415,.91))*1.32,dot(world,vec2(.91,.415))*.62)*1.35+vec2(.62,.15);
    vec4 g=sedimentGrains(atlas,world,dFdx(world),dFdy(world),pitch);
    gl_FragColor=vec4(texture2D(atlas,old).a,.5+g.a,.5+g.r,1.);
   }`});
 const scene=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2),mat),camera=new T.Camera();
 quad.frustumCulled=false;scene.add(quad);
 function sample(x,y){
  uniforms.shift.value.set(x,y);r.setRenderTarget(rt);r.render(scene,camera);
  const bytes=new Uint8Array(side*side*4);r.readRenderTargetPixels(rt,0,0,side,side,bytes);return bytes;
 }
 try{
  const original=sample(0,0),rows=[],norm=.91**2+.415**2,p=uniforms.pitch.value;
  for(const [name,vx,vy] of [['old long axis',.91/(norm*.62*1.35),.415/(norm*.62*1.35)],
   ['old short axis',-.415/(norm*1.32*1.35),.91/(norm*1.32*1.35)],['grain patch',p,0],
   ['lattice diagonal',p*.5,p*Math.sqrt(.75)],['metre',0,1]]){
   for(const multiple of [1,3,8]){
    const other=sample(vx*multiple,vy*multiple);
    rows.push({name,multiple,old:correlation(original,other,0),pigment:correlation(original,other,1),relief:correlation(original,other,2)});
   }
  }
  const oldControl=Math.min(...rows.filter(row=>row.name.startsWith('old')).map(row=>row.old));
  const maxCorrelation=Math.max(...rows.flatMap(row=>[Math.abs(row.pigment),Math.abs(row.relief)]));
  uniforms.scaleCheck.value=1;
  const banks=sample(184.5,-97.75),depositCorrelations=[];
  for(const offset of [[12,0],[0,12],[12,12],[24,0],[-24,12],[180,-60],[600,240],[-2200,4500]]){
   const other=sample(184.5+offset[0],-97.75+offset[1]);
   depositCorrelations.push(correlation(banks,other,0),correlation(banks,other,1));
  }
  const maxDepositCorrelation=Math.max(...depositCorrelations.map(Math.abs));
  uniforms.scaleCheck.value=2;
  let driftErrorMetres=0;
  for(const [x,z] of [[0,0],[184.5,-97.75],[-2200,4500]]){
   const bytes=sample(x,z);
   for(let i=0;i<side*side;i++){
    const px=x+(i%side+.5)*.15,pz=z+(Math.floor(i/side)+.5)*.15;
    const shiftX=driftOffsetX(pz),shiftZ=driftOffsetZ(px+shiftX);
    const unpack=k=>((bytes[k]*256+bytes[k+1])/65535-.5)*18;
    driftErrorMetres=Math.max(driftErrorMetres,Math.abs(unpack(4*i)-shiftX),Math.abs(unpack(4*i+2)-shiftZ));
   }
  }
  return {pass:oldControl>.98&&maxCorrelation<.18&&maxDepositCorrelation<.25&&driftErrorMetres<.003,
   translations:rows.length,oldControl,maxCorrelation,maxDepositCorrelation,driftErrorMetres};
 }finally{r.setRenderTarget(null);rt.dispose();quad.geometry.dispose();mat.dispose();}
}

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,report=document.createElement('pre'),captures=document.createElement('div');
 captures.id='captures';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const land=view.garden.land,poses=land.transectViewpoints(),origin=poses.beach.target;
  const beachPoint=(d,along)=>{
   let x=origin[0]+.906308*along,z=origin[2]-.422618*along;
   const offset=d-land.shoreDistance(x,z);x+=.422618*offset;z+=.906308*offset;
   return [x,land.height(x,z),z];
  };
  function capture(label,eye,target){
   view.camera.position.fromArray(eye);view.controls.target.fromArray(target);view.controls.update();draw.call(view);
   const figure=document.createElement('figure'),caption=document.createElement('figcaption'),img=new Image();
   img.src=view.renderer.domElement.toDataURL();img.alt=label;caption.textContent=label;figure.append(img,caption);captures.append(figure);
  }
  const shaderErrors=[];
  view.renderer.debug.onShaderError=(gl,program,vs,fs)=>{
   shaderErrors.push(gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs),gl.getProgramInfoLog(program));
  };
  const repetition=checkRepetition(view);
  for(const [label,d,along,height,distance] of [['Dune foot',19,13,.7,1.45],['Swash',4,-11,1.7,3.8],['Shallow seabed',-11,7,.27,.83]]){
   const [x,y,z]=beachPoint(d,along);
   capture(label,[x,y+height,z],[x+.84*distance,y-.035,z-.54*distance]);
  }
  for(const along of [0,180,600,-1200]){
   const [x,y,z]=beachPoint(14,along);
   capture('Alongshore '+along+' m',[x,y+2.5,z],beachPoint(12,along-16));
  }
  const [x,y,z]=beachPoint(14,12);
  capture('Shoreline survey',[x+13,y+21,z+17],[x-10,y,z-8]);
  // Evolve the real transport bed so this last view exercises relief,
  // shadows and airborne grains after travelling beyond its source domain.
  const sand=view.sand,initial=sand.bed.slice(),dir=65*Math.PI/180;
  for(let i=0;i<60;i++)sand.transfer(Math.cos(dir),Math.sin(dir),18,view.groundSurface,.08);
  const bedChange=Math.max(...sand.bed.map((h,i)=>Math.abs(h-initial[i])));
  // The transport source can be flooded for this seed. Exercise the real
  // grain program independently of whether that source currently emits.
  sand.grains.push(launchGrain(6,sand.driftHeight(6,6),6,.001,{speed:24},Math.cos(dir),Math.sin(dir),18,()=>.4));
  const [wx,wy,wz]=beachPoint(19,180);
  capture('Wind-shaped dune, 180 m',[wx,wy+1.4,wz],beachPoint(18,170));
  const gl=view.renderer.getContext(),error=gl.getError(),contextLost=gl.isContextLost();
  const shadersOK=view.renderer.info.programs.every(program=>program.diagnostics?.runnable!==false);
  report.textContent=JSON.stringify({pass:repetition.pass&&bedChange>.005&&!error&&!contextLost&&shadersOK&&!shaderErrors.length,shaderErrors,repetition,bedChange,error,contextLost,shadersOK},null,2);
 }catch(error){report.textContent=String(error.stack||error);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
  document.body.append(report,captures);
 }
};

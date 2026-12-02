import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {shoreProfilePoint} from '../src/asset-studio/shore-profile.js';
import {shoreRollerGLSL} from '../src/asset-studio/coastal-sea-optics.js';
import {shoreFrameGLSL} from '../src/asset-studio/shore-break-view.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';

// Read actual folded vertices across a single swell, including both sides of
// the overhang. Sampling just its upper height cannot detect a filled tube.
function sectionCheck(view,cycle){
 const {sea,camera,renderer:r,oceanView}=view,n=65,refs=[],expected=[];
 const site=sea.shoreBreak;
 let reversed=0;
 for(let j=0;j<n;j++){
  const a=(j-32)*.73,s=site.sample(a,cycle&1),q=.55+.045*Math.cos(j);
  const cross=s[0]+q*s[1],curve=shoreProfilePoint(q);
  const x=a*ax+cross*nx,z=a*az+cross*nz;
  refs.push(x,0,z);
  expected.push(s[2]*s[1]*curve[0],s[3]*s[1]*curve[1]);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(refs,3));
 const m=new T.ShaderMaterial({uniforms:oceanView.uniforms,vertexShader:shoreFrameGLSL+`
  varying vec3 result;void main(){vec3 p=position,u=vec3(0.),v=vec3(0.);foldShore(p,u,v);
   vec2 off=p.xz-position.xz;result=vec3(dot(off,shoreNormal),p.y,1.+dot(shoreNormal.x*u.xz+shoreNormal.y*v.xz,shoreNormal));
   gl_PointSize=1.;gl_Position=vec4(2.*(float(gl_VertexID)+.5)/65.-1.,0.,0.,1.);}`,
  fragmentShader:'varying vec3 result;void main(){gl_FragColor=vec4(result,1.);}'});
 const sc=new T.Scene(),points=new T.Points(g,m);points.frustumCulled=false;sc.add(points);
 const rt=new T.WebGLRenderTarget(n,1,{type:T.FloatType,depthBuffer:false}),data=new Float32Array(4*n);
 try{
  r.setRenderTarget(rt);r.render(sc,camera);r.readRenderTargetPixels(rt,0,0,n,1,data);
  let maxError=0;
  for(let j=0;j<n;j++){
   if(data[4*j+2]<0)reversed++;
   maxError=Math.max(maxError,Math.abs(data[4*j]-expected[2*j]),Math.abs(data[4*j+1]-expected[2*j+1]));
  }
  return {reversed,sampledMetres:64*.73,maxError};
 }finally{r.setRenderTarget(null);rt.dispose();g.dispose();m.dispose();}
}

// Sample the production optical lookup at the same world positions while
// moving the eye across the mesh handoff. Compare its brightest band to the
// projected crown of the overturned sheet, independently computed on the CPU.
function rollerCheck(view,cycle){
 const {sea,camera,renderer:r,oceanView}=view,section=sea.shoreBreak.sample(0,cycle&1);
 const [center,width,gain]=section,n=257;
 const material=new T.ShaderMaterial({uniforms:{...oceanView.uniforms,section:{value:new T.Vector2(center,width)}},
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:shoreRollerGLSL+`
   uniform vec2 section;void main(){
    float q=-1.+3.*(gl_FragCoord.x-.5)/256.;
    vec2 p=vec2(.422618,.906308)*(section.x+q*section.y);
    gl_FragColor=vec4(projectedRoller(p,.02),0.,1.);
   }`});
 const scene=new T.Scene(),geo=new T.PlaneGeometry(2,2),quad=new T.Mesh(geo,material);
 quad.frustumCulled=false;scene.add(quad);
 const rt=new T.WebGLRenderTarget(n,1,{type:T.FloatType,depthBuffer:false});
 const probe=camera.clone(),sample=distance=>{
  probe.position.set(nx*center+ax*distance,4,nz*center+az*distance);probe.updateMatrixWorld();
  const pixels=new Float32Array(n*4);r.setRenderTarget(rt);r.render(scene,probe);r.readRenderTargetPixels(rt,0,0,n,1,pixels);return pixels;
 };
 try{
  const near=sample(4),far=sample(85);
  let best=0,maxDifference=0;
  for(let j=0;j<n;j++){
   if(far[j*4+1]>far[best*4+1])best=j;
   maxDifference=Math.max(maxDifference,Math.abs(near[j*4]-far[j*4]),Math.abs(near[j*4+1]-far[j*4+1]));
  }
  const crown=.16+gain*shoreProfilePoint(.16)[0];
  return {maxDifference,peakOffsetMetres:Math.abs(-1+3*best/(n-1)-crown)*width,peakCoverage:far[best*4+1]};
 }finally{r.setRenderTarget(null);rt.dispose();material.dispose();geo.dispose();}
}

document.querySelector('#start').onclick=async function(){
 this.disabled=true;const draw=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 results.id='results';let view;const errors=[];
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {sea,camera,renderer:r}=view,field=sea.shoreBreak;
  r.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  sea.setWind(10,65);
  const site=field.section(0),cycle=site.cycle+2,event=field.event(site,cycle);
  const p=(a,c,h)=>new T.Vector3(ax*a+nx*c,h,az*a+nz*c);
  function pose(a,c,h,targetA,targetC,targetH){
   camera.position.copy(p(a,event.start+c,h));view.controls.target.copy(p(targetA,event.start+targetC,targetH));view.controls.update();
  }
  function image(t,label){
   sea.sampleTime(event.peak+event.duration*t);draw.call(view);
   const fig=document.createElement('figure'),img=new Image(),cap=document.createElement('figcaption');
   img.src=r.domElement.toDataURL();img.alt=label;cap.textContent=label;fig.append(img,cap);results.append(fig);
  }
  pose(5,5.1,sea.seaLevel+1.13,-1,.1,sea.seaLevel+.57);
  image(-.30,'Rising face'); image(0,'Lip pitches over the face');
  const comparison=sectionCheck(view,cycle),roller=rollerCheck(view,cycle);
  image(.29,'Impact and spray');image(.75,'Foam spreads after collapse');
  pose(16,14,sea.seaLevel+3.1,-8,0,sea.seaLevel+.2);
  image(.08,'The same swell along the beach');
  let airborne=0,rafts=0;field.particles(camera.position,(x,y,z,r,dx,dy,dz,aspect,alpha,air)=>air?airborne++:rafts++);
  pose(0,7,sea.seaLevel+29,.1,0,sea.seaLevel);image(.08,'Overhead at breaking');
  pose(82,21,sea.seaLevel+18,0,0,sea.seaLevel);image(.08,'Looking across the detail transition');
  report.textContent=JSON.stringify({pass:roller.maxDifference<.001&&roller.peakCoverage>.2&&roller.peakOffsetMetres<.06&&comparison.reversed===65&&comparison.maxError<.001&&airborne>0&&rafts>0&&!errors.length&&!r.getContext().isContextLost(),...comparison,roller,airborne,rafts,errors,contextLost:r.getContext().isContextLost()},null,2);
 }catch(e){report.textContent=String(e.stack||e);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;results.append(report);document.body.append(results);}
};

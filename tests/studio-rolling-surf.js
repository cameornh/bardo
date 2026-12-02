import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {shoreProfilePoint} from '../src/asset-studio/shore-profile.js';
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
  const comparison=sectionCheck(view,cycle);
  image(.29,'Impact and spray');image(.75,'Foam spreads after collapse');
  pose(16,14,sea.seaLevel+3.1,-8,0,sea.seaLevel+.2);
  image(.08,'The same swell along the beach');
  let airborne=0,rafts=0;field.particles(camera.position,(x,y,z,r,dx,dy,dz,aspect,alpha,air)=>air?airborne++:rafts++);
  report.textContent=JSON.stringify({pass:comparison.reversed===65&&comparison.maxError<.001&&airborne>0&&rafts>0&&!errors.length&&!r.getContext().isContextLost(),...comparison,airborne,rafts,errors,contextLost:r.getContext().isContextLost()},null,2);
 }catch(e){report.textContent=String(e.stack||e);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;results.append(report);document.body.append(results);}
};

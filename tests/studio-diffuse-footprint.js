import * as T from 'three';
import {SurfaceBounce} from '../src/asset-studio/surface-bounce.js';
import {bounceUniforms} from '../src/asset-studio/optic-bounce.js';
import {createDefaultShadowUniforms} from '../src/asset-studio/coastal-shadows.js';

// A horizontal panel and a perpendicular diffuse receiver. The panel's
// red channel is uniform. Green is missing in two small discs. Subtract
// them to isolate the image of the discs in the indirect field.
const report=document.querySelector('pre'),canvas=document.querySelector('canvas');
const gl=canvas.getContext('webgl2');
const width=576,height=432;
const camera=new T.PerspectiveCamera(50,width/height,.01,50);
camera.position.set(0,1.6,4);camera.lookAt(0,.3,0);camera.updateMatrixWorld();

// Independent midpoint quadrature over the actual emitter. All samples
// face the wall and both planes are unobstructed. Radiance is one.
function reference(x,y){
 const dx=.01,ds=dx*dx/Math.PI;
 let energy=0,pattern=0;
 for(let i=0;i<160;i++)for(let j=0;j<90;j++){
  const u=(i+.5)*dx-.8,v=(j+.5)*dx+.15;
  const d2=(u-x)**2+y*y+v*v;
  const contribution=y*v*ds/(d2*d2);
  energy+=contribution;
  if((Math.abs(u)-.32)**2+(v-.6)**2<.13**2)pattern+=contribution;
 }
 return {energy,pattern};
}

const controls=[[-.35,.48],[0,.48],[.35,.48],[-.35,.74],[0,.74],[.35,.74]];
const referencePoints=controls.map(([x,y])=>reference(x,y));
if(!gl)report.textContent=JSON.stringify({backend:'CPU only',referencePoints});
else{
 const renderer=new T.WebGLRenderer({canvas,context:gl});
 renderer.setSize(width,height,false);
 const scene=new T.Scene(),wall=new T.Mesh(new T.PlaneGeometry(4,2),new T.MeshBasicMaterial({color:0x303030}));
 wall.position.y=1;scene.add(wall);
 const panel=new T.Mesh(new T.PlaneGeometry(1.6,.9),new T.ShaderMaterial({
  vertexShader:`varying vec2 point;
   void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 point;
   void main(){float mask=step(.13,length(vec2(abs(point.x)-.32,point.y)));gl_FragColor=vec4(1.,mask,0.,1.);}`
 }));
 panel.rotation.x=-Math.PI/2;
 panel.position.z=.6;scene.add(panel);
 function measure(live,scale){
  const shadow={...createDefaultShadowUniforms(),...bounceUniforms()};
  const view={renderer,camera,shadowUniforms:shadow,spectralOptics:live,oceanView:{uniforms:{}}};
  const bounce=new SurfaceBounce(view);
  scene.scale.setScalar(scale);
  camera.position.set(0,1.6,4).multiplyScalar(scale);camera.updateMatrixWorld();
  bounce.begin(renderer,true);renderer.render(scene,camera);bounce.finish(view);
  const target=bounce.light,w=target.width,h=target.height;
  const half=target.texture.type===T.HalfFloatType;
  const data=half?new Uint16Array(w*h*4):new Uint8Array(w*h*4);
  renderer.readRenderTargetPixels(target,0,0,w,h,data);
  const get=i=>half?T.DataUtils.fromHalfFloat(data[i]):data[i]/255;
  let energy=0,pattern=0,peak=0;
  const samples=[];
  for(let j=0;j<controls.length;j++){
   const [x,y]=controls[j],pt=new T.Vector3(x*scale,y*scale,0).project(camera);
   const cx=Math.floor((pt.x+1)*w/2),cy=Math.floor((pt.y+1)*h/2);
   for(let u=-4;u<=4;u++)for(let v=-4;v<=4;v++){
    const i=((cy+v)*w+cx+u)*4,incident=get(i),delta=incident-get(i+1);
    energy+=incident;
    pattern+=delta;
    samples.push([delta,referencePoints[j].pattern]);
    peak=Math.max(peak,delta);
   }
  }
  bounce.dispose();
  const n=controls.length*81;
  // Compare the shape left by the discs at equal mean spill. A solver
  // returning a black frame would otherwise win the sharpness test.
  const gain=mean('energy')/(energy/n);
  const error=samples.reduce((sum,[delta,target])=>sum+(delta*gain-target)**2,0);
  return {scale,energy:energy/n,pattern:pattern/n,rms:Math.sqrt(error/n),peak:peak*gain};
 }
 const mean=k=>referencePoints.reduce((s,q)=>s+q[k],0)/referencePoints.length;
 const cpu={energy:mean('energy'),pattern:mean('pattern')};
 const previous=measure(false,1),live=[measure(true,1),measure(true,.1)];
 const error=gl.getError();
 const pass=!error&&live.every(x=>Math.abs(x.energy/cpu.energy-1)<.12&&
  Math.abs(x.pattern/cpu.pattern-1)<.2&&x.rms<previous.rms*.6&&x.peak<previous.peak*.55);
 report.textContent=JSON.stringify({backend:'WebGL2',pass,cpu,previous,live,error},null,2);
 for(const obj of [panel,wall]){obj.material.dispose();obj.geometry.dispose();}
 renderer.dispose();
}

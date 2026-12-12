import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';

// Each 3D study remembers its view. Rainbows and forward-scattering effects
// open facing their respective light directions.
export function benchCamera(canvas,draw){
 const camera=new T.PerspectiveCamera(),controls=new OrbitControls(camera,canvas);
 const views=new Map(),saved=new T.Spherical();
 let current='',initial,sky=false;
 controls.enablePan=false;
 function refresh(){ camera.updateMatrixWorld();draw(); }
 controls.addEventListener('change',refresh);
 function reset(){
  if(!initial)return;
  controls.target.copy(initial.target);
  camera.position.copy(initial.eye);
  controls.update();refresh();
 }
 function select(key,elevation){
  const skyStudy=key.startsWith('sky'),weather=skyStudy?Number(key.slice(3)):-1;
  const back=skyStudy&&weather<2,pitch=back?.23:elevation;
  const radius=skyStudy?[1.1,1,.22,.27,.80][weather]:1;
  if(key===current){
   // A reset frames the current sun, even after the solar elevation changed.
   if(sky)initial.eye.set(0,-Math.sin(pitch),back?Math.cos(pitch):-Math.cos(pitch)).multiplyScalar(radius);
   return;
  }
  if(current)views.set(current,camera.position.clone());
  current=key;sky=skyStudy;
  controls.enabled=key!=='chart';
  if(!controls.enabled)return;
  const prism=key==='prism';
  initial={target:prism?new T.Vector3(-.18,.78,0):new T.Vector3(),
   eye:sky?new T.Vector3(0,-Math.sin(pitch),back?Math.cos(pitch):-Math.cos(pitch)).multiplyScalar(radius):prism?new T.Vector3(2.9,2.6,4.1):new T.Vector3(0,.22,3.3)};
  controls.minDistance=sky?.09:prism?2.15:1.36;controls.maxDistance=sky?2.4:prism?14:8;
  controls.minPolarAngle=.014;controls.maxPolarAngle=prism?Math.PI*.51:Math.PI-.014;
  controls.target.copy(initial.target);camera.position.copy(views.get(key)??initial.eye);
  controls.update();camera.updateMatrixWorld();
 }
 canvas.addEventListener('keydown',e=>{
  if(!controls.enabled)return;
  const delta=.105;
  saved.setFromVector3(camera.position.clone().sub(controls.target));
  switch(e.key){
   case 'ArrowLeft':saved.theta-=delta;break;
   case 'ArrowRight':saved.theta+=delta;break;
   case 'ArrowUp':saved.phi-=delta;break;
   case 'ArrowDown':saved.phi+=delta;break;
   case '+':case '=':saved.radius*=.88;break;
   case '-':saved.radius/=.88;break;
   case 'Home':e.preventDefault();reset();return;
   default:return;
  }
  e.preventDefault();
  camera.position.setFromSpherical(saved).add(controls.target);controls.update();
 });
 return {camera,select,reset,get skyZoom(){return sky?camera.position.distanceTo(controls.target):1;}};
}

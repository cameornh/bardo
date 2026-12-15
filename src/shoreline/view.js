import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {DX,sample} from './model.js';
import {light,surfaceVS,surfaceFS} from './shaders.js';
import {makeFrothMap,makeTexture,rocks,shells} from './props.js';
import {makeSurface} from './surface.js';
import {grains} from './grains.js';

export function makeView(renderer,f,solver,hands){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.022,340);
 const controls=new OrbitControls(camera,renderer.domElement);
 controls.mouseButtons={LEFT:null,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.ROTATE};
 controls.minDistance=.42;controls.maxDistance=9;controls.maxPolarAngle=1.495;
 controls.enableDamping=false;controls.zoomToCursor=true;
 const views=[
  [[.51,1.85,3.46],[0,.04,.81]],
  [[-.38,.91,2.35],[-.28,.13,1.47]],
  [[3.6,1.03,2.72],[0,.04,-.42]],
  [[0,6.6,1.14],[0,0,.32]],
  [[1.8,1.88,.82],[1.54,.12,1.68]],
  [[-.56,.96,2.21],[-.19,.09,.86]]
 ];
 function pose(n){
  camera.position.fromArray(views[n][0]);controls.target.fromArray(views[n][1]);controls.update();
 }
 pose(0);
 const depthCam=new T.OrthographicCamera(-6,6,5, -5,.1,32);
 const sun=new T.Vector3(.85,.68,-.46).normalize();
 depthCam.position.copy(sun).multiplyScalar(14);depthCam.lookAt(0,0,0);depthCam.updateMatrixWorld();
 const depth=new T.DepthTexture(2048,2048,T.UnsignedIntType);
 depth.compareFunction=T.LessEqualCompare;depth.magFilter=depth.minFilter=T.LinearFilter;
 const shadow=new T.WebGLRenderTarget(2048,2048,{depthTexture:depth});
 const uniforms={...solver.uniforms,sun:{value:sun},span:{value:new T.Vector2(f.w,f.d)},
  grip:{value:new T.Vector4()},frothMap:{value:makeFrothMap()},detail:{value:makeTexture()},clock:{value:0},viewport:{value:new T.Vector2()},
  stones:{value:hands.rocks.map(()=>new T.Vector3())},
  shadowVP:{value:new T.Matrix4().multiplyMatrices(depthCam.projectionMatrix,depthCam.matrixWorldInverse)},
  shadowDepth:{value:depth}};
 // Match vertices to simulation texel centres. Shading evaluates continuous
 // slopes, including the waves above the bed, in the fragment shader.
 const surface=makeSurface(renderer,f,uniforms);
 const bedGeo=new T.PlaneGeometry(f.w-DX,f.d-DX,f.nx-1,f.nz-1).rotateX(-Math.PI*.5);
 const bed=new T.Mesh(bedGeo,new T.ShaderMaterial({uniforms,defines:surface.defines,vertexShader:surfaceVS,fragmentShader:surfaceFS,side:T.DoubleSide}));
 bed.frustumCulled=false;scene.add(bed);
 const sky=new T.Mesh(new T.SphereGeometry(265,32,16),new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
  fragmentShader:light+`varying vec3 dir;void main(){gl_FragColor=vec4(sky(normalize(dir)),1.);}`}));
 scene.add(sky);
 const boulders=rocks(scene,uniforms,hands),clams=shells(scene,uniforms,surface.defines);
 const shadeScene=new T.Scene();
 for(const m of [bed,clams,...boulders.meshes]){
  const vs=m===bed?'#define SHADOW_PASS\n'+surfaceVS:m.userData.shadowVS??
  'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
  const proxy=new T.Mesh(m.geometry,new T.ShaderMaterial({uniforms:m.material.uniforms,defines:m.material.defines,vertexShader:vs,side:T.DoubleSide,
   fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}));
  proxy.matrixAutoUpdate=false;proxy.matrix=m.matrix;proxy.frustumCulled=false;shadeScene.add(proxy);
 }
 const updateGrains=grains(scene,uniforms,surface.defines);
 const brush=new T.Mesh(new T.RingGeometry(.977,1,80).rotateX(-Math.PI*.5),
  new T.MeshBasicMaterial({color:0xfffbda,transparent:true,opacity:.78,side:T.DoubleSide,depthTest:false,depthWrite:false}));
 brush.visible=false;brush.renderOrder=5;scene.add(brush);
 let resized=true;
 function resize(){
  resized=true;
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight,false);
  renderer.getDrawingBufferSize(uniforms.viewport.value);
 }
 resize();
 const cast=new T.Raycaster();
 function pick(x,y,objects=false){
  camera.updateMatrixWorld();
  cast.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},camera);
  if(objects){
   const hit=cast.intersectObjects(boulders.meshes,false)[0];
   if(hit)return {point:hit.point,rock:hands.rocks[boulders.meshes.indexOf(hit.object)]};
  }
  const {origin,direction}=cast.ray;
  if(direction.y>=-.01)return null;
  // Walk toward the first crossing, then bisect to the edited bed.
  const p=new T.Vector3(),test=t=>{
   p.copy(origin).addScaledVector(direction,t);
   return p.y<=sample(f,f.soil,p.x,p.z);
  };
  for(let t=.02;t<17;t+=.03)if(test(t)){
   let lo=t-.03,hi=t;
   for(let k=0;k<8;k++){const mid=(lo+hi)/2;if(test(mid))hi=mid;else lo=mid;}
   if(Math.abs(p.x)>f.w*.43||Math.abs(p.z)>f.d*.43)return null;
   return {point:p};
  }
  return null;
 }
 let shadowTime=-1,renderedTime=-1;
 const previousCamera=new T.Matrix4(),previousBrush=new T.Matrix4();
 let brushShown=false;
 function draw(clock){
  const u=uniforms;
  u.clock.value=clock;
  controls.target.x=T.MathUtils.clamp(controls.target.x,-4,4);
  controls.target.z=T.MathUtils.clamp(controls.target.z,-3,3);
  controls.update();
  camera.position.y=Math.max(camera.position.y,.13+sample(f,f.soil,camera.position.x,camera.position.z)+sample(f,f.water,camera.position.x,camera.position.z));
  // A paused inspection need not occupy the GPU until the user moves.
  camera.updateMatrixWorld();brush.updateMatrix();
  if(renderedTime===clock&&previousCamera.equals(camera.matrixWorld)&&
    previousBrush.equals(brush.matrix)&&brushShown===brush.visible&&!resized)return;
  previousCamera.copy(camera.matrixWorld);previousBrush.copy(brush.matrix);
  brushShown=brush.visible;renderedTime=clock;resized=false;
  if(shadowTime!==clock){
   boulders.update();updateGrains(hands);surface.update();
   const h=hands.grip;
   if(h)u.grip.value.set(h.x,h.y-.35*h.r,h.z,h.r);
   else u.grip.value.w=0;
   scene.updateMatrixWorld();
   renderer.setRenderTarget(shadow);renderer.render(shadeScene,depthCam);
   shadowTime=clock;
  }
  renderer.setRenderTarget(null);renderer.render(scene,camera);
 }
 function dispose(){
  controls.dispose();surface.dispose();shadow.dispose();uniforms.detail.value.dispose();uniforms.frothMap.value.dispose();
  for(const group of [scene,shadeScene])group.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
 }
 return {draw,pose,pick,brush,resize,dispose};
}

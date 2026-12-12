import * as T from 'three';
import {phaseTexture,photometeorGLSL} from '../src/asset-studio/photometeors.js';
import {benchSkyGLSL} from './studio-spectral-sky.js';

const samples=[...document.querySelectorAll('canvas[data-weather]')];
function showStudies(){
 let renderer;
 try{renderer=new T.WebGLRenderer({antialias:false});}catch{
  for(const canvas of samples)canvas.parentElement.hidden=true;
  document.querySelector('#backend').textContent='Showing observations. The spectral bench also has a CPU angular reference.';
  return;
 }
 const width=640,height=360,aspect=width/height;
 renderer.setSize(width,height,false);
 const u={phaseOptics:{value:phaseTexture()},aspect:{value:aspect},weather:{value:0},beam:{value:1},
  elevation:{value:0},skyZoom:{value:1},viewBasis:{value:new T.Matrix3()}};
 const mat=new T.ShaderMaterial({uniforms:u,depthWrite:false,depthTest:false,
  vertexShader:'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:photometeorGLSL+`
   varying vec2 v;uniform int weather;uniform float aspect,elevation,beam,skyZoom;uniform mat3 viewBasis;
   ${benchSkyGLSL}
   void main(){vec3 col=sky(v*vec2(aspect,1.));gl_FragColor=vec4(col/(1.+col*.55),1.);
    #include <colorspace_fragment>
   }`});
 const scene=new T.Scene(),camera=new T.Camera(),mesh=new T.Mesh(new T.PlaneGeometry(2,2),mat);
 mesh.frustumCulled=false;scene.add(mesh);
 for(const canvas of samples){
  const w=Number(canvas.dataset.weather),back=w<2;
  const elevation=(back?9:w===4?33:28)*Math.PI/180;
  const pitch=back?.19:elevation;
  camera.position.set(0,0,0);
  camera.lookAt(0,Math.sin(pitch),(back?-1:1)*Math.cos(pitch));
  camera.updateMatrixWorld();u.viewBasis.value.setFromMatrix4(camera.matrixWorld);
  u.weather.value=w;u.elevation.value=elevation;
  u.skyZoom.value=[1.16,1.03,.19,.23,.80][w];
  renderer.render(scene,camera);
  canvas.width=width;canvas.height=height;
  canvas.getContext('2d').drawImage(renderer.domElement,0,0);
 }
 mesh.geometry.dispose();mat.dispose();renderer.dispose();
}
showStudies();

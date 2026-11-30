import {Mesh,PlaneGeometry,ShaderMaterial} from 'three';

// The workplane converges to this same linear colour at grazing angles.
export const studioHorizon='vec3(.26,.285,.30)';
export function sculptBackdrop(camera){
 const material=new ShaderMaterial({
  depthWrite:false,depthTest:false,uniforms:{cameraWorld:{value:camera.matrixWorld}},
  vertexShader:`varying vec3 ray;uniform mat4 cameraWorld;
   void main(){ray=mat3(cameraWorld)*vec3(position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.);
   gl_Position=vec4(position.xy,1.,1.);}`,
  fragmentShader:`varying vec3 ray;void main(){
   float up=smoothstep(0.,.85,normalize(ray).y);
   gl_FragColor=vec4(mix(${studioHorizon},vec3(.07,.105,.15),up),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 });
 const mesh=new Mesh(new PlaneGeometry(2,2),material);
 mesh.frustumCulled=false;mesh.renderOrder=-10000;mesh.visible=false;
 return mesh;
}

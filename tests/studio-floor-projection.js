import * as THREE from 'three';
import {groundSurface} from '../src/asset-studio/ground-surface.js';
import {vertexGrid} from '../src/asset-studio/vertex-wobble.js';

// Keep the specimen stationary. Only the ground shader sees the grid, so
// any missing specimen pixels must come from the floor's depth.
export function checkFloorProjection(){
 const width=320,height=240,renderer=new THREE.WebGLRenderer({canvas:new OffscreenCanvas(width,height)});
 const target=new THREE.WebGLRenderTarget(width,height);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(48,width/height,.03,10000);
 const grid={value:null},groundMaterial=new THREE.ShaderMaterial({uniforms:{vertexGrid:grid}});
 const view={groundMaterial,uniforms:{vertexGrid:grid},oceanView:{uniforms:{}},sandView:{}};
 const relief=groundSurface(view,'');
 groundMaterial.fragmentShader='void main(){gl_FragColor=vec4(0.,0.,0.,1.);}';
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(19970,19970),groundMaterial);
 floor.rotation.x=-Math.PI/2;
 const stock=new THREE.Mesh(new THREE.BoxGeometry(1,1.36,.9),new THREE.MeshBasicMaterial({color:0xffffff}));
 stock.position.y=.72;
 scene.add(floor,stock);
 const pixels=new Uint8Array(width*height*4);
 function coverage(rows,strength){
  grid.value=vertexGrid(width/height,rows,strength);
  renderer.render(scene,camera);
  renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
  let visible=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i]>128)visible++;
  return visible;
 }
 try{
  renderer.setRenderTarget(target);
  const counts=[];
  for(const xyz of [[0,1,3.5],[1.8,2.3,3],[2.95,.7,1.2]]){
   camera.position.set(...xyz);camera.lookAt(0,1,0);
   const base=coverage(280,0);
   if(!base)throw Error('Empty floor control');
   for(const rows of [60,120,280,540]){
    const visible=coverage(rows,1);
    if(base!==visible)throw Error('Flat floor changed visible area by '+(visible-base)+' pixels at '+rows+' rows');
   }
   counts.push(base);
  }
  return {counts,comparisons:counts.length*4};
 }finally{
  for(const mesh of [floor,stock]){mesh.geometry.dispose();mesh.material.dispose();}
  relief.dispose();view.finishMap.texture.dispose();target.dispose();renderer.dispose();
 }
}

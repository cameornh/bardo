import * as T from 'three';
import {waveDensity,waveDensityGLSL,waveSaturation} from '../src/asset-studio/lenticular-cloud.js';

const canvas=document.querySelector('#section'),status=document.querySelector('#backend');
const width=canvas.width,height=canvas.height,sat=waveSaturation(650,.8);
const reference=new Uint8ClampedArray(width*height*4);
for(let j=0;j<height;j++)for(let i=0;i<width;i++){
 const x=4.8*((i+.5)/width-.5),y=1.8*((j+.5)/height-.5);
 const v=Math.round(255*waveDensity(x,y,0,sat));
 reference.set([v,v,v,255],4*(j*width+i));
}
let renderer,material,target,geometry;
try{
 renderer=new T.WebGLRenderer({antialias:false});
 material=new T.ShaderMaterial({
  uniforms:{saturation:{value:sat},size:{value:new T.Vector2(width,height)}},
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform float saturation;uniform vec2 size;${waveDensityGLSL}
   void main(){vec2 p=(gl_FragCoord.xy/size-.5)*vec2(4.8,1.8);
   gl_FragColor=vec4(vec3(waveDensity(vec3(p,0.),saturation)),1.);}`
 });
 target=new T.WebGLRenderTarget(width,height);
 geometry=new T.PlaneGeometry(2,2);
 const scene=new T.Scene();scene.add(new T.Mesh(geometry,material));
 renderer.setRenderTarget(target);renderer.render(scene,new T.Camera());
 const rgba=new Uint8Array(reference.length);renderer.readRenderTargetPixels(target,0,0,width,height,rgba);
 let error=0;for(let i=0;i<rgba.length;i+=4)error=Math.max(error,Math.abs(rgba[i]-reference[i]));
 status.textContent='WebGL 2 · '+(width*height).toLocaleString('en-US')+' density samples · maximum error '+error+'/255'+(error>1?' · failed':' · passed');
 if(error<=1)reference.set(rgba);
}catch{
 status.textContent='CPU reference cross-section · WebGL 2 comparison unavailable';
}finally{target?.dispose();geometry?.dispose();material?.dispose();renderer?.dispose();renderer?.forceContextLoss();}
const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(width,height);
for(let j=0;j<height;j++)pixels.data.set(reference.subarray(j*width*4,(j+1)*width*4),(height-1-j)*width*4);
ctx.putImageData(pixels,0,0);

// Run checkMaskRelief() in the local preview. Sample the production
// solid without the stone shader, lighting, pupils or separate teeth.
import {seaSurfaceGLSL} from '../src/asset-studio/night-life/sea-surface.js';
import {maskProfile} from '../src/asset-studio/night-life/subtidal.js';
import {portraits} from '../tools/asset-studio/giltjaw-gallery.mjs';

// Analytic half chord of the narrow end of the passage. The upper
// arch is elliptical, the lower floor is a fourth-order superellipse.
export function aperture(z){
 const t=(z+.057)/.045;
 if(Math.abs(t)>=1)return 0;
 return (.029-.014*t-.046*.175)*Math.sqrt(1-t**(t<0?4:2));
}

const step=.004,N=149,X=99,plane=N*N;
const mid=Math.floor(N/2),depth=Math.floor(X/2);
// Each X section is one square of an 11 by 9 atlas.
function inspect(bytes){
 const solid=new Uint8Array(X*plane),projected=new Uint8Array(plane);
 let count=0,front=0,root=-1;
 for(let x=0;x<X;x++)for(let z=0;z<N;z++)for(let y=0;y<N;y++){
  const i=z*N+y,k=4*((Math.floor(x/11)*N+z)*11*N+(x%11)*N+y);
  if(!bytes[k])continue;
  if(!x||x===X-1||!z||z===N-1||!y||y===N-1)throw Error('Clipped sample');
  root=x*plane+i;
  solid[root]=projected[i]=1;
  count++;
  // Above and in front of the brow. Only the carved figure should
  // reach this plane, and it must join the rest of the solid.
  if((x-depth)*step>.140 && (z-mid)*step>.13)front++;
 }
 if(front<10)throw Error('Missing raised crest');
 const queue=new Int32Array(count);
 queue[0]=root;
 solid[root]=0;
 let size=1;
 const offsets=[-plane,plane,-N,N,-1,1];
 for(let i=0;i<size;i++)for(const offset of offsets){
  const j=queue[i]+offset;
  if(!solid[j])continue;
  solid[j]=0;
  queue[size++]=j;
 }
 if(size!==count)throw Error('Detached mask volume '+(count-size)+' of '+count);
 let error=0;
 // A centre ray must pass through the entire skull, and moving
 // sideways in either direction must encounter just one wall.
 for(let z=-28;z<=0;z++){
  const expected=aperture(z*step);
  for(const side of [-1,1]){
   let half=0;
   let wall=false;
   for(let y=0;y<=10;y++){
    if(projected[(z+mid)*N+mid+side*y])wall=true;
    else if(wall)throw Error('Split nasal aperture');
    else half+=step;
   }
   // The back of a short skull can stop in front of the narrowest
   // section. Allow two cells for that flare and the sampled boundary.
   error=Math.max(error,Math.abs(half-expected));
  }
 }
 if(error>step*2)throw Error('Unexpected nasal chord error '+error);
 return {count,front,error};
}

export function checkMaskRelief(samples=portraits){
 const canvas=new OffscreenCanvas(11*N,9*N);
 const gl=canvas.getContext('webgl2',{antialias:false});
 if(!gl)throw Error('WebGL 2 unavailable');
 const program=gl.createProgram();
 function stage(type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);
  gl.deleteShader(shader);
 }
 stage(gl.VERTEX_SHADER,`void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
 }`);
 stage(gl.FRAGMENT_SHADER,seaSurfaceGLSL+`
  uniform vec4 frame,eye;
  uniform float design;
  out vec4 result;
  void main(){
   ivec2 pixel=ivec2(gl_FragCoord.xy);
   ivec2 tile=pixel/${N};
   vec3 p=vec3(11*tile.y+tile.x-${depth},pixel%${N}-${mid})*${step};
   vec3 f;
   float d=maskField(p,vec3(1.,design,1.),frame,eye,f);
   result=vec4(float(d<=0.),0.,0.,1.);
  }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const bytes=new Uint8Array(canvas.width*canvas.height*4);
 const measurements=samples.map(({name,rank})=>{
  const m=maskProfile(rank);
  gl.uniform4fv(gl.getUniformLocation(program,'frame'),[m.span,m.chin,m.rise,m.toothSpan]);
  gl.uniform4fv(gl.getUniformLocation(program,'eye'),m.sockets);
  gl.uniform1f(gl.getUniformLocation(program,'design'),m.design);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  if(gl.getError()||gl.isContextLost())throw Error('WebGL readback failed');
  try{return inspect(bytes)}catch(e){throw Error(name+' · '+e.message)}
 });
 gl.deleteProgram(program);
 return {backend:'WebGL 2',masks:measurements.length,step,
  maxError:Math.max(...measurements.map(m=>m.error)),minimumCrest:Math.min(...measurements.map(m=>m.front))};
}

// Import checkVolumeTransport from the local preview to compare the
// production material solver, ray traversal and face normals on WebGL 2.
import {dielectric,volumeTransport} from '../src/asset-studio/volume-transport.js';
import {seaSurfaceGLSL} from '../src/asset-studio/night-life/sea-surface.js';
import {maskProfile} from '../src/asset-studio/night-life/subtidal.js';

function sample(gl,width,source,bind){
 const program=gl.createProgram();
 function stage(type,text){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+text);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);
  gl.deleteShader(shader);
 }
 stage(gl.VERTEX_SHADER,`void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
 }`);
 stage(gl.FRAGMENT_SHADER,'out vec4 result;\n'+source);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.viewport(0,0,width,1);
 gl.useProgram(program);
 bind?.(name=>gl.getUniformLocation(program,name));
 gl.disable(gl.DITHER);
 gl.drawArrays(gl.TRIANGLES,0,3);
 const out=new Uint8Array(4*width);
 gl.readPixels(0,0,width,1,gl.RGBA,gl.UNSIGNED_BYTE,out);
 gl.deleteProgram(program);
 if(gl.getError()||gl.isContextLost())throw Error('WebGL readback failed');
 return out;
}

export function checkVolumeTransport(){
 const gl=new OffscreenCanvas(256,1).getContext('webgl2',{antialias:false});
 if(!gl)throw Error('WebGL 2 unavailable');
 const inputs=[],expected=[];
 for(const [a,s,g] of [[0,0,0],[.1,.004,0],[15,70,.32],[12,80,.35],[0,52,0],[85,0,0]]){
  for(const length of [.003,.018,.19])for(const [ratio,cos] of [[1,.17],[1/1.52,.58],[1.333/1.36,.92],[1.52,.36]]){
   const f=dielectric(cos,ratio),b=dielectric(f.cosine,1/ratio);
   const w=volumeTransport(length,a,s,g,f.reflection,b.reflection);
   inputs.push([length,a,s,g,ratio,cos]);
   expected.push(w.reflection,w.direct,w.front,w.rear);
  }
 }
 const bytes=sample(gl,inputs.length,'#define THIN_TISSUE\n'+seaSurfaceGLSL+`
 uniform vec4 coeff[${inputs.length}];
 uniform vec2 interfaceData[${inputs.length}];
 void main(){
  int i=int(gl_FragCoord.x);
  vec4 m=coeff[i];
  float eta=interfaceData[i].x,c=interfaceData[i].y;
  vec3 t=refract(vec3(sqrt(1.-c*c),0.,-c),vec3(0,0,1),eta);
  Transport w=transportSlab(m.x,vec3(m.y),vec3(m.z),m.w,vec3(interfaceF(c,eta)),interfaceF(t.z,1./eta));
  result=vec4(w.reflection.x,w.direct.x,w.front.x,w.rear.x);
 }`,loc=>{
  gl.uniform4fv(loc('coeff[0]'),inputs.flatMap(v=>v.slice(0,4)));
  gl.uniform2fv(loc('interfaceData[0]'),inputs.flatMap(v=>v.slice(4)));
 });
 const error=Math.max(...expected.map((x,i)=>Math.abs(x-bytes[i]/255)));
 if(error>2/255)throw Error('Transport error '+error);

 // Follow the same off-axis ray through a hollow bell, at matched
 // index, in water, in air, and stopped just beyond the first wall.
 const paths=sample(gl,4,'#define THIN_TISSUE\n'+seaSurfaceGLSL+`
 void main(){
  int i=int(gl_FragCoord.x);
  float eta=i==0?1.:i==2?1./1.36:1.333/1.36;
  WallPath p=traceWall(vec3(.12,.4,.086),vec3(0,-1,0),i==3?.053:.166,
    vec4(.166,0.,.166,-18.),vec4(.0525/.166,92,1.,0.),eta);
  result=vec4(p.ray.x*8.+.5,p.ray.z*8.+.5,p.travel*50.,p.entry);
 }`);
 if(paths[0]!==128||paths[1]!==128||paths[3]||!paths[2]||paths[14]>=paths[6]||
    Math.abs(paths[5]-128)<2||Math.abs(paths[9]-128)<=Math.abs(paths[5]-128))throw Error('Unexpected wall paths '+paths);

 const m=maskProfile(.49);
 const strip=sample(gl,256,seaSurfaceGLSL+`
 uniform vec4 frame,eye;
 void main(){
  vec3 p=vec3(.12,(gl_FragCoord.x-128.)*.00046,-.119);
  vec3 n=chipNormal(p,frame,eye,5.88);
  maskInlay(p,frame,eye,5.88,.00046,n,vec3(.087,.584,.534));
  result=vec4(.5+.5*n,1.);
 }`,loc=>{
  gl.uniform4fv(loc('frame'),[m.span,m.chin,m.rise,m.toothSpan]);
  gl.uniform4fv(loc('eye'),m.sockets);
 });
 const normals=new Uint32Array(strip.buffer);
 const flat=normals.reduce((sum,n,i)=>sum+Number(i>0&&n===normals[i-1]),0);
 const facets=new Set(normals).size;
 if(flat<120||facets<12)throw Error('Missing planar facets '+[flat,facets]);
 return {backend:'WebGL 2',bands:inputs.length,error,paths:Array.from(paths),flat,facets};
}

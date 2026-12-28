import {projectionGLSL,snapClip,vertexGrid} from '../src/asset-studio/vertex-wobble.js';

// Run from the local preview with import('/tests/studio-vertex-wobble.js').then(m=>m.checkVertexWobble()).
// Read the actual clip coordinates before rasterization, including off-screen vertices.
export function checkVertexWobble(){
 const gl=new OffscreenCanvas(1,1).getContext('webgl2');
 if(!gl)throw Error('WebGL2 required for the projection check');
 const program=gl.createProgram();
 function shader(type,source){
  const s=gl.createShader(type);
  gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+source);
  gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
  gl.deleteShader(s);
 }
 shader(gl.VERTEX_SHADER,'#define varying out\n'+projectionGLSL({vertexGrid:true},true)+`
  layout(location=0) in vec4 point;
  out vec4 snapped;
  void main(){snapped=rasterClip(point);gl_Position=snapped;}`);
 shader(gl.FRAGMENT_SHADER,'out vec4 color;void main(){color=vec4(0.);}');
 gl.transformFeedbackVaryings(program,['snapped','rasterDelta'],gl.INTERLEAVED_ATTRIBS);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const points=[];
 for(const w of [-1,0,.0625,1,8,256]){
  for(const x of [-1.2,-.606,-.125,-.004,0,.00390625,.004,.142,.35,.83,1.03])
   points.push(x*w,.375*w,.82*w,w);
 }
 const src=new Float32Array(points),dst=new Float32Array(src.length/4*6);
 const input=gl.createBuffer(),output=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,input);
 gl.bufferData(gl.ARRAY_BUFFER,src,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);
 gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
 gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,output);
 gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,dst.byteLength,gl.STREAM_READ);
 gl.enable(gl.RASTERIZER_DISCARD);
 let count=0,maxNdcError=0,maxRayError=0;
 const location=gl.getUniformLocation(program,'vertexGrid');
 for(const grid of [vertexGrid(2,128,1),vertexGrid(16/9,240,.85),vertexGrid(.64,155,1),vertexGrid(1,120,0)]){
  gl.uniform3fv(location,grid);
  gl.beginTransformFeedback(gl.POINTS);
  gl.drawArrays(gl.POINTS,0,src.length/4);
  gl.endTransformFeedback();
  gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,dst);
  if(gl.getError()!==gl.NO_ERROR)throw Error('Projection readback failed');
  for(let i=0,k=0;i<src.length;i+=4,k+=6){
   const p=src.subarray(i,i+4),expected=snapClip(p,grid);
   for(let j=0;j<4;j++){
    const diff=Math.abs(dst[k+j]-expected[j]);
    const invariant=j>=2||!grid[2]||p[3]<=0;
    const error=invariant?diff:diff/p[3];
    if(!(error<=(invariant?0:5e-7)))throw Error(`Projection mismatch at ${p} with grid ${grid} axis ${j}, error ${error}`);
    maxNdcError=Math.max(maxNdcError,error);
    if(j>=2)continue;
    // A translated footprint must still intersect its original tangent plane.
    const shift=dst[k+4+j];
    const rayError=invariant?Math.abs(shift):Math.abs((dst[k+j]-p[j])/p[3]-shift);
    if(!(rayError<=(invariant?0:5e-7)))throw Error(`Ray mismatch at ${p} with grid ${grid}`);
    maxRayError=Math.max(maxRayError,rayError);
   }
   count++;
  }
 }
 gl.deleteProgram(program);gl.deleteBuffer(input);gl.deleteBuffer(output);
 return {backend:'WebGL2 transform feedback',count,maxNdcError,maxRayError};
}

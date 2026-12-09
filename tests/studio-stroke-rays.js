import {Vector3,Matrix4,Group} from 'three';
import {bindSolids,strokeUniforms,solidRayGLSL} from '../src/asset-studio/optic-strokes.js';
import {opticalHit,polishedShape,transformedOptic} from '../src/asset-studio/polished-shapes.js';

const report=document.querySelector('pre');
const parts=['box','sphere'].map((type,i)=>{
 const object=new Group();new Group().add(object);
 object.rotation.set(.22,-.35,.2);
 object.position.set(i-.5,.1,-.5*i);
 object.scale.set(1,1.2,.94);
 const shape=polishedShape([{shape:type,position:[.04,0,0],size:[.48,.5,.33],mode:'add'}]);
 return {object,shape,material:{color:'#ffffff',emission:0}};
});
const u=strokeUniforms();
bindSolids(u,parts);
const solids=parts.map(p=>transformedOptic(p.shape,new Matrix4().copy(p.object.matrixWorld)));
const rays=[],expected=[];
for(let i=0;i<512;i++){
 const p=new Vector3((i%32-15.5)*.08,(Math.floor(i/32)-7.5)*.12,2);
 const d=new Vector3(.03,.025,-1).normalize();
 rays.push(...p.toArray(),...d.toArray());
 const hit=solids.map(s=>opticalHit(s,p,d)).filter(Boolean).sort((a,b)=>a.t-b.t)[0];
 expected.push(...(hit?[hit.t,...hit.normal.toArray()]:[-1,0,0,0]));
}
const gl=document.createElement('canvas').getContext('webgl2');
function check(){
 if(!gl)return 'CPU reference only · '+expected.length/4+' rays';
 const program=gl.createProgram();
 function compile(type,body){
  const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+body);
  gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
 }
 compile(gl.VERTEX_SHADER,solidRayGLSL+`
  layout(location=0) in vec3 origin;
  layout(location=1) in vec3 direction;
  out vec4 result;
  void main(){
   vec3 color,n;
   float t=solidHit(origin,direction,color,n);
   result=t<1e7?vec4(t,n):vec4(-1.,0.,0.,0.);
   gl_Position=vec4(0.,0.,0.,1.);
  }`);
 compile(gl.FRAGMENT_SHADER,'out vec4 pixel;void main(){pixel=vec4(1.);}');
 gl.transformFeedbackVaryings(program,['result'],gl.INTERLEAVED_ATTRIBS);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 gl.uniform1i(gl.getUniformLocation(program,'solidCount'),parts.length);
 gl.uniformMatrix4fv(gl.getUniformLocation(program,'solidSpace[0]'),false,u.solidSpace.value.flatMap(m=>m.elements));
 gl.uniform4fv(gl.getUniformLocation(program,'solidTint[0]'),u.solidTint.value.flatMap(c=>c.toArray()));
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(rays),gl.STATIC_DRAW);
 for(let i=0;i<2;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
 }
 const output=new Float32Array(expected.length);
 gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,gl.createBuffer());
 gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,output.byteLength,gl.STREAM_READ);
 gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);
 gl.drawArrays(gl.POINTS,0,output.length/4);gl.endTransformFeedback();
 gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,output);
 const peak=Math.max(...expected.map((x,i)=>Math.abs(x-output[i])));
 if(!(peak<.0002))throw Error('GPU and CPU ray disagreement · '+peak);
 return 'Passed · WebGL 2 and CPU · '+output.length/4+' rays · maximum distance or normal error '+peak.toExponential(3);
}
try{report.textContent=check();}catch(e){report.textContent=e.message;throw e;}

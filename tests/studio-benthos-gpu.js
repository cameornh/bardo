import {benthicPoseGLSL} from '../src/asset-studio/coastal-benthos.js';

// Compare the production vertex transform against independent CPU evaluations
// at the holdfast and crown, including transitions hidden by the drawing pass.
const root=[2,-1,3], offset=[.07,.16,-.02], heading=[.8,.6],wave=[.4,-.2,.9,.25];
const traits=[1.19,2.32,3.46,4.55,5.38,6.38];
const samples=traits.flatMap(kind=>[[0,0,0,kind],[...offset,kind]]);
function reference(mark,day,amplitude){
 const k=Math.floor(mark[3]),trait=mark[3]-k;
 const smooth=(lo,hi,x)=>{const v=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return v*v*(3-2*v);};
 let size=1,flex=.18;
 if(k===1){
  const summer=.5+.5*Math.cos((day-221)*.017214),age=(day*5/365+trait)%1;
  size=(.58+.42*summer)*(.31+.69*smooth(0,.28,age)*(1-smooth(.72,1,age)));flex=.80;
 }else if(k===2){
  const age=(day-148-trait*46+365)%365;
  size=smooth(0,72,age)*(1-smooth(177,260,age));
 }else if(k===4){
  const age=(day*2/365+trait)%1;
  size=.64+.36*smooth(0,.44,age)*(1-smooth(.78,1,age));flex=.42;
 }else if(k===5||k===6){
  const age=day-120-trait*32;flex=.28;
  size=k===5?smooth(-7,2,age)*(1-smooth(7,21,age)):smooth(9,39,age)*(1-smooth(54,76,age));
 }
 if(size<.035)return [0,0,0,0];
 const u=Math.cos(root[0]*wave[0]+root[2]*wave[1]+wave[2])*amplitude*Math.exp(-Math.hypot(wave[0],wave[1]));
 const shear=mark[1]*size*flex*u/(.36+Math.abs(u));
 return [root[0]+size*mark[0]+heading[0]*shear,root[1]+size*mark[1],root[2]+size*mark[2]+heading[1]*shear,1];
}
function check(){
 const gl=document.createElement('canvas').getContext('webgl2');
 if(!gl)throw Error('WebGL 2 unavailable');
 const shader=(type,body)=>{
  const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+body);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
 };
 const vs=shader(gl.VERTEX_SHADER,benthicPoseGLSL.replace('attribute vec4','in vec4')+
  'out vec4 result; void main(){vec3 p=vec3(2.,-1.,3.)+benthicStroke.xyz,a=vec3(1),b=a,c=a,t=a;bool visible=poseBenthos(p,a,b,c,t,1.);result=visible?vec4(p,1):vec4(0);gl_Position=vec4(0,0,0,1); }');
 const fs=shader(gl.FRAGMENT_SHADER,'out vec4 col; void main(){col=vec4(0);}');
 const prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.transformFeedbackVaryings(prog,['result'],gl.INTERLEAVED_ATTRIBS);gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);
 const input=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,input);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(samples.flat()),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(prog,'benthicStroke');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);
 const out=gl.createBuffer(),data=new Float32Array(samples.length*4);
 gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,out);gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,data.byteLength,gl.STREAM_READ);
 gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
 const u=name=>gl.getUniformLocation(prog,name);
 gl.uniform2fv(u('benthicHeading'),heading);gl.enable(gl.RASTERIZER_DISCARD);
 let maxError=0,cases=0;
 for(const day of [20,135,178,225,312])for(const amplitude of [0,.25]){
  gl.uniform1f(u('benthicDay'),day);gl.uniform4f(u('benthicWaveA'),wave[0],wave[1],wave[2],amplitude);
  gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,samples.length);gl.endTransformFeedback();
  gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,data);
  for(const [i,s] of samples.entries()){
   const expected=reference(s,day,amplitude);
   for(let k=0;k<4;k++)maxError=Math.max(maxError,Math.abs(data[i*4+k]-expected[k]));
   cases++;
  }
 }
 gl.disable(gl.RASTERIZER_DISCARD);gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
 const error=gl.getError();
 gl.deleteBuffer(input);gl.deleteBuffer(out);gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);
 return {pass:error===0 && maxError<.00001,cases,maxErrorMetres:maxError,graphicsError:error};
}
document.querySelector('#check').onclick=function(){
 this.disabled=true;
 try{document.querySelector('#result').textContent=JSON.stringify(check(),null,2);}
 catch(e){document.querySelector('#result').textContent=e.stack;}
};

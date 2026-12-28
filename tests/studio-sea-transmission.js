// Run checkTransmission() from the local preview. At zero phase a ray
// through the axis crosses two walls of known thickness or a solid stalk.
import {seaSurfaceGLSL} from '../src/asset-studio/night-life/sea-surface.js';

function smooth(lo,hi,x){
 const u=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
 return u*u*(3-2*u);
}

function chord(z){
 if(z===0){
  // Bell equator, looking along the lateral axis at rest.
  const fold=1+.34*Math.cos(.74)+.16*Math.cos(4*.74);
  const hem=-.434-.03*fold-.026;
  return 2*(.017+.024*smooth(-.34,.48,0)+.003*fold*(1-smooth(-.47,.18,0))+.01*Math.exp(58*hem));
 }
 if(z<.23)return 2*(.068+.071*Math.exp(-14*z));
 // Cup, looking along the longitudinal axis below both lips.
 const flute=Math.cos(1.6*z)+.12*Math.cos(2.7*z);
 const base=.011+.047*(1-smooth(.37,.91,z));
 return [-1,1].reduce((total,side)=>{
  const top=.913+side*.037*Math.cos(.62)+.031*flute;
  return total+2*(base+.007*Math.exp(-38*(top-z)));
 },0);
}

export function samples(){
 return [0,.18,.64,.82].flatMap(z=>[0,.5,1,1.5].map(factor=>{
  const span=(z?.184:.166)*(factor||1);
  const extinction=factor?(z?85:92):0;
  return {z,span,extinction,expected:1-Math.exp(-extinction*span*chord(z))};
 }));
}

export function checkTransmission(){
 const input=samples();
 const gl=new OffscreenCanvas(input.length,1).getContext('webgl2',{antialias:false});
 if(!gl)throw Error('WebGL 2 unavailable');
 const program=gl.createProgram();
 function shader(type,body){
  const s=gl.createShader(type);
  gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+body);
  gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
 }
 shader(gl.VERTEX_SHADER,`void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
 }`);
 shader(gl.FRAGMENT_SHADER,'#define THIN_TISSUE\n'+seaSurfaceGLSL+`
  uniform vec3 cases[${input.length}];
  out vec4 col;
  void main(){
   vec3 trial=cases[int(gl_FragCoord.x)];
   bool cup=trial.x>0.;
   vec3 axis=cup?vec3(1,0,0):vec3(0,1,0);
   vec4 tag=vec4(trial.y,0.,trial.y,cup?-15.:-18.);
   vec4 frame=vec4(.0525/.166,trial.z,1.,0.);
   vec3 p=.5*axis+vec3(0,0,cup?trial.x-.5:0.);
   float alpha=tissueOpacity(p,axis,1.,tag,frame);
   col=vec4(alpha,0.,0.,1.);
  }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 gl.uniform3fv(gl.getUniformLocation(program,'cases[0]'),input.flatMap(t=>[t.z,t.span,t.extinction]));
 gl.disable(gl.DITHER);
 gl.drawArrays(gl.TRIANGLES,0,3);
 const bytes=new Uint8Array(4*input.length);
 gl.readPixels(0,0,input.length,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
 const error=Math.max(...input.map((t,i)=>Math.abs(t.expected-bytes[4*i]/255)));
 if(error>2/255)throw Error('Transmission error '+error);
 return {backend:'WebGL 2',rays:input.length,error};
}

import {ROOM} from '../asset-studio/material-air.js';
import {sootRGB} from '../asset-studio/fire-spectrum.js';

// Front elevation, orthographic camera. The cell kernel is isotropic plus
// a rank-one stretch along the 3D flow during exposure. Project J C Jᵀ,
// factor the resulting 2×2 covariance and preserve its integrated weight.
const vertex=`#version 300 es
layout(location=0) in vec2 center;
layout(location=1) in vec3 sweep;
layout(location=2) in vec4 lightDepth;
layout(location=3) in vec3 gradient;
layout(location=4) in float variance;
uniform vec2 extent;
out vec2 uv;
flat out vec4 source;
flat out vec3 scatter;
void main(){
 vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
 uv=6.*corner-3.;
 mat3 C=mat3(variance)+outerProduct(sweep,sweep);
 mat3x2 J=mat3x2(1.,0.,0.,1.,0.,0.);
 mat2 S=J*C*transpose(J);
 float a=sqrt(S[0][0]),b=S[0][1]/a,c=sqrt(S[1][1]-b*b);
 gl_Position=vec4(2.*(center+mat2(a,b,0.,c)*uv)/extent-1.,0.,1.);
 source=lightDepth*(.159155/(a*c));
 // First-order SH ambient light. Smoke density gradients orient the
 // diffuse lobe, with an isotropic limit inside a uniform cloud.
 vec3 n=gradient/max(1.e-7,length(gradient));
 scatter=.282095*vec3(1.32,1.48,1.64)+.488603*(n.y*vec3(.37,.43,.49)-n.x*vec3(.12)+n.z*vec3(.18));
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
flat in vec4 source;
flat in vec3 scatter;
out vec4 color;
void main(){
 float k=exp(-.5*dot(uv,uv));
 float alpha=1.-exp(-source.a*k);
 color=vec4(scatter*alpha+source.rgb*k*(1.-.5*alpha),alpha);
}`;

function link(gl,vertex,fragment){
 const program=gl.createProgram();
 for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,code);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 return program;
}

// Faint smoke accumulates over the whole depth. Rounding each individual
// contribution to an 8-bit canvas leaves a visible grid in the dilute gas.
function exposure(gl,canvas){
 if(!gl.getExtension('EXT_color_buffer_float'))return;
 const present=link(gl,`#version 300 es
 void main(){
   gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,0.,1.);
 }`,`#version 300 es
 precision highp float;
 uniform sampler2D image;
 out vec4 color;
 void main(){
   vec3 c=texelFetch(image,ivec2(gl_FragCoord.xy),0).rgb;
   color=vec4(1.-exp(-c),1.);
 }`);
 const fbo=gl.createFramebuffer(),tex=gl.createTexture();
 gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,canvas.width,canvas.height);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return;
 return {fbo,present};
}
export function createPlume(canvas){
 const gl=canvas.getContext('webgl2',{antialias:false,alpha:false});
 if(!gl)return null;
 const program=link(gl,vertex,fragment),hdr=exposure(gl,canvas);
 const vao=gl.createVertexArray();
 gl.bindVertexArray(vao);
 const extent=gl.getUniformLocation(program,'extent');
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 let offset=0;
 for(const [i,n] of [2,3,4,3,1].entries()){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,52,offset*4);
  gl.vertexAttribDivisor(i,1);offset+=n;
 }
 gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 let data=new Float32Array(0);
 return (box,samples)=>{
  const {grid:g,energy,capacity,smoke,power}=box;
  const [nx,ny]=g.shape,[dx,dy,dz]=g.stride;
  if(data.length<13*(g.cells.length+5200))data=new Float32Array(13*(g.cells.length+5200));
  let i=0;
  // Grid cells are already back-to-front. Their heat and emission come
  // from oxidation and cooling, with no age or trajectory assigned.
  for(const k of g.cells){
   const K=ROOM+energy[k]/capacity,tau=2750*smoke[k]/(g.h*g.h);
   if(tau<.003&&power[k]<.1&&K<720)continue;
   const x=k%dy-.5,y=Math.floor(k/dy)%(ny+2)-.5;
   const glow=Math.max(0,(K-650)/1000);
   const brightness=.00063*power[k]+glow**2.8*(1-Math.exp(-6*tau))*1.9;
   const rgb=brightness>0?sootRGB(Math.max(900,K+220)):null;
   const n=samples.count[k],cover=1/(.55+n);
   // As a quadrature point diffuses, integrate the same weight over
   // a wider kernel. A base kernel covers cells with no recent samples.
   let j=-1;
   for(let sample=0;sample<=n;sample++){
    const m=samples.markers[j],weight=cover*(m?1:.55);
    data[i++]=m?m.x:x;data[i++]=m?m.y:y;
    for(let a=0;a<3;a++)data[i++]=.11*(g.v[a][k]+g.v[a][k-g.stride[a]]);
    for(let a=0;a<3;a++)data[i++]=rgb?Math.sqrt(rgb[a])*brightness*weight:0;
    data[i++]=tau*weight;
    data[i++]=smoke[k-dx]-smoke[k+dx];data[i++]=smoke[k-dy]-smoke[k+dy];data[i++]=smoke[k-dz]-smoke[k+dz];
    data[i++]=m ? .027+.11*m.age : .37;
    j=m?m.next:samples.head[k];
   }
  }
  gl.useProgram(program);gl.bindVertexArray(vao);gl.enable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER,hdr?.fbo??null);
  gl.clearColor(.065,.099,.134,1);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(extent,nx,ny);gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,i),gl.DYNAMIC_DRAW);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,i/13);
  if(hdr){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.BLEND);
   gl.bindVertexArray(null);gl.useProgram(hdr.present);gl.drawArrays(gl.TRIANGLES,0,3);
  }
 };
}

import * as T from 'three';

// Resample the free surface, never just the depth. Near a puddle a dry
// neighbour is evidence about the bank, not a measurement of water level.
// A compact quadratic spline preserves planar slopes and is C1 at joins.
const reconstruct=`
uniform sampler2D soil,water;
uniform vec2 span;
uniform vec3 stones[5];
vec3 weights(float t){
 return vec3(.5*(.5-t)*(.5-t),.75-t*t,.5*(.5+t)*(.5+t));
}
void main(){
 ivec2 size=textureSize(soil,0);
 vec2 uv=gl_FragCoord.xy/(2.*vec2(size));
 vec2 x=uv*vec2(size)-.5;
 ivec2 p=ivec2(floor(x+.5));
 vec2 d=x-vec2(p);
 vec3 a=weights(d.x),b=weights(d.y);
 float bed=0.,sum=0.,level=0.,foam=0.,pore=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  ivec2 c=clamp(p+ivec2(i,j),ivec2(0),size-1);
  vec4 s=texelFetch(soil,c,0);
  float h=texelFetch(water,c,0).x,w=a[i+1]*b[j+1];
  float mass=w*smoothstep(.00008,.0012,h);
  bed+=s.x*w;pore+=s.y*w;foam+=s.z*w;
  level+=(s.x+h)*mass;sum+=mass;
 }
 float contact=0.;
 for(int i=0;i<5;i++){
  vec3 r=stones[i];
  contact=max(contact,1.-smoothstep(.96,1.1,length((uv-.5)*span-r.xy)/r.z));
 }
 // Continue the free surface under overhanging rock. Displaced water
 // must not create a bright ring just outside the collision footprint.
 // Keep a small signed distance outside the shoreline. Clipping each
 // texel before filtering turns the wet outline into a staircase.
 float delta=level/max(.00001,sum)-bed;
 float reach=mix(.24,.032,contact);
 float depth=mix(-.0016,delta,smoothstep(.001,reach,sum));
 gl_FragColor=vec4(bed,depth,foam,pore);
}`;
export function makeSurface(renderer,f,uniforms){
 const supported=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
 if(!supported)return {defines:{DIRECT_SURFACE:1},update(){},dispose(){}};
 const target=new T.WebGLRenderTarget(2*f.nx,2*f.nz,{depthBuffer:false,type:T.HalfFloatType,
  minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const pass=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:reconstruct,
  depthTest:false,depthWrite:false}));
 pass.frustumCulled=false;
 const camera=new T.Camera();
 uniforms.surfaceMap={value:target.texture};
 return {defines:{},update(){
  renderer.setRenderTarget(target);renderer.render(pass,camera);
 },dispose(){target.dispose();pass.geometry.dispose();pass.material.dispose();}};
}
export const sampleSurface=`
uniform sampler2D surfaceMap;
vec4 surfaceAt(vec2 uv){
 #ifdef DIRECT_SURFACE
 vec4 s=texture(soil,uv);
 return vec4(s.x,texture(water,uv).x,s.z,s.y);
 #else
 vec4 s=texture(surfaceMap,uv);
 s.y=max(0.,s.y);
 return s;
 #endif
}`;

import {DoubleSide,Mesh,ShaderMaterial} from 'three';
import {seaSurfaceGLSL,tissueFormsGLSL} from './sea-surface.js';

// Orthographic sunlight through a closed tissue volume. Reuse the posed
// covariance buffer. Down and open surfaces have no interior to trace.
export function wallShadow(geometry,uniforms,landGLSL){
 const vary=/* glsl */`
  varying vec3 origin,ray,radii;
  varying vec4 shape,pose;
  varying float depthScale;
 `;
 const material=new ShaderMaterial({
  uniforms,defines:{ISLAND_GRID:1},colorWrite:false,depthWrite:true,depthTest:true,side:DoubleSide,
  vertexShader:landGLSL+vary+tissueFormsGLSL+/* glsl */`
   attribute vec3 instCenter,instAxis,instSide;
   attribute vec4 instCore,instFrame,instProps;
   void main(){
    if(!tissueForm(instCore.w) || instProps.y<.05){
     gl_Position=vec4(2.,2.,2.,1.);
     return;
    }
    shape=instCore;
    pose=instFrame;
    vec3 p=instCenter;
    if(useWetlandSurface && granular && instProps.w>=0.)p.y+=wetlandVertexSand(p.xz);
    vec3 a=mat3(modelViewMatrix)*instAxis;
    vec3 b=mat3(modelViewMatrix)*instSide;
    radii=vec3(length(a),length(b),length(b)*instProps.x);
    vec3 c=normalize(cross(a,b))*radii.z;
    vec3 x=vec3(a.x,b.x,c.x),y=vec3(a.y,b.y,c.y),z=vec3(a.z,b.z,c.z);
    float major=length(x),skew=dot(x,y)/major;
    vec2 delta=1.61*vec2(major*position.x,skew*position.x+length(y-x*(skew/major))*position.y);
    vec3 inv=1./(radii*radii);
    origin=(x*delta.x+y*delta.y)*inv;
    ray=normalize(z*inv);
    depthScale=-.5*projectionMatrix[2][2]*dot(ray,z);
    gl_Position=projectionMatrix*(modelViewMatrix*vec4(p,1.)+vec4(delta,0.,0.));
   }
  `,
  fragmentShader:'#define THIN_TISSUE\n'+seaSurfaceGLSL+vary+/* glsl */`
   void main(){
    float depth;
    vec3 tint=vec3(1.),normal;
    vec2 finish=vec2(0.);
    seaSurface(origin,ray,mat3(1.),radii,shape,pose,vec4(0.),depth,tint,normal,finish);
    vec3 scale=radii/vec3(shape.x,shape.x,-shape.z);
    // A depth map stores one blocker per texel. Use the half-power
    // contour of the direct beam, with the scene's usual shadow filter.
    if(tissueOpacity((origin+ray*depth)*scale,ray*scale,3.22,shape,pose)<.5)discard;
    gl_FragDepth=gl_FragCoord.z-depth*depthScale;
    gl_FragColor=vec4(0.);
   }
  `
 });
 const mesh=new Mesh(geometry,material);
 mesh.frustumCulled=false;
 return mesh;
}

import * as T from 'three';

// Equal-area quantiles choose triangles, then a low-discrepancy pair samples
// their interiors. Positions stay fixed in object space through motion and zoom.
export function opticStrokes(shell,density=1500){
 const {position,normal}=shell.attributes,index=shell.index;
 const vertex=i=>index?index.getX(i):i;
 const areas=[],tri=new T.Triangle();
 let area=0;
 for(let i=0;i<(index?.count??position.count);i+=3){
  tri.a.fromBufferAttribute(position,vertex(i));
  tri.b.fromBufferAttribute(position,vertex(i+1));
  tri.c.fromBufferAttribute(position,vertex(i+2));
  areas.push(area+=tri.getArea());
 }
 const count=T.MathUtils.clamp(Math.round(area*density),320,6000);
 const centers=new Float32Array(count*3),normals=new Float32Array(count*3);
 const sigma=.94*Math.sqrt(area/count);
 const v=new T.Vector3(),sum=new T.Vector3();
 for(let i=0,t=0;i<count;i++){
  while(areas[t]<area*(i+.5)/count)t++;
  const r=Math.sqrt(((i+.5)*.754877666246693)%1),q=((i+.5)*.569840290998)%1;
  const weights=[1-r,r*(1-q),r*q];
  for(const attr of [position,normal]){
   sum.setScalar(0);
   for(let j=0;j<3;j++)sum.addScaledVector(v.fromBufferAttribute(attr,vertex(3*t+j)),weights[j]);
   if(attr===normal)sum.normalize();
   sum.toArray(attr===normal?normals:centers,i*3);
  }
 }
 const g=new T.InstancedBufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
 g.setIndex([0,1,2,0,2,3]);
 g.setAttribute('center',new T.InstancedBufferAttribute(centers,3));
 g.setAttribute('surfaceNormal',new T.InstancedBufferAttribute(normals,3));
 g.setAttribute('radius',new T.InstancedBufferAttribute(new Float32Array(count).fill(sigma),1));
 g.instanceCount=count;
 shell.computeBoundingSphere();shell.computeBoundingBox();
 g.boundingSphere=shell.boundingSphere.clone();g.boundingSphere.radius+=sigma*2.6;
 g.boundingBox=shell.boundingBox.clone().expandByScalar(sigma*2.6);
 return g;
}

// Run the same optical path as the polished shell, once per quad vertex.
// The footprint uses the studio's foreshortened projected covariance.
export function strokeShaders(project,lighting,boundary,optics){
 return {
  defines:{OPTIC_STROKES:1},
  vertexShader:lighting+boundary+solidRayGLSL+optics+
   'varying vec3 strokeLight;\n'+project.replace('attribute vec3 tint;','').replace('uniform mat4 cameraWorld;','').replace('void main(){','void projectPatch(){')+`
   void main(){
    projectPatch();
    if(dot(vNormal,vWorld-cameraPosition)>0.||gl_Position.w<=0.){
     gl_Position=vec4(2.,2.,2.,1.);return;
    }
    vec4 sampleColor=opticalSample(vWorld,vNormal);
    if(sampleColor.a==0.)gl_Position=vec4(2.,2.,2.,1.);
    // Move the quad only in depth to cover its own curved backing.
    // Nearby geometry still wins the depth test. No faded stroke writes Z.
    float bias=min(.8*radius*length(modelMatrix[0].xyz),.1*gl_Position.w);
    gl_Position.z+=projectionMatrix[3][2]*bias/(gl_Position.w-bias);
    strokeLight=sampleColor.rgb;
   }`,
  fragmentShader:`
   varying vec2 footprint;
   varying vec3 strokeLight;
   void main(){
    float weight=exp(-.5*dot(footprint,footprint));
    if(weight<.085)discard;
    gl_FragColor=vec4(strokeLight*(.94+.06*weight),smoothstep(.085,.65,weight));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 };
}

// A bounded set of actual solids covers rays leaving the viewport. The
// transform includes primitive scale, so t remains a world-space distance.
const capacity=10;
export function strokeUniforms(){
 return {solidCount:{value:0},solidSpace:{value:Array.from({length:capacity},()=>new T.Matrix4())},
  solidTint:{value:Array.from({length:capacity},()=>new T.Vector4())}};
}
export function bindSolids(u,parts){
 u.solidCount.value=0;
 for(const {object,shape,optic,material} of parts){
  if(optic||!object.visible||!object.parent.visible||shape.primitives.length!==1)continue;
  const s=shape.primitives[0],i=u.solidCount.value++;
  object.updateWorldMatrix(true,false);
  const m=u.solidSpace.value[i];
  m.makeTranslation(s.center.x,s.center.y,s.center.z).scale(s.size).premultiply(object.matrixWorld).invert();
  const c=new T.Color(material.color).multiplyScalar(1+material.emission);
  u.solidTint.value[i].set(c.r,c.g,c.b,Number(s.box));
  if(i+1===capacity)break;
 }
}
export const solidRayGLSL=`
 uniform int solidCount;
 uniform mat4 solidSpace[${capacity}];
 uniform vec4 solidTint[${capacity}];
 float solidHit(vec3 p,vec3 ray,out vec3 color,out vec3 n){
  float nearest=1e8;
  for(int i=0;i<${capacity};i++){
   if(i>=solidCount)break;
   mat4 m=solidSpace[i];
   vec3 o=(m*vec4(p,1.)).xyz,d=mat3(m)*ray;
   float t;
   vec3 normal;
   if(solidTint[i].w>.5){
    vec3 inv=1./mix(d,vec3(1e-9),lessThan(abs(d),vec3(1e-9)));
    vec3 a=(-1.-o)*inv,b=(1.-o)*inv,lo=min(a,b),hi=max(a,b);
    t=max(lo.x,max(lo.y,lo.z));
    if(t>min(hi.x,min(hi.y,hi.z)))continue;
    normal=-sign(d)*step(vec3(t),lo);
   }else{
    float a=dot(d,d),b=dot(d,o),disc=b*b-a*(dot(o,o)-1.);
    if(disc<0.)continue;
    t=(-b-sqrt(disc))/a;
    normal=o+t*d;
   }
   if(t>.0001&&t<nearest){
    nearest=t;color=solidTint[i].xyz;
    n=normalize(transpose(mat3(m))*normal);
   }
  }
  return nearest;
 }`;

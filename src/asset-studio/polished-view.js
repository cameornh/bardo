import {projectionGLSL} from './vertex-wobble.js';
import {studioSpectralGLSL} from './spectral-studio-light.js';
import {finishIndex} from './spectral-optics.js';
import {waterFadeGLSL} from './coastal-water-column.js';
import {opticStrokes,strokeShaders,strokeUniforms,bindSolids,solidRayGLSL} from './optic-strokes.js';
import {polishedShell} from './polished-shell.js';
import * as T from 'three';
import {solidOptics,opticalIce} from './material-reactions.js';
import {polishedShape} from './polished-shapes.js';
import {transportGLSL,volumeLightGLSL} from './volume-transport.js';
import {waveHeight} from './wave-surface.js';

export function supportedOptic(part,material){
 return material&&solidOptics(material)&&!opticalIce(material)&&!material.fiberLength&&material.surfaceMode!=='gaussian'&&polishedShape(part.stamps);
}
const vertex=`
 varying vec3 hull,worldNormal;
 void main(){worldNormal=transpose(mat3(viewMatrix))*normalMatrix*normal;hull=(modelMatrix*vec4(position,1.)).xyz;gl_Position=rasterClip(projectionMatrix*modelViewMatrix*vec4(position,1.));}
`;
const boundary=`
 #ifndef OPTIC_STROKES
 varying vec3 hull,worldNormal;
 uniform mat4 projectionMatrix;
 #endif
 uniform int count;
 uniform vec4 centres[4];uniform vec3 radii[4];
 uniform mat4 localFromWorld;
 vec2 intervalAt(int i,vec3 p,vec3 ray){
  vec3 q=(p-centres[i].xyz)/radii[i],d=ray/radii[i];
  if(centres[i].w<.5){
   float a=dot(d,d),b=dot(q,d);vec3 perp=cross(q,d);float h=a-dot(perp,perp);
   if(h<=0.)return vec2(1e20,-1e20);
   return (-b+vec2(-1.,1.)*sqrt(h))/a;
  }
  for(int k=0;k<3;k++)if(abs(d[k])<1e-9&&abs(q[k])>=1.)return vec2(1e20,-1e20);
  vec3 safe=mix(d,vec3(1e-12),lessThan(abs(d),vec3(1e-12)));
  vec3 a=(-1.-q)/safe,b=(1.-q)/safe,lo=min(a,b),hi=max(a,b);
  return vec2(max(lo.x,max(lo.y,lo.z)),min(hi.x,min(hi.y,hi.z)));
 }
 bool hit(vec3 origin,vec3 direction,float epsilon,out float t,out vec3 normal){
  vec3 p=(localFromWorld*vec4(origin,1.)).xyz,d=mat3(localFromWorld)*direction;
  vec2 ranges[4];
  for(int i=0;i<4;i++){if(i>=count)break;ranges[i]=intervalAt(i,p,d);}
  if(ranges[0].y<max(epsilon,ranges[0].x))return false;
  t=1e20;int owner=-1;
  for(int i=0;i<4;i++){
   if(i>=count)break;if(ranges[i].x>=ranges[i].y)continue;
   for(int k=0;k<2;k++){
    // Starting on a tessellated shell can put us microscopically outside
    // the analytic surface. Seek only exits from the glass volume.
    if((i==0&&k==0)||(i!=0&&k==1))continue;
    float root=ranges[i][k];
    if(root<epsilon||root>=t||root<ranges[0].x||root>ranges[0].y)continue;
    bool carved=false;
    for(int j=1;j<4;j++){if(j>=count)break;if(i!=j&&root>ranges[j].x&&root<ranges[j].y)carved=true;}
    if(!carved){t=root;owner=i;}
   }
  }
  if(owner<0)return false;
  vec3 q=(p+d*t-centres[owner].xyz)/radii[owner];
  if(centres[owner].w>.5){vec3 a=abs(q);q=a.x>=max(a.y,a.z)?vec3(sign(q.x),0.,0.):a.y>=a.z?vec3(0.,sign(q.y),0.):vec3(0.,0.,sign(q.z));}
  normal=normalize(transpose(mat3(localFromWorld))*(q/radii[owner]))*(owner==0?1.:-1.);return true;
 }
 bool insideSelf(vec3 worldP){
  vec3 lp=(localFromWorld*vec4(worldP,1.)).xyz;
  vec3 d0=abs(lp-centres[0].xyz)/radii[0];
  bool inOuter=centres[0].w>.5?max(d0.x,max(d0.y,d0.z))<1.06:dot(d0,d0)<1.12;
  if(!inOuter)return false;
  for(int j=1;j<4;j++){
   if(j>=count)break;
   vec3 dj=abs(lp-centres[j].xyz)/radii[j];
   bool inVoid=centres[j].w>.5?max(dj.x,max(dj.y,dj.z))<.94:dot(dj,dj)<.88;
   if(inVoid)return false;
  }
  return true;
 }
`;
const opticalShader=live=>studioSpectralGLSL+waterFadeGLSL+(live?'\n#define VOLUME_TRANSPORT\n'+transportGLSL+volumeLightGLSL:'')+`
 uniform bool flatGround;
 uniform vec3 backdropColor,floorHaze;
 uniform vec4 floorFinish;
 uniform vec3 tint,skyColor,floorColor;uniform vec4 finish;uniform vec2 coating,structural;uniform float abbeNumber;
 uniform float underwater,traceWeight;uniform bool hasWater,opticsHasBulk,hasOpticsBounce,forceOpticsFallback;
 uniform int opticsWaterSide;
 uniform vec2 clipHeights;
 uniform mat4 inverseProjection,cameraWorld;
 uniform sampler2D sceneColor,sceneDepth,bulkColor,bulkDepth,bounceColor,bounceDepth;

 vec3 radiance(vec3 p,vec3 ray){
  vec3 fallback=mix(floorColor*env(vec3(0.,1.,0.),1.),env(ray,0.),smoothstep(-.06,.04,ray.y));
  // Ground is a world-space receiver even when its projection is outside
  // the capture. A miss must not switch a sunlit floor to ambient-only.
  float limit=1e8;
  if(flatGround){
   fallback=backdropColor;
   // Integrate the horizon over a finite cone. Coarse Gaussian samples
   // cover a wider range of reflected directions than individual pixels.
   #ifdef OPTIC_STROKES
   float cone=.083;
   #else
   float cone=.014;
   #endif
   if(ray.y<cone&&p.y>=0.){
    if(ray.y<0.)limit=p.y/max(1e-6,-ray.y);
    float path=p.y/max(.5*cone,-ray.y);
    vec3 foot=vec3(p.x+ray.x*path,0.,p.z+ray.z*path);
    vec3 floorLight=shade(floorColor,vec3(0.,1.,0.),foot,floorFinish);
    vec3 ground=mix(min(vec3(1.),floorLight),floorHaze,1.-exp(-.003*path));
    fallback=mix(backdropColor,ground,smoothstep(-cone,cone,-ray.y));
   }
  }
  if(traceWeight<=0.||forceOpticsFallback)return fallback;
  vec3 pigment,normal;
  float distanceToHit=solidHit(p,ray,pigment,normal);
  if(distanceToHit<min(limit,1e7)){
   vec3 light=env(normal,1.)+sunColor*max(0.,dot(normal,sunDirection));
   fallback=mix(fallback,min(vec3(1.),light*pigment),traceWeight);
   limit=distanceToHit;
  }
  vec3 vp=(viewMatrix*vec4(p,1.)).xyz,dir=mat3(viewMatrix)*ray;
  // Project the origin and direction once. clip(t) is linear in t, and
  // perspective depth can be compared directly before reconstructing view Z.
  vec4 start=projectionMatrix*vec4(vp,1.),stepClip=projectionMatrix*vec4(dir,0.);
  float t=.015,last=0.;
  bool away=stepClip.w>=0.;
  for(int i=0;i<24;i++){
   if(last>limit+.025)break;
   vec4 clip=start+stepClip*t;
   vec2 uv=clip.xy/max(.001,clip.w)*.5+.5;
   if(clip.w<=0.||any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))break;
   float d=texture2D(sceneDepth,uv).r;
   float w=opticsHasBulk&&hasWater?texture2D(bulkDepth,uv).r:1.;
   float bd=hasOpticsBounce?texture2D(bounceDepth,uv).r:1.;
   float depth=min(d,min(w,bd));
   if(depth<1.){
    float surfaceZ=-projectionMatrix[3][2]/(2.*depth-1.+projectionMatrix[2][2]);
    float delta=surfaceZ+clip.w;
    float tol=.045+t-last;
    bool hit=away?(delta>=-.002&&delta<tol):(delta<=.004&&delta>-tol&&surfaceZ+start.w>.005);
    if(hit){
     bool isBounce=hasOpticsBounce&&bd<d&&bd<w;
     if(isBounce){
      vec4 hView=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
      vec3 bWorld=(cameraWorld*vec4(hView.xyz/hView.w,1.)).xyz;
      if(insideSelf(bWorld)){
       depth=min(d,w);
       isBounce=false;
       if(depth<1.){
        surfaceZ=-projectionMatrix[3][2]/(2.*depth-1.+projectionMatrix[2][2]);
        delta=surfaceZ+clip.w;
        hit=away?(delta>=-.002&&delta<tol):(delta<=.004&&delta>-tol&&surfaceZ+start.w>.005);
       }else hit=false;
      }
     }
     if(hit){
      float lo=last,hi=t;vec2 bestUv=uv;
      for(int j=0;j<3;j++){
       float mid=.5*(lo+hi);vec4 mClip=start+stepClip*mid;
       vec2 mUv=mClip.xy/max(.001,mClip.w)*.5+.5;
       if(mClip.w<=0.||any(lessThanEqual(mUv,vec2(0.)))||any(greaterThanEqual(mUv,vec2(1.))))break;
       float md=isBounce?texture2D(bounceDepth,mUv).r:min(texture2D(sceneDepth,mUv).r,opticsHasBulk&&hasWater?texture2D(bulkDepth,mUv).r:1.);
       if(md<1.){
        float mZ=-projectionMatrix[3][2]/(2.*md-1.+projectionMatrix[2][2]);
        float mDelta=mZ+mClip.w;
        if(away?mDelta>=-.002:mDelta<=.004){hi=mid;bestUv=mUv;}else lo=mid;
       }else lo=mid;
      }
      float bestD=texture2D(sceneDepth,bestUv).r,bestW=opticsHasBulk&&hasWater?texture2D(bulkDepth,bestUv).r:1.;
      float bestBd=isBounce?texture2D(bounceDepth,bestUv).r:1.;
      vec3 sampleCol=(isBounce&&bestBd<1.)?texture2D(bounceColor,bestUv).rgb:(bestW<bestD?texture2D(bulkColor,bestUv).rgb:texture2D(sceneColor,bestUv).rgb);
      // A depth discontinuity can satisfy the coarse march without a real
      // crossing. Validate the refined hit, including the second optic, then
      // taper confidence at silhouettes and the capture boundary.
      float zHit=isBounce?bestBd:min(bestD,bestW);
      vec4 q=inverseProjection*vec4(bestUv*2.-1.,zHit*2.-1.,1.);
      vec3 worldHit=(cameraWorld*vec4(q.xyz/q.w,1.)).xyz;
      vec3 deltaP=worldHit-p;
      float along=dot(deltaP,ray);
      float error=length(deltaP-along*ray);
      float tolerance=.012+.004*abs(along);
      vec2 edge=min(bestUv,1.-bestUv);
      float confidence=smoothstep(0.,.05,min(edge.x,edge.y))*
       (1.-smoothstep(tolerance,3.*tolerance,error));
      if(along<=0.||along>limit+2.*tolerance||(isBounce&&insideSelf(worldHit)))confidence=0.;
      // Resolve the plane analytically on both sides of the viewport.
      if(flatGround&&!isBounce)confidence*=smoothstep(.004,.022,abs(worldHit.y));
      return mix(fallback,sampleCol,traceWeight*confidence);
     }
    }
   }
   last=t;t=t*1.28+.022;
  }
  return fallback;
 }
 vec3 transmitGlass(vec3 p,vec3 ray,vec3 n,bool inside,float ior,vec3 reflected,vec3 fresnel){
  vec3 bent=refract(ray,n,inside?ior:1./ior),exitP=p,exitN=-n;float travel=0.;
  if(dot(bent,bent)<.5)return reflected;
  #ifdef VOLUME_TRANSPORT
  // A grazing hull sample can miss the analytic surface. The outputs
  // of a missed intersection have no meaning, including its distance.
  float exitF=0.,segment;
  vec3 outward;
  if(!inside&&hit(p,bent,.00001,segment,outward)){
   travel=segment;exitN=outward;
   exitP=p+bent*travel;
   exitF=interfaceF(dot(bent,exitN),ior);
   // A trapped ray can still scatter or be absorbed. exitF = 1 closes
   // the rear boundary in the flux solve, including the return path.
   bent=exitF==1.?reflect(bent,-exitN):refract(bent,-exitN,ior);
  }
  // Opacity describes the neutral one-metre loss. The two bulk
  // coefficients separately control selective absorption and scattering.
  vec3 a=finish.z*(1.-.85*clamp(tint,0.,1.))+coating.y;
  // Preserve spectral thin film reflectance at the entry face.
  vec3 f=structural.x==2.?fresnel:vec3(interfaceF(dot(ray,n),inside?ior:1./ior));
  vec3 transmitted=mix(radiance(exitP,bent),env(bent,1.),coating.x*coating.x);
  Transport w=transportSlab(travel,a,vec3(finish.w),0.,f,exitF);
  vec3 result=reflected*w.reflection+transmitted*w.direct;
  if(finish.w>0.&&travel>0.){
   vec3 spec;
   result+=volumeLight(p,n,-ray,coating.x,spec)*w.front;
   result+=volumeLight(exitP,exitN,bent,coating.x,spec)*w.rear;
  }
  return result;
  #else
  if(!inside&&hit(p,bent,.00001,travel,exitN)){
   exitP=p+bent*travel;bent=refract(bent,-exitN,ior);
  }
  if(dot(bent,bent)<.5)return reflected;
  vec3 attenuation=exp(-travel*(finish.z*(1.-.85*tint)+vec3(finish.w+coating.y)));
  vec3 transmitted=mix(radiance(exitP,bent),env(bent,1.),coating.x*coating.x);
  return mix(transmitted*attenuation+(1.-attenuation)*tint*.16,reflected,fresnel);
  #endif
 }
 vec4 opticalSample(vec3 hull,vec3 worldNormal){
  vec3 p=hull,ray=normalize(p-cameraPosition),n=normalize(worldNormal);
  bool fragBelowWater=false;
  if(hasWater){
   float wY=p.y<clipHeights.x-.02?p.y+1.:(p.y>clipHeights.y+.02?p.y-1.:elevation(p.xz));
   fragBelowWater=p.y<wY;
   if(opticsWaterSide<0&&p.y>wY+.015)return vec4(0.);
   if(opticsWaterSide>0&&p.y<wY-.002)return vec4(0.);
  }
  bool inside=dot(ray,n)>0.;if(inside)n=-n;
  vec3 reflected=reflect(ray,n),result=radiance(p,reflected);
  float ior=finish.y/(fragBelowWater?1.333:1.);
  float F0=pow(abs(1.-ior)/(1.+ior),2.),F=F0+(1.-F0)*pow(1.+clamp(dot(ray,n),-1.,0.),5.);
  #ifdef VOLUME_TRANSPORT
  F=interfaceF(dot(ray,n),inside?ior:1./ior);
  #endif
  vec3 fresnel=vec3(F);
  if(finish.x>.98){result=mix(result,env(n,1.),coating.x*coating.x)*tint;fresnel=vec3(1.);}
  else if(structural.x==1.||structural.x==2.){
   vec3 local=(localFromWorld*vec4(p,1.)).xyz;
   int film=int(structural.x);fresnel=finishSpectrum(film,-dot(n,ray),structural.y*localSpacing(film,local));
   result=film==1?mix(radiance(p,ray),result,fresnel):transmitGlass(p,ray,n,inside,ior,result,fresnel);
  }else if(abbeNumber>0.){
   vec3 reflectedLight=result;
   for(int c=0;c<3;c++){
    float nm=c==0?610.:c==1?550.:460.;
    float shift=(1./(nm*nm)-1./(587.56*587.56))/(1./(486.13*486.13)-1./(656.27*656.27));
    float index=(finish.y+(finish.y-1.)*shift/abbeNumber)/(fragBelowWater?1.333:1.);
    result[c]=transmitGlass(p,ray,n,inside,index,reflectedLight,fresnel)[c];
   }
  }else result=transmitGlass(p,ray,n,inside,ior,result,fresnel);
  if(structural.x>2.||(finish.x>.98&&structural.x>.5)){
   vec3 local=(localFromWorld*vec4(p,1.)).xyz;
   result=coatSurface(result,structural,local,p,n,normalize(transpose(mat3(localFromWorld))[0]),sampleSunShadow(p,n));
  }
  vec3 spec;studioIrradiance(p,n,-ray,coating.x,spec);
  result+=fresnel*(spec+sunColor*pow(max(0.,dot(reflected,normalize(sunDirection))),mix(420.,6.,coating.x*coating.x))*sampleSunShadow(p,n));
  if(underwater>.5&&fragBelowWater)result=mix(result,skyColor*vec3(.15,.52,.66),1.-exp(-.085*length(p-cameraPosition)));
  // The near-side pass samples the already submerged background.
  if(underwater>.5&&opticsWaterSide<0&&coastalWater.x>.5){
   vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
   result=mix(result,texture2D(sceneColor,clip.xy/max(.001,clip.w)*.5+.5).rgb,waterFade(length(p-cameraPosition)));
  }
  return vec4(result,1.);
 }
 #ifndef OPTIC_STROKES
 void main(){
  gl_FragColor=opticalSample(hull,worldNormal);
  if(gl_FragColor.a==0.)discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
 #endif
`;
function uniforms(){return {count:{value:0},centres:{value:Array.from({length:4},()=>new T.Vector4())},
 radii:{value:Array.from({length:4},()=>new T.Vector3())},localFromWorld:{value:new T.Matrix4()}};}
export class PolishedView{
 constructor(view,lighting,project){
  this.view=view;this.geometries=new Map();this.frustum=new T.Frustum();this.vp=new T.Matrix4();this.bound=new T.Sphere();
  const u=view.oceanView.uniforms,optics=opticalShader(view.volumeTransport);
  this.material=new T.ShaderMaterial({side:T.FrontSide,vertexShader:projectionGLSL(view.uniforms)+vertex,fragmentShader:lighting+waveHeight+boundary+solidRayGLSL+optics,
   uniforms:{...view.uniforms,...uniforms(),...strokeUniforms(),flatGround:{value:false},floorHaze:view.uniforms.hazeColor??{value:new T.Color()},backdropColor:{value:new T.Color()},floorFinish:{value:new T.Vector4()},sceneColor:u.sceneColor,sceneDepth:u.sceneDepth,bulkColor:u.bulkColor,bulkDepth:u.bulkDepth,
    bounceColor:u.bounceColor??{value:null},bounceDepth:u.bounceDepth??{value:null},
    opticsWaterSide:u.opticsWaterSide??{value:0},opticsHasBulk:u.opticsHasBulk??{value:false},
    hasOpticsBounce:u.hasOpticsBounce??{value:false},forceOpticsFallback:u.forceOpticsFallback??{value:false},
    inverseProjection:u.inverseProjection??{value:new T.Matrix4()},
    skyColor:u.skyColor,underwater:u.submerged,traceWeight:{value:1},hasWater:{value:false},
    abbeNumber:{value:0},structural:{value:new T.Vector2()},tint:{value:new T.Color()},finish:{value:new T.Vector4()},coating:{value:new T.Vector2()},floorColor:{value:new T.Color()}}});
  this.createStrokes=()=>new T.ShaderMaterial({uniforms:{...this.material.uniforms},transparent:true,depthWrite:false,
   ...strokeShaders(project,lighting+waveHeight,boundary,optics)});

 }
 setMode(mode){
  this.strokes=mode==='strokes';
  for(const mesh of this.view.opticalParts??[])this.configure(mesh);
 }
 configure(mesh){
  const key=mesh.userData.shellKey, shell=this.geometries.get(key);
  mesh.userData.backing.visible=!!this.strokes;
  if(this.strokes){
   this.used.add(key+'#strokes');
   if(!this.geometries.has(key+'#strokes'))this.geometries.set(key+'#strokes',opticStrokes(shell));
   mesh.geometry=this.geometries.get(key+'#strokes');
   mesh.material=this.strokeMaterial??=this.createStrokes();
  }else{
   mesh.geometry=shell;
   mesh.material=this.material;
  }
 }
 updateVisibility(camera,height,meshes=[]){
  if(meshes.length){
   const u=this.material.uniforms;
   bindSolids(u,this.view.raySolids);
   u.flatGround.value=!this.view.sea&&!this.view.sand&&this.view.groundSurface!==this.view.workPlane;
   this.view.renderer.getClearColor(u.backdropColor.value);
   u.floorFinish.value.copy(this.view.groundMaterial.uniforms.properties.value);
  }
  camera.updateMatrixWorld();this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  this.frustum.setFromProjectionMatrix(this.vp);this.visible=false;this.needsBackground=false;this.visibleCount=0;
  for(const mesh of meshes){
   if(!mesh.parent.visible||!mesh.parent.parent.visible)continue;
   mesh.updateWorldMatrix(true,false);
   const g=mesh.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
   this.bound.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld);
   if(!this.frustum.intersectsSphere(this.bound))continue;
   this.visible=true;this.visibleCount++;
   const depth=-this.bound.center.applyMatrix4(camera.matrixWorldInverse).z;
   const pixels=height*camera.projectionMatrix.elements[5]*this.bound.radius/(2*Math.max(camera.near,depth-this.bound.radius));
   mesh.userData.traceWeight=T.MathUtils.smoothstep(pixels,3,10);
   if(mesh.userData.traceWeight>0)this.needsBackground=true;
  }
 }
 begin(){this.used=new Set();}
 end(){for(const [key,g] of this.geometries)if(!this.used.has(key)){g.dispose();this.geometries.delete(key);}}
 mesh(shape,material){
  const key=shape.primitives.map(s=>[Number(s.box),...s.center.toArray(),...s.size.toArray()].join(',')).join('/');
  this.used.add(key);
  const shadowKey=key+'#shadow';this.used.add(shadowKey);
  if(!this.geometries.has(key))this.geometries.set(key,polishedShell(shape));
  if(!this.geometries.has(shadowKey))this.geometries.set(shadowKey,polishedShell(shape,true));
  const mesh=new T.Mesh(this.geometries.get(key),this.material);mesh.layers.set(1);
  const shadow=new T.Mesh(this.geometries.get(shadowKey),this.material);shadow.layers.set(2);mesh.add(shadow);
  // Establish continuous optical radiance and front depth before any fading
  // strokes. As a child this follows the same visibility and capture passes.
  const backing=new T.Mesh(this.geometries.get(key),this.material);
  backing.layers.set(1);mesh.add(backing);mesh.userData.backing=backing;
  mesh.userData.polished={shape,material};mesh.userData.shellKey=key;this.configure(mesh);
  backing.onBeforeRender=mesh.onBeforeRender=(_r,_s,_c,_g,mat)=>{
   if(mat!==mesh.material&&mat!==this.material)return;
   const u=mat.uniforms;u.traceWeight.value=mesh.userData.traceWeight??1;u.count.value=shape.primitives.length;u.localFromWorld.value.copy(mesh.parent.matrixWorld).invert();
   for(const [i,s] of shape.primitives.entries()){u.centres.value[i].set(s.center.x,s.center.y,s.center.z,Number(s.box));u.radii.value[i].copy(s.size);}
   u.abbeNumber.value=material.abbeNumber??0;u.structural.value.set(finishIndex(material.structuralFinish),material.opticalScale??1);
   u.tint.value.set(material.color);u.finish.value.set(material.metallic,material.ior,material.absorption,material.scattering);
   u.coating.value.set(material.roughness,-Math.log(Math.max(.001,1-material.opacity)));
   u.floorColor.value.set(this.view.groundSurface.color);u.hasWater.value=!!this.view.sea;
   mat.uniformsNeedUpdate=true;
  };
  return mesh;
 }
 dispose(){this.strokeMaterial?.dispose();this.material.dispose();for(const g of this.geometries.values())g.dispose();}
}

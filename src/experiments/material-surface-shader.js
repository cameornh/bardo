import {InstancedBufferAttribute,DynamicDrawUsage,Vector3,NoBlending} from 'three';

// All covariance ellipses belonging to a sheet face share its exact deformed
// triangle. Clip in that plane even when a fold is nearly edge-on.
export function configureMaterialSurface(display,beach){
  const {material,geometry,budget,uniforms}=display;
  for(const name of ['faceA','faceB','faceC']){
    geometry.setAttribute(name,new InstancedBufferAttribute(new Float32Array(3*budget),3).setUsage(DynamicDrawUsage));
  }
  uniforms.gelCenter={value:new Vector3()};
  uniforms.gelRadii={value:new Vector3(1,1,1)};
  material.vertexShader=material.vertexShader.replace('void main(){',`
    in vec3 faceA,faceB,faceC;
    flat out vec3 triA,triB,triC;
    void main(){triA=faceA;triB=faceB;triC=faceC;`);
  if(beach){
    Object.assign(uniforms,beach.uniforms);
    uniforms.uResolution=beach.uniforms.viewport;
  }
  // A single front-facing Gaussian per gel triangle transmits the actual
  // framebuffer once. Estimate the exit distance from its deformed bounds.
  const gelLighting=`
    if(vKind>3.5){
      vec3 q=normalize((hit-gelCenter)/gelRadii);
      vec3 N=normalize(q/gelRadii),dir=eyeRay/gelRadii;
      float path=max(0.,-2.*dot(q,dir)/dot(dir,dir));
      float transmission=exp(-2.9*path);
      float rim=.035+.80*pow(1.-clamp(dot(N,-eyeRay),0.,1.),5.);
      vec3 lightDir=normalize(${beach?'sunDirection':'uLight'});
      vec3 incident=${beach?'max(vec3(0.),sunColor)*sampleSunShadow(hit,N)':'vec3(1.)'};
      float forwardScatter=.4+.6*pow(max(dot(lightDir,eyeRay),0.),3.);
      vec3 sky=${beach?'env(N,1.)':'vSky'},lampSpec=vec3(0.);
      vec3 localFill=${beach?'studioIrradiance(hit,N,-eyeRay,.22,lampSpec)':'vec3(0.)'};
      vec3 scatter=vColor*(sky*.4+localFill+incident*(.22+.54*max(dot(N,lightDir),0.)+forwardScatter));
      vec3 highlight=incident*pow(max(dot(reflect(-lightDir,N),-eyeRay),0.),48.);
      float opacity=1.-transmission*(1.-rim);
      vec3 radiance=(scatter*(1.-transmission)*(1.-rim)+rim*(${beach?'env(reflect(eyeRay,N),0.)':'vSky'}+highlight+lampSpec))/max(.001,opacity);
      #ifdef TONE_MAPPING
       radiance=toneMapping(radiance);
      #endif
      outColor=linearToOutputTexel(vec4(radiance,opacity));return;
    }
    `;
  material.fragmentShader=material.fragmentShader.replace('void main(){',`
    flat in vec3 triA,triB,triC;
    uniform mat4 projectionMatrix;
    uniform vec3 gelCenter,gelRadii;
    ${beach?beach.lighting+'\nuniform float clipFloor;':''}
    void main(){`).replace('if(alpha<.001)discard;',`
    if(alpha<.10)discard;
    vec2 ndc=gl_FragCoord.xy/uResolution*2.-1.;
    vec3 eyeRay=transpose(mat3(viewMatrix))*normalize(vec3(ndc/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.));
    vec3 surfNormal=normalize(vNormal);
    float denom=dot(surfNormal,eyeRay);
    if(abs(denom)<.00001)discard;
    float dist=dot(vCenter-cameraPosition,surfNormal)/denom;
    vec3 hit=cameraPosition+dist*eyeRay;
    if(vKind>2.5){
      vec3 ab=triB-triA,ac=triC-triA,ap=hit-triA;
      vec3 norm=cross(ab,ac);
      float twiceArea=dot(norm,norm);
      float u=dot(cross(ap,ac),norm),v=dot(cross(ab,ap),norm);
      if(vKind>3.5 && dot(norm,eyeRay)>=0.)discard;
      if(twiceArea<1e-16||min(u,v)<0.||u+v>twiceArea)discard;
    }else{
      // Tangent splats at silhouettes need bounded depth extrapolation.
      float centerDepth=dot(vCenter-cameraPosition,eyeRay);
      dist=clamp(dist,centerDepth-.018,centerDepth+.018);hit=cameraPosition+dist*eyeRay;
    }
    if(dist<=0.)discard;
    ${beach?'if(hit.y<clipFloor)discard;':''}
    vec4 clip=projectionMatrix*viewMatrix*vec4(hit,1.);
    gl_FragDepth=clip.z/clip.w*.5+.5;
    ${gelLighting}
    `).replace('outColor=vec4(color*alpha,alpha);',beach?`
      vec3 lit=shade(vColor,normalize(vNormal),hit,vec4(rough,float(rough<.25)*.83,1.,0.));
      outColor=vec4(lit,1.);
      #ifdef TONE_MAPPING
        outColor.rgb=toneMapping(outColor.rgb);
      #endif
      outColor=linearToOutputTexel(outColor);`:'outColor=linearToOutputTexel(vec4(color,1.));');
  material.transparent=false;material.depthWrite=true;material.blending=NoBlending;
  display.scene.children[0].onBeforeRender=(_renderer,_scene,camera)=>{
    uniforms.uEye.value=camera.position;
    uniforms.uCameraMatrix.value=camera.matrixWorld;
    uniforms.uInverseProjection.value=camera.projectionMatrixInverse;
  };
}

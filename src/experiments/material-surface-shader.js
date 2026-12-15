import {InstancedBufferAttribute,DynamicDrawUsage,NoBlending} from 'three';

// All covariance ellipses belonging to a sheet face share its exact deformed
// triangle. Clip in that plane even when a fold is nearly edge-on.
export function configureMaterialSurface(display,beach){
  const {material,geometry,budget,uniforms}=display;
  for(const name of ['faceA','faceB','faceC']){
    geometry.setAttribute(name,new InstancedBufferAttribute(new Float32Array(3*budget),3).setUsage(DynamicDrawUsage));
  }
  material.vertexShader=material.vertexShader.replace('void main(){',`
    in vec3 faceA,faceB,faceC;
    flat out vec3 triA,triB,triC;
    void main(){triA=faceA;triB=faceB;triC=faceC;`);
  if(beach){
    Object.assign(uniforms,beach.uniforms);
    uniforms.uResolution=beach.uniforms.viewport;
  }
  material.fragmentShader=material.fragmentShader.replace('void main(){',`
    flat in vec3 triA,triB,triC;
    uniform mat4 projectionMatrix;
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

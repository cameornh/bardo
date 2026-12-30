import {volumeLightGLSL} from '../volume-transport.js';

// The soft pass has no depth writes. Read a separate image of the
// opaque scene, never the colour or depth attachment being drawn to.
export const wallLightGLSL=/* glsl */`
 ${volumeLightGLSL}
 uniform sampler2D wallColor,wallDepth;
 uniform bool wallBackground;
 uniform float surroundingIndex;
 float wallZ(vec2 uv){
  float d=texture2D(wallDepth,uv).r;
  return projectionMatrix[3][2]/min(-.000001,2.*d-1.+projectionMatrix[2][2]);
 }
 vec2 wallUV(vec3 p){
  vec4 clip=projectionMatrix*vec4(p,1.);
  return .5+.5*clip.xy/max(.00001,clip.w);
 }
 float wallLimit(vec3 surface,vec3 ray){
  if(!wallBackground)return 1.e4;
  vec2 uv=gl_FragCoord.xy/vec2(textureSize(wallDepth,0));
  float gap=wallZ(uv)+(viewMatrix*vec4(surface,1.)).z;
  return max(0.,gap/max(.001,-(mat3(viewMatrix)*ray).z));
 }
 // Intersect the escaping ray with the depth image. Reject samples
 // outside the image or across an intervening foreground silhouette.
 vec3 wallView(vec3 p,vec3 end,vec3 ray,out float shift){
  vec2 size=vec2(textureSize(wallDepth,0)),uv=gl_FragCoord.xy/size;
  vec3 from=(viewMatrix*vec4(end,1.)).xyz;
  vec3 dir=mat3(viewMatrix)*ray;
  vec2 base=uv-wallUV((viewMatrix*vec4(p,1.)).xyz);
  vec2 sampleUV=uv;
  float depth=wallZ(uv);
  float confidence=smoothstep(.01,.22,-dir.z);
  for(int i=0;i<3;i++){
   float dist=max(0.,depth+from.z)/max(.001,-dir.z);
   vec2 q=base+wallUV(from+dir*dist);
   vec2 margin=min(q,1.-q);
   confidence=min(confidence,smoothstep(.0,.015,min(margin.x,margin.y)));
   float z=wallZ(q);
   if(z< -from.z-.0003){confidence=0.;break;}
   if(i==2)confidence*=1.-smoothstep(.007,.05,abs(z-depth)/max(.1,z));
   sampleUV=q;depth=z;
  }
  shift=confidence*length(size*(sampleUV-uv));
  return mix(texture2D(wallColor,uv).rgb,texture2D(wallColor,sampleUV).rgb,confidence);
 }
 // Normalised GGX lobe for a smooth dielectric coating. Sources below
 // supply projected irradiance. Fresnel comes from the traced interface.
 float wetLobe(vec3 n,vec3 v,vec3 l,float rough){
  float nl=max(.001,dot(n,l)),nv=max(.001,dot(n,v));
  float nh=clamp(dot(n,normalize(l+v)),0.,1.);
  float a=max(.017,rough*rough),a2=a*a;
  float den=1.+(a2-1.)*nh*nh;
  float mask=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
  // The direct sources are in unit diffuse response (E/pi).
  return a2/(2.*den*den*mask);
 }
 // Thickness and extinction enter separately so the same material works
 // on bodies of any scale. Optics = index, peak scattering albedo, g, coating roughness factor.
 vec3 wallLight(WallPath path,vec3 p,vec3 n,vec3 pigment,vec4 optics,float extinction,float rough,
                out vec3 transmitted,out float pass,out float occupied){
  vec3 v=normalize(cameraPosition-p);
  n=faceforward(n,-v,n);
  vec3 end=p+path.offset;
  if(optics.w>0.)rough*=optics.w;
  vec3 spec,dummy;
  vec3 front=volumeLight(p,n,v,rough,spec);
  vec3 back=volumeLight(end,path.outward,-v,rough,dummy);
  vec3 albedo=optics.y*sqrt(clamp(pigment,0.,1.));
  Transport w=transportSlab(path.travel,extinction*(1.-albedo),extinction*albedo,optics.z,vec3(path.entry),path.exitF);
  vec3 mirror=env(reflect(-v,n),rough*rough)+spec;
  vec3 sun=normalize(sunDirection);
  vec3 daylight=sunColor*sampleSunShadow(p,n)*max(0.,dot(n,sun));
  if(optics.w>0.){
   vec3 lampSpec,unused;
   vec3 lamp=cameraIrradiance(p,n,v,rough,lampSpec,0.,unused);
   mirror+=lamp*wetLobe(n,v,normalize(studioEyeOrigin-p),rough)-lampSpec;
   mirror+=daylight*wetLobe(n,v,sun,rough);
  }else{
   mirror+=daylight*pow(max(0.,dot(n,normalize(v+sun))),mix(160.,3.,rough*rough));
  }
  float shift=0.;
  vec3 behind=vec3(0.);
  if(wallBackground)behind=wallView(p,end,path.ray,shift);
  // For an unresolved shift let hardware blending preserve earlier
  // transparent layers. The shifted portion already includes the
  // camera-to-surface water column and must not be attenuated twice.
  occupied=1.-w.direct.r;
  pass=w.direct.r*(1.-smoothstep(.0,.75,shift));
  transmitted=behind*max(vec3(0.),w.direct-pass);
  return w.reflection*mirror+front*w.front+back*w.rear;
 }
`;

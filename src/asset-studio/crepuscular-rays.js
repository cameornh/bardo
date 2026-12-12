import {cloudLatitudeGLSL} from './cloud-panorama.js';

// Integrate light through openings in the solved cloud deck along the plane
// spanned by the view and the Sun. A neighboring sector estimates how much
// direct light is already present in the panorama's smooth aerosol term.
export const crepuscularFragment=`
 varying vec2 coord;
 uniform sampler2D cloudImage;
 uniform vec3 solarDirection,sunColor,skyEyeKm;
 uniform vec4 cloudLayer,marineAir;
 ${cloudLatitudeGLSL}
 float opening(vec3 d){
  d=normalize(d);
  vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,cloudLatitude(asin(clamp(d.y,-1.,1.))));
  return smoothstep(.035,.53,texture2D(cloudImage,uv).a);
 }
 void main(){
  vec4 sky=texture2D(cloudImage,coord);
  float el=cloudElevation(coord.y),az=(coord.x-.5)*6.2831853;
  vec3 ray=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
  float mu=dot(ray,solarDirection);
  if(mu<.48||el<0.){gl_FragColor=sky;return;}
  vec3 tangent=ray-mu*solarDirection,across=cross(solarDirection,tangent);
  float profile=0.,surround=0.;
  for(int i=0;i<16;i++){
   float f=(float(i)+.5)/16.;
   // Sampling progressively longer segments preserves small bright openings
   // near the light while allowing rays to extend away from the cloud edge.
   float t=.045+.83*f*f;
   vec3 path=mix(solarDirection,ray,t);
   profile+=opening(path);
   surround+=.5*(opening(path+.36*t*across)+opening(path-.36*t*across));
  }
  profile/=16.;surround/=16.;
  float sunUp=smoothstep(.003,.055,solarDirection.y)*(1.-smoothstep(.23,.40,solarDirection.y));
  float underDeck=cloudLayer.x-(skyEyeKm.y-marineAir.w*.001);
  float span=clamp(underDeck/max(.012,ray.y),0.,20.);
  float air=1.-exp(-marineAir.x*span);
  float phase=.48/pow(max(.07,1.52-1.44*mu),1.5);
  float weight=sunUp*smoothstep(.48,.84,mu)*smoothstep(.007,.04,el);
  weight*=smoothstep(.12,.22,cloudLayer.w)*(1.-smoothstep(.87,.98,cloudLayer.w));
  float contrast=profile-surround;
  sky.rgb*=exp(-weight*max(-contrast,0.)*air*12.);
  sky.rgb+=weight*sunColor*phase*air*max(contrast,0.)*5.;
  gl_FragColor=sky;
 }`;

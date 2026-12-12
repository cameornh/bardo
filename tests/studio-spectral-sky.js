// Controlled illumination study, shared by the bench and the photographic gallery.
export const benchSkyGLSL=` float patchHash(vec2 k){return fract(sin(dot(k,vec2(53.1,17.7)))*4358.13);}
 float patchNoise(vec2 p){
  vec2 k=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 hash=vec4(patchHash(k),patchHash(k+vec2(1.,0.)),patchHash(k+vec2(0.,1.)),patchHash(k+vec2(1.)));
  return mix(mix(hash.x,hash.y,f.x),mix(hash.z,hash.w,f.x),f.y);
 }
 vec3 sky(vec2 screen){
  vec3 ray=normalize(viewBasis*vec3(screen*.71*skyZoom/max(.56,min(1.,aspect)),-1.));
  float el=asin(ray.y);
  vec3 sun=vec3(0.,sin(elevation),cos(elevation));float mu=dot(ray,sun);
  float day=smoothstep(-.10,.22,sun.y);
  vec3 sky=mix(vec3(.46,.53,.61),vec3(.088,.21,.41),smoothstep(0.,.85,ray.y))*mix(.15,1.,day);
  if(ray.y<0.)return mix(vec3(.085,.14,.16),vec3(.24,.33,.34),exp(10.*ray.y))*mix(.15,1.,day);
  vec2 q=(vec2(ray.x*.78,el)+ray.z*vec2(.28,.13))*18.;float field=.65*patchNoise(q)+.35*patchNoise(q*2.4+2.1);
  float drops=weather==3?.35+field*.94:1.;
  vec3 optic=weather<2?dropletBow(mu,float(weather)):cloudOptics(mu,weather==4,drops);
  if(weather<2)sky*=.49+.14*field;else sky=mix(sky,vec3(.62,.64,.67)*mix(.15,1.,day),weather==3?.64*smoothstep(.2,.72,field):.2+.16*field);
  sky+=optic*beam*smoothstep(0.,.045,sun.y)*(weather==3?1.8*smoothstep(.17,.53,field)*(1.-smoothstep(.66,.94,field)):.97);
  return sky+beam*day*vec3(3.,2.8,2.5)*smoothstep(.99994,.999995,mu);
 }
`;

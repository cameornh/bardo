// Reconstruct the point in the original mantle volume. Both intersections
// (camera ray and projected footprint) use the same tangent frame.
export const shellFrameGLSL=/* glsl */`
vec4 mantleVolume(vec2 code,vec3 point,vec3 ray,vec2 frame,vec3 radii,out vec2 depth){
 vec3 cell=mod(floor(-code.xxx/vec3(1.,512.,262144.)),vec3(512.,512.,64.));
 cell.z+=64.*mod(floor(code.y/8192.),8.);
 vec3 origin=(cell-256.)/320.;
 float az=mod(code.y,128.)*(6.2831853/128.);
 float el=mod(floor(code.y/128.),64.)*(3.14159265/63.);
 float pitch=mod(floor(code.y/65536.),32.)*.004;
 origin.x+=4.*floor(code.y/2097152.);
 vec3 a=vec3(cos(az),0.,-sin(az));
 vec3 n=vec3(-a.z*sin(el),cos(el),a.x*sin(el));
 mat3 local=mat3(a*.776,cross(n,a)*.776,n*.245)*pitch;
 // A sheared growth front needs the actual principal axes in
 // the mantle frame. Otherwise the grain restarts at each patch.
 if(frame.y>0.){
  vec3 u=cos(frame.x)*a+sin(frame.x)*cross(n,a);
  local=mat3(u*radii.x,cross(u,n)*radii.y,-n*radii.z)*frame.y;
 }
 vec3 p=origin+local*point,d=local*ray;
 depth=vec2(p.z,d.z);
 return vec4(p.xy,d.xy);
}
vec4 mantleVolume(vec2 code,vec3 point,vec3 ray,out vec2 depth){
 return mantleVolume(code,point,ray,vec2(0.),vec3(0.),depth);
}
`;

// Each earlier lip is a cross-section of an expanding, buckling growth
// front. On a projecting spine the lines close around it. In a hollow they
// meet again. Wear erases most seams between growth spurts.
export const shellGrainGLSL=/* glsl */`
// Staggered bands laid down perpendicular to the aperture. Evaluate on
// the skin, with a footprint filter at distance and no internal lobes.
vec3 aperturePigment(vec3 p,vec3 base){
 vec2 d=p.xy+vec2(.232,.116);
 float along=dot(d,vec2(.539,.842));
 float lateral=dot(d,vec2(.842,-.539));
 float angle=atan(p.z,lateral);
 float axial=along+.005*sin(5.*angle+along*9.);
 float age=(axial-.125)/.059;
 float row=floor(age+.5);
 vec2 cell=vec2(age-row,1.64*(fract(1.27324*angle+.5*row+.5)-.5));
 float width=clamp(fwidth(age),.038,.42);
 float spot=1.-smoothstep(.41-width,.41+width,length(cell));
 spot*=step(0.,row)*step(row,3.)*(1.-smoothstep(.164,.24,lateral));
 float grain=.014*cos(108.*axial+2.*sin(3.*angle))+.009*cos(5.*angle);
 return base+(1.-smoothstep(.18,.42,width))*(grain-vec3(.205,.247,.275)*spot);
}
vec3 mantlePigment(vec3 p,vec3 base,vec3 surface,inout vec3 normal){
 float style=floor(.25*p.x+.5);
 p.x-=4.*style;
 vec3 q=p+vec3(.023,.025,.014)*sin(11.*p.zxy+4.*p.yzx+style);
 float age=length(q*vec3(.86+.14*cos(style),1.,1.06))+.12*p.x;
 float flow=dot(sin(32.*p+16.*p.yzx),vec3(.25,.43,.32));
 float flake=dot(cos(55.*p.zxy+22.*p+style),vec3(.33));
 float seam=(15.+mod(style*7.,8.))*age+.23*flow+.093*flake;
 float line=abs(fract(seam)-.5);
 float band=.5+.5*sin(1.84*seam+.69*flow+style);
 float worn=smoothstep(-.42,.77,flow+.32*flake);
 float tint=(.22+.78*band*band)*(.48+.52*worn);
 float groove=1.-smoothstep(.008,.123,line);
 float lip=smoothstep(.1,.2,line)*(1.-smoothstep(.2,.47,line));
 vec3 seeds=sin(127.*q+61.*q.yzx+1.6*sin(44.*q.zxy+style));
 float spot=smoothstep(.62,.93,dot(seeds,vec3(.36,.33,.31))+.17*flake);
 spot*=mix(.21,1.,smoothstep(-.32,.48,flow+.3*cos(4.*style)));
 float calcium=(.12+.88*band)*(.52+.48*worn);
 float fade=1.-smoothstep(.2,.78,fwidth(seam));
 float fleck=1.-smoothstep(.22,.63,24.*length(fwidth(p)));
 float marl=.00036*calcium*(lip-.49*groove);
 vec3 U=cross(dFdy(surface),normal),V=cross(normal,dFdx(surface));
 float det=dot(dFdx(surface),U);
 vec2 slope=fade*vec2(dFdx(marl),dFdy(marl))+
  fleck*.00028*vec2(dFdx(spot),dFdy(spot));
 vec3 relief=sign(det)*(slope.x*U+slope.y*V)/max(abs(det),1.e-12);
 normal=normalize(normal-relief*min(1.,.31/max(length(relief),.001)));
 return base*(1.+fade*(.086*calcium*lip-vec3(.32,.51,.56)*groove*tint)+
   fleck*(.052*flake-vec3(.27,.55,.49)*spot)+.041*flow);
}
`;

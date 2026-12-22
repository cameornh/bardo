// Reconstruct the mantle plane at the actual point on each Gaussian,
// including its thickness. The same plane continues across every join.
export const shellFrameGLSL=/* glsl */`
vec4 mantlePlane(vec2 code,vec3 point,vec3 ray){
 vec2 origin=vec2(mod(-code.x,4096.),floor(-code.x/4096.))/2048.-1.;
 float az=mod(code.y,256.)*(6.2831853/256.);
 float el=mod(floor(code.y/256.),256.)*(3.14159265/255.);
 float pitch=mod(floor(code.y/65536.),32.)*.004;
 origin.x+=4.*floor(code.y/2097152.);
 vec3 a=vec3(cos(az),0.,-sin(az));
 vec3 n=vec3(-a.z*sin(el),cos(el),a.x*sin(el));
 mat3 local=mat3(a*.776,cross(n,a)*.776,n*.245)*pitch;
 vec3 p=local*point,d=local*ray;
 return vec4(origin+p.xy,d.xy)+vec2(.16,.36).xyxy*vec4(p.zz,d.zz);
}
`;

// Successive lips of the mantle leave a fine rust seam and a pale ridge.
// The slower pigmentation cycle breaks the ridges into russet windows.
// Suppress each frequency as it falls below the pixel footprint.
export const shellGrainGLSL=/* glsl */`
vec3 mantlePigment(vec2 p,vec3 base,vec3 surface,inout vec3 normal){
 float style=floor(.25*p.x+.5);
 p.x-=4.*style;
 float a=.58*sin(style*1.8)-.18;
 float u=cos(a)*p.x+sin(a)*p.y,v=cos(a)*p.y-sin(a)*p.x;
 v+=.46*u*u;
 float flute=(u+.025*sin(5.*v+2.*u))/(1.04+.69*v);
 float f=6.2831853*((12.+mod(style,4.))*flute+.06*sin(17.*v+5.*u));
 float t=(v+.022*sin(9.*u+2.*v)+.005*sin(f))*(17.+mod(style*7.,12.));
 float fade=1.-smoothstep(.24,.81,fwidth(t));
 float rib=1.-smoothstep(1.6,5.,fwidth(f));
 float line=fract(t+.055*sin(t*1.7));
 float seam=1.-smoothstep(.015,.175,abs(line-.48));
 float pearl=1.-smoothstep(.0,.26,abs(line-.70));
 float edge=.5+.5*cos(f);
 float windows=smoothstep(-.85,.6,sin(2.45*t+.47*sin(f))+.72*cos(.47*f));
 float fine=(1.-smoothstep(.13,.48,fwidth(t)))*sin(12.56637*t+.55*sin(f));
 float fan=.5-.5*cos(3.141593*style);
 float freckle=smoothstep(.77,1.,.5*cos(f)+.5*sin(1.82*t));
 // Relief in metres. Project the two growth gradients onto the tangent
 // plane so grazing light catches the ridges as a shell rolls. Fade each
 // derivative *after* evaluation to avoid second-order screen derivatives.
 vec3 U=cross(dFdy(surface),normal),V=cross(normal,dFdx(surface));
 float det=dot(dFdx(surface),U);
 float radial=(.00042+.00061*fan)*edge;
 float lip=.00027*(pearl-.32*seam);
 vec2 slope=rib*vec2(dFdx(radial),dFdy(radial))+fade*vec2(dFdx(lip),dFdy(lip));
 vec3 relief=sign(det)*(slope.x*U+slope.y*V)/max(abs(det),1.e-12);
 normal=normalize(normal-relief*min(1.,.44/max(length(relief),.001)));
 return base*(1.+rib*((.09+.13*fan)*sin(f)-(.055+.18*fan)*pow(edge,4.))+
   fade*(.11*pearl-seam*(1.-.55*fan)*(.11+vec3(.34,.51,.6)*windows)
   -vec3(.22,.47,.43)*freckle)+.051*fine);
}
`;

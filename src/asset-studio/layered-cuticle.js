// Finite stack between index-matched low-index media. Scattered light
// outside the stack loses phase on the way back through the outer coat.
// Optical constants are design estimates, not measurements of a bee.
export const cuticleStack=Object.freeze({id:'layered-cuticle',name:'Layered green shell',
 n:1.50,high:1.74,pairs:6,peak:555,width:0});

// Independent CPU reference. Multiply the characteristic matrices of
// alternating transparent quarter-wave layers for each polarization.
export function layerReflectance(f,cosine,scale,nm){
 const c=Math.min(1,Math.abs(cosine));
 if(c===0)return 1;
 const refract=n=>Math.sqrt(1-(1-c*c)/(n*n));
 const low=refract(f.n),high=refract(f.high);
 const phase=.5*Math.PI*f.peak*scale/nm;
 function reflection(p){
  const y=p?f.n/low:f.n*low,q=p?f.high/high:f.high*high,air=p?1/c:c;
  const outer=((air-y)/(air+y))**2;
  let a=1,b=0,u=0,d=1; // real diagonal, imaginary off-diagonal
  function layer(admittance,t){
   const s=Math.sin(phase*t),k=Math.cos(phase*t);
   const m=admittance*s,r=s/admittance;
   [a,b,u,d]=[a*k-b*m,a*r+b*k,u*k+d*m,d*k-u*r];
  }
  for(let j=0;j<f.pairs;j++){layer(q,high);layer(y,low);}
  const R=((a-d)**2+(y*b-u/y)**2)/((a+d)**2+(y*b+u/y)**2);
  return outer+(1-outer)**2*R/(1-outer*R);
 }
 return .5*(reflection(false)+reflection(true));
}

// Same optics in parallel for s and p. With matched entrance and exit
// admittances, a period's reflectance numerator is (q/y-y/q)^2 sin²δH.
// Cayley-Hamilton reduces the product of N periods to U_(N-1)(trace/2).
export const stackGLSL=`
vec3 layerSpectrum(float c,float scale){
 const vec2 indices=vec2(${cuticleStack.n.toFixed(3)},${cuticleStack.high.toFixed(3)});
 vec2 ct=sqrt(1.-(1.-c*c)/(indices*indices));
 vec2 y=indices.x*vec2(ct.x,1./ct.x),q=indices.y*vec2(ct.y,1./ct.y);
 vec2 air=vec2(c,1./c);
 vec2 outer=(air-y)/(air+y);outer*=outer;
 vec2 sum=.5*(q/y+y/q),contrast=q/y-y/q;
 vec2 phase=1.570796327*${cuticleStack.peak.toFixed(2)}*scale*ct;
 vec3 rgb=vec3(0.);
 for(int i=0;i<20;i++){
  vec2 angle=phase/(388.5+17.*float(i));
  vec2 s=sin(angle),k=cos(angle);
  vec2 trace=2.*(k.x*k.y-sum*(s.x*s.y));
  vec2 prev=vec2(0.),u=vec2(1.);
  for(int j=1;j<${cuticleStack.pairs};j++){
   vec2 next=trace*u-prev;prev=u;u=next;
  }
  vec2 num=contrast*s.y*u;
  vec2 R=num*num/(4.+num*num);
  vec2 reflected=outer+(1.-outer)*(1.-outer)*R/(1.-outer*R);
  rgb+=spectralCMF[i]*.5*(reflected.x+reflected.y);
 }
 return clamp(rgb,0.,1.);
}`;

// Model punctures as shallow depressions in the local tangent plane.
// Smooth out their slopes below a pixel. No pigment or fixed light marks.
export const cuticleReliefGLSL=`
vec2 poreSlope(vec2 p){
 vec2 cell=floor(p);
 vec2 center=vec2(nacreHash(vec3(cell,3.)),nacreHash(vec3(cell,7.)));
 vec2 offset=fract(p)-(.32+.36*center);
 float filterWeight=1.-smoothstep(.12,.64,max(length(dFdx(p)),length(dFdy(p))));
 return -offset*(1.25*filterWeight*(1.-smoothstep(.12,.31,length(offset))));
}
vec3 cuticleNormal(vec3 p,vec3 n){
 vec3 slope=vec3(0.);
 slope.xy+=poreSlope(p.xy)*n.z*n.z;
 slope.yz+=poreSlope(p.yz)*n.x*n.x;
 slope.zx+=poreSlope(p.zx)*n.y*n.y;
 return normalize(n+slope-n*dot(n,slope));
}`;

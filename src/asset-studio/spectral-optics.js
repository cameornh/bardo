import {cuticleStack,layerReflectance,stackGLSL} from './layered-cuticle.js';

// Wavelengths and optical spacings in nanometres. The analytic CIE 1931 fit
// is integrated in linear light. Normalize an equal-energy white illuminant
// per channel before display, retaining the signed color-matching weights.
const bell=(x,m,left,right)=>Math.exp(-.5*((x-m)*(x<m?left:right))**2);
export function wavelengthRGB(nm){
  const x=1.056*bell(nm,599.8,.0264,.0323)+.362*bell(nm,442,.0624,.0374)-.065*bell(nm,501.1,.049,.0382);
  const y=.821*bell(nm,568.8,.0213,.0247)+.286*bell(nm,530.9,.0613,.0322);
  const z=1.217*bell(nm,437,.0845,.0278)+.681*bell(nm,459,.0385,.0725);
  return [3.2406*x-1.5372*y-.4986*z,-.9689*x+1.8758*y+.0415*z,.0557*x-.204*y+1.057*z];
}
export function spectralBands(count){
 const bands=Array.from({length:count},(_,i)=>{
  const nm=380+(i+.5)*340/count;
  return {nm,rgb:wavelengthRGB(nm)};
 });
 const white=[0,1,2].map(c=>bands.reduce((s,b)=>s+b.rgb[c],0));
 for(const b of bands)b.rgb=b.rgb.map((v,c)=>v/white[c]);
 return bands;
}
export function integrateSpectrum(bands,response){
 const rgb=[0,0,0];
 for(const {nm,rgb:w} of bands){const v=response(nm);for(let c=0;c<3;c++)rgb[c]+=v*w[c];}
 return rgb.map(v=>Math.max(0,v));
}
export function refractiveIndex(nd,abbe,nm){
 if(!abbe)return nd;
 return nd+(nd-1)/abbe*(1/nm**2-1/587.56**2)/(1/486.13**2-1/656.27**2);
}
// These band centres and widths are representative optical designs, not
// species-specific measured spectra. Film entries specify physical thickness.
export const finishes=[
 {id:'none',name:'Uncoated',n:1,peak:0,width:1},
 {id:'soap',name:'Soap film',n:1.333,peak:410,width:0,substrate:1},
 {id:'gasoline',name:'Gasoline film on water',n:1.43,peak:315,width:0,substrate:1.333},
 {id:'pearl',name:'Pearl nacre',n:1.61,peak:595,width:64},
 {id:'morpho',name:'Morpho wing scales',n:1.49,peak:478,width:29},
 {id:'tiger-beetle',name:'Tiger beetle cuticle',n:1.57,peak:578,width:37},
 {id:'abalone',name:'Abalone nacre',n:1.63,peak:350,width:25},
 {id:'squid',name:'Squid iridophore',n:1.44,peak:570,width:35},
 {id:'opal',name:'Precious opal domains',n:1.42,peak:610,width:24},
 {id:'grating',name:'Oriented diffraction grooves',n:1,peak:1200,width:22}
];
// Preserve the original optical bench palette and all its numeric IDs.
export const studioFinishes=[...finishes,cuticleStack];
export const finishIndex=id=>Math.max(0,studioFinishes.findIndex(f=>f.id===id));
function airy(a,b,phase){
 const ab2=2*a*b*Math.cos(phase);
 return (a*a+b*b+ab2)/(1+(a*b)**2+ab2);
}
export function finishResponse(id,cosine,scale,nm){
 const f=studioFinishes[id],c=Math.max(.005,Math.min(1,Math.abs(cosine)));
 if(f.pairs)return layerReflectance(f,c,scale,nm);
 const t=Math.sqrt(1-(1-c*c)/f.n**2);
 if(f.substrate){
  const s=Math.sqrt(1-(1-c*c)/f.substrate**2);
  const phase=4*Math.PI*f.n*f.peak*scale*t/nm;
  return .5*(airy((c-f.n*t)/(c+f.n*t),(f.n*t-f.substrate*s)/(f.n*t+f.substrate*s),phase)
   +airy((f.n*c-t)/(f.n*c+t),(f.substrate*t-f.n*s)/(f.substrate*t+f.n*s),phase));
 }
 if(id===6){
  // Round-trip optical path in one aragonite tablet and one organic sheet.
  const organicCos=Math.sqrt(1-(1-c*c)/1.43**2);
  const path=2*(f.n*f.peak*scale*t+1.43*25*organicCos);
  let reflectance=.065;
  for(let order=1;order<=5;order++){
   const width=14+22/order,delta=(nm-path/order)/width;
   reflectance+=(.86/order**.45)*Math.exp(-.5*delta*delta);
  }
  return Math.min(1,reflectance);
 }
 return id===0||id===9?0:Math.exp(-.5*((nm-f.peak*scale*t)/f.width)**2);
}
// Reflection grating, first and second diffracted orders of a finite groove patch.
export function gratingResponse(pathDifference,nm){
 return .68*Math.exp(-.5*((nm-pathDifference)/22)**2)+.24*Math.exp(-.5*((nm-pathDifference/2)/17)**2);
}
export const materialBands=spectralBands(20);
const float=x=>Number(x).toFixed(8);
const glArray=(type,name,values)=>'const '+type+' '+name+'['+values.length+']='+type+'['+values.length+']('+values.join(',')+');';
export const spectralGLSL=[
 glArray('vec3','spectralCMF',materialBands.map(b=>'vec3('+b.rgb.map(float).join(',')+')')),
 glArray('vec4','spectralFinish',studioFinishes.map(f=>'vec4('+[f.n,f.peak,f.width,f.substrate??0].map(float).join(',')+')'))
].join('\n')+`
${stackGLSL}
float spectralAiry(float a,float b,float cosPhase){
 float ab=a*b,term=2.*ab*cosPhase;
 return (a*a+b*b+term)/(1.+ab*ab+term);
}
vec3 finishSpectrum(int id,float cosine,float scale){
 if(id==9)return vec3(0.);
 vec4 f=spectralFinish[id];float c=clamp(abs(cosine),.005,1.);
 if(id==${finishIndex(cuticleStack.id)})return layerSpectrum(c,scale);
 float t=sqrt(1.-(1.-c*c)/(f.x*f.x));
 float peak=f.y*scale*t, phase=12.5663706*f.x*peak;
 vec4 interfaceR=vec4(0.);
 if(f.w>0.){
  float s=sqrt(1.-(1.-c*c)/(f.w*f.w));
  interfaceR=vec4((c-f.x*t)/(c+f.x*t),(f.x*t-f.w*s)/(f.x*t+f.w*s),
                  (f.x*c-t)/(f.x*c+t),(f.w*t-f.x*s)/(f.w*t+f.x*s));
 }
 float nacrePath=id==6?2.*(f.x*peak+1.43*25.*sqrt(1.-(1.-c*c)/(1.43*1.43))):0.;
 vec3 color=vec3(0.);
 for(int i=0;i<20;i++){
  float nm=388.5+17.*float(i),response;
  if(f.w>0.){float wave=cos(phase/nm);response=.5*(spectralAiry(interfaceR.x,interfaceR.y,wave)+spectralAiry(interfaceR.z,interfaceR.w,wave));}
  else if(id==6){
   response=.065;
   for(int j=1;j<=5;j++){
    float order=float(j),delta=(nm-nacrePath/order)/(14.+22./order);
    response+=.86*pow(order,-.45)*exp(-.5*delta*delta);
   }
   response=min(1.,response);
  }else{float d=(nm-peak)/f.z;response=exp(-.5*d*d);}
  color+=spectralCMF[i]*response;
 }
 return clamp(color,0.,1.);
}
// Continuous object-space growth fronts. Neighbouring stacks share a local
// thickness across a terrace. Disorder rounds the boundary between terraces.
float nacreHash(vec3 p){
 p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float nacreNoise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(nacreHash(i),nacreHash(i+vec3(1,0,0)),f.x),
                mix(nacreHash(i+vec3(0,1,0)),nacreHash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(nacreHash(i+vec3(0,0,1)),nacreHash(i+vec3(1,0,1)),f.x),
                mix(nacreHash(i+vec3(0,1,1)),nacreHash(i+vec3(1)),f.x),f.y),f.z);
}
float nacreSpacing(vec3 p){
 vec3 q=p*vec3(2.7,3.6,2.2);
 vec3 warp=vec3(nacreNoise(q*.77),nacreNoise(q*.71+13.),nacreNoise(q*.8-7.));
 q+=1.35*warp;
 float growth=nacreNoise(q)+.24*nacreNoise(3.8*q+warp)+.085*nacreNoise(9.*q)+.036*nacreNoise(21.*q);
 float terrace=9.*growth,level=floor(terrace)+smoothstep(.18,.80,fract(terrace));
 return .68+.064*level+.043*nacreNoise(q*16.+warp);
}
float localSpacing(int id,vec3 p){
 if(id==1||id==2)return 1.+.18*sin(5.*p.y+2.*sin(3.*p.x+1.6*p.z));
 if(id==6)return nacreSpacing(p);
 if(id==8){
  vec3 q=p*5.;vec3 cell=floor(q);float nearest=8.,spacing=1.;
  for(int i=0;i<8;i++){
   vec3 k=cell+vec3(i%2,(i/2)%2,i/4);
   vec3 seed=fract(sin(vec3(dot(k,vec3(7.,53.,19.)),dot(k,vec3(37.,11.,83.)),dot(k,vec3(23.,17.,41.))))*4375.16);
   vec3 d=k+.48*(seed-.5)-q;float rr=dot(d,d);
   if(rr<nearest){nearest=rr;spacing=.75+.42*seed.z;}
  }
  return spacing;
 }
 return 1.;
}
vec3 structuralLight(vec3 lit,vec2 coat,vec3 p,vec3 n,vec3 eye,vec3 light,vec3 beam,vec3 axis,float rough){
 int id=int(coat.x+.5);if(id==0)return lit;
 vec3 h=normalize(light+eye+vec3(.000001));float nl=max(0.,dot(n,light)),nh=max(0.,dot(n,h));
 if(id==${finishIndex(cuticleStack.id)}){
  // An illuminated microfacet faces the half vector. Use its incidence
  // for interference and the macroscopic normal for projected area.
  if(nl<=0.)return lit;
  float nv=max(.0001,dot(n,eye)),a2=max(.0025,rough*rough);
  float b=1.+(a2-1.)*nh*nh;
  float mask=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
  vec3 R=finishSpectrum(id,dot(eye,h),coat.y);
  // GGX with correlated masking. Scene beams use Lambertian-white units.
  return lit+beam*R*(a2*nl/(2.*b*b*mask));
 }
 float lobe=pow(nh,id==3?3.:id==4?9.:6.);
 if(id==4)lobe*=exp(-7.*pow(dot(h,axis)-dot(n,axis),2.));
 vec3 spectral=finishSpectrum(id,dot(eye,h),coat.y*localSpacing(id,p));
 if(id==9){
  vec3 projected=axis-n*dot(axis,n);float len=length(projected);if(len<.0001)return lit;
  vec3 tangent=projected/len;
  float path=1200.*coat.y*abs(dot(eye+light,tangent));spectral=vec3(0.);
  for(int i=0;i<20;i++){
   float nm=388.5+17.*float(i);vec2 delta=(vec2(nm)-path*vec2(1.,.5))/vec2(22.,17.);
   spectral+=spectralCMF[i]*dot(vec2(.68,.24),exp(-.5*delta*delta));
  }
  spectral=clamp(spectral,0.,1.);
  float across=dot(eye+light,cross(n,tangent));
  lobe=exp(-18.*across*across);
 }
 if(id==6){
  // Patchy tablet order and roughness break up the specular envelope, while
  // the underlying neutral nacre stays visible between coloured reflections.
  float domain=nacreNoise(p*13.+2.8*nacreNoise(p*3.));
  float order=smoothstep(.08,.89,domain);
  float flash=pow(nh,22.);
  return lit*(.53+.22*domain)+spectral*(.45*lit+beam*nl*(.12+1.16*flash)*(.35+.65*order))
       +beam*nl*(.035+.20*order)*flash;
 }
 float body=id==3?.84:.38;
 return body*lit+spectral*(.24*lit+beam*(nl*lobe*(id<=2?3.2:.83)));
}
vec3 structuralLight(vec3 lit,vec2 coat,vec3 p,vec3 n,vec3 eye,vec3 light,vec3 beam,vec3 axis){
 return structuralLight(lit,coat,p,n,eye,light,beam,axis,.26);
}`;

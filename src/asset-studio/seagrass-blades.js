// A flat leaf keeps one width direction from sheath to tip, so adjacent
// ribbon sections meet along an edge even as current shears the whole shoot.
export function flatLeaf(emit,root,angle,length,width,curl,rank,age,trait,shoal,thread){
 const dx=Math.cos(angle),dz=Math.sin(angle),bx=-dz*width,bz=dx*width;
 const lean=.07+.22*rank,bend=.34+curl*(thread?1.24:shoal?.52:1.68);
 const green=thread?thread.color:shoal?[.17,.34,.092]:[.083,.27,.083];
 const sections=shoal||thread?3:5;
 let from=root;
 for(let j=1;j<=sections;j++){
  const t=j/sections,theta=lean+bend*t;
  const run=length*(Math.cos(lean)-Math.cos(theta))/bend;
  const rise=length*(Math.sin(theta)-Math.sin(lean))/bend;
  const to=[root[0]+dx*run,root[1]+rise,root[2]+dz*run];
  const ax=(to[0]-from[0])*.5,ay=(to[1]-from[1])*.5,az=(to[2]-from[2])*.5;
  const half=Math.hypot(ax,ay,az),thickness=thread?thread.thickness:shoal?.00016:.00030;
  const axes=[ax,ay,az,bx,0,bz,-dx*ay/half*thickness,(ax*dx+az*dz)/half*thickness,-dz*ay/half*thickness];
  const wear=age*rank*t*t*.22;
  const color=green.map((c,k)=>c*(.76+.26*t)*(1-wear)+[.35,.27,.096][k]*wear);
  // The last section alone has a rounded turtle-grass tip or the small
  // paired notches of Halodule. The rest joins edge to edge.
  const blade=j<sections?4:thread?8:shoal?6:5;
  emit((from[0]+to[0])*.5,(from[1]+to[1])*.5,(from[2]+to[2])*.5,axes,color,.48,46,root,trait,blade);
  from=to;
 }
}

// On a folded sheet, adjacent broad faces need the same two edge
// points. Carry the two averaged half widths in the draw buffer. The
// simulation retains the thickness and the full covariance at each node.
export function joinSheet(b,c,i,e,prev){
 const first=!(prev?.blade>=9)||prev.anchor!==e.anchor||e.rootStroke||
  prev.benthic?.[3]!==e.benthic?.[3];
 for(let k=i*3;k<i*3+3;k++){
  const w=b.array[k];
  c.array[k]=w;
  if(first)b.array[k]=.39*w;
  else{
   c.array[k-3]=b.array[k]=.5*(w+c.array[k-3]);
  }
 }
}

export const sheetSpans=16;
export const bladeVertexGLSL=`
 if(propColor.a>=4.){
  vFinish=2.-propColor.a;
  vRough=.48;
  uvG=position.xy;
  // The narrow edge still presents the thickness of a physical blade.
  vec3 sight=normalize(cameraPosition-centerW);
  vec3 across=cross(A,sight);
  float face=dot(B,across)*dot(C,across)<0.?-1.:1.;
  bool folded=propColor.a>=9.;
  vec3 width=folded?(position.x<0.?B:C):B+face*C;
  if(propColor.a==7.){
   // Cylindrical blades retain their projected diameter at every azimuth.
   // Extend the quad by one radius for a round joint at shared endpoints.
   float radius=.5*(lB+lC);
   width=length(across)>.00000001?normalize(across)*radius:B;
   uvG.x*=1.+radius/max(lA,.000001);
  }
  worldPos=centerW+A*uvG.x+width*uvG.y;
  vFrontOffset=vec3(0.);vDomeNormal=vec3(0.);vEyeLocal=vec4(0.);vRayLocal=vec3(0.);
  vec3 along=folded?A+.5*uvG.y*(C-B):A;
  vec3 n=normalize(cross(along,folded||propColor.a==7.?width:B));
  if(dot(n,cameraPosition-worldPos)<0.)n=-n;
  vSurfNorm=normalize(n+vec3(0.,.35,0.));
  vDustHeight=vec2(worldPos.y-rootY,0.);
  vBrushUV=vec4(propCenter.xz*.37,lA/max(lB,.00001),film);
  if(folded){
   // Spans share a material coordinate, even after a tear.
   vFinish=-7.;
   vBrushUV=vec4(fract(propColor.a)+position.x/${2*sheetSpans}.,0.,0.,0.);
  }
  vHaze=gaussianAerialVeil(dist,hazeDensity);
  gl_Position=rasterClip(projectionMatrix*viewMatrix*vec4(worldPos,1.));
  return;
 }`;

export const bladeFragmentGLSL=`
 if(vFinish<=-2.){
  float fromTip=(1.-uvG.x)*vBrushUV.z;
  if(vFinish==-7.){
   float t=vBrushUV.x,edge=sign(uvG.y);
   float ripple=.064*sin(34.*t+edge*2.)+.039*sin(62.*t+edge*1.7)+.022*sin(113.*t);
   float tip=max(0.,(t-.897)*9.71);
   if(abs(uvG.y)>(.859+ripple)*sqrt(max(0.,1.-tip*tip)))discard;
  }
  if(vFinish==-5.){
   float end=max(0.,abs(uvG.x)-1.)*vBrushUV.z;
   if(dot(vec2(end,uvG.y),vec2(end,uvG.y))>1.)discard;
  }
  if(vFinish==-3. && fromTip<1. && length(vec2(1.-fromTip,uvG.y))>1.)discard;
  if(vFinish==-6. && abs(uvG.y)>fromTip/9.)discard;
  if(vFinish==-4. && fromTip<.52*(1.-2.*abs(abs(uvG.y)-.5)))discard;
  r2=0.;
 }`;

// The collision samples in sea-hare-form follow the same moving axes.
// Distances are in body lengths, with the sole at z = 0. A single field
// supplies both interfaces and the intervals of tissue along a light ray.
export const hareSurfaceGLSL=/* glsl */`
 float hareSweep(vec3 p,vec3 a,vec3 b,float ra,float rb,out float u){
  vec3 axis=b-a;
  u=clamp(dot(p-a,axis)/dot(axis,axis),0.,1.);
  return length(p-a-axis*u)-mix(ra,rb,u*u*(3.-2.*u));
 }
 float hareFold(vec3 p,float side,float seed,out float hem){
  float ripple=sin(24.*p.x+side*1.3+seed*4.);
  float curl=smoothstep(.17,.392,p.z);
  float lip=.071+.017*sin(17.*p.x+side+seed*5.);
  vec3 q=vec3(p.x+.094,p.y*side-mix(.121,lip,curl),p.z-.218);
  vec3 r=vec3(.268,.089-.034*curl,.169+.016*ripple);
  // Follow the rolling margin, including the slopes near both ends.
  hem=q.z/r.z+.48*pow(clamp(abs(q.x/r.x),0.,1.),2.);
  return seaOval(q,r);
 }
 vec3 hareHead(vec3 p,float angle,float reach){
  float c=cos(angle),s=sin(angle);
  vec2 h=mat2(c,-s,s,c)*vec2(p.x-.136,p.y);
  return vec3(h.x-(.047+.197*reach),h.y,p.z);
 }
 float hareField(vec3 p,vec4 tag,vec4 frame,out vec3 pattern){
  p.z+=.19;
  float reach=frame.x,seed=frame.z;
  float left,right,u;
  float a=hareFold(p,-1.,seed,left);
  float b=hareFold(p, 1.,seed,right);
  float mound=seaOval(p-vec3(-.076,0.,.146),vec3(.296,.188,.14));
  float back=seaMeld(mound,seaMeld(a,b,.018),.063);
  float sole=seaOval(p-vec3(-.082,0.,.051),vec3(.398+frame.w,.157,.051));
  float tail=seaOval(p-vec3(-.35,0.,.032),vec3(.166,.08,.032));
  back=seaMeld(back,seaMeld(sole,tail,.022),.043);
  float hem=mix(left,right,smoothstep(-.02,.02,a-b));
  pattern=vec3(hem,0.,0.);
  if(p.x< -.16)return back;

  vec3 h=hareHead(p,tag.y,reach);
  float side=sign(h.y);
  h.y=abs(h.y);
  vec3 base=vec3(-.035,.057,.162);
  vec3 end=vec3(-.075*reach,.097+.02*reach*sin(6.*seed+.6*side),.223+.116*reach);
  float ear=hareSweep(h,base,end,.041,.024,pattern.y);
  // A rolled lip with a small open flute continuing down one face.
  vec3 rim=h-end;
  rim.x-=(end.x-base.x)*clamp(rim.z/(end.z-base.z),-.6,0.);
  float groove=length(vec3(rim.xy-vec2(.014,-.005),.61*min(0.,rim.z+.029)))-.013;
  ear=-seaMeld(-ear,groove,.01);
  float feeler=hareSweep(h*vec3(1.,1.,1.28),vec3(.045,.055,.081*1.28),
    vec3(.086+.072*reach,.087+.059*reach,(.093+.031*reach)*1.28),.045,.021,pattern.z);
  float lip=hareSweep(h,vec3(0.,0.,.079),vec3(.068,0.,.096-.078*reach),.05,.021,u);
  float face=seaMeld(seaOval(h-vec3(0.,0.,.102),vec3(.112,.115,.097)),lip,.026);
  // A withdrawing tip disappears into the head instead of spreading
  // its dark pigment over the cheek or the adjoining fold.
  float exposed=min(back,face);
  pattern.y*=1.-smoothstep(-.021,.019,ear-exposed);
  pattern.z*=1.-smoothstep(-.02,.021,feeler-exposed);
  face=seaMeld(seaMeld(face,ear,.043),feeler,.038);
  vec3 neck=vec3(.136,0.,.103)+vec3(cos(tag.y),sin(tag.y),0.)*(.047+.197*reach);
  float throat=hareSweep(p,vec3(.046,0.,.13),neck,.106,.098,u);
  return seaMeld(back,seaMeld(throat,face,.044),.069);
 }

 // Value noise on the volume keeps the spots round where the side
 // turns over the top of the mantle. Filter the high bands by footprint.
 vec4 hareSeeds(vec3 cell){
  vec4 n=dot(cell,vec3(1.,113.,317.))+vec4(0.,1.,113.,114.);
  return fract(4375.29*sin(mod(n,1137.)*1.71));
 }
 float hareCloud(vec3 q){
  vec3 cell=floor(q),f=fract(q);
  f=f*f*(3.-2.*f);
  vec4 r=mix(hareSeeds(cell),hareSeeds(cell+vec3(0.,0.,1.)),f.z);
  return mix(mix(r.x,r.y,f.x),mix(r.z,r.w,f.x),f.y);
 }
 // The welt and bands are gradients along the curved tissue. Carry
 // pigment in the head's frame as the animal extends and turns.
 vec3 harePigment(vec3 p,vec3 pattern,vec4 tag,vec4 frame,float pixel,vec3 tint,inout vec3 relief){
  p.z+=.19;
  vec3 h=hareHead(p,tag.y,frame.x);
  float head=smoothstep(-.208,-.075,h.x)*(1.-smoothstep(.14,.23,abs(h.y)));
  vec3 q=mix(p,h,head)+frame.z*2.;
  float blot=hareCloud(q*9.)-.5;
  float grain=hareCloud(q*43.+blot*.83)-.5;
  float fine=1.-smoothstep(.004,.019,pixel);
  // Fine, shallow variation in the tangent of the wet coat. Retain
  // the macroscopic normal for the ray through the bulk of the tissue.
  vec3 slope=vec3(hareCloud(p*39.+frame.z),hareCloud(p.zxy*36.+frame.z+4.),
                  hareCloud(p.yzx*41.+frame.z+7.))-.5;
  relief=normalize(relief)+fine*.155*slope;
  float flank=smoothstep(.02,.172,p.z)*(1.-head);
  float marbling=smoothstep(-.34,.29,blot+.31*grain);
  vec3 chestnut=mix(vec3(.26,.045,.024),vec3(.814,.31,.087),marbling);
  vec3 dye=mix(vec3(.881,.381,.138),chestnut,.31+.62*flank);
  vec3 cream=vec3(.976,.781,.474);
  float flecks=smoothstep(.242,.455,grain+.14*blot);
  float pin=smoothstep(.245,.465,hareCloud(q*89.+.62*grain)-.5);
  dye=mix(dye,cream,(.17+.55*flank)*(flecks+.49*pin)*fine);
  float edge=pattern.x+.109*grain+.161*blot;
  float fold=flank*(1.-smoothstep(.81,1.07,abs(p.x+.094)/.268));
  dye=mix(dye,cream,fold*.51*exp(-113.*(edge-.735)*(edge-.735)));
  vec3 ink=vec3(.069,.011,.013);
  dye=mix(dye,ink,fold*.86*smoothstep(.76,1.01,edge));
  float top=pattern.y*smoothstep(.138,.206,h.z);
  float oral=pattern.z*(1.-smoothstep(.132,.178,h.z))*smoothstep(.05,.09,abs(h.y));
  float tip=max(top,oral);
  dye=mix(dye,cream,.62*smoothstep(.34,.64,tip));
  dye=mix(dye,ink,.96*smoothstep(.58,.95,tip+.07*grain));
  // The eye is a small embedded patch at the base of each rhinophore.
  float spot=length(h.xz-vec2(.033,.16));
  float eye=(1.-smoothstep(.003,.011+pixel,spot))*smoothstep(.035,.067,abs(h.y));
  dye=mix(dye,vec3(.017,.007,.004),eye*head);
  return dye*tint/vec3(.74,.28,.112);
 }
`;

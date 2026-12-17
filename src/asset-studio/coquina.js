// Donax variabilis. Forward is the long, rounded anterior end. The short
// posterior end bears the siphons. A pair of valves meets at the dorsal
// ligament and opens a little at the opposite edge to let the foot pass.
const clamp=x=>Math.max(0,Math.min(1,x));
export const valveDepth=.62;
// Use the adult length, independent of age, pose and camera detail.
export const coquinaSeed=length=>1+(length*1321.17%1);
export function coquinaPose(a,time=0){
 const buried=clamp((a.burrowDepth??0)/.022);
 const tucked=a.carried||a.retracted||a.fear>.25;
 const pump=.5+.5*Math.sin((a.phase??0)+time*3.2);
 const feeding=a.state==='filter-feeding',digging=a.state==='burrowing';
 const tubes=tucked?0:feeding?.9+.1*pump:a.state==='swash-emerging'?.25:0;
 const foot=tucked?0:digging?.66+.34*pump:a.state==='swash-emerging'?.53:feeding?.12:0;
 return {tubes,foot,angle:.009+.113*foot+.056*tubes,tilt:a.carried?0:.88*buried};
}

// One covariance per valve. The sign tells the shader which valve needs
// its pigment coordinates reflected. No extra random draws on sector load.
export function drawCoquina(out,a,size,density,detail,time,ellipsoid,segment){
 const {tubes,foot,angle,tilt}=coquinaPose(a,time);
 const L=size.len,W=size.width*.5,H=size.height*.5;
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
 const F=[c*ct,-st,s*ct],B=[s,0,-c],N=[c*st,ct,s*st];
 const point=(f,b,n)=>[a.x+f*F[0]+b*B[0]+n*N[0],a.y+f*F[1]+n*N[1],a.z+f*F[2]+b*B[2]+n*N[2]];
 const seed=coquinaSeed(a.len);
 const cos=Math.cos(angle),sin=Math.sin(angle);
 const water=a.state==='filter-feeding'?1:0;
 for(const sign of [1,-1]){
  const center=point(0,.91*W*(1-cos)+.5*H*sin,sign*(.91*W*sin+.5*H*cos));
  const side=B.map((v,i)=>W*(v*cos*sign-N[i]*sin));
  const e=ellipsoid(out,...center,...F.map(v=>v*.5*L),...side,valveDepth*H/W,
   ...a.color,density,.055,water,.26,0,0,.012);
  if(e){e.coquina=sign*seed;e.micro=true;}
 }
 if(!detail)return;
 // Keep small appendages continuous at the seam. Each pair of tubes has
 // distinct bores and rests against the short end when the clam closes.
 const begin=out.length;
 if(foot>.05){
  const toe=point(L*(.29+.29*foot),-W*(.72+.46*foot),-H*.46*foot);
  segment(out,...point(.22*L,-.56*W,0),...toe,.076*L,.79,.58,.39,density,.09,water,.47,0,.13,.004);
 }
 if(tubes>.05)for(const side of [-1,1]){
  const width=(side>0?.032:.041)*L;
  const b=(-.21+.16*side)*W;
  const x=-L*(.46+tubes*(side>0?.17:.116)),y=H*(.16+.64*tubes);
  const end=point(x,b-.07*W,y);
  const root=point(-.36*L,b,0);
  segment(out,...root,...end,width,.77,.63,.47,density,.09,water,.8,.31,0,.12,.004);
  // Turn the opening upward at the tip, just beyond the rounded tube.
  const lip=point(x-.54*width,b-.07*W,y+.59*width);
  ellipsoid(out,...lip,...F.map((v,i)=>(v+N[i])*.39*width),...B.map(v=>v*width*.58),.42,
   .125,.071,.058,density,.06,water,.35,0,0,.01);
 }
 for(let i=begin;i<out.length;i++)out[i].micro=true;
}

// A convex, piecewise quadratic wedge in the unit covariance frame.
// The four shoulder terms flatten the hinge, truncate the short end and
// turn the ventral margin up at the rear. xyz returns the analytic gradient.
export const coquinaGLSL=/* glsl */`
 vec4 coquinaField(vec3 p){
  vec4 edge=max(vec4(0.),vec4(.68*p.x+p.y-.48,-p.x+.53*p.y-.64,
             -p.y-.72,-.82*p.x-.52*p.y-.685));
  vec4 k=edge*vec4(3.65,3.55,3.2,3.8);
  vec3 g=p*vec3(.95,.8,.69);
  float d=dot(p,g)+dot(edge,k)+.31*p.z-1.;
  g.xy+=vec2(.68*k.x-k.y-.82*k.w,k.x+.53*k.y-k.z-.52*k.w);
  return vec4(2.*g+vec3(0.,0.,.31),d);
 }
 void coquinaValve(vec3 closest,vec3 eye,vec3 forwardAxis,vec3 hingeAxis,vec2 aspect,
                   float seed,bool loose,inout float depth,inout vec3 pigment,out vec3 normal){
  // The original Gaussian still supplies coverage, pose, scale and ray.
  // Intersect the outer wall or the inside of the cup through its open lip.
  vec3 scale=vec3(1.,sign(seed),${valveDepth});
  vec3 o=closest*scale+vec3(0.,0.,.5),v=eye*scale;
  // Take derivatives on the uncut ray. Neighboring pixels can hit
  // opposite sides of the lip or leave the shell entirely.
  vec3 ox=dFdx(o),oy=dFdy(o),vx=dFdx(v),vy=dFdy(v);
  bool inner=false,lip=false;
  if(v.z<-.00001){
   float plane=-o.z/v.z;
   float d=coquinaField(o+plane*v).w;
   if(d<=0.){
    inner=d<-.122;
    lip=!inner;
    depth=plane;
   }
  }
  if(!lip){
   // The field is convex. A tangent from outside approaches the near
   // root monotonically. Reverse the ray to find the inside wall.
   float direction=inner?-1.:1.;
   depth=direction*1.72;
   for(int i=0;i<6;i++){
    vec4 f=coquinaField(o+v*depth);
    float slope=direction*dot(f.xyz,v);
    if(slope<=.00001)discard;
    depth-=direction*(f.w+(inner?.122:0.))/slope;
   }
  }
  vec3 p=o+v*depth;
  vec4 f=coquinaField(p);
  if(p.z<-.0001||(!lip&&abs(f.w+(inner?.122:0.))>.003))discard;
  vec3 g=lip?vec3(0.,0.,-1.):inner?-f.xyz:f.xyz;
  vec3 dx=ox+depth*vx,dy=oy+depth*vy;
  vec3 slope=g/max(.0001,dot(g,v));
  vec2 qx=dx.xy-v.xy*dot(slope,dx),qy=dy.xy-v.xy*dot(slope,dy);
  float aa=max(.0001,max(length(qx),length(qy)));
  vec2 q=p.xy;
  vec2 delta=q-vec2(-.347,.943);
  float dist2=dot(delta,delta);
  vec4 edge=coquinaField(vec3(q,0.));
  float inset=max(0.,-edge.w);
  // Concentric increments expand from the beak to the actual margin.
  float denom=max(.0001,dist2+inset);
  float age=dist2/denom;
  vec2 ageGrad=(2.*delta*(1.-age)+age*edge.xy)/denom;
  float a=atan(delta.x,-delta.y);
  float variant=abs(seed)-1.;
  float phase=variant*31.4;
  float grain=textureGrad(grainMap,q*.18+variant,qx*.18,qy*.18).a*2.-1.;
  float fleck=textureGrad(grainMap,q*1.6+variant,qx*1.6,qy*1.6).r-.5;
  float spacing=age+.005*grain+.006*sin(age*17.+phase);
  float fine=spacing*245.;
  float radial=a*154.+.55*grain;
  float rings=sin(fine)*(1.-smoothstep(.5,3.2,245.*length(ageGrad)*aa));
  float ribs=sin(radial)*(1.-smoothstep(.6,3.4,154.*aa*inversesqrt(dist2+.0001)))*smoothstep(.1,.65,age);
  float rear=1.-smoothstep(-.51,-.12,a);
  vec2 outward=normalize(delta+vec2(.0001));
  vec2 tangent=vec2(-outward.y,outward.x);
  float rim=smoothstep(.87,.995,age);
  if(inner||lip){
   // A polished basin with a violet pallial line, hinge teeth and a
   // finely crenulated inner margin on the posterior side.
   float line=1.-smoothstep(.005,.023+aa,abs(inset-.248));
   float teeth=sin(107.*q.x)*smoothstep(.52,.85,q.y);
   pigment=mix(vec3(.8,.69,.55),vec3(.39,.235,.45),smoothstep(.16,.86,inset)*(.47+.4*variant));
   pigment*=.96-.21*line+.09*teeth+.13*ribs*rim;
   if(!loose)pigment*=.25;
  }else{
   float beam=a*(8.+floor(variant*6.))+phase+.085*grain+.039*sin(age*21.+phase);
   float fan=sin(beam)+.43*cos(beam*2.7+phase)+.21*sin(6.1*beam);
   float rays=smoothstep(.16,.48,fan)*(.6+.4*smoothstep(-.9,.65,cos(beam*.54)));
   float breaks=.5+.5*sin(22.*spacing+phase+sin(spacing*18.));
   float bands=smoothstep(.63,.93,breaks);
   float plain=smoothstep(.77,.96,variant);
   float ink=(rays*(.66+.18*breaks)+.29*bands)*(1.-.91*plain);
   ink*=smoothstep(.012,.23,age)*(1.-smoothstep(.04,.19,aa));
   vec3 base=mix(vec3(.93,.82,.62),pigment,.46);
   vec3 stripe=pigment*mix(vec3(.55,.26,.30),vec3(.38,.28,.56),smoothstep(.37,.65,variant));
   pigment=mix(base,stripe,clamp(ink,0.,.96));
   pigment*=1.+.105*grain+.14*fleck+.065*rings+(.025+.058*rear)*ribs;
   pigment*=1.-.25*rim*(1.-.28*ribs);
   if(loose)pigment=mix(pigment,vec3(.81,.74,.61),.19);
   g.xy+=length(g)*(.074*rings*outward+(.022+.072*rear)*ribs*tangent+.024*grain);
  }
  normal=normalize(mat3(forwardAxis,hingeAxis,cross(forwardAxis,hingeAxis))*(g*scale*vec3(aspect,1.)));
 }
`;

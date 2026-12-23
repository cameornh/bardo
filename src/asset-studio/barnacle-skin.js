// One projected covariance bounds the shell and operculum. Local x runs
// along the slit, y across it, z from the cement (-1) to the summit (+1).
// tag = specimen rank, live opening, summit radius / basal radius.
export const barnacleGLSL = /* glsl */`
 float barnacleBevel(float a,float b,float k){
  float f=max(0.,k-abs(a-b));
  return max(a,b)+.25*f*f/k;
 }

 // Parietes meet along six sutures. Warp the radial directions before
 // evaluating cos(3 theta) so that the plates have unequal widths. Their
 // overlap narrows towards the top and notches the lip of the orifice.
 vec2 barnacleRadial(vec3 p,float seed){
  return p.xy-vec2((.16*seed-.05)*(.5+.5*p.z),0.);
 }
 vec4 barnacleWall(vec2 q,float h,vec3 tag){
  vec2 w=q*vec2(.95,1.07);
  float r=max(.001,length(w));
  vec2 d=w/r;
  float c=d.x*(4.*d.x*d.x-3.);
  float s=d.y*(3.-4.*d.y*d.y);
  float joint=abs(c+.19*d.y+.25*(tag.x-.5)*s+.12*h);
  float groove=1.-smoothstep(.0,.27-.139*h,joint);
  float tooth=.014*c*s*(8.*c*c-4.);
  float crest=.859+.083*joint+.056*d.x+.027*s-.032*groove+tooth;
  float apex=length(q*vec2(.87,1.1))+.22*abs(q.x*q.y)/r;
  float radius=mix(length(q),apex,h);
  float width=mix(.968,tag.z,h)-.077*h*(1.-h);
  width+=.035*s+.041*(tag.x-.5)*c+.042*(joint-.5)-.021*groove;
  width+=.044*(1.-h)*(d.x*d.y+s*c);
  float outer=radius-width;
  float inner=apex-tag.z+.159+.16*(crest-h)+.021*c+.019*groove;
  float wall=barnacleBevel(outer,-inner,.038);
  return vec4(barnacleBevel(wall,2.*(h-crest),.073),inner,groove,crest);
 }

 // Two scuta fold down and away from the midline, with shorter terga
 // behind them. The dark mantle is below the actual opening in the valves.
 vec3 barnacleValves(vec2 q,float h,float opening){
  float split=q.x-.127-.53*abs(q.y);
  float seat=.819-.244*abs(q.y)-.11*abs(split)+.17*max(split,0.);
  float gap=.009+opening*(.247-.32*q.x*q.x);
  float hinge=abs(q.y)-gap;
  float seam=1.-smoothstep(.0,.034,abs(split));
  float top=seat+opening*(.34*hinge-.101)-.022*seam;
  return vec3(barnacleBevel(2.*(h-top),-hinge,.041),hinge,seam);
 }

 float barnacleField(vec3 p,vec3 tag){
  vec2 q=barnacleRadial(p,tag.x);
  float h=.5+.5*p.z;
  vec4 wall=barnacleWall(q,h,tag);
  float lids=barnacleValves(q,h,tag.y).x;
  // Overlap the inside of the wall by a small margin, keeping the
  // valves and mantle strictly inside the aperture.
  float interior=max(wall.y-.045,min(lids,p.z+.012));
  return max(-1.-p.z,min(wall.x,interior));
 }

 void barnacleSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec3 tag,
                      out float depth,inout vec3 color,out vec3 normal){
  float pixel=max(length(dFdx(o)),length(dFdy(o)));
  float fine=1.-smoothstep(.018,.079,pixel);
  float mid=-dot(o,ray);
  vec3 closest=o+ray*mid;
  float span2=2.35-dot(closest,closest);
  if(span2<0.)discard;
  float halfSpan=sqrt(span2);
  depth=mid+halfSpan;
  // Clip to the end planes before marching, especially for overhead views.
  if(abs(ray.z)>.001)depth=min(depth,(1.09-sign(ray.z)*o.z)/abs(ray.z));
  // Grazing views can run nearly parallel to a suture for many
  // small steps. Resolve to a fraction of one pixel at the silhouette.
  float tolerance=clamp(pixel*.31,.002,.014);
  float dist=1.;
  for(int i=0;i<64;i++){
   dist=barnacleField(o+ray*depth,tag);
   if(dist<tolerance)break;
   depth-=.69*dist;
   if(depth<mid-halfSpan)discard;
  }
  if(dist>tolerance)discard;

  vec3 p=o+ray*depth;
  vec2 e=vec2(.006,-.006);
  vec3 n=normalize(e.xyy*barnacleField(p+e.xyy,tag)+e.yyx*barnacleField(p+e.yyx,tag)
                  +e.yxy*barnacleField(p+e.yxy,tag)+e.xxx*barnacleField(p+e.xxx,tag));
  vec2 q=barnacleRadial(p,tag.x);
  float h=.5+.5*p.z;
  vec4 wall=barnacleWall(q,h,tag);
  vec3 lid=barnacleValves(q,h,tag.y);
  vec2 uv=q+vec2(.38,.76)*h+tag.x;
  vec3 mineral=texture2D(grainMap,uv*.52).rgb*2.-1.;
  float grain=coastalMark(uv*.14)+.18*mineral.x;
  float chalk=coastalMark(uv*1.12)+.26*mineral.x;
  if(wall.x<=max(wall.y-.045,min(lid.x,p.z+.012))){
   vec2 radial=q/max(.001,length(q));
   float angle=atan(q.y,q.x+.00001);
   float plate=floor((angle+.524)*.95493);
   float ivory=.9+.07*cos(plate*2.0944+tag.x*7.);
   // Accretion runs across the wall and is interrupted at plate
   // boundaries. Fine longitudinal striae are fixed in shell space.
   float flutes=angle*63.+1.9*sin(angle*13.+h*1.8)+.83*grain;
   float bands=90.*(h+.081*(1.-wall.w))+.82*sin(angle*4.)+1.78*grain+2.6*sin(7.*h+tag.x);
   float ridge=pow(.5+.5*cos(bands),5.);
   float worn=smoothstep(wall.w-.148,wall.w,h);
   float stain=1.-smoothstep(.0,.47,h+.18*grain+.083*sin(5.*angle+tag.x*9.));
   color=mix(color,vec3(.963,.89,.747),worn);
   color=mix(color,vec3(.253,.159,.071),.91*stain);
   color*=ivory*(1.-.28*wall.z)*(1.+.29*grain+fine*(.37*chalk+.026*cos(flutes)-.07*ridge));
   color*=mix(.39,1.,smoothstep(-.01,.14,wall.y+.11*worn));
   n=normalize(n+fine*(vec3(-radial.y,radial.x,0.)*(.057*sin(flutes)+(.24+.26*worn)*chalk)
       +vec3(mineral.yz*(.22+.39*worn),.087*sin(bands)*ridge+.21*grain)));
  }else if(lid.x<p.z+.012){
   float ribs=length(vec2((q.x-.17)*.51,abs(q.y)-.024))*118.;
   float detail=sin(ribs+grain*.85);
   color=mix(vec3(.29,.154,.079),vec3(.82,.719,.517),smoothstep(-.018,.102,lid.y));
   color*=(1.-.53*lid.z)*(.92-.41*tag.y)*(1.+.23*grain+fine*(.13*detail+.23*chalk));
   n=normalize(n+fine*vec3(.075*grain,.125*sign(q.y)*detail,0.));
  }else{
   color=vec3(.041,.018,.009)*(1.+.28*grain);
  }
  normal=normalize(axes*(n/size));
 }
`;

// One covariance encloses a continuous colony. Its basis is recovered from
// the circular floor of the first canal, which follows the physical group
// (including a rigid tilt). Local +z points out through the opening.
export const spongeFrame=/* glsl */`
 void spongeFrame(float tag,inout vec3 center,inout vec3 A,inout vec3 B,inout vec3 C){
  if(tag> -10.)return;
  A/=.51;B/=.51;C/=.104;
  center+=C*.385;
  if(tag< -10.5){
   center+=A*(.46/.59);
   A*=1.66;
  }
  C*=.5;
 }
`;

export const spongeGLSL=/* glsl */`
 float spongeMin(float a,float b,float k){
  float h=max(k-abs(a-b),0.);
  return min(a,b)-h*h*(.25/k);
 }
 // Smooth shoulder into a rolled lip. Cut the throat into the continuous
 // exterior, leaving the floor at .25 of the height, as in openings().
 float spongeWall(vec3 p){
  vec2 q=p.xy;
  float h=p.z+.125*q.x-.068*q.y+.16*q.x*q.y+.09*(q.x*q.x-q.y*q.y);
  // Low frequency growth asymmetry stays on the outside of the passage.
  q+=vec2(.076*sin(3.7*q.y+2.*h),.06*sin(3.4*q.x-h));
  float r=length(q)*clamp(1.+.072*q.x-.045*q.y+.061*(q.x*q.x-1.4*q.y*q.y),.82,1.19);
  float side=length(vec2(r,(h+.24)*.78))-1.01;
  float lip=length(vec2(r-.46,(h-.76)*.9))-.218;
  float body=spongeMin(side,lip,.31);
  body=-spongeMin(-body,h+1.09,.16);
  float cavity=-spongeMin(.22+.018*h-length(p.xy+vec2(.011*sin(10.*p.y+h),.017*sin(9.*p.x-2.*h))),.50+h,.19);
  return -spongeMin(-body,cavity,.12);
 }
 float spongeField(vec3 p,bool twin){
  if(!twin)return spongeWall(p);
  p.x*=1.66;
  vec3 a=vec3(p.x+.46/.59,p.yz);
  vec3 b=vec3((p.x-.46/.59)*(.59/.39),p.y*(.59/.39),(p.z+1.)*(.93/.64)-1.);
  return spongeMin(spongeWall(a),spongeWall(b)*.65,.45);
 }
 void spongeSurface(vec3 closest,vec3 eye,vec3 A,vec3 C,vec2 aspect,bool twin,
                    inout float depth,inout vec3 tint,out vec3 normal){
  float entry=sqrt(max(0.,2.90-dot(closest,closest)));
  // Fit each step to the ray in the narrower canal's local frame.
  // A short minimum step avoids detached slivers along grazing rays.
  float t=entry,best=1.,nearT=t;
  float stride=.77/(twin?length(eye*vec3(2.52,1.52,1.46)):1.);
  for(int i=0;i<72;i++){
   float d=spongeField(closest+t*eye,twin);
   if(d<best){best=d;nearT=t;}
   if(d<.002)break;
   t-=max(.009,d*stride);
   if(t< -entry)break;
  }
  // If a ray grazes the shoulder before reaching the lip, use the
  // closest approach, never a sample receding from the surface.
  if(best>.004)discard;
  t=nearT;
  vec3 p=closest+t*eye;
  float d=best;
  depth=t;
  vec2 e=vec2(.003,0.);
  vec3 grad=vec3(spongeField(p+e.xyy,twin),spongeField(p+e.yxy,twin),spongeField(p+e.yyx,twin))-d;
  normal=normalize(A*(grad.x*aspect.x)+cross(A,C)*(grad.y*aspect.y)+C*grad.z);
  float r=abs(p.x),h=p.z;
  if(twin){
   r=abs(p.x*1.66+.46/.59);
   if(p.x>0.){r=(p.x*1.66-.46/.59)*(.59/.39);h=(h+1.)*(.93/.64)-1.;}
  }
  float inside=1.-smoothstep(.23,.46,length(vec2(r,p.y*(twin&&p.x>0.?1.51:1.))));
  tint*=mix(.78,1.,smoothstep(-.84,.86,h))*(1.-inside*(.77-.59*smoothstep(.03,1.,h)));
 }
`;

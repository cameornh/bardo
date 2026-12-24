// The feeding pose already supplies a circular centreline. Sweep its
// cross section in standing heights so the folds follow the material
// even when the arc bends or the whole animal changes scale.
export const collar=.188;
const start=.176,taper=.024,bulge=.023,width=.968;
const cheek=[.161,.17,.192];

export function cowlShell({section,yaw,pitch,head,radius},H,color,oval,surface){
 if(surface){
  // Tangent, lateral and inward axes at the midpoint bound both ends
  // of the bend. The covariance is a carrier only, never a pick target.
  const p=section(.5*(1+collar));
  const e=oval(p,.45*H,.285*H,.205*H,color,yaw,p.tilt);
  if(e)e.cowl=[p.tilt-pitch,radius/H,H,-13];
  return;
 }
 // Overlapping contact sections approximate the sweep without the
 // sub-millimetre relief or the fillet at the head.
 for(let i=0;i<=10;i++){
  const t=i/10,p=section(collar+(1-collar)*t);
  const r=H*(start-taper*t+bulge*Math.sin(t*Math.PI));
  oval(p,.105*H,r,width*r,color,yaw,p.tilt);
 }
 oval(head,cheek[0]*H,cheek[1]*H,cheek[2]*H,color,yaw,pitch);
}

export const cowlGLSL=/* glsl */`
 float skinDistance(vec2 d,float width);
 float cowlField(vec3 p,vec2 arc,vec2 tangent,float relief){
  // The closest point on the finite arc fixes both the taper and
  // the phase of the shallow growth folds. Compress the collar end.
  float angle=clamp(atan(p.x,max(.00001,arc.y-p.z)),-arc.x,arc.x);
  float t=.5+.5*angle/arc.x;
  vec2 axis=vec2(cos(angle),sin(angle));
  vec2 d=p.xz-arc.y*vec2(axis.y,1.-axis.x);
  float back=min(0.,dot(d,axis));
  float radius=${start}-${taper}*t+${bulge}*sin(3.14159265*t);
  radius+=relief*cos(56.548668*t)*smoothstep(0.,.08,t)*(1.-smoothstep(.64,.94,t));
  float shell=sqrt(dot(d,d)+1.6*back*back+p.y*p.y/${width*width})-radius;

  vec2 end=p.xz-arc.y*vec2(tangent.y,1.-tangent.x);
  vec3 face=vec3(dot(end,tangent),dot(end,vec2(-tangent.y,tangent.x)),p.y);
  float head=(length(face/vec3(${cheek.join(',')}))-1.)*${cheek[0]};
  return skinDistance(vec2(shell,head),.057);
 }
 void cowlSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec3 shape,
                  out float depth,inout vec3 color,out vec3 normal){
  vec3 scale=size/shape.z;
  float pixel=max(length(dFdx(o*scale)),length(dFdy(o*scale)));
  float relief=.0022*(1.-smoothstep(.006,.022,pixel));
  vec2 tangent=vec2(cos(shape.x),sin(shape.x));
  float mid=-dot(o,ray);
  vec3 nearest=o+ray*mid;
  float span2=2.56-dot(nearest,nearest);
  if(span2<=0.)discard;
  float reach=sqrt(span2);
  depth=mid+reach;
  float tolerance=clamp(.19*pixel,.00024,.002);
  // Walk in physical units, allowing for the compressed end cap.
  float stepScale=.6/length(ray*scale);
  for(int i=0;i<40;i++){
   float d=cowlField((o+depth*ray)*scale,shape.xy,tangent,relief);
   if(d<tolerance)break;
   depth-=d*stepScale;
   if(depth<mid-reach)discard;
  }
  vec3 p=(o+depth*ray)*scale;
  if(cowlField(p,shape.xy,tangent,relief)>tolerance)discard;
  vec2 e=vec2(.0014,-.0014);
  vec3 g=e.xyy*cowlField(p+e.xyy,shape.xy,tangent,relief)
        +e.yyx*cowlField(p+e.yyx,shape.xy,tangent,relief)
        +e.yxy*cowlField(p+e.yxy,shape.xy,tangent,relief)
        +e.xxx*cowlField(p+e.xxx,shape.xy,tangent,relief);
  normal=normalize(axes*g);
  color=mix(color,vec3(.47,.53,.61),.09*(1.-smoothstep(.07,.28,p.x)));
 }`;

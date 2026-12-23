import {traitSampler} from '../individual-traits.js';

// A cap grows from one bud. Its two margins expand and sag unequally.
// Rank is persisted with the root. Phenotype never advances recruitment.
export function capProfile(rank){
 const draw=traitSampler(0,'porcelain-cap',rank);
 const fan=.5+.5*Math.cos(2*Math.PI*rank);
 const lean=(.825-.64*fan)*draw();
 const spread=.503+.108*fan+.057*draw(),level=-.082+.28*draw();
 const stagger=.135*draw();
 return {
  lean,fan,
  shape:[fan,.151*draw(),.144*draw(),-12],
  pores:[-spread+.025*draw(),level-stagger,spread+.025*draw(),level+stagger],
  slit:[.061*draw(),.255*draw(),.36+.095*draw(),.136*draw()]
 };
}

// In this covariance x runs across the cap, -y faces out and -z is up.
// Undo lateral growth, the downward curl at the hem and uneven shoulders
// together. One material coordinate serves the surface and its three pits.
export const porcelainGLSL=/* glsl */`
 vec3 capBud(vec3 p,vec3 shape){
  float u=p.x/max(.68,1.+shape.y*p.x);
  float brim=shape.x*min(1.5,u*u);
  float h=.975-.188*shape.x+.51*brim+shape.y*u;
  return vec3(u,(-p.z+.607*brim-shape.z*u)/h,-p.y);
 }
 float capField(vec3 p,vec3 shape){return length(capBud(p,shape))-1.;}
 void porcelainSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec3 shape,vec4 pores,vec4 slit,
                       out float depth,inout vec3 color,out vec3 normal){
  float pixel=max(length(dFdx(o)),length(dFdy(o)));
  float mid=-dot(o,ray);
  vec3 nearest=o+ray*mid;
  float span2=2.56-dot(nearest,nearest);
  if(span2<=0.)discard;
  float reach=sqrt(span2);
  depth=mid+reach;
  float tolerance=clamp(.22*pixel,.0015,.012);
  for(int i=0;i<36;i++){
   float distance=capField(o+depth*ray,shape);
   if(distance<tolerance)break;
   depth-=.52*distance;
   if(depth<mid-reach)discard;
  }
  vec3 p=o+depth*ray;
  vec3 q=capBud(p,shape);
  if(length(q)>1.+tolerance)discard;
  vec2 e=vec2(.004,-.004);
  vec3 g=e.xyy*capField(p+e.xyy,shape)+e.yyx*capField(p+e.yyx,shape)
        +e.yxy*capField(p+e.yxy,shape)+e.xxx*capField(p+e.xxx,shape);
  normal=normalize(axes*(g/size));
  // Pigment belongs to the front skin. Scale by the shorter radius
  // to leave clearance between the three pits even on a slender bud.
  vec2 scale=size.xz/min(size.x,size.z);
  float dots=min(length((q.xy-pores.xy)*scale),length((q.xy-pores.zw)*scale))/.192;
  vec2 d=q.xy-slit.xy;
  float seam=length(vec2((d.x+slit.w*d.y)*scale.x/.099,d.y/slit.z));
  float aperture=min(dots,seam);
  float aa=clamp(.5*fwidth(aperture),.04,.65);
  float ink=(1.-smoothstep(1.-aa,1.+aa,aperture))*smoothstep(.1,.4,q.z);
  color=mix(color,vec3(.004,.003,.007),ink);
 }`;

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

// Place the round pits on the expanded shoulders first. Use the same
// deformed coordinates to fit the slit, including on a growing, narrow cap.
export function capFace({pores,shape,slit},w,h,depth,angle){
 const unit=Math.min(w,h),radius=.186*unit;
 function pit(i){
  const u=pores[i],v=pores[i+1],brim=shape[0]*u*u;
  return {
   across:w*u/(1-shape[1]*u),
   high:h*((.975-.188*shape[0]+.51*brim+shape[1]*u)*v-.607*brim+shape[2]*u),
   front:depth*Math.sqrt(Math.max(0,1-u*u-v*v))
  };
 }
 const left=pit(0),right=pit(2);
 // The mouth grows between the pits, a little below their midpoint.
 // On a fan the lower edge turns up between the shoulders.
 const mx=(left.across+right.across)*.5,my=(left.high+right.high)*.5;
 const y=Math.max(-(.50-.21*shape[0])*h,my+(.45*slit[1]-.3)*unit);
 // Follow the perpendicular bisector as the pits stagger, limited to
 // the central band so a steep pair cannot push a corner over the rim.
 const slope=(right.high-left.high)/(right.across-left.across);
 const shift=(my-y)*slope+.35*slit[0]*unit;
 const x=mx+Math.max(-.10*unit,Math.min(.10*unit,shift));
 // Its long radius bounds the entire ellipse at any angle. Reserve
 // .16 of the shorter cap radius for the soft edges and exposed skin.
 const distance=pit=>Math.hypot(x-pit.across,y-pit.high);
 const room=Math.min(distance(left),distance(right))-radius;
 const half=Math.max(0,Math.min(slit[2],room/unit-.16));
 // The mouth retains a quarter of the stalk's lean plus its own slant.
 // Express its angle in the tilted face frame, independent of the camera.
 return {pits:[left,right],radius,mouth:[x/unit,y/unit,half,slit[3]-.75*angle]};
}

// In this covariance x runs across the cap, -y faces out and -z is up.
// Undo lateral growth, the downward curl at the hem and uneven shoulders.
export const porcelainGLSL=/* glsl */`
 vec3 capBud(vec3 p,vec3 shape){
  float u=p.x/max(.68,1.+shape.y*p.x);
  float brim=shape.x*min(1.5,u*u);
  float h=.975-.188*shape.x+.51*brim+shape.y*u;
  return vec3(u,(-p.z+.607*brim-shape.z*u)/h,-p.y);
 }
 float capField(vec3 p,vec3 shape){return length(capBud(p,shape))-1.;}
 void porcelainSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec3 shape,vec4 slit,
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
  // Measure on the expanded front in equal units along both axes.
  // A fan and a tall bell then have the same mouth aspect and slant.
  if(slit.z<=0.)return;
  vec2 d=vec2(p.x,-p.z)*size.xz/min(size.x,size.z)-slit.xy;
  vec2 along=vec2(cos(slit.w),sin(slit.w));
  float aperture=length(vec2(dot(d,along)/slit.z,dot(d,vec2(-along.y,along.x))/min(.105,.36*slit.z)));
  // Keep the softened edge within the reserved strip of pale skin.
  float aa=clamp(.5*fwidth(aperture),.04,min(.65,.055/slit.z));
  float ink=(1.-smoothstep(1.-aa,1.+aa,aperture))*smoothstep(.1,.4,q.z);
  color=mix(color,vec3(.004,.003,.007),ink);
 }`;

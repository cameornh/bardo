import {Vector3} from 'three';
import {randomSequence} from './family.js';
import {bend,bendSlope,throatRadius} from './wader-neck.js';

// Each Gaussian represents a little fan of barbs. Dimensions in fractions
// of bill-to-tail length. Long vanes lie flatter than the down underneath.
const contour=(count,length,width,lift)=>({count,length,width,lift});
const flight=contour(31,.027,.00265,.19);
const lining=contour(33,.018,.00292,.285);
const tracts={
 breast:contour(1080,.015,.00318,.45),crop:contour(335,.0135,.0026,.49),
 throat:contour(1050,.011,.00226,.45),crown:contour(440,.0074,.00164,.37),
 thigh:contour(86,.009,.0021,.43),tail:contour(120,.017,.0021,.14),
 fold:contour(482,.0175,.00282,.30),covert:contour(37,.017,.00248,.3),
 quill:contour(45,.020,.00247,.24),primary:flight,secondary:flight,arm:lining,hand:lining,
 crest:contour(7,.014,.0015,.27),bib:contour(11,.016,.00154,.29),
 mantle:contour(10,.023,.0018,.24)
};
export const downLimit=6144;
const {sin,cos,sqrt,min,max,PI}=Math;
const ramp=x=>{const t=min(1,max(0,x));return t*t*(3-2*t);};

// Progressive surface samples. Keep the same roots at all levels of
// detail. The low-discrepancy sequence covers a patch even at low counts.
const rng=randomSequence(24617);
const seeds=Array.from({length:2048},(_,i)=>({
 u:((i*.754877666+.2)%1)*2-1,angle:2*PI*((i*.569840291)%1),
 length:.51+.84*rng(),width:.56+.81*rng(),rake:rng()-.5,lift:.41+1.21*rng()
}));

// Work in the final posed frame, after interpolation, bed correction and
// hand rotation. These visual fibres don't create contacts or extra mass.
const X=new Vector3(),Y=new Vector3(),Z=new Vector3(),root=new Vector3();
const normal=new Vector3(),tangent=new Vector3(),across=new Vector3();
function section(e,x,c,s,l,h,w){
 const {tag,name}=e.bird;
 if(name==='throat'){
  // The centre line and radius are the ones used by the neck ray test.
  const [offset,chord]=tag,L=e.down.L,t=.525+.456*x-.045*(1-x*x);
  const v=offset*bendSlope(t),r=throatRadius(t)*L;
  const q=1/sqrt(chord*chord+v*v);
  tangent.copy(X).multiplyScalar(-chord*q).addScaledVector(Y,-v*q);
  normal.copy(Y).multiplyScalar(chord*q*c).addScaledVector(X,-v*q*c).addScaledVector(Z,s);
  root.addScaledVector(X,L*chord*(t-.5)).addScaledVector(Y,L*offset*bend(t)).addScaledVector(normal,r);
 }else{
  // The same tapered section as beachBirdSurface. Differentiate its
  // implicit field to get the local normal on a non-circular section.
  const k=tag[0]===10?.78:0;
  const r=sqrt((1-x*x)*(1-k*x)),g=x+.5*k*(1-3*x*x);
  root.addScaledVector(X,l*x).addScaledVector(Y,h*r*c).addScaledVector(Z,w*r*s);
  normal.copy(X).multiplyScalar(g/l).addScaledVector(Y,r*c/h).addScaledVector(Z,r*s/w).normalize();
  tangent.copy(X).multiplyScalar(l*r).addScaledVector(Y,-h*g*c).addScaledVector(Z,-w*g*s).normalize();
  if(name==='crown')tangent.negate();
 }
 across.crossVectors(normal,tangent).normalize();
}

export class FeatherCoat {
 constructor(){
  this.pool=[];
  this.visible=[];
  this.count=0;
 }
 begin(){
  this.visible.length=0;
  this.count=0;
  this.wanted=0;
 }
 collect(e,eye,pixels){
  const tract=tracts[e.bird.name];
  if(!tract||!eye)return;
  const distance=Math.hypot(e.cx-eye.x,e.cy-eye.y,e.cz-eye.z);
  const span=e.down.L*pixels/max(.03,distance);
  if(span<=46)return;
  const n=tract.count*ramp((span-46)/468);
  this.wanted+=n;
  this.visible.push({e,tract,n});
 }
 finish(tint){
  const share=downLimit/max(downLimit,this.wanted);
  for(const {e,tract,n} of this.visible)this.patch(e,tract,n*share,tint);
  return this.count;
 }
 patch(e,tract,n,tint){
  const {L,ordinal,rank}=e.down;
  X.set(e.ax,e.ay,e.az);Y.set(e.sx,e.sy,e.sz);
  const l=X.length(),h=Y.length(),w=h*e.thirdRatio;
  X.multiplyScalar(1/l);Y.multiplyScalar(1/h);
  Z.crossVectors(X,Y).normalize();
  const start=Math.floor(rank*2048)+187*ordinal+tract.count;
  const name=e.bird.name;
  for(let i=0;i<n&&this.count<downLimit;i++){
   const q=seeds[(start+i)&2047],x=q.u;
   // Flattened vanes have more area on the broad faces than at the
   // edges. Bias the roots towards those faces, without switching sides.
   const angle=q.angle+.32*(1-min(1,w/h))*sin(2*q.angle);
   const c=cos(angle),s=sin(angle);
   // Stop at the bare lores, leaving room for the eye and bill.
   if(name==='crown'&&(x>.74||x>-.07&&c>-.41&&c<.46))continue;
   const alpha=e.density*.82*ramp((n-i)/max(1,.28*n));
   if(alpha<.03)continue;
   root.set(e.cx,e.cy,e.cz);
   section(e,x,c,s,l,h,w);
   // Neighbouring fibres turn together around the tract. The long axis
   // emerges tangentially and the shortest covariance follows the vane.
   const curl=sin(8*q.angle+11*x+ordinal);
   const sweep=.18*curl+.49*q.rake;
   const lift=tract.lift*q.lift*(1+.23*curl);
   const reach=L*tract.length*q.length,width=L*tract.width*q.width*(1.43-.54*q.length);
   tangent.addScaledVector(across,sweep).addScaledVector(normal,lift).normalize();
   across.crossVectors(normal,tangent).setLength(width);
   tangent.multiplyScalar(reach);
   root.addScaledVector(tangent,.49);
   const row=this.pool[this.count++]??={soft:.85,micro:true};
   row.featherRoot=e;
   row.bedAligned=e.bedAligned;row.underwater=e.underwater;
   row.cx=root.x;row.cy=root.y;row.cz=root.z;
   row.ax=tangent.x;row.ay=tangent.y;row.az=tangent.z;
   row.sx=across.x;row.sy=across.y;row.sz=across.z;
   row.density=alpha;row.thirdRatio=.313+.074*q.length;
   row.r=e.r*(e.proceduralPigment?tint.r:1);
   row.g=e.g*(e.proceduralPigment?tint.g:1);
   row.b=e.b*(e.proceduralPigment?tint.b:1);
   row.materialId=e.materialId;row.rough=e.rough;row.metal=e.metal;
  }
 }
}

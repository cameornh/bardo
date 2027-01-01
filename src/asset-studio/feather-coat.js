import {Vector3} from 'three';
import {randomSequence} from './family.js';
import {bend,bendBias,bendSlope,throatRadius} from './wader-neck.js';

// Each covariance spans an overlapping fan of barbs, in fractions of
// bill-to-tail length. Lift is the rise per unit of tangential travel.
const contour=(count,length,width,lift)=>({count,length,width,lift});
const flight=contour(29,.011,.0043,.037);
const lining=contour(33,.014,.0055,.067);
const tracts={
 breast:contour(1080,.016,.0069,.185),crop:contour(335,.012,.0052,.187),
 throat:contour(1050,.0105,.0044,.161),crown:contour(440,.0068,.0032,.141),
 rump:lining,thigh:contour(86,.008,.00345,.155),tail:contour(120,.014,.0042,.045),
 mantleBack:contour(265,.014,.005,.12),nape:contour(188,.009,.004,.13),
 bibFront:contour(149,.010,.004,.15),cheek:contour(72,.007,.003,.12),
 fold:contour(482,.020,.008,.133),covert:contour(37,.015,.0053,.117),
 quill:contour(45,.018,.005,.102),primary:flight,secondary:flight,arm:lining,hand:lining,
 crest:contour(4,.008,.0028,.125),bib:contour(6,.0105,.00315,.125),
 mantle:contour(6,.010,.0022,.096)
};
export const downLimit=6144;
const {sin,cos,sqrt,min,max,PI}=Math;
const ramp=x=>{const t=min(1,max(0,x));return t*t*(3-2*t);};

// Progressive surface samples. Keep the same roots at all levels of
// detail. The low-discrepancy sequence covers a patch even at low counts.
const rng=randomSequence(24617);
const seeds=Array.from({length:2048},(_,i)=>({
 u:((i*.754877666+.2)%1)*2-1,angle:2*PI*((i*.569840291)%1),
 length:.78+.42*rng(),width:.80+.4*rng(),rake:rng()-.5,lift:.65+.7*rng()
}));

// Work in the final posed frame, after interpolation, bed correction and
// hand rotation. These visual fibres don't create contacts or extra mass.
const X=new Vector3(),Y=new Vector3(),Z=new Vector3(),root=new Vector3();
const normal=new Vector3(),tangent=new Vector3(),across=new Vector3();
function section(e,x,c,s,l,h,w){
 const {tag,name}=e.bird;
 if(name==='throat'){
  // The centre line and radius are the ones used by the neck ray test.
  const [offset,chord,drift]=tag,L=e.down.L,t=.525+.456*x-.045*(1-x*x);
  const bias=bendBias(drift,offset),b=bend(t,bias),slope=bendSlope(t,bias);
  const u=chord+drift*slope,v=offset*slope,r=throatRadius(t)*L;
  const q=1/sqrt(u*u+v*v);
  tangent.copy(X).multiplyScalar(-u*q).addScaledVector(Y,-v*q);
  normal.copy(Y).multiplyScalar(u*q*c).addScaledVector(X,-v*q*c).addScaledVector(Z,s);
  root.addScaledVector(X,L*(chord*(t-.5)+drift*b)).addScaledVector(Y,L*offset*b).addScaledVector(normal,r);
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
  this.plumes=[];
  this.count=0;
 }
 begin(){
  this.visible.length=0;
  this.plumes.length=0;
  this.count=0;
  this.wanted=0;
 }
 collect(e,eye,pixels){
  const tract=tracts[e.bird.name];
  if(e.down.plume&&this.plumes.length<downLimit)this.plumes.push(e);
  if(!tract||!eye)return;
  const distance=Math.hypot(e.cx-eye.x,e.cy-eye.y,e.cz-eye.z);
  const span=e.down.L*pixels/max(.03,distance);
  if(span<=46)return;
  const n=tract.count*ramp((span-46)/468);
  this.wanted+=n;
  this.visible.push({e,tract,n});
 }
 finish(tint){
  // Reserve the loose feathers first. Their finer barbs share the
  // remaining allowance so they cannot crowd out other translucent bodies.
  this.limit=downLimit-this.plumes.length;
  const share=this.limit/max(1,this.limit,this.wanted);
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
  for(let i=0;i<n&&this.count<this.limit;i++){
   const q=seeds[(start+i)&2047],x=q.u;
   // Flattened vanes have more area on the broad faces than at the
   // edges. Bias the roots towards those faces, without switching sides.
   const angle=q.angle+.32*(1-min(1,w/h))*sin(2*q.angle);
   const c=cos(angle),s=sin(angle);
   // The outer edge of a flight feather is a clean vane.
   if(tract===flight&&x>.71)continue;
   // Stop at the bare lores, leaving room for the eye and bill.
   if(name==='crown'&&(x>.74||x>-.07&&c>-.41&&c<.46))continue;
   const alpha=e.density*.74*ramp((n-i)/max(1,.28*n));
   if(alpha<.03)continue;
   root.set(e.cx,e.cy,e.cz);
   section(e,x,c,s,l,h,w);
   // Neighbouring fibres turn together around the tract. The long axis
   // emerges tangentially and the shortest covariance follows the vane.
   const curl=sin(8*q.angle+11*x+ordinal);
   const sweep=.12*curl+.19*q.rake;
   const lift=tract.lift*q.lift*(1+.12*curl);
   const reach=L*tract.length*q.length,width=L*tract.width*q.width;
   tangent.addScaledVector(across,sweep).addScaledVector(normal,lift).normalize();
   across.crossVectors(normal,tangent).setLength(width);
   tangent.multiplyScalar(reach);
   root.addScaledVector(tangent,.49);
   const row=this.pool[this.count++]??={soft:.85,micro:true};
   row.featherRoot=e;row.barbSeed=q.angle;
   row.bedAligned=e.bedAligned;row.underwater=e.underwater;
   row.cx=root.x;row.cy=root.y;row.cz=root.z;
   row.ax=tangent.x;row.ay=tangent.y;row.az=tangent.z;
   row.sx=across.x;row.sy=across.y;row.sz=across.z;
   row.density=alpha;row.thirdRatio=.24+.052*q.length;
   row.r=e.r*(e.proceduralPigment?tint.r:1);
   row.g=e.g*(e.proceduralPigment?tint.g:1);
   row.b=e.b*(e.proceduralPigment?tint.b:1);
   const pattern=e.bird.tag[1];
   if(pattern===-3||pattern===-4||pattern===-5){
    // Match the cap, flank and vane pigment at the root on the tapered
    // surface. Each tuft carries its own pigment as it grows out.
    const r=sqrt((1-x*x)*(1-.78*x)),y=r*c;
    const amount=pattern===-3?ramp(.5+min(.49-x,y-.12-.34*x,Math.abs(r*s)-.28-.52*x)/.138):
     pattern===-5?ramp((Math.abs(r*s)-.28)/.35)*(1-ramp((Math.hypot((x+.684)*3.38,(y+.036)*1.95)-.56)/.66)):
     1-ramp((x+.22*Math.abs(y)+.55)/.78);
    const color=e.bird.frame;
    row.r+=(color[0]*tint.r-row.r)*amount;
    row.g+=(color[1]*tint.g-row.g)*amount;
    row.b+=(color[2]*tint.b-row.b)*amount;
   }
   const mark=e.bird.tag[1]===-2&&e.bird.tag[2];
   if(mark){
    const band=ramp(.5+Math.sign(mark)*(x-mark)*8);
    row.r+=(.81*tint.r-row.r)*band;
    row.g+=(.805*tint.g-row.g)*band;
    row.b+=(.766*tint.b-row.b)*band;
   }
   row.materialId=e.materialId;row.rough=e.rough;row.metal=e.metal;
  }
 }
}

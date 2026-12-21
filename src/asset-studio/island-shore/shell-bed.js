// The existing joint intervals define the lengths of the broken plates.
// Model one dipping bed with an irregular shore-parallel solution channel.
// Its banks retreat separately, leaving windows, coves and a resistant cap.
// Every interval still becomes one cuttable covariance with convex faces.
import {Vector3} from 'three';
import {randomSequence} from '../family.js';
import {facePlanes,rockTop} from './rock-shape.js';

const ramp=x=>x<0?0:x>1?1:x*x*(3-2*x);
export function exposeBed(bank,rows,axis,H,sea,makeAxes){
 const {x,z,r:L,baseH:floor}=bank,u=Math.cos(axis),v=Math.sin(axis);
 const rand=randomSequence((Math.round(x*523)+Math.round(z*1931))>>>0);
 const phi=rand()*6.28,dip=(rand()-.5)*.136;
 const notch=rand()*.56-.28,opening=.07+.22*rand(),retreat=rand()<.5?-1:1;
 const level=.42+.56*rand(),relief=.62+.65*rand();
 const base=[];
 let volume=0;
 for(const [k,i] of bank.indices.entries()){
  const e=rows[i],dx=e.cx-x,dz=e.cz-z;
  const a=(dx*u+dz*v)/L,side=Math.sign((dz*u-dx*v)/L-.17*a);
  const cap=k>=10;
  const t=a*1.34;
  const wave=Math.sin(t*6.2+phi),wash=Math.exp(-(((t-notch)/.34)**2));
  const voidWidth=opening*wash*(side===retreat?1.2:.78);
  const middle=.078*wave+.08*t;
  const outer=(.44+.072*Math.cos(8*a+side+phi)+.072*rand())*(1-.46*t*t);
  const inner=voidWidth-.063+.029*Math.sin(19*t+side);
  const half=Math.max(.086,(outer-inner)*.5);
  const b=middle+side*(outer-half);
  const along=t*L,across=b*L;
  const nx=x+along*u-across*v,nz=z+along*v+across*u;
  const ledge=floor+dip*along+H*(level+.079*wave-.13*t*t+.04*(rand()-.5));
  const thick=cap?H*relief*(.34+.42*rand()):H*(1.35+.31*rand());
  const cy=ledge+thick*(cap?.39:-.5);
  const dir=axis+.26*Math.cos(t*6.2+phi)+.29*(rand()-.5);
  const normal=new Vector3(-dip*u+.064*(rand()-.5),1,-dip*v+.064*(rand()-.5)).normalize();
  const original=2*Math.hypot(e.ax,e.ay,e.az);
  const span=Math.min(L*(cap?.70:.73),original*(cap?1.32:1.50));
  const width=half*L*(cap?.88+.29*rand():1.13);
  const [ax,ay,az,bx,by,bz,cx,ny,cz]=makeAxes(normal.x,normal.y,normal.z,Math.cos(dir),Math.sin(dir),span,width,thick*.5);
  const tone=(cap?.436:.345)+rand()*.069;
  Object.assign(e,{cx:nx,cy,cz:nz,ax,ay,az,bx,by,bz,nx:cx,ny,nz:cz,
   boundR:span*.5+width+thick*.5,r:tone,g:tone*.805,b:tone*.582,
   // Project the local ray hit onto the same bedding plane across joints.
   bedding:[ay-dip*(ax*u+az*v),by-dip*(bx*u+bz*v),ny-dip*(cx*u+cz*v),cy-dip*along-floor]});
  e.planes=weatheredJoint(rand,cap);
  const surface=rockTop(e);
  if(!cap)base.push(surface);
  else{
   // A cap can overhang a hollow, but has to meet the remaining bed.
   // Sample the actual convex undersides, including their worn bevels.
   let drop=Infinity;
   for(const s of [-.68,0,.68])for(const t of [-.68,0,.68]){
    const px=nx+s*ax+t*bx,pz=nz+s*az+t*bz;
    const y=surface.height(px,pz,true);
    if(!Number.isFinite(y))continue;
    for(const rock of base)drop=Math.min(drop,y-rock.height(px,pz));
   }
   const sink=Number.isFinite(drop)?Math.max(0,drop+.026):Math.max(0,cy-floor);
   e.cy-=sink;e.bedding[3]-=sink;
  }
  volume+=span*width*thick*.5*2.64;
 }
 bank.mass=2200*volume;
 bank.formation=1;
 bank.datum=sea;
}

// The foot weathers faster than the rim. Vary the facet runs between
// steep joints and rounded ends without changing the bedding direction.
function weatheredJoint(rand,cap){
 const planes=[];
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4+.47*(rand()-.5),x=Math.cos(a),y=Math.sin(a);
  const d=(i%2?.91:.84)+.285*rand();
  const slope=(cap?.04:.095)+.08*(rand()-.5);
  planes.push([x,y,-slope,d]);
  planes.push([x,y,.74+.14*rand(),d+.51+.23*rand()]);
  planes.push([x,y,-.51-.19*rand(),d+.17+.22*rand()]);
 }
 planes.push([.055*rand(),.066*(rand()-.5),1,1],[.09*(rand()-.5),.11*(rand()-.5),-1,.95]);
 return planes;
}

// The visible turf and the longer strands use the same metre-scale
// wetting envelope. Use mean water for establishment, never camera range
// or the instantaneous crest. Old upper surfaces bleach above the wash.
export function turf(x,y,z){
 const patch=.55+.23*Math.sin(6.1*x-3.4*z+2.9*y)+.19*Math.sin(5.7*z+3.1*x)+.12*Math.cos(13*z-11*x);
 return ramp((patch-.19)/.52)*(1-ramp((y-.24)/.60))*ramp((y+.68)/.48);
}
export const turfGLSL=`
 float ledgeTurf(vec3 p){
  float patchiness=.55+.23*sin(6.1*p.x-3.4*p.z+2.9*p.y)+.19*sin(5.7*p.z+3.1*p.x)+.12*cos(13.*p.z-11.*p.x);
  return smoothstep(.19,.71,patchiness)*(1.-smoothstep(.24,.84,p.y))*smoothstep(-.68,-.20,p.y);
 }
`;

// Sample the surviving lip directly on the cut solid. A film is a surface
// property and contributes no new collision shapes or loose bedload.
const skirts=new WeakMap();
const skins=new WeakMap();
export const turfRange=13;
function buried(point,e,tile){
 for(const i of e.anchor.indices){
  const other=tile.ellipsoids[i];
  if(other===e||Math.abs(point.y-other.cy)>other.boundR)continue;
  let surface=skins.get(other.planes);
  if(!surface)skins.set(other.planes,surface=rockTop(other));
  if(surface.height(point.x,point.z)>point.y+.004&&surface.height(point.x,point.z,true)<point.y)return true;
 }
 return false;
}
export function ledgeFringe(e,tile){
 const cached=skirts.get(e);
 if(cached?.planes===e.planes&&cached.rev===e.anchor.erosion)return cached.rows;
 const anchor={carrier:e,materialId:'algal-crust'},rows=[];
 skirts.set(e,{planes:e.planes,rev:e.anchor.erosion,rows});
 const faces=facePlanes(e),sea=e.anchor.datum;
 const rand=randomSequence(Math.floor(38163*e.cx)^Math.floor(66217*e.cz));
 const l=Math.hypot(e.ax,e.ay,e.az),w=Math.hypot(e.bx,e.by,e.bz);
 const samples=Math.ceil(2*Math.PI*Math.sqrt((l*l+w*w)*.5)/.092);
 const point=new Vector3(),over=new Vector3(),ray=new Vector3(),tangent=new Vector3();
 // Intersect a horizontal section of the rounded lip with a radial ray.
 // The centre may lie outside the remainder after repeated fractures.
 function root(angle,h){
  over.set(e.nx,e.ny,e.nz).multiplyScalar(h);
  const x=Math.cos(angle),y=Math.sin(angle);
  ray.set(e.ax*x+e.bx*y,e.ay*x+e.by*y,e.az*x+e.bz*y);
  let lower=0,upper=Infinity,hit;
  for(let i=0;i<faces.length;i++){
   const {n,d}=faces[i],s=n.dot(ray),r=d-n.dot(over);
   if(Math.abs(s)<1e-10){if(r<0)return;}
   else if(s<0)lower=Math.max(lower,r/s);
   else if(r/s<upper){upper=r/s;hit=i;}
  }
  if(lower>=upper||hit==null||e.planes[hit][4])return;
  point.set(e.cx,e.cy,e.cz).add(over).addScaledVector(ray,upper);
  return faces[hit].n;
 }
 function streak(a,b,width,thickness,color,shade,range,age){
  const axis=b.clone().sub(a),m=axis.length();
  axis.divideScalar(m);
  const side=tangent.clone().addScaledVector(axis,-tangent.dot(axis)).normalize();
  const n=new Vector3().crossVectors(axis,side);
  if(n.y<0)n.negate();
  axis.multiplyScalar(m*.59);side.multiplyScalar(width);n.multiplyScalar(thickness);
  rows.push({anchor,cx:(a.x+b.x)*.5,cy:(a.y+b.y)*.5,cz:(a.z+b.z)*.5,
   ax:axis.x,ay:axis.y,az:axis.z,bx:side.x,by:side.y,bz:side.z,nx:n.x,ny:n.y,nz:n.z,
   r:color[0]*shade,g:color[1]*shade,b:color[2]*shade,rough:.61,boundR:m+width,maxRange:range,
   // All three segments have one holdfast and age. The existing bed
   // shader deforms the whole frond under surge and seasonal turnover.
   holdfastHeight:Math.min(1.5,Math.max(0,point.y-(e.cy+2+e.deposit[3]))),
   benthic:[(a.x+b.x)*.5-point.x,(a.y+b.y)*.5-point.y,(a.z+b.z)*.5-point.z,4+age]});
 }
 const phase=rand()*6.28;
 for(let j=0;j<samples;j++){
  const a=phase+j*6.283185/samples;
  if(!root(a,.51))continue;
  const fit=turf(point.x,point.y-sea,point.z);
  if(fit<.19+.49*rand()||buried(point,e,tile))continue;
  const bright=ramp((fit-.38)*1.95+.34*Math.sin(point.x*3.7+point.z*4.6));
  const length=(.121+.26*rand())*fit;
  const flow=.39*Math.cos(point.z*8+point.x*9);
  for(let k=-2;k<=2;k++){
   const n=root(a+(k+.52*rand())*.17*6.28/samples,.50+.31*rand());
   if(!n||Math.abs(n.y)>.95)continue;
   const light=bright*(.42+.68*rand());
   const color=[.054+.064*light,.03+.157*light,.014+.004*light];
   const out=new Vector3(n.x,0,n.z).normalize();
   tangent.set(-out.z,0,out.x);
   const tip=point.clone().addScaledVector(out,.009+.015*rand());
   tip.y+=.005*rand();
   const end=tip.clone().addScaledVector(out,.015+.025*rand());
   end.y-=length*(.15+1.24*rand()**1.8);
   end.addScaledVector(tangent,(flow+.21*(rand()-.5))*length);
   const mid=tip.clone().lerp(end,.39).addScaledVector(out,.013+.013*rand());
   const shade=.45+.85*rand(),width=.003+.006*rand();
   const range=turfRange*(1-.24*Math.abs(k));
   const age=rand();
   streak(point,tip,width*1.5,.006,color,shade*1.24,range,age);
   streak(tip,mid,width,.004,color,shade,range,age);
   streak(mid,end,width*.42,.0018,color,shade*.67,range,age);
  }
 }
 return rows;
}

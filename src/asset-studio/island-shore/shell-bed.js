// The existing joint intervals define the lengths of the broken plates.
// Model one dipping bed with an irregular shore-parallel solution channel.
// Its banks retreat separately, leaving windows, coves and a resistant cap.
// The remaining solid consists of cuttable convex covariance cells.
import {Vector3} from 'three';
import {randomSequence} from '../family.js';
import {facePlanes,rockTop,subtractCavity,solidVolume} from './rock-shape.js';

const ramp=x=>x<0?0:x>1?1:x*x*(3-2*x);
export function exposeBed(bank,rows,axis,H,sea,makeAxes,land,oldLayout,regional){
 const {x,z,r:L,baseH:floor}=bank,u=Math.cos(axis),v=Math.sin(axis);
 const seed=(Math.round(x*523)+Math.round(z*1931))>>>0;
 const bedding=randomSequence(seed^0x4534),exposure=bedding();
 if(!oldLayout&&land&&(regional||exposure<.30)){
  platform(bank,rows,axis,sea,makeAxes,land,bedding,exposure,regional);
  return;
 }
 const rand=randomSequence(seed);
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
  Object.assign(e,{joint:k,cx:nx,cy,cz:nz,ax,ay,az,bx,by,bz,nx:cx,ny,nz:cz,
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

// Sample holdfast sites on surviving lips of the cut solid. A thin film
// remains on the stone when the taller rooted tufts are plucked.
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
 if(cached?.planes===e.planes&&cached.rev===e.anchor.erosion){
  if(cached.missing!==e.anchor.plucked?.size){
   cached.rows=cached.rows.filter(r=>!e.anchor.plucked?.has(r.anchor.frond));
   cached.missing=e.anchor.plucked?.size;
  }
  return cached.rows;
 }
 const rows=[];
 let anchor;
 skirts.set(e,{planes:e.planes,rev:e.anchor.erosion,missing:e.anchor.plucked?.size,rows});
 const faces=facePlanes(e),sea=e.anchor.datum;
 const seed=Math.floor(38163*e.cx)^Math.floor(66217*e.cz);
 let rand=randomSequence(seed);
 const l=Math.hypot(e.ax,e.ay,e.az),w=Math.hypot(e.bx,e.by,e.bz);
 const samples=Math.ceil(2*Math.PI*Math.sqrt((l*l+w*w)*.5)/.070);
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
   rootStroke:a===point,
   holdfastHeight:Math.min(1.5,Math.max(0,point.y-(e.cy+2+e.deposit[3]))),
   benthic:[(a.x+b.x)*.5-point.x,(a.y+b.y)*.5-point.y,(a.z+b.z)*.5-point.z,4+age]});
 }
 const phase=rand()*6.28;
 for(let j=0;j<samples;j++){
  const a=phase+j*6.283185/samples;
  rand=randomSequence(seed^Math.imul(j+1,0x45d9f3b));
  const id=e.joint+'/'+j;
  if(e.anchor.plucked?.has(id))continue;
  if(!root(a,.51))continue;
  const fit=turf(point.x,point.y-sea,point.z);
  if(fit<.22+.29*rand()||buried(point,e,tile))continue;
  const pigment=ramp((.53+.32*Math.sin(point.x*3.45-point.z*1.2)+.23*Math.sin(point.z*6.3)-.55*(point.y-sea)-.34)/.31);
  anchor={carrier:e,materialId:'algal-crust',frond:id,rows:[],pigment,indices:[],itemIndices:[0]};
  const start=rows.length;
  const bright=ramp((fit-.38)*1.95+.34*Math.sin(point.x*3.7+point.z*4.6));
  const length=(.165+.304*rand())*fit*(1+.49*pigment);
  const flow=.39*Math.cos(point.z*8+point.x*9);
  for(let k=-2;k<=2;k++){
   const n=root(a+(k+.52*rand())*.17*6.28/samples,.50+.31*rand());
   if(!n||Math.abs(n.y)>.95)continue;
   const light=bright*(.42+.68*rand());
   const red=pigment*(.78+.22*rand());
   const color=[.028+.078*light+.079*red,(.032+.195*light)*(1-.91*red),.009+.037*red];
   const out=new Vector3(n.x,0,n.z).normalize();
   tangent.set(-out.z,0,out.x);
   const tip=point.clone().addScaledVector(out,.009+.015*rand());
   tip.y+=.005*rand();
   const end=tip.clone().addScaledVector(out,.015+.025*rand());
   end.y-=length*(.34+1.02*rand()**1.6);
   end.addScaledVector(tangent,(flow+.21*(rand()-.5))*length);
   const mid=tip.clone().lerp(end,.39).addScaledVector(out,.013+.013*rand());
   const shade=.52+.80*rand(),width=.0065+.0065*rand();
   const range=turfRange*(1-.19*Math.abs(k));
   const age=rand();
   streak(point,tip,width*1.5,.006,color,shade*1.24,range,age);
   streak(tip,mid,width,.004,color,shade,range,age);
   streak(mid,end,width*.42,.0018,color,shade*.67,range,age);
  }
  for(let i=start;i<rows.length;i++){
   const r=rows[i];anchor.indices.push(i-start);anchor.rows.push(r);
  }
  if(anchor.rows.length){
   const e=anchor.rows[0],p=e.benthic;
   anchor.x=e.cx-p[0];anchor.baseH=e.cy-p[1];anchor.z=e.cz-p[2];
   anchor.r=length*1.65+.08;
  }
 }
 return rows;
}

// Occasional resistant beds extend seaward from the same outcrop sites.
// Bedding planes dip together. A sinuous fracture widens where opposing
// edges weather away. The lowest course bridges some of the openings,
// leaving pans with lower sills between the exposed ribs.
// Leave room for the outer bank of a regional exposure in adjoining
// contact and water queries. Each section still fits the one-tile halo.
export const SHELF_REACH=17.75;
function platform(bank,rows,axis,sea,makeAxes,land,random,exposure,regional){
 const {x,z,baseH}=bank;
 const angle=regional?regional.angle:axis-Math.PI*.5+(random()-.5)*.7;
 const u=Math.cos(angle),v=Math.sin(angle);
 const strength=regional?ramp((regional.strength-.24)/.76):ramp((.24-exposure)/.19);
 const length=regional?regional.length+.76:7+random()*6;
 const back=regional?length*.5:(.52-.28*strength)*length+random()*.9;
 const width=regional?4.2+.58*Math.sin(regional.phase):1.55+random()*1.23;
 const phase=regional?regional.phase:6.28*random();
 // In a long exposure the joint axis runs alongshore, so the dip is
 // across the bed. Drive the seam and its retreat by world distance.
 const dip=regional?0:.017+.065*random(),tilt=regional?.025+.06*strength:(random()-.5)*(.046+.14*strength);
 const high=regional?sea+.14+strength*.95:Math.max(sea+.13,baseH+.03)+strength*(.59+.62*random());
 const count=Math.ceil(length/(1.28+.44*random()));
 const span=length/count;
 const weather=randomSequence((Math.round(x*711)-Math.round(z*1403))>>>0);
 const curves=t=>.44*Math.sin(4.5*t+phase)+.20*Math.cos(11*t+phase);
 const elevation=(a,b)=>high-dip*a+tilt*b;
 // The bank owns the tail of the emission stream until its apron is added.
 rows.length=bank.indices[0];bank.indices.length=0;
 let volume=0,reach=0;
 function block(a,b,halfLength,halfWidth,bottom,top,dir,cap){
  const cx=x+a*u-b*v,cz=z+a*v+b*u;
  const thick=Math.max(.085,top-bottom),cy=top-thick/2;
  const normal=new Vector3(dip*u+tilt*v+.074*(random()-.5),1,dip*v-tilt*u+.074*(random()-.5)).normalize();
  const [ax,ay,az,bx,by,bz,nx,ny,nz]=makeAxes(normal.x,normal.y,normal.z,Math.cos(dir),Math.sin(dir),halfLength*2,halfWidth,.5*thick);
  const band=(dx,dy,dz)=>dy+dip*(dx*u+dz*v)-tilt*(dz*u-dx*v);
  const boundR=halfLength+halfWidth+.5*thick;
  const shade=(cap?.42:.33)+.11*random();
  const e={ax,ay,az,bx,by,bz,nx,ny,nz,cx,cy,cz,boundR,r:shade,g:shade*.816,b:shade*.604,
   rough:.89,maxRange:71,ecoKind:0,
   planes:weatheredJoint(random,cap)};
  // Solution pans cut across the upper bed. Where a cavity intersects
  // the weathered margin the same construction leaves an open notch.
  let parts=[e];
  if(cap&&halfWidth>.52&&weather()<.53){
   const A=weather()*6.28,px=(weather()-.5)*1.45,py=(weather()-.5)*1.32;
   const radius=.19+weather()*.31;
   const cuts=[[0,0,-1,.12+.72*weather()]];
   for(let k=0;k<7;k++){
    const d=A+.8976*k+.25*(weather()-.5),dx=Math.cos(d),dy=Math.sin(d);
    cuts.push([dx,dy,-.11,radius*(.91+.18*weather())+dx*px+dy*py]);
   }
   parts=subtractCavity(e,cuts);
  }
  for(const part of parts){
   part.anchor=bank;part.joint=bank.indices.length;
   part.bedding=[band(part.ax,part.ay,part.az),band(part.bx,part.by,part.bz),band(part.nx,part.ny,part.nz),
    cy-elevation(a,b)+band(part.cx-cx,part.cy-cy,part.cz-cz)];
   bank.indices.push(rows.length);rows.push(part);
   volume+=solidVolume(part);
  }
  reach=Math.max(reach,Math.hypot(a,b)+Math.hypot(halfWidth,halfLength)*1.28);
 }
 for(let i=0;i<count;i++){
  const along=(i+.5)/count,a=along*length-back;
  const t=regional?(x+u*a)/14:along;
  const mid=curves(t)+(regional?.7+.96*Math.sin(2.43*t-phase):0);
  const spread=width*(regional?.95+.22*Math.sin(Math.PI*t)+random()*.12:.63+.36*Math.sin(Math.PI*t)+random()*.23);
  const fissure=.04+.62*(.5+.5*Math.cos(16*t+phase))**2;
  const seat=land.height(x+u*a,z+v*a);
  const rim=elevation(a,mid);
  const pan=Math.min(rim-.065,Math.max(seat-.12,sea-.12+.28*(regional?.5:1-t))+.08*Math.sin(13*t+phase));
  if(random()<.76)block(a,mid,span*(.5+.23*random()),spread*.8,Math.min(seat-.44,pan-.23),pan,angle,false);
  for(const sign of [-1,1]){
   // Broad tongues turn into pinch-outs where joints widen. Both
   // margins vary on scales longer than a plate or a streaming tile.
   const edge=regional?1+.22*Math.sin(3.6*t+phase+sign*1.8)+.18*(random()-.5):.68+.57*random();
   const run=spread*edge,inner=fissure*(.51+random());
   const w=Math.max(.37,.5*(run-inner));
   const b=mid+sign*(inner+w),offset=a+span*(random()-.5)*.4;
   const h=land.height(x+u*offset-v*b,z+v*offset+u*b);
   const cap=elevation(offset,b)+(.07+.36*strength)*Math.sin(t*8+sign+phase)-random()*(.1+.24*strength);
   // Weathering along one joint may remove most of a course right down
   // to the basal pan. The opposite rim need not recede at the same rate.
   const groove=ramp((Math.sin(17*t+sign*1.9+phase)+.43*Math.sin(33*t-phase)-.2)*1.4);
   const intact=h-.018+.173*random()+strength*(cap-h)+(regional?.038*(1-strength):0);
   const surface=intact-groove*.83*Math.max(0,intact-Math.max(h-.055,pan));
   const foot=Math.min(h-.29,pan-.18,surface-.38);
   const yaw=angle+1.02*(random()-.5);
   const l=span*((regional?.68:.57)+.36*random());
   const courses=Math.min(4,1+Math.floor(Math.max(0,surface-h)/.29+random()*.8));
   let bottom=foot;
   for(let j=0;j<courses;j++){
    const top=j===courses-1?surface:surface-(surface-foot)*((courses-j-1)+.26*(random()-.5))/courses;
    const lip=j===courses-1;
    const step=1-(j+1)/courses;
    block(offset+.17*step*Math.sin(phase+8*t),b+.19*sign*step,
     l*(lip?1:.74+.25*random()),w*(lip?1.13:.87+.22*random()),bottom,top,yaw+.19*(random()-.5),lip);
    bottom=top-.096;
   }
  }
 }
 bank.mass=2200*volume;bank.r=reach;bank.formation=regional?3:2;bank.datum=sea;
 bank.platform={x:x+u*(length*.48-back),y:.5*(high+sea),z:z+v*(length*.48-back),length,strength};
 if(regional)bank.platform.source=regional.source;
}

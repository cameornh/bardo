// Imagined gorgonian. One rooted colony with independently breakable fans.
// The same curved branches, without living tissue, form stranded bundles.
import {crownCoral} from '../coastal-bed-stocks.js';
import {Vector3} from 'three';

const tau=2*Math.PI;
export function coralSite(land,x0,z0,width,random,lamp){
 if(random()>(lamp?.105:.34))return;
 const datum=land.climate?.seaLevelOffset??0;
 for(let i=0;i<9;i++){
  const x=x0+width*(.08+.84*random()),z=z0+width*(.08+.84*random());
  const d=land.shoreDistance(x,z),y=land.height(x,z);
  if(lamp?d<3||d>26||y<datum+.29||y>datum+1.55:
   -d<crownCoral.offshore[0]||-d>crownCoral.offshore[1]||datum-y<crownCoral.depth[0]||datum-y>crownCoral.depth[1])continue;
  if(Math.hypot(land.height(x+.3,z)-y,land.height(x,z+.3)-y)>.076)continue;
  const a=random()*tau,h=(lamp?.52:crownCoral.span)*(.88+.4*random());
  return {x,y,z,a,h,lamp};
 }
}

const up=new Vector3(0,1,0);
const across=a=>new Vector3(Math.cos(a),0,Math.sin(a));

// Generate a single palmated arm in its own frame. Only its placement,
// hydration and living tissue differ between the reef and a dry cutting.
function growArm(g,base,axis,side,h,r,random,segment,item,rows){
 const c=g.coral,normal=side.clone().cross(axis).normalize();
 const point=(u,v,w=0)=>base.clone().addScaledVector(side,h*u).addScaledVector(axis,h*v).addScaledVector(normal,h*w);
 const tint=.85+.24*random(),rose=.155+.097*random(),curl=.082*random()-.041;
 let patch;
 function tissue(a,b,radius,col,phase=0,mouth){
  segment(...a.toArray(),...b.toArray(),radius,col,.53,9,1.65);
  const e=rows.at(-1);
  e.polyp=.34+.65*random();e.section=patch.id;
  if(mouth)e.benthic=[e.cx-mouth.x,e.cy-mouth.y,e.cz-mouth.z,7+phase];
 }
 function polyp(tip,dir){
  if(c.shed)return;
  const size=(.029+random()*.016)*h,phase=random();
  const stem=tip.clone().addScaledVector(dir,.51*size);
  const mouth=stem.clone().addScaledVector(dir,.16*size);
  const tangent=dir.clone().cross(normal).normalize(),cross=dir.clone().cross(tangent);
  tissue(tip,stem,.37*size,[1.24,.32,.20]);
  tissue(stem,mouth,.32*size,[.41,.065,.036]);
  for(let i=0;i<8;i++){
   const a=tau*(phase+i/8),length=size*(.83+.28*random());
   const ray=tangent.clone().multiplyScalar(Math.cos(a)).addScaledVector(cross,Math.sin(a));
   const elbow=mouth.clone().addScaledVector(ray,.57*length).addScaledVector(dir,.25*length);
   const end=mouth.clone().addScaledVector(ray,length).addScaledVector(dir,(.5+.40*random())*length);
   tissue(mouth,elbow,.163*size,[1.5,.44,.29],phase,mouth);
   tissue(elbow,end,.117*size,[1.62,.74,.54],phase,mouth);
  }
 }
 function section(parent){
  patch={id:c.sections.length,parent,weight:0};
  c.sections.push(patch);
  return patch.id;
 }
 function lobe(a,b,width,thickness,v){
  const col=[(1.20+.42*v)*tint,rose+.124*v,.132+.112*v];
  segment(...a.toArray(),...b.toArray(),width,col,.68,40,1.56);
  const e=rows.at(-1),dir=b.clone().sub(a),length=dir.length();
  const w=dir.clone().cross(normal).normalize().multiplyScalar(width);
  const n=w.clone().cross(dir).normalize().multiplyScalar(thickness);
  [e.bx,e.by,e.bz]=w.toArray();[e.nx,e.ny,e.nz]=n.toArray();
  e.boundR=length*.8+width+thickness;e.section=patch.id;
  (patch.lobes??=[]).push(rows.length-1);
  const weight=length*width*thickness;
  patch.weight+=weight;
  patch.area=(patch.area??0)+Math.PI*(width+thickness)*length;
  const p=patch.pos??=new Vector3();
  p.addScaledVector(a,weight/2).addScaledVector(b,weight/2);
 }
 const stem=section(-1),neck=point(0,.34),heel=point(.017+curl,.48,.014);
 lobe(base,neck,r*.72,r*.72,0);
 const shaft=section(stem);
 lobe(neck,heel,r*.94,r*.70,.32);
 const palm=section(shaft),sweep=.032+.098*random();
 const fork=point(sweep,.565+.08*random(),.042);
 lobe(heel,fork,h*.049,r*.71,.56);
 const knuckle=point(sweep+curl,.695+.058*random(),.02);
 lobe(fork,knuckle,h*.066,r*.61,.71);
 for(const sign of [-1,0,1]){
  section(palm);
  const from=sign?fork:knuckle;
  const span=sign?sign*(.095+.098*random()):curl+.064*(random()-.5);
  const tip=point(sweep+span+curl,.99-(sign?.09+.142*random():.07*random()),.08*random()-.04);
  const mid=point(sweep+span*(.68+.55*random())-curl,.71+random()*.089,.06*random()-.02);
  let prev=from;
  for(let i=1;i<=5;i++){
   const t=i/5,pt=from.clone().lerp(mid,t).lerp(mid.clone().lerp(tip,t),t);
   pt.addScaledVector(side,h*.020*Math.sin(t*tau+curl*30)*Math.sin(Math.PI*t));
   lobe(prev,pt,h*(.011+.035*(1-t)**1.9),h*(.007+.009*(1-t)),.7+.3*t);
   if(i===5)polyp(pt,pt.clone().sub(prev).normalize());
   prev=pt;
  }
 }
 const sum=c.sections.reduce((s,k)=>s+k.weight,0);
 for(const k of c.sections){
  const pos=k.pos.divideScalar(k.weight);
  k.mass=g.mass*k.weight/sum;
  k.index=item({...pos,r:h*(k.id===0?.099:.064),materialId:crownCoral.id,label:crownCoral.name});
  delete k.pos;
 }
 g.shaft={axis:axis.toArray(),length:.34*h,r};
}

// A single length of dry reed fibre, wound in a helix with a return
// strand. Its ends meet in a splice. Nothing connects it to the shafts.
function wind(base,angle,rad,h,begin,segment,item,rows){
 const radius=.0068*h,turns=4,n=turns*18;
 const points=[];
 for(let i=0;i<=n;i++){
  const a=angle+tau*i/18;
  const R=Math.min(3*rad+radius,(rad*(2*Math.cos(tau/12)+1)+radius)/Math.cos(((a-angle+tau/6)%(tau/6))-tau/12));
  points.push(base.clone().addScaledVector(up,h*(.115+.128*i/n)).addScaledVector(across(a),R));
 }
 const outer=across(angle);
 for(let i=1;i<=6;i++)points.push(points[n].clone().lerp(points[0],i/6)
  .addScaledVector(outer,2.3*radius*Math.sin(Math.PI*i/6)**.35));
 const g=begin(base.x,base.z,h*.28,0,false);g.baseH=base.y;
 g.cord={points:points.map(p=>p.toArray()),radius,splice:true,strain:.09};
 g.sections=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  const id=Math.min(3,Math.floor((i-1)/18));
  const k=g.sections[id]??={id,parent:id-1,mass:0,lobes:[]};
  const mass=a.distanceTo(b)*Math.PI*radius**2*270;
  k.mass+=mass;k.lobes.push(rows.length);
  segment(...a.toArray(),...b.toArray(),radius*.78,[.78,.63,.396],.9,15,1.46);
  rows.at(-1).twine=true;
  rows.at(-1).section=id;g.mass+=mass;
 }
 for(const k of g.sections){
  const e=rows[k.lobes[Math.floor(k.lobes.length/2)]];
  k.index=item({x:e.cx,y:e.cy,z:e.cz,r:rad*2,materialId:'reed-husk',label:'Wound reed cord'});
 }
 return g.id;
}

export function growCrown(site,random,begin,segment,item,rows){
 const {x,y,z,a,h,lamp}=site,side=across(a),root=new Vector3(x,y+(lamp?.012*h:-.008),z);
 const colony={id:x+','+z,speciesId:lamp?null:crownCoral.id,x,y,z,h,viewAngle:a+Math.PI/2,arms:[]};
 const count=lamp?7:6+Math.floor(random()*3),r=.025*h;
 for(let i=0;i<count;i++){
  const fan=2*i/(count-1)-1,theta=a+tau*(i-1)/6;
  const dir=lamp?across(theta):side.clone().multiplyScalar(fan<0?-1:1);
  const base=root.clone().addScaledVector(dir,lamp?(i?2*r:0):.037*h*Math.abs(fan));
  const axis=lamp?up.clone():up.clone().addScaledVector(side,fan*1.38+.07*(random()-.5)).addScaledVector(across(a+tau/4),.49*(random()-.5)).normalize();
  dir.addScaledVector(axis,-dir.dot(axis)).normalize();
  const length=h*(.79+.30*random());
  const g=begin(base.x,base.z,length,.26*(length/.8)**3,!lamp);
  g.baseH=base.y;
  g.coral={colony,arm:i,attached:!lamp,shed:lamp,lamp,sections:[]};
  g.sections=g.coral.sections;
  colony.arms.push(g.id);
  growArm(g,base,axis,dir,length,r,random,segment,item,rows);
 }
 if(lamp)colony.cord=wind(root,a,r,h,begin,segment,item,rows);
}

export function withdrawn(e){
 if(e.spent)return true;
 if(!e.polyp)return false;
 const c=e.anchor.coral;
 return c.shed||c.loss>=e.polyp||c.retract>0;
}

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
  const a=random()*tau,h=(lamp?.32:crownCoral.span)*(.88+.4*random());
  return {x,y,z,a,h,lamp};
 }
}

export function growCrown(site,random,begin,segment,item,rows){
 const {x,y,z,a,h,lamp}=site,cos=Math.cos(a),sin=Math.sin(a);
 const root=new Vector3(x,y-.008,z);
 const point=(u,v,w)=>new Vector3(x+h*(u*cos-w*sin),root.y+v*h,z+h*(u*sin+w*cos));
 const colony={id:x+','+z,speciesId:lamp?null:crownCoral.id,x,y,z,h,viewAngle:a+Math.PI/2,arms:[]};
 let g;
 const count=lamp?7:6+Math.floor(random()*3);
 function start(arm){
  g=begin(x,z,h,lamp?.155:.058+.03*random(),!lamp);
  g.baseH=y;
  g.coral={colony,arm,attached:!lamp,shed:lamp,lamp};
  colony.arms.push(g.id);
 }
 function stroke(p,q,r,col,detail=0){
  segment(...p.toArray(),...q.toArray(),r,col,.69,detail?10:40,1.94);
  const e=rows.at(-1);
  if(!lamp){
   e.benthic=[(e.cx-x)*.20,(e.cy-y)*.20,(e.cz-z)*.20,3];
   if(detail)e.polyp=detail;
  }
 }
 function bloom(tip){
  const phase=random()*tau,size=(.023+random()*.011)*h;
  const bulb=tip.clone().add(new Vector3(0,size*.35,0));
  stroke(tip,bulb,size*.39,[.96,.32,.21],1);
  for(let i=0;i<8;i++){
   const theta=phase+i*tau/8;
   const end=bulb.clone().addScaledVector(new Vector3(cos*Math.cos(theta)-sin*.37,
    .51+.84*Math.sin(theta),sin*Math.cos(theta)+cos*.37),size);
   stroke(bulb,end,size*.23,[1.5,.49+random()*.15,.36],.35+.65*random());
  }
 }
 // The tangent through each fork comes from the parent curve. Overlap
 // neighbouring covariances to avoid beading at a bend or a taper.
 function branch(p,delta,side,r,n,fork,pigment){
  const end=p.clone().add(delta);
  const elbow=p.clone().lerp(end,.44).addScaledVector(new Vector3(cos,-.18,sin),side);
  const turn=random()*tau;
  let prev=p;
  for(let i=1;i<=n;i++){
   const t=i/n;
   const q=p.clone().lerp(elbow,t).lerp(elbow.clone().lerp(end,t),t);
   const curl=Math.sin(t*tau)*Math.sin(Math.PI*t)*.038*h;
   q.x+=Math.cos(turn)*curl;q.z+=Math.sin(turn)*curl;
   const shade=(.84+.16*t)*pigment*(lamp?1.12:1.68);
   stroke(prev,q,r*(1-.59*t),[.99*shade,.131*shade+.045*t,.094*shade+.043*t]);
   if(fork&&i===Math.ceil(n*.54)){
    const dir=side>0?-1:1;
    const d=point(dir*(.075+random()*.089),.11+.12*random(),random()*.17-.085).sub(root);
    branch(q,d,-side*.37,r*.53,5,false,pigment);
   }
   prev=q;
  }
  if(!lamp)bloom(end);
 }
 if(lamp)start(0);
 for(let i=0;i<count;i++){
  const fan=2*i/(count-1)-1,side=fan<0?-1:1;
  if(!lamp)start(i);
  const tint=.78+random()*.26;
  const base=point(fan*(lamp?.144:.024),0,(random()-.5)*(lamp?.14:.025));
  const join=point(fan*(lamp?.148:.12),lamp?.38:.23+.065*random(),(random()-.5)*(lamp?.10:.085));
  const r=h*(lamp?.026:.018)*(.86+random()*.26);
  stroke(base,join,r*1.08,[(lamp?.86:1.20)*tint,.14*tint,.093*tint]);
  const end=point(fan*(lamp?.37:.56),(.81+.23*random())-(lamp?.10:.35)*fan*fan,
   (random()-.5)*(lamp?.26:.42));
  branch(join,end.clone().sub(join),h*(lamp?.044+random()*.049:.105+random()*.18)*-side,r,9,true,tint);
  if(!lamp){
   const pos=join.clone().lerp(end,.63);
   item({...pos,r:h*.19,materialId:crownCoral.id,label:crownCoral.name});
  }
 }
 if(lamp){
  // Wind a continuous pale cord up and around the bundled stems.
  let prev;
  for(let k=0;k<=80;k++){
   const angle=k*tau/16;
   const q=point(.176*Math.cos(angle),.127+.00271*k+.008*Math.sin(angle),.103*Math.sin(angle));
   if(prev){stroke(prev,q,h*.009,[.81,.70,.47],0);rows.at(-1).twine=true;}
   prev=q;
  }
  item({x,y:y+.55*h,z,r:h*.49,materialId:'coral-lamp',label:'Coral lamp'});
 }
}

// Polyps withdraw on the handled arm and reopen after a quiet interval.
// Tissue lost to drying cannot extend again.
export function withdrawn(e){
 if(!e.polyp)return false;
 const c=e.anchor.coral;
 return c.shed||c.loss>=e.polyp||c.retract>0&&e.polyp<1;
}

// Share the dormant fuel registry, so a picked arm and a later fire front
// cannot spend the same fuel twice. Track position by its source tile.
export function coralFuel(sim,key,tile,index){
 const p=tile.items[index],g=p.anchor,material=sim.materialWorld.palette.get(p.materialId);
 const position=new Vector3(p.x,p.y,p.z);
 const ground=sim.matter.groundHeight(sim,p.x,p.z);
 return {key:'coral/'+key+'/'+index,position,material,r:p.r,offset:p.y-ground,
  coral:{key,index,group:g.id,mass:g.mass,shed:g.coral.shed}};
}

export function coralFinish(sim,s,dt){
 const {key,index,group}=s.coral,props=sim.shore.props;
 const g=props.tiles.get(key)?.items[index]?.anchor;
 const c=g?.coral??s.coral;
 const char=Math.floor(16*Math.min(1,2.4*(1-s.fuel)));
 if(!c.shed&&!s.submerged&&(s.water<.055*s.mass||s.t>355||s.burning)){
  c.loss=Math.min(1,(c.loss??0)+dt*(s.burning?1.5:.52));
  c.shed=c.loss>=1;
  props.signature=undefined;
 }
 if(char!==(c.char??0)){c.char=char;props.signature=undefined;}
 const id=key+':'+group;
 s.coral.shed=c.shed;s.coral.loss=c.loss;
 if(char&&!props.settledEdits.has(id)&&g?.coral?.lamp){
  props.settledEdits.set(id,{coral:true,x:g.x,z:g.z,dx:0,dy:0,dz:0,pitch:0,roll:0});
 }
 const edit=props.settledEdits.get(id);
 if(edit){edit.shed=c.shed;edit.char=char;edit.loss=c.loss;}
}

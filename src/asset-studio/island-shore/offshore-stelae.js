import {randomSequence} from '../family.js';
import {solidVolume} from './rock-shape.js';
import {programme} from './procession.js';

// Sparse sites on a common bearing. The stones are quarried to a range
// of lengths independent of the present tide and sea level. Each group
// is surveyed from one terrain cell, including all the footing points.
export function court(land,i,j,size){
 if(land.coastVersion!==1)return;
 const seed=land.seed^Math.imul(i,0xcb1ab31)^Math.imul(j,0x1f123bb5)^0x7405e6;
 const rand=randomSequence(seed);
 if(rand()>.0056)return;
 const x=(i+.41+.18*rand())*size,z=(j+.41+.18*rand())*size;
 const offshore=-land.shoreDistance(x,z);
 if(offshore<111||offshore>425)return;
 const a=rand()*6.283,n=2+Math.floor(4*rand()),sites=[];
 for(let k=0;k<n;k++){
  const t=a+6.283*(k+.24*rand())/n,r=3.05+2.15*rand();
  const u=x+r*Math.cos(t),v=z+r*Math.sin(t),y=land.height(u,v);
  if(y> -7||Math.abs(land.height(u+1,v)-y)>.72||Math.abs(land.height(u,v-1)-y)>.72)continue;
  const width=1.19+.63*rand();
  sites.push({x:u,y,z:v,a:a+.15*(rand()-.5),width,h:5.7+2.96*rand()+2.5*rand()**8,
   seed:Math.floor(2147483647*rand())});
 }
 return sites.length>1?sites:null;
}

// The same local frames and joint indices as the quarried blanks. A
// court shares an outward reading direction, with a different lead scene
// on each capital's supporting drum. Leave old fracture coordinates intact.
export function bearing(sites,s){
 const x=sites.reduce((sum,p)=>sum+p.x,0)/sites.length;
 const z=sites.reduce((sum,p)=>sum+p.z,0)/sites.length;
 return Math.atan2(s.z-z,s.x-x);
}

export function raiseStela(sites,begin,append,item,rows){
 for(const [rank,s] of sites.entries()){
  const {x,y,z,width:w,h,a,seed}=s;
  const rand=randomSequence(seed);
  const u=Math.cos(a),v=Math.sin(a),g=begin(x,z,w,0,true);
  Object.assign(g,{outcrop:true,stela:s,formation:4,roughBed:true,datum:0});
  const pigment=.84+.29*rand(),blue=.45+.24*rand();
  const count=Math.max(3,Math.round((h-1.48)/(w*1.18)));
  const design=programme(s,(rank+sites[0].seed%5)%5,count,bearing(sites,s));
  const stock=[];
  function course(low,high,radius,type,k=0){
   const r=radius*w,t=(high-low)*.5;
   const joint=g.indices.length;
   const tone=pigment*(.86+.18*rand());
   append(rows,g,x,y+low+t,z,[u*r,0,v*r,v*r,0,-u*r,0,t,0],
    .043*tone,.44*tone,blue*.75*tone,.66,85,0);
   const e=rows.at(-1);
   e.planes=[[0,0,1,1],[0,0,-1,1]];
   const sides=24;
   for(let i=0;i<sides;i++){
    const phi=i*2*Math.PI/sides;
    e.planes.push([Math.cos(phi),Math.sin(phi),0,Math.cos(Math.PI/sides)]);
   }
   e.bedding=[r,t,-1,rand()];e.shoreStone=true;
   e.carving=design(type,joint,k);
   e.joint=joint;
   stock.push(e);
  }
  course(-.63,.45,.73,'base');
  course(.45,.70,.625,'neck');
  const span=(h-1.48)/count;
  for(let k=0;k<count;k++){
   const at=.70+k*span;
   course(at,at+span-.127,.492-.012*k,'story',k);
   course(at+span-.127,at+span,.53-.012*k,'collar',k);
  }
  course(h-.78,h-.59,.561,'collar');
  course(h-.59,h-.23,.59,'crown');
  course(h-.23,h,.486,'neck');
  // An anchored stack needs its weight only under load. Capture the
  // original course frames so replaying cuts cannot debit a chip twice.
  let mass;
  const originals=stock.map(e=>({...e,planes:e.planes.slice()}));
  Object.defineProperty(g,'mass',{enumerable:true,configurable:true,
   get(){return mass??=2350*originals.reduce((sum,e)=>sum+solidVolume(e),0);},
   set(value){mass=value;}
  });
  item({x,y:y+.5*h,z,r:.53*h,materialId:'limestone-ledge',label:'Carved turquoise stele'});
 }
}

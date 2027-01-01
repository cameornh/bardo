import {strand} from '../coastal-benthos.js';

const tau=2*Math.PI;
const offset=([x,y,z],a,r,h)=>[x+r*Math.cos(a),y+h,z+r*Math.sin(a)];
// Each new axis names the tip that bears it within this individual frond.
// 7 uses the round stem section. A finish below one keeps the full
// ellipsoidal covariance of a fleshy branch or a flattened cap ray.
const stem=7,lobe=.46;
function shoot(emit,base,phase){
 const nodes=[base];
 return (parent,tip,r,h,color,shape=stem,rim)=>{
  strand(emit,nodes[parent],tip,r,h,color,base,phase,19,lobe,shape,parent,rim);
  nodes.push(tip);
  return nodes.length-1;
 };
}

function wineglass(base,yaw,height,phase,random,emit){
 const grow=shoot(emit,base,phase);
 const lean=height*(.19+.32*random());
 const stalk=[.56,.73,.32],width=.00054+.00021*random();
 const bend=offset(base,yaw,lean*.35,height*.45);
 const hub=offset(base,yaw,lean,height);
 const neck=grow(0,bend,width,width,stalk);
 const crown=grow(neck,hub,width*.81,width*.81,[.48,.67,.26]);
 const radius=.009+.005*random(),count=25+Math.floor(random()*7);
 const pigment=.82+.21*random();
 for(let i=0;i<count;i++){
  const angle=yaw+tau*i/count;
  const tilt=-lean/height*Math.cos(angle-yaw);
  const len=radius*(.976+.048*random());
  const tip=offset(hub,angle,len,len*(.21+tilt+.035*Math.sin(3*angle)));
  const c=pigment*(.90+.14*random());
  grow(crown,tip,4.48*len/count,.00022,[.36*c,.64*c,.21*c],lobe,i===count-1?count:0);
 }
}

function raceme(base,yaw,height,phase,random,emit){
 const grow=shoot(emit,base,phase);
 const tiers=5+Math.floor(3*random()),lean=.07+.31*random();
 let joint=0;
 for(let t=0;t<=tiers;t++){
  const u=t/tiers,h=height*(.23+.77*u);
  const center=offset(base,yaw,h*lean,h);
  const r=.00067-.00033*u;
  joint=grow(joint,center,r,r,[.072,.24,.026]);
  const count=t===tiers?2:3+Math.floor(2*random());
  for(let j=0;j<count;j++){
   const a=yaw+t*2.4+tau*(j+.14*random())/count;
   const bead=(.00122+.00048*random())*(1-.27*u**3);
   const tilt=.24+.45*random()+.62*u**3;
   const tip=offset(center,a,bead*3.05*Math.cos(tilt),bead*3.05*Math.sin(tilt));
   const c=.79+.26*u+.12*random();
   grow(joint,tip,bead,bead,[.071*c,.253*c,.024*c],lobe);
  }
 }
}

export function greenAlga(id,root,span,random,emit){
 const cups=id==='mermaids-wineglass',yaw=tau*random(),age=random();
 const count=3+Math.floor(3*random());
 const length=Math.min(.85*span,.015*(count-1));
 const bases=[];
 let size=0;
 for(let i=0;i<count;i++){
  const a=yaw+tau*(i+.23*random())/count;
  const node=cups?root:offset(root,yaw,length*(i/(count-1)-.5),.00078);
  const h=cups?.039+.032*random():.021+.025*random();
  const phase=4+(age+i/count)%1;
  (cups?wineglass:raceme)(node,a,h,phase,random,emit);
  bases.push(node);
  size=Math.max(size,h);
 }
 // The creeping axis stays at the contact surface when a single
 // upright is removed. Downward filaments occupy the supporting bed.
 if(!cups)for(const [i,node] of bases.entries()){
  const axis=(to,r)=>strand(emit,node,to,r,r,[.09,.26,.032],root,0,19);
  if(i)axis(bases[i-1],.00077);
  for(const side of [-1,1])axis(offset(node,yaw+side*1.4,.002,-.0038),.00037);
 }
 return {x:root[0],y:root[1]+size*.53,z:root[2],r:size,materialId:id,form:'upright'};
}

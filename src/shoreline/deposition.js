import {DX,clamp,sample,smooth} from './model.js';

// Resolve the compact core once, at the first physical collision. Only whole
// cells come out of the airborne inventory. The fringe and the fractional
// remainder still fall, skid and contribute to the ordinary mobile bed.
export function bond(hand,g,y){
 const {batch}=g;
 batch.intact=false;
 const speed=Math.hypot(g.vx,g.vz);
 const gentle=(1-smooth(.85,2.75,speed))*(1-smooth(3.2,5.1,-g.vy));
 if(!gentle||g.vy>0)return;
 let x=0,z=0,volume=0,liquid=0;
 const parts=hand.grains.filter(p=>p.batch===batch&&!p.spent);
 for(const p of parts){
  volume+=p.amount;liquid+=p.liquid;x+=p.x*p.amount;z+=p.z*p.amount;
 }
 x/=volume;z/=volume;
 const wet=clamp(liquid/(.30*volume));
 const wash=sample(hand.f,hand.f.water,x,z);
 const bound=.94*gentle*smooth(.14,.45,wet)*(1-smooth(.027,.145,wash));
 if(volume*bound<DX**3)return;
 const source={stock:bound*volume,stockWater:bound*liquid};
 const radius=Math.cbrt(source.stock*3/(4*Math.PI));
 // The centre of pressure shifts toward the point that caught the scoop.
 // An off-centre landing can grow a corbel beyond the supporting column.
 hand.packed.build(hand,x+.065*(g.x-x),y+.36*radius,z+.065*(g.z-z),1.52*radius,source);
 const fraction=bound-source.stock/volume;
 if(fraction<1e-9)return;
 // Resample only the loose fraction, preserving both budgets exactly.
 const count=Math.max(1,Math.round(parts.length*(1-fraction)));
 const dv=volume*(1-fraction)/count,dw=liquid*(1-fraction)/count;
 for(let i=0;i<parts.length;i++){
  const p=parts[i];
  if(Math.floor((i+1)*count/parts.length)===Math.floor(i*count/parts.length))p.spent=true;
  else {p.amount=dv;p.liquid=dw;p.wet=wet;}
 }
}

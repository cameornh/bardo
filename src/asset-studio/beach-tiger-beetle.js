// Adult Gulf beach form of Habroscelimorpha dorsalis. Coordinates below run
// forward, up and across in half-body lengths, heights and widths.
export function beachTigerBeetle(out,a,hl,hw,ht,density,mid,close,oval,segment){
 const fx=Math.cos(a.yaw),fz=Math.sin(a.yaw);
 const point=(f,y,w)=>[a.x+fx*hl*f-fz*hw*w,a.y+ht*y,a.z+fz*hl*f+fx*hw*w];
 const ivory=a.color,bronze=a.accent,eye=[.023,.028,.021],joint=[.21,.18,.13];
 function lobe(f,y,w,length,height,width,color,cuticle=false){
  const p=point(f,y,w);
  const row=oval(out,...p,fx*hl*length,0,fz*hl*length,-fz*hw*width,0,fx*hw*width,
   ht*height/(hw*width),...color,density,.06,0,cuticle?.22:.38,cuticle?.28:.04,0,.008);
  if(row && cuticle)row.beetleCuticle=true;
 }
 function limb(p,q,r,color){
  segment(out,...point(...p),...point(...q),hw*r,...color,.96*density,.06,0,1,.34,.09,0,.008);
 }
 // The nearly unmarked pale wing cases meet over a narrow dark suture.
 lobe(-.27,.06,0,.74,.53,.81,ivory);
 lobe(.42,.09,0,.24,.53,.59,bronze,true);
 lobe(.78,.13,0,.25,.48,.76,bronze,true);
 if(!mid)return;
 if(close){
  const seam=[.32,.27,.19];
  limb([-.88,.29,0],[-.56,.53,0],.037,seam);
  limb([-.56,.53,0],[-.14,.61,0],.039,seam);
  limb([-.14,.61,0],[.28,.44,0],.038,seam);
 }
 for(const side of [-1,1]){
  lobe(-.27,.29,side*.34,.70,.40,.45,ivory);
  lobe(.81,.25,side*.68,.15,.39,.23,eye);
  const gait=Math.sin((a.phase??0)*18+(side<0?Math.PI:0));
  for(let k=0;k<3;k++){
   const f=.42-.32*k,stride=(k===1?-gait:gait)*.16;
   const hip=[f,-.06,side*.44],knee=[f+.36-.29*k,-.06,side*(1.23+.06*k)];
   const toe=[f+.42-.51*k+stride,-.84,side*(1.68+.10*k)];
   limb(hip,knee,.082,bronze);limb(knee,toe,.053,joint);
   if(close)limb(toe,[toe[0]+.13-.12*k,-.87,side*(1.85+.1*k)],.032,joint);
  }
  if(!close)continue;
  const jaw=[1.10,.04,side*.48];
  limb([.92,.05,side*.35],jaw,.104,[.78,.71,.54]);
  limb(jaw,[1.23,-.02,side*.17],.064,[.40,.32,.21]);
  const bend=[1.24,.38,side*1.02];
  limb([.91,.23,side*.46],bend,.046,bronze);
  limb(bend,[1.65,.39,side*1.78],.033,joint);
 }
}

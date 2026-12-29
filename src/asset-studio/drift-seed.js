// Regional seed rain from outside the island. The same stranding event
// delivers a pod and organic debris. Annual rates are survey estimates.
export const beachBean={
 id:'beach-bean',name:'Beach bean',scientificName:'Canavalia rosea',
 note:'Follow low runners across open sand near an old wrack line. Each leaf has three broad leaflets. Pink-purple flowers give way to pods. Buoyant seeds arrive from offshore, but deep burial and repeated flooding leave gaps.'
};
const ramp=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
export function driftRates(e,datum){
 const dry=ramp((e.elevation-datum-.22)/.43)*ramp((.66-e.moisture)/.29);
 const salt=ramp((.71-e.salinity)/.29)*ramp((1.22-e.saltSpray)/.57);
 const stable=ramp((.56-e.slope)/.36)*ramp((1.42-e.sandMobility)/.73);
 const nutrients=Math.min(1,e.organicMatter+e.strand);
 const uncovered=ramp((.14-e.burial)/.12);
 const fit=dry*salt*stable*uncovered*(1-e.rosemaryInhibition)*(.48+.52*nutrients);
 const arrival=1.8*e.strand*fit;
 const loss=.38+.95*(1-stable)+1.6*(1-dry)+1.25*(1-uncovered);
 return {arrival,loss,fit};
}

// Limiting occupancy for switching between a bare gap and an established
// root under fixed local conditions. Conditional age has the same hazard
// as loss. Local views query the same survey, including after streaming.
export function recruitDrift(land,tx,tz,tile,out,variant,rand){
 const mid=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 if(mid<0||mid>80)return;
 const datum=land.climate.seaLevelOffset??0;
 for(let i=0;i<38;i++){
  const x=(tx+rand())*tile,z=(tz+rand())*tile,u=rand(),life=rand(),yaw=rand()*6.283185;
  const e=land.environment(x,z);
  if(!e.strand)continue;
  const {arrival,loss,fit}=driftRates(e,datum);
  if(u>=arrival/(arrival+loss)||out.some(p=>(p.x-x)**2+(p.z-z)**2<.86**2))continue;
  const years=-Math.log1p(-life)/loss;
  out.push({id:'stand/'+tx+'/'+tz+'/drift-'+i,speciesId:beachBean.id,variant,x,z,
   origin:'stranded seed',years,terrainY:e.elevation,y:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,
   size:(.55+.63*fit)*(.36-.64*Math.expm1(-3.4*years)),vitality:fit,yaw,
   subVariant:i%2,leanX:0,leanZ:0,hueShift:(fit-.5)*.14});
 }
}

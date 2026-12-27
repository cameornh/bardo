// Seed rain in gaps on stabilised ridges. Keep the stream separate so a
// new understory does not reshuffle older stands or their saved edits.
export const myrtleOak={
 id:'myrtle-oak',name:'Myrtle oak',scientificName:'Quercus myrtifolia',
 note:'Acorns take root in gaps between established plants on stable backdunes. Short evergreen thickets break up around damp swales and shifting sand. Look for acorns among the short sprays of leaves in autumn.'
};
const ramp=t=>t<0?0:t>1?1:t*t*(3-2*t);
export function scrubSeedbed(e){
 const height=ramp((e.shoreDistance-39)/23)*ramp((e.elevation-e.waterTable-.48)/.72);
 const drainage=ramp((.54-e.moisture)/.25)*ramp((.37-e.slope)/.24);
 const shelter=ramp((.57-e.saltSpray)/.26)*ramp((.28-e.salinity)/.18);
 return height*drainage*shelter*ramp((.40-e.sandMobility)/.20)*(1-e.rosemaryInhibition)*e.duneCover;
}

export function recruitScrub(land,tx,tz,tile,out,variant,rand){
 const d=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 if(d<24||d>257)return;
 const first=out.length;
 function establish(id,px,pz,e,fit,parent){
   const strain=Math.min(1,e.windExposure*.38+e.saltSpray);
   out.push({id,speciesId:myrtleOak.id,variant,x:px,z:pz,
    terrainY:e.elevation,y:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,
    size:(.81+.33*fit-.19*strain)*(.84+.29*rand())*(parent?.64+.33*rand():1),
    vitality:fit,yaw:rand()*2*Math.PI,subVariant:rand()<.5?0:1,
    leanX:e.windDirX*.16*strain,leanZ:e.windDirZ*.16*strain,hueShift:(rand()-.5)*.13,
    origin:'dispersed acorn',...(parent?{parent}:{})});
 }
 for(let i=0;i<6;i++){
  const x=(tx+rand())*tile,z=(tz+rand())*tile;
  const base='stand/'+tx+'/'+tz+'/scrub-'+i;
  const azimuth=rand()*Math.PI*2;
  for(let j=0;j<4;j++){
   // Nearby dispersal clusters the recruits. Re-evaluate each seedbed
   // so thickets terminate at blowouts, swales and rosemary balds.
   const a=azimuth+j*2.39996,r=j?1.08+rand()*1.46:0;
   const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
   if(j&&(Math.floor(px/tile)!==tx||Math.floor(pz/tile)!==tz))continue;
   const e=land.environment(px,pz),fit=scrubSeedbed(e);
   if(fit<=rand()*(j?1.44:1.1)||out.some(p=>(p.x-px)**2+(p.z-pz)**2<.96)){
    if(!j)break;
    continue;
   }
   establish(base+'/'+j,px,pz,e,fit,j?base+'/0':null);
  }
 }
 // Several generations of short-range dispersal can close the canopy.
 // Work outwards from established stems after the original seed rain so
 // older stands retain their identifiers, traits and edits.
 let start=first;
 for(let cohort=0;cohort<3&&start<out.length;cohort++){
  const end=out.length;
  for(let i=start;i<end;i++){
   const p=out[i],bearing=rand()*Math.PI*2;
   for(let j=0;j<5;j++){
    const a=bearing+j*2.39996,r=1.02+.69*rand();
    const x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r;
    if(Math.floor(x/tile)!==tx||Math.floor(z/tile)!==tz)continue;
    if(out.some(q=>(q.x-x)**2+(q.z-z)**2<.96))continue;
    const e=land.environment(x,z),fit=scrubSeedbed(e);
    if(rand()<fit*p.vitality*.86)establish(p.id+'-'+j,x,z,e,fit,p.id);
   }
  }
  start=end;
 }
}

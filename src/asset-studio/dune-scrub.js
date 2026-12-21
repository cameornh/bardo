// Seed rain in gaps on stabilised ridges. Keep the stream separate so a
// new understory does not reshuffle older stands or their saved edits.
export const myrtleOak={
 id:'myrtle-oak',name:'Myrtle oak',scientificName:'Quercus myrtifolia',
 note:'Low, many-stemmed evergreen thickets shelter the dry ridges behind the foredunes. Look for acorns among the short sprays of leaves in autumn.'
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
   const strain=Math.min(1,e.windExposure*.38+e.saltSpray);
   out.push({id:base+'/'+j,speciesId:myrtleOak.id,variant,x:px,z:pz,
    terrainY:e.elevation,y:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,
    size:(.81+.33*fit-.19*strain)*(.84+.29*rand())*(j?.64+.33*rand():1),
    vitality:fit,yaw:rand()*2*Math.PI,subVariant:rand()<.5?0:1,
    leanX:e.windDirX*.16*strain,leanZ:e.windDirZ*.16*strain,hueShift:(rand()-.5)*.13,
    origin:'dispersed acorn',...(j?{parent:base+'/0'}:{})});
  }
 }
}

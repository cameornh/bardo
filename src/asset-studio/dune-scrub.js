import {randomSequence} from './family.js';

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

export const chapmanOak={
 id:'chapman-oak',name:'Chapman oak',naturalScale:.3,scientificName:'Quercus chapmanii',
 note:'Look for colonies of upright shoots on sheltered, well-drained sand. Broad leaves with rounded tips stay on the twigs into winter. Paired acorns mature in autumn and add to the seed supply available to mice.'
};

// One potential clone per patch of drained sand. Independent seed arrival
// and loss of a rootstock have the stationary occupancy b/(b+d). A root
// spreading into adjacent sand can replace lost sprouts at a shorter interval.
// Conditional on its age T, a vacant tip fills with probability
// b/(b+d) (1-exp(-(b+d)T)). Invert the surviving shoot-age distribution
// by drawing the last event of the combined clock backwards from now.
export function rootRates(e){
 const fit=scrubSeedbed(e)*ramp((e.depthToWater-.60)/.58)*ramp((.19-e.salinity)/.13);
 return {fit,arrival:.052*fit,loss:.026+.14*(1-fit)};
}
export function recruitChapman(land,tx,tz,tile,out,variants){
 const pitch=6,reach=2.25;
 const shore=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 if(shore<39-tile*.71-reach||shore>257+tile*.71+reach)return;
 const x0=tx*tile,z0=tz*tile;
 for(let i=Math.floor((x0-reach)/pitch);i*pitch<x0+tile+reach;i++)
 for(let j=Math.floor((z0-reach)/pitch);j*pitch<z0+tile+reach;j++){
  const rng=randomSequence(land.seed^Math.imul(0x12529781,i)^Math.imul(0x49e2c065,j)^0x726d61b3);
  const x=(i+.41+.18*rng())*pitch,z=(j+.41+.18*rng())*pitch;
  const e=land.environment(x,z),{arrival,loss}=rootRates(e);
  if(e.shoreDistance>257||rng()>=arrival/(arrival+loss))continue;
  const age=-Math.log1p(-rng())/loss,angle=2*Math.PI*rng(),id='chapman/'+i+'/'+j;
  const hue=(rng()-.5)*.115;
  for(let n=0;n<=6;n++){
   const yaw=angle+n*Math.PI/3+.26*(rng()-.5),r=n?1.26+.96*rng():0;
   const px=x+r*Math.cos(yaw),pz=z+r*Math.sin(yaw);
   const bed=n?land.environment(px,pz):e,b=rootRates(bed);
   const birth=b.fit*.35,death=.10+b.loss;
   const since=n?-Math.log1p(-rng())/(birth+death):age;
   if(n&&(since>age-r/.38||rng()>=birth/(birth+death)))continue;
   const size=(.22+.78*(1-Math.exp(-since/4)))*(.83+.28*rng())*(1-.31*bed.saltSpray);
   const turn=2*Math.PI*rng(),v=rng()<.5?0:1;
   if(Math.floor(px/tile)!==tx||Math.floor(pz/tile)!==tz)continue;
   // Use the site's cover and inhibition, independent of which
   // other species have already been loaded into this tile.
   const adult=age>=7&&since>=3;
   out.push({id:n?id+'/'+n:id,speciesId:chapmanOak.id,variant:variants[adult?0:1],
    x:px,z:pz,y:bed.elevation,terrainY:bed.elevation,slopeX:bed.slopeX,slopeZ:bed.slopeZ,
    size:size*chapmanOak.naturalScale,yaw:turn,subVariant:v,vitality:b.fit,hueShift:hue,age:since,rootAge:age,adult,
    leanX:bed.windDirX*.13*bed.windExposure,leanZ:bed.windDirZ*.13*bed.windExposure,
    origin:n?'root sprout':'dispersed acorn',...(n?{parent:id}:{})});
  }
 }
}

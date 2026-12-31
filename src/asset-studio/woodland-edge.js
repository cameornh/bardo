import {randomSequence} from './family.js';
import {plantWindow,growthOnDay} from './coastal-phenology.js';

const {floor,exp,log,min,max,cos,sin,PI}=Math;
const sat=t=>min(1,max(0,t));

export const yaupon={
 id:'yaupon-holly',name:'Yaupon holly',scientificName:'Ilex vomitoria',
 note:'Look along the sheltered edge of the dunes for a low evergreen with small oval leaves. Both sexes flower white in spring. A mature female within pollen range can carry red fruit into winter. Watch the ground beneath it for feeding mockingbirds.'
};
export const sandHolly={
 id:'sand-holly',name:'Sand holly',scientificName:'Ilex ambigua',
 note:'Look for a loose crown of pointed leaves in dry oak scrub. Small white flowers open in spring. Pollinated females bear red fruit in late summer and autumn. Watch for birds feeding on fallen fruit as the branches lose their leaves.'
};
const ripe=plantWindow(yaupon.id,'fruit-ripe-0');
const early=plantWindow(sandHolly.id,'fruit-ripe-0');
export const berrySeason=(day,x,z)=>growthOnDay(ripe,day,x,z);

// The coarse scrub survey resolves one combined fruit supply. Give
// the sparser dry-ridge shrubs one quarter of the fruiting area.
export const scrubFruit=day=>.75*berrySeason(day)+.25*growthOnDay(early,day);

// Annual seed arrival and loss hazards in a patch of stable sand.
// Occasional wetting is tolerable. Standing salt water excludes roots.
export function hollyRates(e,species=yaupon){
 const dry=species===sandHolly;
 const water=dry?sat((e.depthToWater-.38)/.54)*sat((.48-e.moisture)/.24):sat((e.depthToWater+.03)/.33)*sat((.72-e.moisture)/.26);
 const shelter=dry?sat((.29-e.salinity)/.23)*sat((.50-e.saltSpray)/.39):sat((.58-e.salinity)/.37)*sat((.75-e.saltSpray)/.52);
 const firm=sat((.49-e.sandMobility)/.34)*sat((.47-e.slope)/.29);
 const gap=sat((e.shoreDistance-42)/32)*sat((172-e.shoreDistance)/27);
 const fit=gap*water*shelter*firm*e.duneCover*(1-e.rosemaryInhibition);
 return {arrival:(dry?.083:.096)*fit*(.46+.54*e.organicMatter),loss:.052+.21*(1-fit)};
}

// One potential root per jittered cell, including the halo needed by
// pollen. Consult the same neighbouring roots on either side of a tile.
// Constant local hazards give occupancy b/(b+d) and Exp(d) survivor ages.
export function recruitHolly(land,tx,tz,tile,out,variants,species=yaupon){
 const dry=species===sandHolly,pitch=dry?6.2:5.4;
 const prefix=dry?'sand-holly/':'holly/',salt=dry?0x79fa2dd5:0x5a9d3bb1;
 const d=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 if(d<22||d>193)return;
 const memo=new Map();
 function root(i,j){
  const id=prefix+i+'/'+j;
  if(memo.has(id))return memo.get(id);
  const rng=randomSequence(land.seed^Math.imul(i,0x4b1dcdad)^Math.imul(j,0x1876d417)^salt);
  const x=(i+.17+.66*rng())*pitch,z=(j+.17+.66*rng())*pitch;
  const e=land.environment(x,z),{arrival,loss}=hollyRates(e,species);
  let p;
  if(rng()<arrival/(arrival+loss)){
   const age=-log(1-rng())/loss,adult=age>=3;
   const size=(.2+.8*(1-exp(-age/5)))*(.84+.34*rng())*(1-.36*e.saltSpray);
   p={id,speciesId:species.id,x,z,y:e.elevation,terrainY:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,
    age,adult,sex:rng()<.5?'M':'F',size,vitality:arrival/(arrival+loss),yaw:2*PI*rng(),subVariant:rng()<.5?0:1,
    leanX:e.windDirX*.11*e.windExposure,leanZ:e.windDirZ*.11*e.windExposure,hueShift:(rng()-.5)*.085,
    origin:'dispersed seed'};
  }
  memo.set(id,p);
  return p;
 }
 for(let i=floor(tx*tile/pitch);i<(tx+1)*tile/pitch;i++)for(let j=floor(tz*tile/pitch);j<(tz+1)*tile/pitch;j++){
  const p=root(i,j);
  if(!p||floor(p.x/tile)!==tx||floor(p.z/tile)!==tz)continue;
  let pollen=0;
  if(p.adult&&p.sex==='F'){
   for(let u=i-3;u<=i+3;u++)for(let v=j-3;v<=j+3;v++){
    const q=root(u,v);
    if(!q?.adult||q.sex!=='M')continue;
    const distance=Math.hypot(q.x-p.x,q.z-p.z);
    pollen+=q.size**2*sat(1-distance/15)**2;
   }
  }
  p.pollen=pollen;
  p.variant=variants[!p.adult?2:pollen>0?0:1];
  if(p.variant!=null)out.push(p);
 }
}

// A small sample of the windfall below each crown. The canopy supplies
// fruit to an open litter patch. Each drop is finite and shared by all
// visitors. Seeds leave this patch with a consumer or the litter.
export function windfallSource(p,seed){
 const rate=p.size*p.size*(1-exp(-3*p.pollen));
 if(!(rate>0))return;
 const rng=randomSequence(seed);
 return {tree:p.id,speciesId:p.speciesId,x:p.x,z:p.z,size:p.size,interval:1.8/min(1.6,rate),offset:rng(),seed};
}
export function exposeFruit(plot,ctx){
 const {x,z,size,interval,offset,seed}=plot;
 const phase=ctx.bioHours/interval+offset,cycle=floor(phase);
 if(cycle!==plot.cycle){
  const rng=randomSequence(seed^Math.imul(cycle,0x5bd1e995));
  const angle=2*PI*rng(),r=size*(.41+.92*rng());
  const hour=(cycle-offset)*interval;
  // Sample ripeness at abscission, including a winter crop across New Year.
  const date=(ctx.land.climate.dayOfYear??155)-(ctx.bioHours-hour)/24;
  const growth=growthOnDay(plot.speciesId===sandHolly.id?early:ripe,date,x,z);
  const stand=ctx.marshStand??ctx.physics?.stand;
  const part='stem-'+floor(3*rng());
  const root=stand?.active?.get(plot.tree)?.records?.find(q=>q.part.id===part)??
   stand?.parked?.get(plot.tree)?.saved?.get(part);
  const present=growth>rng()&&!root?.sawn&&!root?.jointBroken&&ctx.land.height(x,z)>ctx.seaLevel;
  // Exposure lasts about an hour before burial or export to the
  // surrounding litter. A sparse crop makes the next drop rarer,
  // without increasing the persistence of the previous berry.
  plot.cycle=cycle;
  plot.fruit=present?{id:plot.tree+'/drop/'+cycle,x:x+r*cos(angle),z:z+r*sin(angle),
   fell:hour,radius:.003+.001*rng(),until:hour+.58+.52*rng()}:null;
 }
 const fruit=plot.fruit;
 if(fruit)fruit.exposed=false;
 if(fruit&&!fruit.eaten&&fruit.until>ctx.bioHours){
  fruit.y=ctx.land.height(fruit.x,fruit.z)+fruit.radius;
  if(fruit.y>ctx.seaLevel){fruit.exposed=true;return fruit;}
 }
}

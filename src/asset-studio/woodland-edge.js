import {randomSequence} from './family.js';
import {plantWindow,growthOnDay} from './coastal-phenology.js';

const {floor,exp,log,min,max,cos,sin,PI}=Math;
const sat=t=>min(1,max(0,t));

export const yaupon={
 id:'yaupon-holly',name:'Yaupon holly',scientificName:'Ilex vomitoria',
 note:'Look along the sheltered edge of the dunes for a low evergreen with small oval leaves. Both sexes offer nectar in spring. A mature female within pollen range can carry red fruit into winter, with larger crops in gaps between trees. Watch the ground beneath it for feeding mockingbirds.'
};
export const sandHolly={
 id:'sand-holly',name:'Sand holly',scientificName:'Ilex ambigua',
 note:'Look for a loose crown of pointed leaves in dry oak scrub. Small white flowers open in spring. Pollinated females bear red fruit in late summer and autumn. Watch for birds feeding on fallen fruit as the branches lose their leaves.'
};
export const redBay={
 id:'red-bay',name:'Red bay',scientificName:'Persea borbonia',
 note:'Look for a broad evergreen crown on sheltered, well-drained ground behind the dunes. Reddish trunks fork low beneath pointed leaves. Pale spring flowers give way to dark blue fruit in early fall. Watch the litter beneath a fruiting tree for mockingbirds.'
};
export const sparkleberry={
 id:'sparkleberry',name:'Sparkleberry',scientificName:'Vaccinium arboreum',
 note:'Look beneath the taller trees for twisting cinnamon stems and small oval leaves. Clusters of white bells in spring give way to nearly black berries that can last into winter. More fruit falls beneath well-lit crowns with flowering neighbours.'
};
// One root plate and a set of main limbs. The daylight survey and
// branch loads use the same number of crown sectors as the wind model.
export const liveOak={
 id:'southern-live-oak',name:'Southern live oak',scientificName:'Quercus virginiana',
 note:'Look behind the dunes for a broad evergreen dome. Follow the furrows of the flared trunk into heavy, twisting limbs that dip and rise again. Small leaves crowd the outer twigs. Look underneath for silvery curtains of Spanish moss on old boughs, catkins in spring and acorns in autumn.',
 limbs:5,height:10,radius:9.3,youngRadius:4.85,leafLength:.072,leafMaterial:'oak-leaf'
};
export const magnolia={
 id:'southern-magnolia',name:'Southern magnolia',scientificName:'Magnolia grandiflora',
 note:'Look in sheltered woodland behind the dunes. Glossy leaves cluster around the shoot tips. From below, look for their rusty brown backs. In spring and early summer, pointed buds open into creamy white bowls. In fall, red seeds hang from the scales of the pinkish brown fruit.',
 limbs:13,height:8,radius:3.15,leafLength:.196,leafMaterial:'waxy-leaf'
};
export const hammockTrees=[liveOak,magnolia];

export function crownRadius(tree,site){
 return site.adult===false&&tree?.youngRadius!=null?tree.youngRadius:tree?.radius;
}

const ripe=plantWindow(yaupon.id,'fruit-ripe-0');
const early=plantWindow(sandHolly.id,'fruit-ripe-0');
export const berrySeason=(day,x,z)=>growthOnDay(ripe,day,x,z);

const autumn=plantWindow(redBay.id,'fruit-ripe-0');
const late=plantWindow(sparkleberry.id,'fruit-ripe-0');
// Partition a fixed fruiting area between the sheltered evergreen
// canopy and the dry ridge. Abundance shares are survey assumptions.
export const scrubFruit=day=>.45*berrySeason(day)+.15*growthOnDay(late,day)
 +.15*growthOnDay(autumn,day)+.25*growthOnDay(early,day);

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

// Coastal hammock roots need a sheltered, established soil above the
// water table. Open ridges lose seedlings to desiccation and spray.
export function bayRates(e){
 const drained=sat((e.depthToWater-.09)/.45)*sat((.68-e.moisture)/.34);
 const shelter=sat((.32-e.salinity)/.25)*sat((.49-e.saltSpray)/.38);
 const stable=sat((.31-e.sandMobility)/.24)*sat((.57-e.slope)/.4);
 const soil=sat((e.organicMatter-.13)/.39)*sat((e.shoreDistance-55)/35)*sat((190-e.shoreDistance)/28);
 const fit=drained*shelter*stable*soil*e.duneCover*(1-e.rosemaryInhibition);
 return {arrival:.071*fit,loss:.026+.25*(1-fit)};
}

// Sandy understory on stable ridges. Occasional wetting is possible,
// but persistent saturation, spray or moving sand exclude seedlings.
export function sparkleberryRates(e){
 const drained=sat((e.depthToWater-.2)/.52)*sat((.58-e.moisture)/.28);
 const sheltered=sat((.31-e.salinity)/.21)*sat((.46-e.saltSpray)/.34);
 const stable=sat((.36-e.sandMobility)/.25)*sat((.52-e.slope)/.34);
 const ridge=sat((e.shoreDistance-55)/30)*sat((184-e.shoreDistance)/30);
 const fit=drained*sheltered*stable*ridge*e.duneCover*(1-e.rosemaryInhibition);
 return {arrival:.078*fit*(.64+.36*e.organicMatter),loss:.044+.22*(1-fit)};
}

// Both trees need settled, humus-bearing ground. Freshwater can
// shelter young roots but stagnant water cuts their air supply.
export function hammockRates(e,species,light=1){
 const {spray,saltLimit,humus,longevity,seedRain,nurse}=woodland[species.id];
 const air=sat((e.depthToWater-.16)/.47)*sat((.68-e.moisture)/.34);
 const firm=sat((.29-e.sandMobility)/.21)*sat((.52-e.slope)/.32);
 const shelter=sat((spray-e.saltSpray)/(.75*spray))*sat((saltLimit-e.salinity)/(.78*saltLimit));
 const soil=sat((e.organicMatter-humus)/.27)*e.duneCover*(1-e.rosemaryInhibition);
 const ridge=sat((e.shoreDistance-60)/36)*sat((178-e.shoreDistance)/30);
 const fit=air*firm*shelter*soil*ridge;
 // Shelter reduces drying for susceptible seedlings. Even these
 // seedlings cannot establish on a forest floor without light.
 const establishment=sat(light/.46)*(1-nurse*sat((light-.62)/.38)*sat((.18-e.moisture)/.16));
 return {arrival:seedRain*fit*establishment,loss:1/longevity+.21*(1-fit),fit};
}

// Parentage of pollen, time to first bloom and mature size vary.
// The root process and the pollen and shade kernels are shared.
const woodland={
 [yaupon.id]:{pitch:5.4,salt:0x5a9d3bb1,prefix:'holly',maturity:3,growth:5,pollen:'male',rates:hollyRates},
 [sandHolly.id]:{pitch:6.2,salt:0x79fa2dd5,maturity:3,growth:5,pollen:'male',rates:hollyRates},
 [sparkleberry.id]:{pitch:6.4,salt:0x2c318fcb,maturity:5,growth:8,pollen:'neighbour',rates:sparkleberryRates},
 [redBay.id]:{pitch:8,salt:0x16e82aac,maturity:7,growth:12,pollen:'own',rates:bayRates},
 [liveOak.id]:{pitch:14,salt:0x5cf4a5ba,maturity:16,growth:27,rates:hammockRates,
  spray:.46,saltLimit:.31,humus:.24,longevity:86,seedRain:.027,nurse:0},
 [magnolia.id]:{pitch:12,salt:0x2683a1fd,maturity:10,growth:20,rates:hammockRates,
  spray:.21,saltLimit:.21,humus:.33,longevity:58,seedRain:.024,nurse:.57}
};

// One potential root per jittered cell, including the halo needed by
// pollen and light. Consult the same roots on either side of a tile.
// Constant local hazards give occupancy b/(b+d) and Exp(d) survivor ages.
export {recruitWoodland as recruitHolly};
export function recruitWoodland(land,tx,tz,tile,out,variants,species=yaupon,overhead){
 const {pitch,salt,prefix=species.id,maturity,growth,pollen:mode,rates}=woodland[species.id];
 const bay=species===redBay,canopy=!!species.limbs;
 const d=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 if(d<22||d>193)return overhead;
 const memo=new Map();
 function root(i,j){
  const id=prefix+'/'+i+'/'+j;
  if(memo.has(id))return memo.get(id);
  const rng=randomSequence(land.seed^Math.imul(i,0x4b1dcdad)^Math.imul(j,0x1876d417)^salt);
  const x=(i+.17+.66*rng())*pitch,z=(j+.17+.66*rng())*pitch;
  const e=land.environment(x,z);
  const nursery=overhead?.({x,z,size:.08})??1;
  const {arrival,loss}=rates(e,species,nursery);
  let p;
  if(rng()<arrival/(arrival+loss)){
   const age=-log(1-rng())/loss,adult=age>=maturity;
   const size=(.2+.8*(1-exp(-age/growth)))*(.84+.34*rng())*(1-.36*e.saltSpray);
   p={id,speciesId:species.id,x,z,y:e.elevation,terrainY:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,
    age,adult,sex:mode!=='male'?'both':rng()<.5?'M':'F',size,vitality:arrival/(arrival+loss),yaw:2*PI*rng(),subVariant:rng()<.5?0:1,
    leanX:e.windDirX*.11*e.windExposure,leanZ:e.windDirZ*.11*e.windExposure,hueShift:(rng()-.5)*.085,
    origin:'dispersed seed'};
  }
  memo.set(id,p);
  return p;
 }
 // Approximate the fraction of daylight reaching a flowering crown
 // through overlapping evergreen neighbours. Similar heights give
 // partial shade. The same canopy also covers the lower hollies.
 function lightAt(p,terms){
  const i=floor(p.x/pitch),j=floor(p.z/pitch);
  const scale=p.speciesId===redBay.id?1:p.speciesId===sparkleberry.id?.66:.5;
  const receiver=hammockTrees.find(tree=>tree.id===p.speciesId);
  // Mature crowns can overlap across a whole intervening root cell.
  // A taller receiver needs no additional search once 'above' is zero.
  const height=(receiver?.height??5*scale)*p.size;
  const reach=(crownRadius(receiver,p)??4*scale)*p.size;
  if(canopy&&height>=1.18*species.height+.35*1.7)return 1;
  const cells=canopy?Math.ceil((1.18*species.radius+reach)/pitch):1;
  let shade=0;
  for(let u=i-cells;u<=i+cells;u++)for(let v=j-cells;v<=j+cells;v++){
   const q=root(u,v);
   if(!q||q.id===p.id)continue;
   const d=Math.hypot(q.x-p.x,q.z-p.z);
   if(canopy){
    const above=sat((q.size*species.height-height)/1.7+.35);
    const overlap=sat(1-d/(crownRadius(species,q)*q.size+reach));
    const depth=1.8*q.size*q.size*above*overlap;
    shade+=depth;
    if(terms&&depth>0)terms.push({id:q.id,limbs:species.limbs,depth});
   }else{
    const above=sat((q.size-scale*p.size)*3+.35);
    shade+=q.size**2*above*sat(1-d/(4*(q.size+scale*p.size)));
   }
  }
  return exp(-shade);
 }
 // Optical depths add. Store the contributors only for berry sources
 // so the next crop can respond to lost limbs without resurveying soil.
 if(bay||canopy)for(const p of out){
  if(!woodland[p.speciesId])continue;
  const terms=canopy&&p.pollen>0?[]:null;
  const light=lightAt(p,terms);
  p.light=bay?light:(p.light??1)*light;
  if(terms?.length)(p.shade??=[]).push(...terms);
 }
 for(let i=floor(tx*tile/pitch);i<(tx+1)*tile/pitch;i++)for(let j=floor(tz*tile/pitch);j<(tz+1)*tile/pitch;j++){
  const p=root(i,j);
  if(!p||floor(p.x/tile)!==tx||floor(p.z/tile)!==tz)continue;
  let pollen=0;
  if(bay||canopy)p.light=lightAt(p)*(overhead?.(p)??1);
  if(mode==='own'){
   // Mixed flowers, with local pollen supply proportional to crown area.
   pollen=p.adult?p.size**2:0;
  }else if(mode&&p.adult&&p.sex!=='M'){
   for(let u=i-3;u<=i+3;u++)for(let v=j-3;v<=j+3;v++){
    const q=root(u,v);
    if(!q?.adult||q===p||q.sex==='F')continue;
    const distance=Math.hypot(q.x-p.x,q.z-p.z);
    pollen+=q.size**2*sat(1-distance/15)**2;
   }
  }
  p.pollen=pollen;
  // The canopy trees carry dry seed crops, outside the berry budget.
  p.variant=variants[!p.adult?2:!mode||pollen>0?0:1];
  if(p.variant!=null)out.push(p);
 }
 if(bay)return lightAt;
 if(canopy)return p=>lightAt(p)*(overhead?.(p)??1);
}

// A small sample of the windfall below each crown. The canopy supplies
// fruit to an open litter patch. Each drop is finite and shared by all
// visitors. Seeds leave this patch with a consumer or the litter.
function broken(stand,id,part){
 const state=stand?.active?.get(id)?.records?.find(q=>q.part.id===part)??stand?.parked?.get(id)?.saved?.get(part);
 return state?.sawn||state?.jointBroken;
}

export function woodlandLight(p,stand){
 let light=p.light??1;
 if(!stand)return light;
 for(const q of p.shade??[]){
  let missing=0;
  if(broken(stand,q.id,'trunk'))missing=q.limbs;
  else for(let i=0;i<q.limbs;i++)if(broken(stand,q.id,'limb-'+i))missing++;
  light*=exp(q.depth*missing/q.limbs);
 }
 return min(1,light);
}

export function windfallSource(p,seed){
 const potential=p.size*p.size*(1-exp(-3*p.pollen));
 const rate=potential*(p.light??1);
 if(!(rate>0))return;
 const rng=randomSequence(seed);
 const source={tree:p.id,speciesId:p.speciesId,x:p.x,z:p.z,size:p.size,interval:1.8/min(1.6,rate),offset:rng(),seed};
 if(p.shade)Object.assign(source,{shade:p.shade,light:p.light,potential});
 return source;
}
export function exposeFruit(plot,ctx){
 const {x,z,size,offset,seed,potential,interval}=plot;
 const stand=ctx.marshStand??ctx.physics?.stand;
 // Integrate fruit production at the previous light level up to this
 // survey. An opening changes the rate from here, keeping the fraction
 // already grown and the identity and time of the last fallen fruit.
 const phase=(ctx.bioHours-(plot.anchor??0))/interval+offset,cycle=floor(phase);
 if(potential){
  const next=1.8/min(1.6,potential*woodlandLight(plot,stand));
  if(next!==interval){
   plot.offset=phase;
   plot.anchor=ctx.bioHours;
   plot.interval=next;
  }
 }
 if(cycle!==plot.cycle){
  const rng=randomSequence(seed^Math.imul(cycle,0x5bd1e995));
  const angle=2*PI*rng(),scale=plot.speciesId===redBay.id?2.1:plot.speciesId===sparkleberry.id?1.35:1,r=size*scale*(.41+.92*rng());
  const hour=ctx.bioHours-(phase-cycle)*interval;
  // Sample ripeness at abscission, including a winter crop across New Year.
  const date=(ctx.land.climate.dayOfYear??155)-(ctx.bioHours-hour)/24;
  const growth=growthOnDay(plantWindow(plot.speciesId??yaupon.id,'fruit-ripe-0'),date,x,z);
  const part='stem-'+floor(3*rng());
  const present=growth>rng()&&!broken(stand,plot.tree,part)&&ctx.land.height(x,z)>ctx.seaLevel;
  // Exposure lasts about an hour before burial or export to the
  // surrounding litter. A sparse crop makes the next drop rarer,
  // without increasing the persistence of the previous berry.
  plot.cycle=cycle;
  plot.fruit=present?{id:plot.tree+'/drop/'+cycle,x:x+r*cos(angle),z:z+r*sin(angle),
   fell:hour,radius:(plot.speciesId===redBay.id?.004:.003)+.001*rng(),until:hour+.58+.52*rng()}:null;
 }
 const fruit=plot.fruit;
 if(fruit)fruit.exposed=false;
 if(fruit&&!fruit.eaten&&fruit.until>ctx.bioHours){
  fruit.y=ctx.land.height(fruit.x,fruit.z)+fruit.radius;
  if(fruit.y>ctx.seaLevel){fruit.exposed=true;return fruit;}
 }
}

import {REED_TILE} from './wetland.js';

// Swale plant vigor above the bare-ground reserve is a proxy for standing
// cover. Individual refuge additionally requires a generated cordgrass culm.
export function marshCover(eco,key){
 const vigor=eco?.foodAt?.('swaleFloraVigor',key)??eco?.cycles?.swaleFloraVigor??1;
 return Math.min(1,Math.max(0,(vigor-.15)/.85));
}

export function marshAccess(eco,key,tide,crab){
 const cover=marshCover(eco,key);
 if(!crab)return .65+.35*cover;
 if(!tide)return 1;
 // Flooding admits crabs to the flat, then overtops short refuges.
 const level=tide.effectiveDatumM??0;
 const flooded=Math.min(1,Math.max(0,(level+.2)/.4));
 const overtopped=Math.min(1,Math.max(0,(level-.4)/.35));
 // The ordinary flooded, vegetated margin defines the baseline ration.
 return .25+.75*flooded*(2-cover*(1-overtopped));
}

// Resolve once per habitat site, independently of render LOD. Use the
// lower stem's rest axis when the scene provides the authored plant rig.
export function anchorSnail(site,land,cache,sim){
 if(!land.crowns)return;
 const tx=Math.floor(site.x/REED_TILE),tz=Math.floor(site.z/REED_TILE),key='grass/'+tx+'/'+tz;
 if(!cache.has(key)){
  const plants=sim.marshCrowns?.(tx,tz,land)??land.crowns(tx,tz);
  cache.set(key,plants.filter(p=>p.speciesId==='smooth-cordgrass'));
 }
 const available=cache.get(key);
 let best,dist=4;
 for(const p of available){
  const d=Math.hypot(site.x-p.x,site.z-p.z);
  if(d<dist){dist=d;best=p;}
 }
 if(!best)return;
 available.splice(available.indexOf(best),1);
 site.stem=stemFrame(best,sim);
 const {x,z}=site.stem,bedY=land.height(x,z);
 Object.assign(site,{x,z,bedY,y:bedY+site.height*.62});
}

export function stemFrame(best,sim,partId='base-0'){
 const parts=sim.marshAssets?.[best.variant]?.parts;
 const base=parts?.find(p=>p.id===partId)?.transform.position??[0,0,0];
 const tip=parts?.find(p=>p.id==='tip-0')?.transform.position??[0,.75,0];
 const size=best.size,c=Math.cos(best.yaw)*size,s=Math.sin(best.yaw)*size;
 const x=best.x+c*base[0]+s*base[2],z=best.z-s*base[0]+c*base[2];
 const dx=tip[0]-base[0],dz=tip[2]-base[2];
 return {id:best.id,x,z,dx:c*dx+s*dz,dz:c*dz-s*dx,height:(tip[1]-base[1])*size};
}

// Broken lower stems remain unavailable after the physics body is parked.
export function stemIntact(stem,stand){
 if(!stem)return false;
 if(!stand)return true;
 const part=stem.partId??'base-0';
 const base=stand.active?.get(stem.id)?.records.find(r=>r.part.id===part)
  ??stand.parked?.get(stem.id)?.saved.get(part);
 return !base?.jointBroken&&!base?.sawn;
}

export function climbStem(a,water,bed,cover,dt,threat){
 const stem=a.stem;
 if(!stem || cover<=0){a.climb=0;return false;}
 const high=water-bed>-.025 || threat;
 const limit=stem.height*cover;
 const target=high?Math.min(limit,Math.max(.075,water-bed+.08)):0;
 const h=Math.min(limit,a.climb??0);
 if(!h && !target)return false;
 const distance=Math.hypot(stem.x-a.x,stem.z-a.z);
 a.speed=a.vx=a.vz=0;
 a.state='climbing-shelter';
 if(!h && distance>.002){
  const f=Math.min(1,.024*dt/distance);
  a.x+=(stem.x-a.x)*f;a.z+=(stem.z-a.z)*f;
  a.stateLabel='returning to cordgrass';
  return true;
 }
 a.climb=h+Math.max(-.024*dt,Math.min(.024*dt,target-h));
 placeOnStem(a);
 a.stateLabel=high?'climbing cordgrass above the tide':'descending to graze';
 return true;
}

export function placeOnStem(a){
 if(!a.stem || !a.climb)return;
 const t=a.climb/a.stem.height;
 a.x=a.stem.x+a.stem.dx*t;
 a.z=a.stem.z+a.stem.dz*t;
 a.y=a.bedY+a.climb+Math.max(.007,a.height*a.sizeScale*.62);
 a.state='climbing-shelter';
 a.stateLabel='holding on cordgrass';
}

// Only natural deaths leave an intact shell. Export excess to burial
// and breakage so repeated cohorts cannot grow the inventory forever.
export function returnSnailShell(a,pool){
 if(!pool || a.guild!=='marshPeriwinkles' || a.deathCause==='predation' || a.isPlaced || pool.length>=32)return;
 pool.push(a.len*a.sizeScale);
}

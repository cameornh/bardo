import {plantBlocks} from './plant-sight.js';
import {backshoreExtension} from './coastal-morphology.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {shoreCare} from './shorebird-families.js';
import {savedTerritory} from './coastal-population.js';

// Point intercepts in a one metre plot. Test the same stems, cuts and
// seasonal blades a searching animal can see, independent of drawing.
const probes=Array.from({length:16},(_,i)=>{
 const r=Math.sqrt((i+.5)/16),a=i*2.39996323;
 return [r*Math.cos(a),r*Math.sin(a)];
});
function occupied(ctx,x,z,bed,from,to){
 return plantBlocks(ctx,{x,z,y:bed+from},{x,z,y:bed+to});
}
export function scrapePlot(ctx,x,z){
 const {land}=ctx,y=land.height(x,z);
 const clearance=y-(land.climate?.seaLevelOffset??0);
 const plot={x,y,z,clearance,low:0,tall:0,grade:0,blocked:false};
 for(const [dx,dz] of [[.2,0],[-.2,0],[0,.2],[0,-.2]]){
  const h=land.height(x+dx,z+dz);
  plot.grade=Math.max(plot.grade,Math.abs(h-y)/.2);
  plot.clearance=Math.min(plot.clearance,clearance+h-y);
 }
 if(ctx.plantSites&&ctx.plantAssets){
  plot.blocked=occupied(ctx,x,z,y,.003,.22);
  for(const [dx,dz] of probes){
   const px=x+dx,pz=z+dz,h=land.height(px,pz);
   if(occupied(ctx,px,pz,h,1,4))plot.tall+=1/probes.length;
   else if(occupied(ctx,px,pz,h,.02,1))plot.low+=1/probes.length;
  }
 }
 return plot;
}

// Shared constraints on egg support, flood exposure and room to land.
// The cover preference is a broad habitat estimate, not a quota.
export function scrapeWeight(p,profile,nearby=false){
 if((p.blocked&&!nearby)||p.clearance<=.10||p.grade>=.35)return 0;
 const dry=Math.min(1,(p.clearance-.10)/.45);
 const support=1/(1+(p.grade/.13)**2);
 const exposure=(p.low-profile.lowCover)/profile.spread;
 return dry*support*(1-p.tall)**4*Math.exp(-.5*exposure*exposure);
}

// Survey each part of the local beach, including the toe of a wide dune.
// Alongshore and cross-shore samples use a separate territory stream.
export function surveyScrapes(ctx,mid,worldAtShore,random){
 const {land}=ctx,plots=[];
 const offset=(land.x??0)*ALONG_DIR_X+(land.z??0)*ALONG_DIR_Z;
 for(let i=0;i<36;i++){
  const a=mid+(random()-.5)*(FAUNA_SECTOR_M-2);
  const extra=land.coastProfile?backshoreExtension(land.coastProfile,a+offset):0;
  const d=5+(extra+35)*(i+random())/36;
  plots.push(scrapePlot(ctx,...worldAtShore(land,d,a)));
 }
 return plots;
}

// A promising patch can have stems in its centre. Check nearby gaps
// within the same plot before committing to a site.
function inspectGaps(ctx,plots,profile){
 const centres=plots.filter(p=>p.low>0&&scrapeWeight(p,profile,true)>0)
  .sort((a,b)=>scrapeWeight(b,profile,true)-scrapeWeight(a,profile,true)).slice(0,4);
 const sites=plots.slice();
 for(const p of centres)for(let i=0;i<6;i++){
  const a=i*Math.PI/3;
  sites.push(scrapePlot(ctx,p.x+.48*Math.cos(a),p.z+.48*Math.sin(a)));
 }
 return sites;
}

// A seated adult needs physical room even behind cover. Stems can screen
// the much larger area within which a visible neighbour is challenged.
// Beyond it, the cue of a settled pair fades over a few territory widths.
export function spacingWeight(ctx,p,profile,neighbours){
 let nearest=Infinity;
 for(const q of neighbours){
  const d=Math.hypot(q.x-p.x,q.z-p.z);
  if(!q.profile){if(d<.65)return 0;continue;}
  if(d<profile.radius+q.profile.radius)return 0;
  if(q.profile!==profile)continue;
  if(d<profile.defence){
   if(!ctx?.plantSites||!ctx.plantAssets||
    !plantBlocks(ctx,{x:p.x,y:p.y+.16,z:p.z},{x:q.x,y:q.y+.16,z:q.z}))return 0;
  }
  if(!q.reserved)nearest=Math.min(nearest,d);
 }
 return nearest===Infinity?1:1+8*Math.exp(-nearest/(2*profile.defence));
}

export function chooseScrape(plots,profile,random,occupiedSites=[],ctx){
 let best=null,first=Infinity;
 for(const p of plots){
  const draw=random(),habitat=scrapeWeight(p,profile);
  const weight=habitat&&habitat*spacingWeight(ctx,p,profile,occupiedSites);
  if(!weight)continue;
  const time=-Math.log1p(-draw)/weight;
  if(time<first){first=time;best=p;}
 }
 return best;
}

// The maximum of a sliding three-stretch window partitions a coast into
// local search parties of 1–3 pairs per species. Reconstruct their arrival
// order from the census seed, even when the last pair is loaded first.
function searchParty(index,stream){
 const priority=i=>stream(46027,i)();
 const order=(a,b)=>priority(b)-priority(a)||a-b;
 const lead=i=>[i-1,i,i+1].sort(order)[0];
 const centre=lead(index);
 return [centre-1,centre,centre+1].filter(i=>lead(i)===centre).sort(order);
}

const along=p=>p.x*ALONG_DIR_X+p.z*ALONG_DIR_Z;
function inspectNeighbours(ctx,plots,profile,settled,random,lo,hi){
 for(const q of settled)if(!q.reserved&&q.profile===profile){
  for(let i=0;i<12;i++){
   const a=2*Math.PI*(i+random())/12;
   const d=2*profile.radius+2*profile.defence*random();
   const x=q.x+d*Math.cos(a),z=q.z+d*Math.sin(a);
   const position=along({x,z});
   if(position<lo||position>hi)continue;
   plots.push(scrapePlot(ctx,x,z));
  }
 }
}

const surveySalt={laughingGulls:46021,royalTerns:46023};
function territory(sim,land,i,guild){
 const key='gulf:'+i,rec=sim.sectorRecords.get(key);
 const nest=rec?.nurseries?.find(n=>n.parent.guild===guild);
 const previous=nest??savedTerritory(sim,key,guild);
 if(!nest&&!previous?.hasNest)return (previous||rec?.habitat)?null:undefined;
 const x=nest?.x??previous.nestX,z=nest?.z??previous.nestZ;
 return {x,z,y:land.height(x,z),profile:shoreCare[guild].plot,reserved:true};
}

// Census slots belong to the original stretch. Only the location of the
// scrape may move into an immediate neighbour's survey. No new adults or
// food are created here. Keep prospecting separate from the trait stream.
export function surveyColony(sim,land,index,worldAtShore,{stream,applicants}){
 const ctx={land,ecology:sim.ecology,plantSites:sim.marshCrowns,plantAssets:sim.marshAssets,
  placedPlants:sim.marshPlaced,marshStand:sim.marshStand};
 const party=searchParty(index,stream),settled=[],reserved=[],prior=new Map();
 // Preserve later residents' space even if an edit changes an earlier
 // survey. They only attract neighbours once their turn arrives.
 for(const i of party){
  const sites={};
  for(const guild in surveySalt){
   const site=sites[guild]=territory(sim,land,i,guild);
   if(site)reserved.push(site);
  }
  prior.set(i,sites);
 }
 for(const i of party){
  const mid=(i+.5)*FAUNA_SECTOR_M;
  const result={},requests=applicants(i);
  let plots;
  for(const guild in surveySalt){
   const profile=shoreCare[guild].plot;
   let site=prior.get(i)[guild];
   if(site)reserved.shift();
   else if(site===undefined&&requests[guild]){
    plots??=surveyScrapes(ctx,mid,worldAtShore,stream(46019,i));
    // Reserve half the defended width on each side of an unsurveyed
    // boundary. No recursive search of the rest of the coastline.
    const margin=profile.defence/2;
    const lo=Math.max(i-1,Math.min(...party))*FAUNA_SECTOR_M+margin;
    const hi=(1+Math.min(i+1,Math.max(...party)))*FAUNA_SECTOR_M-margin;
    const sites=inspectGaps(ctx,plots,profile).filter(p=>along(p)>=lo&&along(p)<=hi);
    const salt=surveySalt[guild];
    inspectNeighbours(ctx,sites,profile,settled,stream(salt+10,i),lo,hi);
    site=chooseScrape(sites,profile,stream(salt,i),settled.concat(reserved),ctx);
   }
   if(site)settled.push({x:site.x,y:site.y,z:site.z,profile});
   result[guild]=site?{hasNest:true,nestX:site.x,nestY:site.y,nestZ:site.z}:{hasNest:false};
  }
  if(i===index)return result;
 }
}

// One habitat survey per stretch. A separate draw for each species keeps
// the rest of the resident census independent of the search effort.
export function nestSurvey(sim,key,land,mid,worldAtShore,stream){
 const ctx={land,ecology:sim.ecology,plantSites:sim.marshCrowns,plantAssets:sim.marshAssets,
  placedPlants:sim.marshPlaced,marshStand:sim.marshStand};
 const selected=new Map(),taken=[];
 let plots;
 return (guild,salt)=>{
  if(selected.has(guild))return selected.get(guild);
  const previous=savedTerritory(sim,key,guild);
  let site;
  if(previous){
   const {nestX:x,nestZ:z}=previous;
   if(previous.hasNest)site={x,z,y:land.height(x,z)};
  }else{
   plots??=surveyScrapes(ctx,mid,worldAtShore,stream(46019));
   const profile=shoreCare[guild].plot;
   const sites=inspectGaps(ctx,plots,profile);
   site=chooseScrape(sites,profile,stream(salt),taken);
  }
  if(site)taken.push(site);
  const home=site?{hasNest:true,nestX:site.x,nestZ:site.z,nestY:site.y}:{hasNest:false};
  selected.set(guild,home);
  return home;
 };
}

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

export function chooseScrape(plots,profile,random,occupiedSites=[]){
 let best=null,first=Infinity;
 for(const p of plots){
  const draw=random(),weight=scrapeWeight(p,profile);
  if(!weight||occupiedSites.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.65))continue;
  const time=-Math.log1p(-draw)/weight;
  if(time<first){first=time;best=p;}
 }
 return best;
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

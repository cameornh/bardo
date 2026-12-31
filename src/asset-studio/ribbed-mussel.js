import {REED_TILE} from './wetland.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {gulfSector} from './wildlife-presence.js';
import {inundation,marshById} from './salt-marsh.js';
import {stemFrame,stemIntact} from './coastal-periwinkles.js';
import {waterFood,seedValves} from './eastern-oyster.js';

// Use the rooted flexure exported by each plant rig. Headless surveys
// without assets use the same basal part names as the plant generators.
function basalPart(p,sim){
 const parts=sim.marshAssets?.[p.variant]?.parts;
 if(parts)return parts.find(q=>q.id==='base-0'||q.id==='tussock-0')?.id;
 if(p.speciesId==='needlerush')return 'tussock-0';
 if(marshById.has(p.speciesId)||p.speciesId==='smooth-cordgrass'||p.speciesId==='coastal-reed')return 'base-0';
}

// Sample intact lower stems in six quadrats along the marsh margin.
// Each stem offers a few radial spaces, not a guaranteed clutch. Vacant
// spaces accumulate independent larval encounters in the shared tide.
export function seedMarshBed(rec,shelf,index,atShore,sim,rng,years=5,mobile=false){
 const land=shelf._baseLandForSand??shelf;
 if(!land.crowns)return;
 const datum=land.climate.seaLevelOffset??0;
 const sites=[],roots=[],tiles=new Set();
 for(let i=0;i<6;i++){
  const [u,v]=atShore(land,220+19*((i%3)+rng()),(index+(.5*Math.floor(i/3)+rng()*.5))*FAUNA_SECTOR_M);
  const tx=Math.floor(u/REED_TILE),tz=Math.floor(v/REED_TILE),key=tx+'/'+tz;
  if(tiles.has(key))continue;
  tiles.add(key);
  const plants=sim.marshCrowns?.(tx,tz,land)??land.crowns(tx,tz);
  const available=plants.filter(p=>p.vitality>0&&gulfSector(p)==='gulf:'+index
   &&inundation(p.terrainY-datum)>.12&&basalPart(p,sim));
  while(available.length){
   const p=available.splice(Math.floor(rng()*available.length),1)[0];
   const partId=basalPart(p,sim);
   const stem={...stemFrame(p,sim,partId),partId,speciesId:p.speciesId};
   if(!stemIntact(stem,sim.marshStand)||roots.some(q=>Math.hypot(q.x-stem.x,q.z-stem.z)<.23))continue;
   const y=shelf.height(stem.x,stem.z),salt=land.environment(stem.x,stem.z).salinity;
   if(Math.abs(y-p.terrainY)>.045||salt<.24||inundation(y-datum)<.12)continue;
   roots.push(stem);
   const count=2+Math.floor(3*rng()),angle=2*Math.PI*rng();
   for(let j=0;j<count;j++){
    const yaw=angle+(j+.22*rng())*2*Math.PI/count;
    const x=stem.x+.012*Math.cos(yaw),z=stem.z+.012*Math.sin(yaw);
    sites.push({id:'root/'+stem.id+'/'+j,seed:Math.floor(rng()*2147483647),
     x,y:shelf.height(x,z)+.002,z,nx:0,ny:1,nz:0,yaw,stem,diameter:.067+.034*rng()});
   }
   break;
  }
 }
 rec.bases??=[];rec.encrusters??=[];
 if(sites.length)seedValves(rec,land,sites,waterFood(sim.ecology,'bay:'+index),years,mobile);
}

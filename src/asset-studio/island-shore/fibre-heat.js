import {sharePatch} from '../particle-heat.js';
import {activeMass} from '../material-reactions.js';
import {Vector3} from 'three';

import {surfaceReservoir} from './timber-weather.js';
import {sectionLog,nearestRing,finishRing} from './timber-sections.js';

// Subdivide substantial timber on first heating. Thin strokes expose more
// surface per kg than a thick trunk. Keep the unburnt reference mass.
export function woodFuel(sim,key,tile,g,hit){
 const index=g.itemIndices[0],p=tile.items[index],material=sim.materialWorld.palette.get(p.materialId);
 if(!material?.fuelEnergy||g.spent)return;
 const position=new Vector3(p.x,p.y,p.z);
 const weather=sim.shore?.props?.timberWeather;
 if(g.timber){
  weather?.track(key,g,tile);
  sectionLog(tile,g,sim.shore.props,key);
 }
 if(g.rings)return nearestRing(sim,key,tile,g,hit??position);
 let area=0,nearest=Infinity,seed=0,u=0;
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  const axis=new Vector3(e.ax,e.ay,e.az),center=new Vector3(e.cx,e.cy,e.cz);
  const t=Math.max(-1,Math.min(1,axis.dot((hit??position).clone().sub(center))/(axis.lengthSq()||1)));
  const gap=center.addScaledVector(axis,t).distanceToSquared(hit??position);
  if(gap<nearest){seed=i;u=t;nearest=gap;}
  area+=4*Math.PI*axis.length()*Math.hypot(e.bx,e.by,e.bz);
 }
 const mass=g.dryMass??g.mass;
 const active=tile.ellipsoids[seed];
 const film=g.timber&&weather?surfaceReservoir(g.indices.map(i=>tile.ellipsoids[i].patina),weather.budget):undefined;
 position.set(active.cx+u*active.ax,active.cy+u*active.ay,active.cz+u*active.az);
 return {key:'litter/'+key+'/'+index,material,position,r:p.r,
  offset:p.y-sim.matter.groundHeight(sim,p.x,p.z),
  stock:{timber:true,key,index,seed,u,mass,area,film,fuel:g.fuel??1,charFuel:g.charFuel??0}};
}

// Short twigs and blades fit within one thermal sample. The burning
// patch follows the material as the piece moves.
export function burningPatch(s,tile,g){
 const w=s.stock;
 if(w.band!=null)return;
 if(!g.indices.includes(w.seed)){w.seed=g.indices[0];w.u=0;}
 const a=tile.ellipsoids[w.seed],p=s.position;
 p.set(a.cx+w.u*a.ax,a.cy+w.u*a.ay+(g.shift??0),a.cz+w.u*a.az);
 const radius=w.reach=.072+(2*g.r+.08)*Math.sqrt(Math.max(0,1-s.fuel));
 let area=0;
 const spans=w.spans??=[];
 spans.length=0;
 for(const i of g.indices){
  const e=tile.ellipsoids[i],x=p.x-e.cx,y=p.y-e.cy-(g.shift??0),z=p.z-e.cz;
  const len=Math.hypot(e.ax,e.ay,e.az)||1;
  const t=(x*e.ax+y*e.ay+z*e.az)/(len*len);
  const q=radius*radius-(x*x+y*y+z*z-t*t*len*len);
  if(q<=0)continue;
  const d=Math.sqrt(q)/len,lo=Math.max(-1,t-d),hi=Math.min(1,t+d);
  if(hi<=lo)continue;
  area+=2*Math.PI*(hi-lo)*len*Math.hypot(e.bx,e.by,e.bz);
  spans.push({i,lo,hi,area});
 }
 w.activeArea=Math.min(s.area,area);
 s.radius=Math.min(radius,g.r);
}

export function charFibres(tile,g,fuel,coal){
 const left=Math.max(0,fuel);
 g.dryMass??=g.mass;
 g.fuel=left;g.charFuel=coal;
 g.mass=g.dryMass*left;
 const band=Math.ceil(100*left),char=Math.round(15*Math.min(1,2*(1-left)+coal));
 if(g.charBand===band&&g.char===char)return false;
 g.charBand=band;g.char=char;g.spent=!band;
 // Recede across the fibres, leaving a porous, brittle char layer.
 const scale=Math.sqrt(Math.max(.0001,left));
 for(const [k,i] of g.indices.entries()){
  const e=tile.ellipsoids[i],factor=scale/(e.fibreRadius??1);
  e.char=char;e.spent=g.spent;e.fibreRadius=scale;
  for(const row of [e,g.manual?.origEllipsoids[k]?.vals])if(row){
   for(const name of ['bx','by','bz','nx','ny','nz'])row[name]*=factor;
  }
 }
 if(g.manual)g.manual.bodyState=null;
 return true;
}

export function finishFibres(sim,s){
 const state=s.wrack??s.stock,{key,index}=state;
 const props=sim.shore?.props,tile=props?.tiles.get(key),g=tile?.items[index]?.anchor;
 if(!g||s.fuel>=1)return;
 if(state.band!=null)return finishRing(sim,s,tile,g);
 if(!g.manual)props._activateGroup(key,tile,g).sleeping=true;
 // Fuel includes residual char. Only the mass leaving the solid phase
 // leaves the shore inventory. Re-rendering a char band spends nothing.
 const loss=s.wrack&&g.origin&&props.ecology?.origins?activeMass(s)*((g.fuel??1)-s.fuel):0;
 if(loss>0)props.burnWrack(g,loss);
 if(!charFibres(tile,g,s.fuel,s.charFuel??0)&&!(loss>0))return;
 for(const h of g.manual.handles??[])h.grip.mass=Math.max(.001,h.grip.mass-(state.lastMass??g.dryMass)+g.mass);
 state.lastMass=g.mass;
 props._savePose(g.manual);props.signature=undefined;
 if(g.timber){
  const bed=sim.shore.strandBed;
  if(g.spent)bed?.remove(g.manual.key);
  else if(bed?.records.has(g.manual.key))bed.index(g.manual.key,tile,g);
 }
}

// Keep just the damaged material samples when an individual plant hands
// back to the shared wind solve. Never write scars to the shared template.
export function fuelState(s){
 const {fuel,charFuel,water,bulkWater,h,t,melt,gas,strength,finish}=s;
 const state={fuel,charFuel,water,bulkWater,h,t,melt,gas,strength,finish};
 sharePatch(state,s,1);
 if(s.treatment||s.imbibedJ)Object.assign(state,{mass:s.mass,lost:s.lost,area:s.area,imbibedJ:s.imbibedJ,
  treatment:s.treatment&&{...s.treatment}});
 return state;
}
export function stemScars(r){
 if(!r.field)return;
 const spent=r.field.sites.filter(s=>s.sparkJ||s.treatment||s.material.fuelEnergy>0&&s.fuel<1);
 if(spent.length)return new Map(spent.map(s=>[s.key,fuelState(s)]));
}

// Rigid stems retain the mass of the unburnt core. Preserve a small
// residual mineral fraction when the organic shell burns out.
export function burnStem(r,remapped=false){
 const {field,body}=r;
 let damage=0,total=0;
 for(const s of field.sites){
  if(s.mark)continue;
  total+=s.mass+(s.core?.mass??0);
  if(s.material.fuelEnergy>0)damage+=s.mass*(1-s.fuel);
 }
 if(!damage){
  if(remapped){r.scorch=0;r.burnedFraction=0;}
  return;
 }
 const lost=damage/total;
 r.scorch=Math.min(1,2.8*lost);
 if(!remapped&&Math.abs(lost-(r.burnedFraction??0))<.002)return;
 r.burnedFraction=lost;
 for(let i=0;i<body.numColliders();i++){
  const samples=field.mapping[i];
  if(!samples?.[0]?.material.fuelEnergy)continue;
  let gone=0,mass=0;
  for(const s of samples){
   mass+=s.mass+(s.core?.mass??0);gone+=s.mass*(1-s.fuel);
  }
  const fraction=1-.98*gone/mass;
  // Replacement colliders already share the surviving mass. Rebase the
  // unburnt reference so the next thermal tick cannot spend the loss again.
  if(remapped)field.rest[i].mass=body.collider(i).mass()/fraction;
  else body.collider(i).setMass(field.rest[i].mass*fraction);
 }
 if(remapped)return;
 body.recomputeMassPropertiesFromColliders();
 r.mass=body.mass();body.wakeUp();
}

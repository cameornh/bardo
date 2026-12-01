import {Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installEquipment} from '../src/asset-studio/studio-equipment.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {strikeGround} from '../src/asset-studio/ground-interaction.js';

// Exercise the editable convex lens asset and generated coast through the normal
// simulation. The small lens lands after the larger one reaches the beach.
export async function coastalContacts(sample){
 const library=installEquipment(seedLibrary()),seed=2187;
 library.families=[];library.world.wetlandSeed=seed;library.world.wind={speed:0,heading:0};
 library.world.groundMaterialId='sand';
 const sand=new WindSand(new Wetland(seed,library.world.climate,library.materials.find(m=>m.id==='sand')));
 let best=Infinity,x=0,z=0;
 for(let i=-50;i<=50;i+=5)for(let j=-50;j<=50;j+=5){
  const h=sand.height(i,j);if(h<1.2)continue;
  const slope=Math.hypot(sand.height(i+2,j)-h,sand.height(i,j+2)-h);
  if(slope<best){best=slope;x=i;z=j;}
 }
 const id='equipment-optical-glass-convex',floor=sand.height(x,z);
 library.world.instances=[[4,.92],[.4,3.5]].map(([s,h],i)=>({
  id:'lens'+i,assetId:id,transform:{position:[x,floor+h,z-.54*s],rotation:[90,0,0],scale:[s,s,s]}}));
 const sim=await StudioPhysics.create(library,'world',id,9.81,null,sand),events=[];
 try{
  sim.setImpactListener(e=>{
   const row={...e,t:sim.time};events.push(row);sample?.(row,sim,library);
  });
  for(let i=0;i<180;i++)sim.step();
  const strike=new Vector3(x+6,sim.sandTerrain.height(x+6,z),z),split=events.length,t=sim.time;
  strikeGround(sim,strike,5000);
  for(let i=0;i<240;i++)sim.step();
  const grains=events.slice(split).filter(e=>e.kind==='impact'&&e.material.id==='sand'&&e.other.id==='sand');
  const water=sim.pondSea;
  const wet=(()=>{for(let j=-180;j<=180;j+=12)for(let i=-180;i<=180;i+=12){
   if(sim.sandTerrain.height(i,j)<water.height(i,j)-.4)return new Vector3(i,water.height(i,j),j);
  }})();
  if(!wet)throw Error('No open water on the test transect');
  const offset=events.length,tWater=sim.time;
  strikeGround(sim,wet,5000,water,sim.waterMaterial);
  for(let i=0;i<180;i++)sim.step();
  const splashes=events.slice(offset).filter(e=>e.kind==='splash'&&e.material.id==='water'&&e.other.id==='water');
  return {landing:events.find(e=>e.kind==='impact'&&e.material.id==='optical-glass'&&e.other.id==='sand'),
   clink:events.find(e=>e.kind==='impact'&&e.material.id==='optical-glass'&&e.other.id==='optical-glass'),
   sandLaunch:grains.find(e=>e.t===t),sandReturn:grains.find(e=>e.t>t+.04),
   waterLaunch:splashes.find(e=>e.t===tWater),waterReturn:splashes.find(e=>e.t>tWater+.04)};
 }finally{sim.dispose();}
}

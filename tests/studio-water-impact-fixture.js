import {Vector3} from 'three';
import {seedLibrary,asset,part,stamp,transform} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {strikeGround} from '../src/asset-studio/ground-interaction.js';

// Same stone and drop height, two contact faces. The tool strikes an initially
// undisturbed patch. Keep the simulated timing and positions of all returns.
export async function waterImpactCases(){
 const library=seedLibrary(),plate=asset('Stone slab');
 plate.parts=[part('Slab',[stamp('box','add',[0,0,0],[.48,.09,.32],'stone')])];
 library.assets=[plate];library.families=[];library.world.groundMaterialId='water';
 library.world.wind={speed:0,heading:0};
 library.world.instances=[[-7,.09,0],[7,.48,90]].map(([x,height,roll])=>({
  id:String(x),assetId:plate.id,transform:{...transform(),position:[x,1.3+height,0],rotation:[0,0,roll]}}));
 const sim=await StudioPhysics.create(library,'world',plate.id);
 try{
  const cases={flat:[],edge:[],gentle:[],strong:[]};
  let strike;
  sim.setImpactListener(e=>{
   if(!e.splashType)return;
   const collection=strike??(e.point.x<0?cases.flat:cases.edge);
   collection.push({...e,t:sim.time});
  });
  const advance=n=>{for(let i=0;i<n;i++)sim.step();};
  advance(210);
  for(const [key,force,z] of [['gentle',300,-10],['strong',8000,10]]){
   strike=cases[key];
   strikeGround(sim,new Vector3(0,sim.sea.height(0,z),z),force,sim.sea,sim.groundMaterial);
   advance(180);
  }
  return cases;
 }finally{sim.dispose();}
}

import {StudioPhysics} from './physics.js';
import {packWind,runWind,windLayout} from './wind-frame.js';

let sim;
self.onmessage=async({data})=>{
 try{
  if(data.library){
   sim=await StudioPhysics.create(data.library,'world',null,data.gravity,null,null,true);
   self.postMessage(windLayout(sim));
  }else{
   runWind(sim,data.batch);
   self.postMessage(packWind(sim,data.buffer),[data.buffer.buffer]);
  }
 }catch(error){self.postMessage({error:error.message});}
};

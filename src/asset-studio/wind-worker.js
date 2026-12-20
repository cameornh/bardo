import {StudioPhysics} from './physics.js';
import {packWind,runWind,windLayout} from './wind-frame.js';

let sim;
self.onmessage=async({data})=>{
 try{
  if(data.library){
   sim=await StudioPhysics.create(data.library,'world',null,data.gravity,null,null,true);
   if(data.shoreReference)sim.prepareShoreReference();
   self.postMessage(windLayout(sim));
  }else{
   const start=data.timed?performance.now():0;
   runWind(sim,data.batch);
   const frame=packWind(sim,data.buffer);
   if(data.timed)frame.computeMs=performance.now()-start;
   self.postMessage(frame,[data.buffer.buffer]);
  }
 }catch(error){self.postMessage({error:error.message});}
};

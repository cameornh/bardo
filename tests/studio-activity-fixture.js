import {Vector3} from 'three';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {studioTests} from '../src/asset-studio/workbenches.js';
import {AcousticScene} from '../src/asset-studio/sound-paths.js';

// Capture separate mechanisms from the normal workbench initializers and
// physics steps, including the acoustic path at the instant of emission.
export async function activityExamples(withPaths=false){
 const examples=[];
 for(const [id,kinds] of [['joints',['creak']],['fire',['crackle','hiss']],['current',['electric']],['runoff',['flow']],['deposition',['scrape']]]){
  const bench=studioTests.find(b=>b.id===id),library=bench.create();
  const physics=await StudioPhysics.create(library,'world',null);
  try{
   const selected=new Map(),acoustics=new AcousticScene();
   physics.setImpactListener(e=>{
    if(!kinds.includes(e.kind)||(id==='deposition'&&!e.continuous)||e.level<=(selected.get(e.kind)?.level??0))return;
    const row={...e,scene:id};
    if(withPaths){
     const source=new Vector3().copy(e.point),ear=source.clone().add(new Vector3(0,.8,1.2));
     const view={library,camera:{position:ear},groundSurface:physics.groundMaterial,waterMaterial:physics.waterMaterial,sea:physics.sea};
     acoustics.sync(view,physics);row.path=acoustics.paths(ear,source,e.owners);
    }
    selected.set(e.kind,row);
   });
   bench.start?.(physics);
   // Deposit a mound beside the vessels to exercise the beach slope solver.
   if(id==='deposition')physics.sandTerrain.deposit(1.875,1.875,.12);
   for(let i=0;i<150;i++)physics.step();
   for(const kind of kinds){
    const event=selected.get(kind);
    if(!event)throw Error(bench.name+' produced no '+kind+' event');
    examples.push(event);
   }
  }finally{physics.dispose();}
 }
 return examples;
}

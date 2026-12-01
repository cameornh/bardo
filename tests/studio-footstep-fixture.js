import {PerspectiveCamera,Vector3} from 'three';
import {stepCrabIK,stepBipedIK} from '../src/asset-studio/coastal-kinematics.js';
import {StudioActivity} from '../src/asset-studio/sound-activity.js';
import {footContact,walkingFoot} from '../src/asset-studio/sound-footfalls.js';
import {StudioWalk} from '../src/asset-studio/walk.js';
import {seedLibrary} from '../src/asset-studio/model.js';

// Drive the actual feet over the same flat sand, at each animal's own pace.
export function walkingExamples(){
 const ground=seedLibrary().materials.find(m=>m.id==='sand'),land={height:()=>0},ear=new Vector3();
 const dt=.02,rows=[];
 for(const crab of [false,true]){
  const a={x:0,y:crab?.012:.17,z:0,yaw:0,phase:0,pitch:0,roll:0,speciesId:crab?'ghost-crab':'laughing-gull',
   len:crab?.040:.4,width:crab?.048:.13,height:crab?.024:.13,wingSpan:crab?0:1.1};
  const sim={agents:[a],placedLinks:[],time:0},activity=new StudioActivity(),steps=[];
  const speed=crab?.225:.6;
  for(let i=0;i<100;i++){
   sim.time=i*dt;a.x+=dt*speed;
   if(crab)stepCrabIK(a,dt,land,speed,0,speed,false,0,sim.time);
   else stepBipedIK(a,dt,land,speed,0,speed,false,false,sim.time);
   activity.animals(sim,ear,null,ground,null,e=>steps.push({...e,time:sim.time}));
  }
  rows.push({name:crab?'Ghost crab':'Laughing gull',steps});
 }
 const steps=[],camera=new PerspectiveCamera(),view={camera,controls:{target:new Vector3()}};
 let time=0;
 const walker=new StudioWalk(view,(p,speed)=>steps.push({...footContact(p,ground,walkingFoot,12,speed),time}));
 walker.enter();
 for(const keys=new Set(['KeyW']);time<2;time+=dt)walker.step(dt,keys);
 rows.push({name:'Player',steps});return rows;
}

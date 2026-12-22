// Reproduce generality finding 16 without running or changing a saved beach.
// Print observations, not assertions that today's defects should persist.
import assert from 'node:assert/strict';
import {advanceGaze,notice} from '../../src/asset-studio/animal-attention.js';
import {beachBirdPose} from '../../src/asset-studio/beach-birds.js';
import {drawDunes,stepDuneSites} from '../../src/asset-studio/coastal-dune-fauna.js';
import {CoastalEcologySim} from '../../src/asset-studio/coastal-ecology.js';

const land={height:()=>1,climate:{solarHour:23,airTemperature:24}};
const ctx={land,habitatTravel:true,seaLevel:0,foodSector:'gulf:0',time:0,bioHours:1};
const mouse=()=>({kind:'mice',size:.09,x:0,z:0,bed:1,y:1,phase:0,yaw:0,visits:0,
 homeX:0,homeZ:0,rank:0,rest:0,vacantUntil:0,present:true,state:'searching'});
function skin(a,time){
 const rows=[];
 drawDunes([a],null,20,rows,land,(out,x,y,z)=>{
  const row={x,y,z};out.push(row);return row;
 },undefined,undefined,time,600);
 const parts=name=>rows.filter(row=>row.mouse?.name===name);
 const tail=parts('tail').at(-1),nose=parts('nose')[0],feet=parts('foot');
 assert.ok(tail&&nose&&feet.length===4,'Check the current anatomical landmarks');
 return {tail,nose,feet};
}
const mm=(a,b)=>Number((1000*Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)).toFixed(3));
const degrees=t=>Number((t*180/Math.PI).toFixed(2));

function walk(across,dt){
 // At rank zero the first search goal is 1.9 m east of home.
 const a=mouse();
 if(across){a.homeX=-1.9;a.homeZ=1.9;}
 const world={...ctx,ecology:new CoastalEcologySim()};
 stepDuneSites([a],0,world);
 const before=skin(a,0);
 stepDuneSites([a],dt,world);
 const after=skin(a,dt);
 assert.ok(a.present&&a.state==='searching'&&Math.hypot(a.x,a.z)>0);
 return {yaw:degrees(a.yaw),travelMm:mm(a,mouse()),lastTailSegmentMm:mm(before.tail,after.tail),
  loadN:+a.stride.feet.reduce((n,f)=>n+f.load,0).toFixed(4),
  slipMm:+(1000*a.stride.feet.reduce((n,f)=>n+f.slip,0)).toFixed(4),
  sameHeightFeetMm:before.feet.flatMap((p,i)=>{
   const q=after.feet[i];
   return Math.abs(p.y-q.y)<1e-8?[mm(p,q)]:[];
  })};
}

function look(side){
 const a=mouse();
 a.state='resting';
 notice(a,'target','food',.1,a.y,.2*side,1,0,2);
 for(let i=1;i<=30;i++)advanceGaze(a,1/60,i/60);
 assert.ok(a.gazeWeight>.8);
 // Supply identical solved gaze to a bird's existing head rig as a control.
 const bird=beachBirdPose({...a,speciesId:'sanderling',len:.19});
 return {gaze:degrees(a.gazeYaw),bill:degrees(bird.az),nose:skin(a,.5).nose};
}
const left=look(-1),right=look(1);
console.table({straight:walk(false,1/15),turn:walk(true,1/15),shortStep:walk(false,1/60)});
console.log({gazeDeg:[left.gaze,right.gaze],sanderlingBillDeg:[left.bill,right.bill],
 mouseNoseSeparationMm:mm(left.nose,right.nose)});

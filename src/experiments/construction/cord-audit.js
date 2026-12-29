// Follow a material span through the final length, support and crossing
// projections of *each* accepted physical step. No frame interpolation.
import {Vector3} from 'three';
import {attachPoint} from '../../asset-studio/island-shore/held-pose.js';
import {pinchCord} from '../../asset-studio/island-shore/stock-contact.js';
import {measureRodStrains} from '../rod-strain-audit.js';
import {runLoadStudy} from './load-study.js';

export const cordCases=[
 ['Bare hitch',{}],
 ['Loose U',{crossed:false}],
 ['Lubricated',{finish:'wet'}],
 ['Twice the mass',{mass:.56}],
 ['Side pull',{side:.11}],
 ['Tail pinch',{pull:.12}],
 ['Shock, fixed steps',{shock:2.5,fixed:true}],
 ['Shock, live',{shock:2.5}],
 ['Shock, half steps',{shock:2.5,subdivide:2}],
 ['Shock, extra passes',{shock:2.5,extraPasses:16}],
 ['Shock, both',{shock:2.5,extraPasses:16,subdivide:2}]
];

export async function auditCord({fixed=false,subdivide=1,side=0,pull=0,cycles=2,...setup}={},gpu=globalThis.navigator?.gpu){
 if(!Number.isInteger(subdivide)||subdivide<1||subdivide>4)
  throw Error('Invalid cord resolution');
 let n=0,time=0,steps=0,count=0,records,hand,origin;
 let peak=null,compression=0,crossing=null,finger=null,force=0;
 const stages={},contacts=new Map(),gripped=new Set(),history=[];
 function actuate(driven,st,t){
  // Shift perpendicular to the two shafts. Keep the original vertical
  // command, timing and free load. The second grip has a finite force.
  const motion=(1-Math.cos(2*Math.PI*t))/2;
  if(side)driven.dx=side*motion;
  if(!records){
   const {rod,contact}=st.line;
   n=rod.edges.length;
   records=new Float32Array(8*n*1024);
   stages.length=new Float64Array(n);stages.bearing=new Float64Array(n);
   const report=contact.onContact;
   contact.onContact=(i,j,x,y,other)=>{
    report(i,j,x,y,other);
    contacts.set(i,j);contacts.set(j,i);
   };
   if(pull){
    origin=rod.p.at(-1).clone();
    hand={st,offset:new Vector3()};
    const grip={carrier:{position:origin.clone()},mass:st.g.mass,points:[hand],forceLimit:46};
    st.held=true;
    attachPoint(hand,grip,origin,.02);
    pinchCord(hand,origin,.02);
    for(const k of hand.knuckles){
     if(k.index)gripped.add(k.index-1);
     if(k.index<n)gripped.add(k.index);
    }
   }
  }
  if(hand){
   const p=hand.grip.carrier.position.copy(origin);
   p.z-=pull*motion;
   hand.next.copy(p);
  }
 }
 function probe({rod},stage){
  if(!records)return;
  const dst=stages[stage];
  for(let i=0;i<n;i++)dst[i]=rod.p[i].distanceTo(rod.p[i+1])/rod.edges[i].len-1;
 }
 function sample({rod},h){
  if(!records)return;
  time+=h;steps++;
  if(count+n*8>records.length){
   const larger=new Float32Array(records.length*2);
   larger.set(records);records=larger;
  }
  let max=-Infinity,atContact=null,atGrip=null;
  for(let i=0;i<n;i++){
   const a=rod.p[i],b=rod.p[i+1],rest=rod.edges[i].len;
   const strain=a.distanceTo(b)/rest-1;
   if(!Number.isFinite(strain))throw Error('Non-finite strain');
   max=Math.max(max,strain);
   compression=Math.max(compression,-strain);
   const hit=contacts.get(i);
   if(hit!=null&&(!atContact||strain>atContact.strain))atContact={edge:i,other:hit,strain};
   if(gripped.has(i)&&(!atGrip||strain>atGrip.strain))atGrip={edge:i,strain};
   if(!peak||strain>peak.strain)peak={time,edge:i,rest,strain,other:hit,
    length:stages.length[i],bearing:stages.bearing[i]};
   records[count++]=a.x;records[count++]=a.y;records[count++]=a.z;records[count++]=rest;
   records[count++]=b.x;records[count++]=b.y;records[count++]=b.z;records[count++]=0;
  }
  if(atContact&&(!crossing||atContact.strain>crossing.strain))crossing={time,...atContact};
  if(atGrip&&(!finger||atGrip.strain>finger.strain))finger={time,...atGrip};
  const load=hand?hand.knuckles[0].lambda.length()/(h*h):0;
  force=Math.max(force,load);
  history.push({time,h,max,atContact,atGrip,load});
  contacts.clear();
 }
 const result=runLoadStudy({...setup,cycles,actuate,resolution:{sample,probe,fixed,subdivide}});
 const check=await measureRodStrains(records.subarray(0,count),gpu);
 if(Math.abs(check.peak-Math.max(peak.strain,compression))>1e-5)
  throw Error('Pose history disagrees with the solver');
 return {steps,peak,compression,crossing,finger,force,history,check,
  sampled:result.peak,lift:Math.max(...result.trace),lowest:result.lowest,
  released:result.released,tailDrift:result.tailDrift};
}

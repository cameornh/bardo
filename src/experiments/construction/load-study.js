// A displacement-controlled bench using the live beach solver. No tie or
// joint joins the two pieces of wood. Only the left one is driven.
import {Vector3} from 'three';
import {solveStock} from '../../asset-studio/island-shore/stock-contact.js';
import {slippedHitch} from '../../asset-studio/island-shore/reed-binding.js';
import {coat,weatherFilm} from '../../asset-studio/island-shore/contact-film.js';
import {gels} from '../../asset-studio/island-shore/gels.js';
import {CycleObserver} from './recurrence.js';

export function stockBench(height=()=>0,resolution){
 const states=new Map(),tile={groups:[],ellipsoids:[]};
 const props={view:{islandShore:true,activePhysics:{world:{gravity:new Vector3(0,-9.81,0)}}},
  tiles:new Map([['bench',tile]]),dynamicGroups:states,_applyGroupTransform(){},_savePose(){}};
 function piece(x,y,z,r,mass,shapes,cord){
  const id=states.size,key='bench:'+id;
  const g={id,x,baseH:y,z,r,mass,cord,indices:shapes.map(row=>tile.ellipsoids.push(row)-1),sections:[]};
  const st={g,tile,key,wood:!cord,dx:0,dy:0,dz:0,vx:0,vy:0,vz:0,pitch:0,roll:0,
   origEllipsoids:g.indices.map(idx=>({idx,vals:tile.ellipsoids[idx]}))};
  g.manual=st;
  tile.groups.push(g);
  states.set(key,st);
  return st;
 }
 function rope(path,r,strain=0){
  const mid=new Vector3();
  let length=0;
  path.forEach((p,i)=>{mid.add(p);if(i)length+=p.distanceTo(path[i-1]);});
  mid.divideScalar(path.length);
  const span=Math.max(...path.map(p=>p.distanceTo(mid)))+r;
  return piece(mid.x,mid.y,mid.z,span,270*Math.PI*r*r*length,path.slice(1).map(()=>({})),
   {points:path.map(p=>p.toArray()),radius:r,strain});
 }
 function stick(x,y,r,half,mass){
  return piece(x,y,0,half+r,mass,[{cx:x,cy:y,cz:0,ax:0,ay:0,az:half,bx:r,by:0,bz:0,nx:0,ny:r,nz:0}]);
 }
 return {rope,stick,step(dt,extraPasses){solveStock(props,dt,{height},undefined,extraPasses,resolution);}};
}

const r=.0055,wood=.032,offset=.034,half=.38;
// Give every runtime the same test specimen and actuator commands.
// Round only prescribed geometry to micrometres. The solver retains its
// original precision throughout, including the free, sliding ends.
const gauge=x=>Math.round(x*1e6)/1e6;
function paths(crossed){
 // Map developed arclength around the convex hull of two parallel rods.
 // Use the same stock length and gauge, including at the bends.
 const a=wood+r,R=a+2*offset/Math.PI;
 const path=slippedHitch(new Vector3(0,-10*r,0),0,R,r).map(p=>{
  const s=R*Math.atan2(p.z,p.x),d=Math.hypot(p.x,p.z)-R+a;
  const theta=Math.max(0,Math.min(Math.PI,(Math.abs(s)-offset)/a));
  const x=Math.sign(s)*(Math.min(offset,Math.abs(s),Math.PI*R-Math.abs(s))+d*Math.sin(theta));
  return new Vector3(gauge(x),gauge(wood+d*Math.cos(theta)),gauge(p.y));
 });
 if(crossed)return path;
 const length=path.slice(1).reduce((l,p,i)=>l+p.distanceTo(path[i]),0)/1.082;
 // A loose U under the same supports with both ends leading upward.
 const b=offset+a,n=path.length-1,leg=(length-2*b)/2;
 const up=Math.round(n*leg/length);
 return path.map((_,i)=>{
  if(i<up)return new Vector3(-b,-r+leg*(1-i/up),0);
  if(i>n-up)return new Vector3(b,-r+leg*(1-(n-i)/up),0);
  return new Vector3(b*(2*(i-up)/(n-2*up)-1),-r,0);
 });
}

// Wet or dry a deposit through the ordinary transfer/evaporation model.
export function finishSample(owner,dry=false){
 const area=.01;
 const f=coat({invMass:100,thickness:.001,revision:0},gels['slick-film'],owner,area);
 if(dry)weatherFilm(owner,120,{intake:0,vapour:0,water:0,solids:0,binder:0,lubricant:0,extractant:0,energy:0},0,.0001);
 return f;
}

export function runLoadStudy({crossed=true,finish='bare',cycles=5,shock=0,mass=.28,extraPasses=0,
 resolution={fixed:true},actuate}={}){
 // Preserve the original fixed-rate comparison as a control.
 const bench=stockBench((x,z)=>Math.abs(z)<.145?-.065:0,resolution);
 const driven=bench.stick(-offset,wood,wood,half,.28),free=bench.stick(offset,wood,wood,half,mass);
 const cord=bench.rope(paths(crossed),r,crossed?.082:0);
 if(finish!=='bare')finishSample(cord,finish==='dry');
 driven.held=true;
 const hz=24,dt=1/hz;
 for(let i=0;i<12;i++)bench.step(dt,extraPasses);
 const {rod,contact}=cord.line,observer=new CycleObserver();
 const pinch=new Set(),records=[],trace=[];
 contact.onContact=(i,j)=>{pinch.add(i);pinch.add(j);};
 let peak=0,crossingPeak=0,lowest=Infinity,firstReturn=null,tailDrift=0,released=null,revision=0;
 const rise=56;
 for(let t=0;t<=rise+cycles*hz;t++){
  const phase=(t-rise)%hz,angle=phase*2*Math.PI/hz;
  driven.dy=gauge(t<rise?t*.006:.006*rise+.033*(1-Math.cos(angle)));
  if(shock&&t===rise+hz/2){free.vy-=shock;revision++;}
  if(t>=rise)actuate?.(driven,cord,(t-rise)/hz);
  pinch.clear();
  bench.step(dt,extraPasses);
  const b=free.bodyState;
  const clearance=b.pos.y-Math.abs(b.logs[0].dir.y)*half-wood;
  trace.push(clearance);
  if(t<rise)continue;
  lowest=Math.min(lowest,clearance);
  if(released===null&&clearance<.005)released=(t-rise)/hz;
  const state=[phase,driven.dy,free.g.mass,cord.line.grip,...b.pos,...b.q,...b.vel,...b.omega];
  for(let i=0;i<rod.p.length;i++){
   const a=rod.p[i],b=rod.p[i+1];
   state.push(...a,...rod.vel[i]);
   if(!b)continue;
   const rest=rod.edges[i].len,strain=Math.abs(a.distanceTo(b)/rest-1);
   peak=Math.max(peak,strain);
   if(pinch.has(i))crossingPeak=Math.max(crossingPeak,strain);
   records.push(a.x,a.y,a.z,rest,b.x,b.y,b.z,0);
  }
  state.push(...pinch);
  // Diagnostic only. No future-contact certificate for the free ends.
  observer.sample({state,event:phase===0,accounts:[],revision});
  if(phase===0){
   const tip=rod.p.at(-1);
   firstReturn??=tip.clone();
   tailDrift=Math.max(tailDrift,tip.distanceTo(firstReturn));
  }
 }
 return {lowest,peak,crossingPeak,released,tailDrift,trace,rejected:observer.rejected,
  skipped:observer.skipped,contacts:contact.count,records:new Float32Array(records)};
}

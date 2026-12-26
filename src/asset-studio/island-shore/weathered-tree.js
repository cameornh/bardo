import {Vector3,Quaternion} from 'three';
import {joinedRadiusScale} from './timber-surface.js';

const V=(...xyz)=>new Vector3(...xyz);
const up=V(0,1,0);
const overlap=1.17;
const width=joinedRadiusScale(overlap);
const turn=Math.PI*(3-Math.sqrt(5));

// Grow in the old tree frame. Tilt the whole skeleton, including the root
// plate, once. No resampling the sand under each branch of a rigid log.
// Cross section is divided between continuing leaders and side shoots.
// Loss of fine shoots preferentially exposes broad, abrupt broken ends.
export function weatheredTree(rng,{length,radius,heading,tilt,rooted=true,wear=.5,pine=false}){
 const runs=[];
 const tangent=V(Math.cos(heading),0,Math.sin(heading));
 const axis=up.clone().applyAxisAngle(V(tangent.z,0,-tangent.x),tilt);
 const side=V(-tangent.z,0,tangent.x);
 const roll=rng()*Math.PI*2;
 const bend=(rng()-.5)*(pine?.14:.60);
 const sweep=pine?.12:.25+.37*(1-wear);
 const transverse=V().crossVectors(side,axis);
 const bright=.22+.20*wear;
 // Open-grown hardwoods divide their trunks low. A pine retains a strong
 // leader, and weathered drift has already lost its smallest branches.
 const crown=(!pine&&rooted) ? (1-wear*.74) : 0;
 function stroke(a,b,r,s,bark){
  const l=b.distanceTo(a);
  if(l<.003)return;
  const v=Math.PI*l*(r*r+r*s+s*s)/3;
  const light=bright*(1-bark*.65)*(.89+.13*rng());
  runs.push({a,b,radius:.5*(r+s)*width,volume:v,
   color:[light,light*(.88+.07*wear),light*(.72+.14*wear)]});
 }
 function limb(start,direction,size,reach,order,root,bark){
  let r=size,p=start,d=direction.clone();
  const n=order===0?9:order===1?4:3;
  const phi=2*Math.PI*rng();
  const cross=V().crossVectors(d,Math.abs(d.y)<.8?up:side);
  if(cross.lengthSq()<.01)cross.crossVectors(d,tangent);
  cross.normalize().applyAxisAngle(d,phi);
  const rate=(pine&&!root ? .28 : .66+.56*crown)*(rng()-.5);
  const broken=order>0&&rng()<wear*.9;
  const steps=broken?1+Math.floor(rng()*(n-1)):n;
  for(let i=0;i<steps;i++){
   const t=i/n;
   if(order){
    d.applyAxisAngle(cross,rate+(.62+.61*crown)*(rng()-.5));
    d.addScaledVector(axis,root?-.061:.092).normalize();
   }else{
    // Unequal growth at a fork bends the continuation. Loose branches
    // have the same curves where their parent stem used to be.
    d=axis.clone().addScaledVector(side,bend*Math.cos(5*t+roll)+.29*(rng()-.5)+sweep*Math.sin(t*9+roll))
     .addScaledVector(transverse,sweep*Math.cos(6.3*t+roll)+.24*(rng()-.5)).normalize();
   }
   const next=p.clone().addScaledVector(d,reach/n*(.82+.36*rng()));
   const fork=i<steps-1&&order<(root||crown<.4?2:3)&&r>.015&&
    (order===0?i>=2&&rng()<.78:rng()<(root ? .31 : .41+.29*crown));
   const f=fork?(order===0&&i>3 ? .15+.27*rng() : .055+.14*rng()+.24*crown):0;
   const s=r*Math.sqrt(1-f)*(order===0?.973-.11*t*t:.91-.28*t);
   stroke(p,next,r,s,bark);
   if(fork){
    const child=cross.clone().applyAxisAngle(d,turn*i+.46*rng());
    const lateral=d.clone().multiplyScalar(.3+.72*rng()).add(child).normalize();
    if(!root)lateral.addScaledVector(axis,-crown*.43*lateral.dot(axis)).normalize();
    const span=reach*(order===0 ? .21+.31*rng()+crown*.56 : .27+.42*rng());
    limb(next,lateral,r*Math.sqrt(f),span,order+1,root,.65*bark+.35*rng());
   }
   p=next;r=s;
  }
  // Fibres that remain after tensile failure follow the grain.
  if((broken||!order)&&r>.012){
   const splits=2+Math.floor(3*rng());
   for(let i=0;i<splits;i++){
    const s=cross.clone().applyAxisAngle(d,turn*i);
    const base=p.clone().addScaledVector(s,.42*r);
    stroke(base,base.clone().addScaledVector(d,r*(1.4+2.6*rng())).addScaledVector(s,r*.56),r*.33,r*.04,bark*.4);
   }
  }
 }
 const foot=axis.clone().multiplyScalar(tilt>1?-length*.46:-radius);
 const bark=(1-wear)*(.29+.7*rng());
 limb(foot,axis,radius,length,0,false,bark);
 if(rooted){
  const roots=5+Math.floor(5*rng());
  for(let i=0;i<roots;i++){
   const outward=side.clone().applyAxisAngle(axis,roll+i*Math.PI*2/roots+.45*rng());
   const dir=outward.addScaledVector(axis,-.18-.76*rng()).normalize();
   const origin=foot.clone().addScaledVector(axis,radius*(.23+.95*rng()));
   limb(origin,dir,radius*(.32+.38*rng()),radius*(3.6+6*rng()),1,true,.4*bark+.48*rng());
  }
 }
 return runs;
}

// A fallen crown can roll onto two forks or pitch forward off its roots.
// Minimize gravitational energy against the tangent bed before checking
// contact against the detailed bed. The latter may bury fine broken ends.
function settle(land,g,runs){
 const center=V(),pts=new Set();
 let volume=0;
 for(const {a,b,volume:v} of runs){
  center.addScaledVector(a,.5*v).addScaledVector(b,.5*v);volume+=v;
  pts.add(a);pts.add(b);
 }
 center.divideScalar(volume);
 const normal=V(g.baseH-land.height(g.x+1,g.z),1,g.baseH-land.height(g.x,g.z+1)).normalize();
 const d=V(),step=V(),trial=V();
 function clearance(n){
  let gap=Infinity;
  for(const s of runs)gap=Math.min(gap,Math.min(n.dot(s.a),n.dot(s.b))-s.radius);
  return n.dot(center)-gap;
 }
 d.copy(normal);
 let height=clearance(d);
 for(let a=.25;a>.005;a*=.5)for(let i=0;i<8;i++){
  step.set(a*Math.cos(i*Math.PI/4),0,a*Math.sin(i*Math.PI/4));
  trial.copy(d).add(step).normalize();
  if(trial.y<.7)continue;
  const next=clearance(trial);
  if(next<height){height=next;d.copy(trial);}
 }
 const q=new Quaternion().setFromUnitVectors(d,normal);
 for(const p of pts)p.applyQuaternion(q);
}

// Use the frusta, not the overlapping splats, to count dry wood. Settle
// intact stock by translation, permitting a shallow burial of its toe.
export function seatTree(land,group,item,runs,standing,emit){
 if(!standing)settle(land,group,runs);
 let y=standing?group.baseH:-Infinity,mass=0,reach=0;
 for(const run of runs){
  mass+=480*run.volume;
  if(!standing)for(const p of [run.a,run.b])
   y=Math.max(y,land.height(group.x+p.x,group.z+p.z)-p.y+run.radius*.66);
 }
 for(const {a,b,radius,color} of runs){
  emit(group.x+a.x,y+a.y,group.z+a.z,group.x+b.x,y+b.y,group.z+b.z,radius,color,.84,
   Math.min(122,37+radius*720),overlap);
  reach=Math.max(reach,Math.hypot(a.x,a.y+y-group.baseH,a.z)+radius,Math.hypot(b.x,b.y+y-group.baseH,b.z)+radius);
 }
 item.r=group.r=reach;
 group.toe=Math.min(...runs.map(({a,b,radius})=>y+Math.min(a.y,b.y)-radius))-group.baseH;
 item.y=y;
 group.mass=mass;
 group.dryDensity=480;
}


// Wood arriving from elsewhere on the coast can strand on a gentle
// intertidal bench. The dry wrack line already supplies smaller debris.
export function strandTree(land,x0,z0,span,sea,rng){
 if(rng()>.23)return;
 for(let i=0;i<8;i++){
  const x=x0+span*rng(),z=z0+span*rng(),y=land.height(x,z);
  if(y-sea<-.11||y-sea>.29||land.shoreDistance(x,z)>19)continue;
  const env=land.environment(x,z,y);
  if(env.slope>.17||env.shoreDistance< -5)continue;
  const length=3.6+4.8*rng();
  const angle=Math.atan2(-env.slopeX,env.slopeZ);
  return {x,z,length,radius:length*(.024+.014*rng()),heading:angle+(rng()-.5)*1.35+(rng()<.5?Math.PI:0),
   tilt:Math.PI*.5+.14*(rng()-.5),wear:.46+.52*rng()};
 }
}

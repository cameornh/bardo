import {CatmullRomCurve3, Vector3} from 'three';
import {StrandContacts} from './strand-contact.js';
import {XpbdRod} from '../../xpbd-rod.js';

const vec=(...a)=>new Vector3(...a);
export const cordHz=240;
const dt=1/cordHz;
const slots=['handGrip','otherHandGrip'];

// Stock laid loosely on a work surface. The crossing is open, with the two
// tails on the outside. It has no rest curvature, pre-tension or attachments.
export function cordStock(curved=true){
  const guide=new CatmullRomCurve3([
    [-.50,.012,.24],[-.18,.012,.175],[0,.036,.065],[.155,.012,-.09],
    [.115,.012,-.235],[0,.012,-.276],[-.13,.012,-.224],[-.155,.012,-.09],
    [0,.012,.065],[.165,.012,.177],[.36,.012,.24]
  ].map(a=>vec(...a)));
  const points=guide.getSpacedPoints(68);
  if(!curved)points.forEach((v,i)=>v.set(guide.getLength()*(i/68-.5),.012,0));
  return points.map(v=>v.toArray());
}

export class CordBench {
  constructor({points=cordStock(),friction=.58,radius=.011,force=3}={}){
    this.force=force;
    this.rod=new XpbdRod({points,radius,friction,lineDensity:.14,selfContact:true,
      extensionLimit:.018,stretch:2e-6,bend:6000,twist:900,damping:3});
    for(const j of this.rod.joints)j.rest.identity();
    this.length=this.rod.arc.at(-1);
    this.hands=[null,null];
    this.contacts=new StrandContacts(this.rod);
    this.ticks=0;
  }
  table(r){
    for(let i=0;i<r.p.length;i++){
      const p=r.p[i],old=r.prev[i],height=r.edges[Math.min(i,r.edges.length-1)].r;
      if(p.y>=height)continue;
      const dx=p.x-old.x,dz=p.z-old.z;
      const k=Math.min(1,.52*(height-p.y)/Math.max(1e-12,Math.hypot(dx,dz)));
      p.set(p.x-k*dx,height,p.z-k*dz);
    }
  }
  point(grip){
    return this.rod.p[grip.index].clone().lerp(this.rod.p[grip.index+1],grip.t);
  }
  pick(ray,tolerance=0){
    const r=this.rod,onRay=vec(),onStrand=vec();
    let best=null;
    for(const [index,e] of r.edges.entries()){
      const a=r.p[index],b=r.p[index+1],d2=ray.distanceSqToSegment(a,b,onRay,onStrand);
      if(d2>(e.r+tolerance)**2)continue;
      // Prefer real hits over padding. Among overlapping capsules take
      // the front surface so a hidden strand cannot steal a pinch.
      const miss=Math.max(0,Math.sqrt(d2)-e.r);
      const depth=ray.origin.distanceTo(onRay)-Math.sqrt(Math.max(0,e.r**2-d2));
      if(best&&(miss>best.miss||miss===best.miss&&depth>=best.depth))continue;
      const t=Math.min(1,a.distanceTo(onStrand)/Math.max(1e-10,a.distanceTo(b)));
      best={index,t,depth,miss};
    }
    return best;
  }
  pinch(hand,index,t=0){
    const r=this.rod;
    if(index===r.edges.length){index--;t=1;}
    if(!r.edges[index]||!(t>=0&&t<=1))throw RangeError('Outside cord');
    const target=this.point({index,t});
    const g={index,t,target,goal:target.clone(),lambda:vec(),compliance:.001,maxForce:this.force};
    this.hands[hand]=r[slots[hand]]=g;
    return g;
  }
  release(hand){this.hands[hand]=this.rod[slots[hand]]=null;}
  move(hand,point){this.hands[hand].goal.copy(point);}
  step(){
    for(const g of this.hands)if(g){
      const d=g.goal.clone().sub(g.target).clampLength(0,1.25*dt);
      g.target.add(d);g.target.y=Math.max(g.target.y,this.rod.edges[g.index].r);
    }
    const r=this.rod;
    r.begin(dt,-9.81);
    this.contacts.count=0;
    for(let k=0;k<7;k++){
      r.solve(dt,k%2);
      for(const g of this.hands)if(g)r.solveGrab(dt,g);
      r.limitExtension();
      this.table(r);
      this.contacts.project(r);
    }
    // Remove local axial compression left by the frame solve. Alternate the
    // traversal and finish each pass with contact, including at the free tip.
    const axis=vec();
    for(let k=0;k<3;k++){
      for(let j=0;j<r.edges.length;j++){
        const i=k%2?j:r.edges.length-1-j;
        axis.subVectors(r.p[i+1],r.p[i]);
        const len=axis.length();
        if(len<1e-10)continue;
        const correction=(len-r.edges[i].len)/(len*(r.w[i]+r.w[i+1]));
        r.p[i].addScaledVector(axis,r.w[i]*correction);
        r.p[i+1].addScaledVector(axis,-r.w[i+1]*correction);
      }
      this.table(r);
      this.contacts.project(r);
    }
    r.finish(dt);
    this.ticks++;
  }
  get tension(){return Math.max(...this.hands.map(g=>g?g.lambda.length()/(dt*dt):0));}
  get span(){return this.rod.p[0].distanceTo(this.rod.p.at(-1));}
  save(){
    const r=this.rod;
    return {points:r.p.map(p=>p.toArray()),vel:r.vel.map(p=>p.toArray()),edges:r.edges.map(e=>[e.frame.toArray(),e.omega.toArray()]),
      ticks:this.ticks,hands:this.hands.map(g=>g&&[g.index,g.t,g.target.toArray(),g.goal.toArray()])};
  }
  restore(state){
    const r=this.rod;
    state.points.forEach((p,i)=>{r.p[i].fromArray(p);r.vel[i].fromArray(state.vel[i]);});
    state.edges.forEach(([q,w],i)=>{r.edges[i].frame.fromArray(q);r.edges[i].omega.fromArray(w);});
    this.ticks=state.ticks;
    state.hands.forEach((h,i)=>{
      this.release(i);
      if(h){const g=this.pinch(i,h[0],h[1]);g.target.fromArray(h[2]);g.goal.fromArray(h[3]);}
    });
    r.refreshBounds();
  }
}

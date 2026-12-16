// Treat capillary bonds as a load path to a real footing, never a world
// anchor. A horizontal span consumes more of the shear budget than a stack.
export function supportLoads(capillary,ground,gravity,dt){
 const queue=[];
 for(const island of capillary.islands){
  if(island.cached||!island.support||island.packets.length<2)continue;
  for(const p of island.packets){
   p.supportBudget=0;p.neighbours=[];
   if(!p.held&&p.position.y<=ground(p.position.x,p.position.z,p)+1.1*p.radius){
    p.supportBudget=1;queue.push(p);
   }
  }
 }
 if(!queue.length)return;
 for(const {a,b} of capillary.links.values()){
  if(a.island!==b.island||a.island?.cached||!a.island?.support||!a.neighbours||!b.neighbours)continue;
  a.neighbours.push(b);b.neighbours.push(a);
 }
 for(let n=0;n<queue.length;n++){
  const p=queue[n];
  for(const q of p.neighbours){
   if(q.held||q.supportBudget>=p.supportBudget)continue;
   const strength=Math.min(p.yield,q.yield);
   const lateral=Math.hypot(p.position.x-q.position.x,p.position.z-q.position.z)/(p.radius+q.radius);
   const budget=p.supportBudget-(.042+.16*lateral)/Math.max(.02,strength);
   if(budget>q.supportBudget){q.supportBudget=budget;queue.push(q);}
  }
 }
 for(const island of capillary.islands){
  if(island.cached||!island.support||island.packets.length<2)continue;
  let reaction=0;
  for(const p of island.packets){
   if(p.held||p.supportBudget<=0||p.supportBudget===1||p.body.isSleeping())continue;
   const v=p.body.linvel(),k=Math.min(1,p.supportBudget*5)*Math.min(1,p.yield*1.6);
   // Support the static load, with bounded damping only for a slow landing.
   // Preserve the momentum of throws, impacts and flowing water.
   const support=-gravity*dt*p.mass*k;
   const drag=p.speed2<.55?p.mass*k*(-Math.expm1(-18*dt)):0;
   p.body.applyImpulse({x:-v.x*drag,y:support-v.y*drag,z:-v.z*drag},true);
   reaction+=support;
  }
  // The supporting substrate receives the reaction through the seated grains.
  const feet=island.packets.filter(p=>p.supportBudget===1);
  if(reaction&&feet.length)for(const p of feet)p.body.applyImpulse({x:0,y:-reaction/feet.length,z:0},true);
 }
}

// Only the exposed skin loses moisture rapidly. Washing strips the outside
// first. Failed packets return to normal transport and deposition at full mass.
export function weatherGrains(sim,dt,pools){
 const sea=sim.pondSea,air=sim.materialWorld?.air,wind=sim.wind?.speed||0;
 const humidity=Math.min(1,Math.max(0,air?.humidity??.67));
 for(const g of sim.matter.parts.values()){
  if(!g.capillary||!g.groundTool||g.grip)continue;
  for(const p of g.packets){
   if(p.sphereHeld||p.held||p.scoured)continue;
   const {x,y,z}=p.position,level=sea.height(x,z),sub=Math.min(1,Math.max(0,.5+(level-y)/(2*p.radius)));
   const exposed=Math.max(.04,1-(p.contacts??0)/9);
   const before=p.shoreWet??g.surfaceMoisture??g.wet;
   const drying=exposed*(.001+.019*(1-humidity))*(1+Math.min(wind,24)*.062);
   p.shoreWet=Math.max(0,Math.min(1,before+dt*(sub*(1-before)*.9-(1-sub)*drying)));
   if(sub>0){
    const v=sea.flow(x,z),flow=pools.get(x,z)?.flow??0;
    const speed=Math.hypot(v.x,v.y||0,v.z)+Math.min(1.25,flow*8);
    const stress=Math.min(2.2,Math.max(0,speed-.16));
    p.wear=(p.wear??0)+dt*sub*exposed*stress*.029*(.09/Math.max(.045,p.radius));
   }
   if((p.wear??0)>=1||p.shoreWet<.055){
    p.scoured=true;p.island?.restore?.();p.resting=false;p.quiet=0;p.body?.wakeUp();
    if(sub>0){
     const v=sea.flow(x,z),m=p.body.mass();
     p.body.applyImpulse({x:v.x*m*.22,y:m*.045,z:v.z*m*.22},true);
    }
   }
  }
 }
}

// A roof is a walking surface, but does not dam the water below its soffit.
export function solidBed(st,x,z,bed,footprint=0){
 const islands=st?.shoreBed?.islands;if(!islands?.length)return bed;
 const spans=[];
 for(const i of islands){
  const b=i.bounds,r=i.radius+footprint;
  if(x<b.x0-r||x>b.x1+r||z<b.z0-r||z>b.z1+r)continue;
  for(const p of i.packets){
   // A water column has area. Test its footprint against the grain,
   // keeping the vertical void below a bridge at its actual height.
   const dx=Math.max(0,Math.abs(x-p.position.x)-footprint),dz=Math.max(0,Math.abs(z-p.position.z)-footprint);
   const h2=p.radius**2-dx*dx-dz*dz;
   if(h2>0){const h=Math.sqrt(h2);spans.push([p.position.y-h,p.position.y+h,p.radius]);}
  }
 }
 spans.sort((a,b)=>a[0]-b[0]);
 for(const [lo,hi,r] of spans)if(lo<=bed+r*.32)bed=Math.max(bed,hi);
 return bed;
}

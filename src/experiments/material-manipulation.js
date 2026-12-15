import {sheetContactGuard} from './sheet-contact-guard.js';
import {Vector3} from 'three';

export function groomDescriptors(fur){
  const rods=[],count=fur?28:16;
  for(let j=0;j<count;j++){
    const angle=j*2.399963,r=.16*Math.sqrt((j+.5)/count),x=r*Math.cos(angle),z=r*Math.sin(angle);
    const length=(fur?.19:.53)*(1+.1*Math.sin(j*3)),steps=fur?5:8,points=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      points.push([x+t*(fur?x*.7:.1)+.02*t*Math.sin(j+4*t),1.25+length*(fur?t*.55:-t),z+t*(fur?z*.9:.06)]);
    }
    rods.push({points,pins:[0],clampFrames:[0],radius:fur?.0035:.0045,radii:Array.from({length:steps},(_,i)=>(fur?.0035:.0045)*(1-.78*i/steps)),
      lineDensity:.015,bend:fur?.32:1.9,twist:.3,stretch:1e-6,damping:2.4});
  }
  return rods;
}

export function clearPackedCreases(body){
  if(body.packedLinks===undefined)return;
  body.links.length=body.packedLinks;delete body.packedLinks;
}

export function startCrumple(study){
  const b=study.body;
  if(!b?.folds)return;
  clearPackedCreases(b);
  study.foldStart=undefined;
  const center=new Vector3();
  let total=0,extent=0;
  for(let i=0;i<b.count;i++){
    center.addScaledVector(new Vector3().fromArray(b.positions,3*i),b.mass[i]);total+=b.mass[i];
    b.pinned[i]=0;b.inverseMass[i]=1/b.mass[i];
  }
  center.divideScalar(total);
  for(let i=0;i<b.count;i++)extent=Math.max(extent,new Vector3().fromArray(b.positions,3*i).distanceTo(center));
  // Opposed fingertip pads approach from different directions. The stagger
  // makes the unsupported spans buckle before the next pair closes.
  const pads=[];
  for(const [j,axis] of [[1,.32,.18],[-.22,.45,1],[.14,1,-.27],[.72,-.63,.71],[-.75,-.35,.83],[.64,.75,.56]].entries()){
    const direction=new Vector3(...axis).normalize();
    for(const sign of [-1,1]){
      pads.push({axis:direction.clone().multiplyScalar(sign),position:new Vector3(),
        size:.105+.009*(j%3),delay:.09*j,travel:.045+.007*((j+1)%3),lambda:new Float64Array(b.count)});
    }
  }
  study.squeeze={start:study.time,center,extent:Math.max(.16,extent),pads};
  // Crumpled facets are much more compliant in bending than a flat sheet.
  b.creaseCompliance=145;
  b.palmYield=study.kind==='foil'?.015:.14;
  study.crumpled=true;
}

// Only points in contact with a closing pad receive pressure. Free layers can
// wrinkle, slide and project into the spaces between the fingers.
export function squeezeSheet(study,at,dt){
  const hand=study.squeeze;
  if(!hand)return;
  const b=study.body,t=at-hand.start;
  if(t>=1.6){
    b.settleCreases();
    // A hinge folded near 180° has a poorly conditioned angle gradient.
    // Opposite-vertex chords preserve its packed angle at finite compliance.
    b.packedLinks=b.links.length;
    for(const {ids:[,,a,d]} of b.folds){
      const link=b.links[b.link(a,d,study.kind==='foil'?.003:.012)];
      link.rest=Math.hypot(...[0,1,2].map(j=>b.positions[3*a+j]-b.positions[3*d+j]));
    }
    delete b.palmYield;study.squeeze=null;return;
  }
  for(const pad of hand.pads){
    const tPad=Math.max(0,Math.min(1,(t+dt-pad.delay)/.92));
    const ease=tPad*tPad*(3-2*tPad);
    pad.distance=hand.extent*(1-ease)+pad.travel*ease;
    pad.position.copy(pad.axis).multiplyScalar(pad.distance+pad.size).add(hand.center);
    pad.lambda.fill(0);
  }
  // The hand supports the sheet's weight for the duration of the squeeze.
  for(let i=1;i<b.velocities.length;i+=3)b.velocities[i]+=9.81*dt;
}

function pressPads(study,dt){
  const hand=study.squeeze;if(!hand)return;
  const b=study.body,p=b.positions,alpha=.0005/(dt*dt);
  for(const pad of hand.pads){
    const c=pad.position;
    for(let i=0;i<b.count;i++){
      const k=i*3,x=p[k]-c.x,y=p[k+1]-c.y,z=p[k+2]-c.z,n=pad.axis;
      const axial=x*n.x+y*n.y+z*n.z;
      const side2=Math.max(0,x*x+y*y+z*z-axial*axial);
      // A fingertip protrudes from the flatter palm behind it. The broad palm
      // catches escaping corners while the offset pads indent local folds.
      const dome=Math.sqrt(Math.max(0,pad.size*pad.size-side2));
      const intrusion=axial+Math.max(.05,dome);
      if(intrusion<=0)continue;
      const w=b.inverseMass[i],last=pad.lambda[i];
      const next=Math.max(0,Math.min(1.8*dt*dt,last+(intrusion-alpha*last)/(w+alpha)));
      const push=(next-last)*w;pad.lambda[i]=next;
      p[k]-=n.x*push;p[k+1]-=n.y*push;p[k+2]-=n.z*push;
    }
  }
}

// Static contact can support a folded wad once its remaining motion falls below
// the mesh's contact resolution. Leave the inverse masses intact: another sheet,
// a grab, a moving support or an applied impulse can wake it on the next step.
export function crumpleRest(study){
 const b=study.body,begin=b.begin.bind(b),solve=b.solve.bind(b),collide=b.collide.bind(b),finish=b.finish.bind(b);
 const guard=sheetContactGuard(b,study.descriptor.triangles);
 let resting=false,quiet=0,supported=false,gravity=9.81,ground=null,skin=0;
 let incomingEnergy=0;
 const mean=new Vector3(),totalMass=b.mass.reduce((a,m)=>a+m,0);
 function twiceKineticEnergy(){
  const v=b.velocities;
  let sum=0;
  for(let i=0;i<b.count;i++){
   const k=3*i;sum+=b.mass[i]*(v[k]**2+v[k+1]**2+v[k+2]**2);
  }
  return sum;
 }
 b.begin=(dt,args={})=>{
  const nextGravity=args.gravity??9.81;
  if(b.inverseMass.includes(0)||study.squeeze||nextGravity!==gravity||b.velocities.some(v=>Math.abs(v)>.001)||args.force?.some(v=>v)){
   resting=false;
  }
  b.contactSleeping=resting;gravity=nextGravity;supported=false;
  if(resting)b.previous.set(b.positions);
  else {
   begin(dt,args);
   if(study.crumpled&&!study.squeeze)incomingEnergy=twiceKineticEnergy();
  }
 };
 b.solve=dt=>{if(!resting){solve(dt);pressPads(study,dt);}};
 b.collide=(probe,dt,radius,spheres,floor)=>{
  ground=floor;skin=radius;collide(probe,dt,radius,spheres,floor);
 };
 function stableSupport(){
  if(b.inverseMass.includes(0)||study.squeeze)return false;
  for(let k=0;k<b.positions.length;k+=3){
   const x=b.positions[k],y=b.positions[k+1],z=b.positions[k+2],bed=ground?.(x,z)??0;
   // A late self-contact projection can lift the lowest fold by a
   // fraction of the layer thickness after it has touched the floor.
   if(y-bed>skin+.002)continue;
   // Static friction has a finite slope limit.
   if(!ground||Math.hypot(ground(x+.02,z)-bed,ground(x,z+.02)-bed)<.007)return true;
  }
  return false;
 }
 b.finish=dt=>{
  if(study.crumpled&&!resting)guard.correct(ground,skin);
  supported=stableSupport();
  finish(dt);
  if(resting){
   if(!supported||b.velocities.some(v=>Math.abs(v)>.001))resting=false;
   return;
  }
  if(study.squeeze){quiet=0;return;}
  // Dry friction dissipates sliding and rolling of a flexible wad. Bound the
  // change in speed by the friction impulse available from its supported weight.
  // Once the creases have yielded, passive self-contact cannot repeatedly
  // turn a layer-separation correction into new rolling energy. The incoming
  // budget already includes gravity and impulses from the hand this substep.
  const energy=twiceKineticEnergy();
  const scale=study.crumpled&&energy>incomingEnergy?Math.sqrt(incomingEnergy/energy):1;
  const frictionStep=supported?.64*Math.abs(gravity)*dt:0;
  mean.set(0,0,0);
  if(!supported&&scale<1){
   // Preserve center-of-mass velocity in flight, including gravitational fall.
   for(let i=0;i<b.count;i++){
    const m=b.mass[i]/totalMass,k=3*i,v=b.velocities;
    mean.x+=m*v[k];mean.y+=m*v[k+1];mean.z+=m*v[k+2];
   }
  }
  for(let k=0;k<b.velocities.length;k+=3){
   const v=b.velocities,speed=Math.hypot(v[k],v[k+1],v[k+2]);
   const keep=Math.max(0,scale-frictionStep/Math.max(speed,1e-8));
   v[k]=v[k]*keep+mean.x*(1-keep);v[k+1]=v[k+1]*keep+mean.y*(1-keep);v[k+2]=v[k+2]*keep+mean.z*(1-keep);
  }
  let sum=0;for(const v of b.velocities)sum+=v*v;
  if(!supported){quiet=Math.max(0,quiet-dt);return;}
  quiet=Math.sqrt(sum/b.count)<.20?quiet+dt:Math.max(0,quiet-2*dt);
  if(quiet>.22){
   let clearance=Infinity;
   for(let k=0;k<b.positions.length;k+=3){
    const bed=ground?.(b.positions[k],b.positions[k+2])??0;
    clearance=Math.min(clearance,b.positions[k+1]-bed-skin);
   }
   for(let k=1;k<b.positions.length;k+=3)b.positions[k]-=clearance;
   b.previous.set(b.positions);b.velocities.fill(0);resting=true;quiet=0;
  }
 };
}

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
    b.inverseMass[i]=1/b.mass[i];
  }
  center.divideScalar(total);
  for(let i=0;i<b.count;i++)extent=Math.max(extent,new Vector3().fromArray(b.positions,3*i).distanceTo(center));
  study.squeeze={start:study.time,center,extent:Math.max(.12,extent),radius:extent};
  // Crumpled facets are much more compliant in bending than a flat sheet.
  b.creaseCompliance=145;
  b.palmYield=study.kind==='foil'?.015:.14;
  study.crumpled=true;
}

// A closing palm confines the sheet on every side. An initial shallow cup
// breaks the symmetry of a flat sheet so the perimeter buckles into layers.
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
  const progress=Math.min(1,(t+dt)/1.12),ease=progress*progress*(3-2*progress);
  hand.radius=hand.extent+((study.kind==='foil'?.092:.104)-hand.extent)*ease;
  for(let i=0;i<b.count;i++){
    const k=3*i,v=b.velocities,dx=b.positions[k]-hand.center.x,dz=b.positions[k+2]-hand.center.z;
    const cup= t<.55 ? (12*(dx*dx+dz*dz)+2.4*dx*dz-.24)*10 : 0;
    v[k+1]+=(9.81+cup)*dt;
  }
}

export function constrainPalm(study){
  const h=study.squeeze;if(!h)return;
  const p=study.body.positions,c=h.center;
  for(let i=0;i<p.length;i+=3){
    const x=p[i]-c.x,y=p[i+1]-c.y,z=p[i+2]-c.z,d=Math.hypot(x,y,z);
    if(d<=h.radius)continue;
    const ratio=h.radius/d;
    p[i]=c.x+x*ratio;p[i+1]=c.y+y*ratio;p[i+2]=c.z+z*ratio;
  }
}

// Static contact can support a folded wad once its remaining motion falls below
// the mesh's contact resolution. Leave the inverse masses intact: another sheet,
// a grab, a moving support or an applied impulse can wake it on the next step.
export function crumpleRest(study){
 const b=study.body,begin=b.begin.bind(b),solve=b.solve.bind(b),collide=b.collide.bind(b),finish=b.finish.bind(b);
 const guard=sheetContactGuard(b,study.descriptor.triangles);
 let resting=false,quiet=0,supported=false,gravity=9.81,ground=null,skin=0;
 b.begin=(dt,args={})=>{
  const nextGravity=args.gravity??9.81;
  if(!study.crumpled||study.squeeze||nextGravity!==gravity||b.velocities.some(v=>Math.abs(v)>.001)||args.force?.some(v=>v)){
   resting=false;
  }
  b.contactSleeping=resting;gravity=nextGravity;supported=false;
  if(resting)b.previous.set(b.positions);
  else begin(dt,args);
 };
 b.solve=dt=>{if(!resting){solve(dt);constrainPalm(study);}};
 b.collide=(probe,dt,radius,spheres,floor)=>{
  ground=floor;skin=radius;collide(probe,dt,radius,spheres,floor);
  if(!study.crumpled||study.squeeze)return;
  for(let k=0;k<b.positions.length;k+=3){
   const x=b.positions[k],y=b.positions[k+1],z=b.positions[k+2],bed=floor?.(x,z)??0;
   if(y-bed>radius+.0003)continue;
   // Static friction has a finite slope limit.
   if(!floor||Math.hypot(floor(x+.02,z)-bed,floor(x,z+.02)-bed)<.007){supported=true;break;}
  }
 };
 b.finish=dt=>{
  if(study.crumpled&&!resting)guard.correct(ground,skin);
  finish(dt);
  if(resting){
   if(!supported||b.velocities.some(v=>Math.abs(v)>.001))resting=false;
   return;
  }
  if(!supported||study.squeeze||!study.crumpled){quiet=0;return;}
  let sum=0;for(const v of b.velocities)sum+=v*v;
  quiet=Math.sqrt(sum/b.count)<.20?quiet+dt:0;
  if(quiet>.22){b.velocities.fill(0);resting=true;quiet=0;}
 };
}

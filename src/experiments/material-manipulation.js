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

export function startCrumple(study){
  const b=study.body;
  if(!b?.folds)return;
  study.foldStart=undefined;
  const center=new Vector3(),anchor=(b.count-1)>>1;
  center.fromArray(b.rest,3*anchor);
  for(let i=0;i<b.count;i++)b.inverseMass[i]=i===anchor?0:1/b.mass[i];
  study.squeeze={start:study.time,center,anchor,initial:b.positions.slice()};
}

// Four fingertips approach from opposite sides and at different heights.
// Interior vertices move through stretch, bending and face contact.
export function squeezeSheet(study,at,dt){
  if(!study.squeeze)return;
  const {center,start,anchor,initial}=study.squeeze,b=study.body,t=at-start;
  if(t>=1.15){for(let i=0;i<b.count;i++)b.inverseMass[i]=i===anchor?0:1/b.mass[i];study.squeeze=null;return;}
  const amount=Math.min(1,(t+dt)/.72),reach=.33-.245*amount;
  for(let i=0;i<b.count;i++){
    if(i===anchor)continue;
    const k=3*i,x=b.rest[k]-center.x,z=b.rest[k+2]-center.z;
    if(Math.abs(x)<.23||Math.abs(z)<.23)continue;
    const nx=x/.26,nz=z/.27;
    const lift=.12*amount*(nx*nz+.45*nx-.32*nz);
    const tx=center.x+reach*nx+.035*amount*nz,tz=center.z+reach*nz-.025*amount*nx;
    b.inverseMass[i]=0;
    for(const [j,goal] of [tx,center.y+lift,tz].entries()){
      b.positions[k+j]=initial[k+j]+amount*(goal-initial[k+j]);b.velocities[k+j]=0;
    }
  }
}

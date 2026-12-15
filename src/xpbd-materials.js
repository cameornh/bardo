import {Vector3} from 'three';

const vec=()=>new Vector3(),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const edge=vec(),ac=vec(),ad=vec(),gc=vec(),gd=vec(),ga=vec(),gb=vec();
function foldGeometry(p,fold){
  const [a,b,c,d]=fold.ids;
  const origin=ga.fromArray(p,3*a);
  edge.fromArray(p,3*b).sub(origin);ac.fromArray(p,3*c).sub(origin);ad.fromArray(p,3*d).sub(origin);
  const l=edge.length();gc.crossVectors(edge,ac);gd.crossVectors(ad,edge);
  const A=gc.lengthSq(),B=gd.lengthSq();
  if(Math.min(l*l,A,B)<1e-17)return null;
  const angle=Math.atan2(gb.crossVectors(gc,gd).dot(edge)/l,gc.dot(gd));
  const tc=ac.dot(edge)/(l*l),td=ad.dot(edge)/(l*l);
  gc.multiplyScalar(-l/A);gd.multiplyScalar(-l/B);
  gb.copy(gc).multiplyScalar(-tc).addScaledVector(gd,-td);
  ga.copy(gc).multiplyScalar(tc-1).addScaledVector(gd,td-1);
  return angle;
}
// Signed dihedral angles retain which face was folded. Update the rest angle
// once per substep from the trial pose, independently of iteration count.
export function addCreases(body,edges,{yieldAngle,bendCompliance=.02,plasticRate=14}){
  if(![yieldAngle,bendCompliance,plasticRate].every(x=>Number.isFinite(x)&&x>=0)||yieldAngle>Math.PI)throw Error('Invalid crease material');
  const folds=edges.filter(e=>e.other!=null).map(e=>{
    const fold={ids:[e.a,e.b,e.opposite,e.other],lambda:0};
    fold.rest=foldGeometry(body.rest,fold);return fold;
  });
  body.folds=folds;
  body.settleCreases=()=>{
    for(const f of folds)f.rest=foldGeometry(body.positions,f)??f.rest;
  };
  const begin=body.begin.bind(body),solve=body.solve.bind(body),gradients=[ga,gb,gc,gd];
  body.begin=(dt,args)=>{
    begin(dt,args);
    for(const f of folds){
      f.lambda=0;
      const a=foldGeometry(body.positions,f);if(a===null)continue;
      const strain=wrap(a-f.rest),excess=Math.max(0,Math.abs(strain)-(body.palmYield??yieldAngle));
      f.rest=wrap(f.rest+Math.sign(strain)*excess*(-Math.expm1(-plasticRate*dt)));
    }
  };
  body.solve=dt=>{
    solve(dt);
    const alpha=(body.creaseCompliance??bendCompliance)/(dt*dt);
    for(const f of folds){
      const a=foldGeometry(body.positions,f);if(a===null)continue;
      let sum=alpha;
      for(let k=0;k<4;k++)sum+=body.inverseMass[f.ids[k]]*gradients[k].lengthSq();
      if(sum<1e-15)continue;
      const change=(-wrap(a-f.rest)-alpha*f.lambda)/sum;f.lambda+=change;
      for(let k=0;k<4;k++){
        const i=f.ids[k],w=body.inverseMass[i]*change,g=gradients[k];
        body.positions[i*3]+=w*g.x;body.positions[i*3+1]+=w*g.y;body.positions[i*3+2]+=w*g.z;
      }
    }
  };
}
export const creaseMaterials={
  paper:{density:.09,stretchCompliance:1e-7,bendCompliance:.018,yieldAngle:.95,plasticRate:14},
  foil:{density:.12,stretchCompliance:2e-7,bendCompliance:.012,yieldAngle:.22,plasticRate:26}
};

function shellVolume(body){
  const p=body.positions,ids=body.triangles,origin=ga.fromArray(p,0),grad=body.volumeGradient;
  grad.fill(0);let volume=0;
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2];
    ac.fromArray(p,3*a).sub(origin);ad.fromArray(p,3*b).sub(origin);edge.fromArray(p,3*c).sub(origin);
    gc.crossVectors(ad,edge);volume+=ac.dot(gc)/6;
    for(const [id,g] of [[a,gc],[b,gd.crossVectors(edge,ac)],[c,gb.crossVectors(ac,ad)]]){
      grad[3*id]+=g.x/6;grad[3*id+1]+=g.y/6;grad[3*id+2]+=g.z/6;
    }
  }
  return volume;
}
// Closed consistently oriented triangle shells. The volume multiplier resists
// compression while compliant surface edges allow the silhouette to squash.
export function addSoftVolume(body,triangles,{volumeCompliance=1e-6,restitution=.7}){
  if(!(Number.isFinite(volumeCompliance)&&volumeCompliance>=0&&restitution>=0&&restitution<=1))throw Error('Invalid soft-volume material');
  const seams=new Map();
  for(let t=0;t<triangles.length;t+=3)for(let j=0;j<3;j++){
    const a=triangles[t+j],b=triangles[t+(j+1)%3],key=Math.min(a,b)+','+Math.max(a,b);
    const s=seams.get(key)??[0,0];s[0]++;s[1]+=a<b?1:-1;seams.set(key,s);
  }
  if([...seams.values()].some(([count,direction])=>count!==2||direction!==0))throw Error('A soft volume needs a closed oriented surface');
  body.triangles=triangles;body.volumeGradient=new Float64Array(body.positions.length);
  const live=body.positions;body.positions=body.rest;body.restVolume=shellVolume(body);body.positions=live;
  if(Math.abs(body.restVolume)<1e-10)throw Error('Soft shell encloses zero rest volume');
  body.volume=()=>shellVolume(body);
  const begin=body.begin.bind(body),solve=body.solve.bind(body),finish=body.finish.bind(body),collide=body.collide.bind(body);
  let lambda=0;const impact=new Float32Array(body.count);
  body.begin=(dt,args)=>{begin(dt,args);lambda=0;impact.fill(0);};
  body.solve=dt=>{
    solve(dt);
    const volume=shellVolume(body),alpha=volumeCompliance/(dt*dt),g=body.volumeGradient;
    let sum=alpha;for(let k=0;k<g.length;k++)sum+=body.inverseMass[Math.floor(k/3)]*g[k]*g[k];
    if(sum<1e-15)return;
    const change=(body.restVolume-volume-alpha*lambda)/sum;lambda+=change;
    for(let k=0;k<g.length;k++)body.positions[k]+=body.inverseMass[Math.floor(k/3)]*change*g[k];
  };
  body.collide=(probe,dt,radius,spheres,floor)=>{
    for(let i=0;i<body.count;i++){
      const k=i*3,p=body.positions,v=body.velocities[k+1],bed=(floor?floor(p[k],p[k+2]):0)+radius;
      if(v<-.25&&p[k+1]<bed&&body.previous[k+1]>bed+1e-6)impact[i]=Math.max(impact[i],-v*restitution);
    }
    collide(probe,dt,radius,spheres,floor);
  };
  body.finish=dt=>{finish(dt);for(let i=0;i<body.count;i++)if(impact[i])body.velocities[i*3+1]=Math.max(body.velocities[i*3+1],impact[i]);};
}

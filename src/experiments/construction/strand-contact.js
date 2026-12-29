// Contacts follow material points on finite segments. Use the swept path
// from the last accepted pose, even for motion introduced by a stiff grip
// or a length correction. An endpoint remains free to slide around a tip.
import {Vector3} from 'three';

const unit=x=>Math.max(0,Math.min(1,x));
const a=new Vector3(),b=a.clone(),c=a.clone(),d=a.clone(),u=a.clone(),v=a.clone();
const n=a.clone(),delta=a.clone(),temp=a.clone(),slip=a.clone();
function distance(p,q,r,s,hit){
  u.subVectors(q,p);v.subVectors(s,r);n.subVectors(p,r);
  const uu=u.lengthSq(),vv=v.lengthSq(),uv=u.dot(v),un=u.dot(n),vn=v.dot(n);
  const det=uu*vv-uv*uv;
  let x=det>1e-12*uu*vv?unit((uv*vn-vv*un)/det):0;
  const y=vv?unit((uv*x+vn)/vv):0;
  x=uu?unit((uv*y-un)/uu):0;
  hit.x=x;hit.y=y;
  return n.addScaledVector(u,x).addScaledVector(v,-y).length();
}
function separate(p,q,i,j,x,y,out){
  return out.subVectors(p[i],q[j]).addScaledVector(temp.subVectors(p[i+1],p[i]),x)
    .addScaledVector(temp.subVectors(q[j+1],q[j]),-y);
}
export class StrandContacts{
  constructor(r){
    this.boxes=r.edges.map(()=>({min:new Vector3(),max:new Vector3()}));
    this.hit={};this.count=0;this.sweeps=0;
  }
  pair(r,i,j,other=r,mu=r.friction,acrossCut=false){
    const {prev,p}=r,{p:q,prev:old}=other,h=this.hit,R=r.edges[i].r+other.edges[j].r;
    // The two freshly cut faces coincide. Their round collision caps
    // overlap, but there is no stored compression to launch them apart.
    // Resist closing only, until the centres clear the full diameter.
    const start=acrossCut?distance(prev[i],prev[i+1],old[j],old[j+1],h):R;
    if(start<R){
      if(start<1e-9&&h.x<1e-8&&h.y>1-1e-8)n.copy(u).normalize().add(temp.copy(v).normalize());
      return this.resolve(r,i,j,other,mu,start);
    }
    const end=distance(p[i],p[i+1],q[j],q[j+1],h);
    // Distance between convex segments is Lipschitz in the largest
    // displacement of either endpoint. Skip sweeps outside that bound.
    const motion=Math.sqrt(Math.max(p[i].distanceToSquared(prev[i]),p[i+1].distanceToSquared(prev[i+1])))+
      Math.sqrt(Math.max(q[j].distanceToSquared(old[j]),q[j+1].distanceToSquared(old[j+1])));
    if(end>R+motion)return;
    if(motion>R*.45||end<R*.5){
      let t=0;
      for(let k=0;k<16;k++){
        a.lerpVectors(prev[i],p[i],t);b.lerpVectors(prev[i+1],p[i+1],t);
        c.lerpVectors(old[j],q[j],t);d.lerpVectors(old[j+1],q[j+1],t);
        const gap=distance(a,b,c,d,h)-R;
        if(gap<1e-6||k===15)break;
        if(!motion||(t+=gap/motion)>1)return;
      }
      this.sweeps++;
    }else if(end>=R)return;
    this.resolve(r,i,j,other,mu,R);
  }
  resolve(r,i,j,other,mu,R){
    const {prev,p,w}=r,{p:q,prev:old}=other,{x,y}=this.hit;
    if(n.lengthSq()<1e-18)n.crossVectors(u,v);
    if(n.lengthSq()<1e-18)return;
    n.normalize();
    separate(p,q,i,j,x,y,delta);
    const depth=R-delta.dot(n);
    if(depth<=0)return;
    separate(prev,old,i,j,x,y,slip).sub(delta);
    slip.addScaledVector(n,-slip.dot(n));
    const A=w[i]*(1-x),B=w[i+1]*x,C=other.w[j]*(1-y),D=other.w[j+1]*y;
    const inverseMass=A*(1-x)+B*x+C*(1-y)+D*y;
    if(!inverseMass)return;
    const travel=slip.length();
    const stick=travel<=mu*depth;
    delta.copy(n).multiplyScalar(depth).addScaledVector(slip,stick?1:.78*mu*depth/travel).divideScalar(inverseMass);
    p[i].addScaledVector(delta,A);p[i+1].addScaledVector(delta,B);
    q[j].addScaledVector(delta,-C);q[j+1].addScaledVector(delta,-D);
    this.count++;
    this.onContact?.(i,j,x,y,other);
  }
  project(r){
    const {p,prev,edges,arc}=r;
    for(let i=0;i<edges.length;i++){
      const {min,max}=this.boxes[i],rad=edges[i].r;
      min.copy(p[i]).min(p[i+1]).min(prev[i]).min(prev[i+1]).addScalar(-rad);
      max.copy(p[i]).max(p[i+1]).max(prev[i]).max(prev[i+1]).addScalar(rad);
      for(let j=0;j<i-1;j++){
        const box=this.boxes[j];
        if(box.max.x<min.x||box.min.x>max.x||box.max.y<min.y||box.min.y>max.y||
          box.max.z<min.z||box.min.z>max.z||arc[i]-arc[j+1]<=rad+edges[j].r)continue;
        this.pair(r,i,j);
      }
    }
  }
}

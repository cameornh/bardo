// Discrete Cosserat rod. Node translations and independent material frames use
// metres, kilograms and radians. Rest frames are parallel transported along the stroke.
import {Vector3, Quaternion} from 'three';

const X=new Vector3(1,0,0), Y=new Vector3(0,1,0), Z=new Vector3(0,0,1), axes=[X,Y,Z];
const v=()=>new Vector3(), q=()=>new Quaternion();
const d=v(), g=v(), rotation=v(), rel=q(), target=q(), delta=q();
const clamp01=x=>Math.max(0,Math.min(1,x));
function rotate(frame,axis,angle){
  const length=axis.length(),half=length*angle*.5;
  if(Math.abs(half)<1e-12)return;
  const s=Math.sin(half)/length;
  frame.premultiply(delta.set(axis.x*s,axis.y*s,axis.z*s,Math.cos(half))).normalize();
}
function logRotation(quat,out){
  const sign=quat.w<0?-1:1;
  out.set(quat.x*sign,quat.y*sign,quat.z*sign);
  const n=out.length();
  return out.multiplyScalar(n>1e-12?2*Math.atan2(n,Math.abs(quat.w))/n:2);
}
export class XpbdRod {
  constructor({points,radius=.012,lineDensity=.12,pins=[],clampFrames=[],endMass=0,
    endRadius=radius,selfContact=false,extensionLimit=null,stretch=1e-6,bend=.12,twist=.2,damping=2,friction=.45,radii,flexibility}){
    if(points.length<2||!points.every(p=>p.length>=3&&p.slice(0,3).every(Number.isFinite)))throw Error('Rod needs at least two finite points');
    if(![radius,lineDensity,endRadius].every(x=>Number.isFinite(x)&&x>0)||![stretch,bend,twist,damping,friction,endMass].every(x=>Number.isFinite(x)&&x>=0))throw Error('Invalid rod material');
    this.p=points.map(p=>v().fromArray(p));this.prev=this.p.map(p=>p.clone());this.vel=this.p.map(v);
    this.mass=this.p.map(()=>0);this.edges=[];this.joints=[];this.damping=damping;this.friction=friction;this.endRadius=endRadius;this.selfContact=selfContact;this.arc=[0];
    let lastT=Z,lastQ=q();
    for(let i=0;i+1<points.length;i++){
      const t=this.p[i+1].clone().sub(this.p[i]),len=t.length();
      if(len<1e-6)throw Error('Rod has a zero-length segment');
      t.divideScalar(len);this.arc.push(this.arc[i]+len);
      const frame=q().setFromUnitVectors(lastT,t).multiply(lastQ);
      const r=radii?.[i]??radius,m=lineDensity*len*(r/radius)**2;
      if(!(r>0&&Number.isFinite(m)&&m>0))throw Error('Invalid rod radius');
      this.mass[i]+=m/2;this.mass[i+1]+=m/2;
      // A scalar rotational inertia preconditions the frame projection. The
      // centerline carries translation; roll is a separate angular degree of freedom.
      const edge={len,mass:m,r,frame,previous:frame.clone(),omega:v(),iw:1/(m*(len*len/12+r*r/2)),stretch:stretch*len,lambda:v()};
      if(i){
        const softness=flexibility?.[i]??1;
        if(!Number.isFinite(softness)||softness<0)throw Error('Invalid rod flexibility');
        this.joints.push({rest:lastQ.clone().invert().multiply(frame),bend:bend*len*softness,twist:twist*len*softness,lambda:v(),axis:v(),pivot:0,lower:0,rhs:0,change:0});
      }
      this.edges.push(edge);lastT=t;lastQ=frame;
    }
    this.mass[this.p.length-1]+=endMass;
    this.w=this.mass.map(m=>1/m);
    for(const i of pins){if(!Number.isInteger(i)||this.w[i]===undefined)throw Error('Invalid rod pin');this.w[i]=0;}
    for(const i of clampFrames){if(!Number.isInteger(i)||!this.edges[i])throw Error('Invalid rod frame clamp');const e=this.edges[i];e.unclampedInertia=e.iw;e.iw=0;}
    if(extensionLimit!==null){
      if(!Number.isFinite(extensionLimit)||extensionLimit<0)throw Error('Invalid rod extension limit');
      this.extensionLimit=extensionLimit;
      this.tension=this.edges.map(()=>({axis:v(),lower:0,pivot:1,rhs:0,change:0,active:false}));
    }
    this.bounds={min:v(),max:v()};this.refreshBounds();
  }
  begin(dt,gravity){
    this.prepare?.(this,dt);
    for(const tie of this.ties??[])tie.lambda=0;
    if(this.grab){
      this.grab.lambda??=v();this.grab.lambda.set(0,0,0);
    }
    this.handGrip?.lambda.set(0,0,0);
    this.otherHandGrip?.lambda.set(0,0,0);
    const atten=Math.exp(-this.damping*dt);
    for(let i=0;i<this.p.length;i++){
      this.prev[i].copy(this.p[i]);
      if(!this.w[i])continue;
      this.vel[i].multiplyScalar(atten);this.vel[i].y+=gravity*dt;
      this.p[i].addScaledVector(this.vel[i],dt);
    }
    for(const e of this.edges){e.previous.copy(e.frame);e.lambda.set(0,0,0);e.omega.multiplyScalar(atten);if(e.iw)rotate(e.frame,e.omega,dt);}
    for(const j of this.joints)j.lambda.set(0,0,0);
  }
  solve(dt,reverse){
    const invDt2=1/(dt*dt),n=this.edges.length;
    // Relative-frame error in material coordinates separates bending and twist.
    for(let k=0;k<n-1;k++){
      const i=reverse?n-2-k:k,a=this.edges[i],b=this.edges[i+1],joint=this.joints[i];
      if(a.cut||b.cut)continue;
      target.copy(a.frame).multiply(joint.rest);
      logRotation(rel.copy(target).invert().multiply(b.frame),rotation);
      for(let c=0;c<2;c++){
        const alpha=joint.bend*invDt2,sum=a.iw+b.iw+alpha;
        if(!sum)continue;
        const l=joint.lambda.getComponent(c),step=(-rotation.getComponent(c)-alpha*l)/sum;
        joint.lambda.setComponent(c,l+step);
        g.copy(axes[c]).applyQuaternion(target);
        rotate(a.frame,g,-step*a.iw);rotate(b.frame,g,step*b.iw);
      }
    }
    this.solveTwist(invDt2);
    // Stretch/shear is the vector p1-p0-L*directorZ. Use its exact angular
    // gradient per component. In particular, rolling around Z costs no stretch.
    for(let k=0;k<n;k++){
      const i=reverse?n-1-k:k,e=this.edges[i],a=this.p[i],b=this.p[i+1],wa=this.w[i],wb=this.w[i+1],alpha=e.stretch*invDt2;
      if(e.cut)continue;
      for(let c=0;c<3;c++){
        d.copy(Z).applyQuaternion(e.frame).multiplyScalar(e.len);
        g.crossVectors(axes[c],d);
        const sum=wa+wb+e.iw*g.lengthSq()+alpha;
        if(!sum)continue;
        const l=e.lambda.getComponent(c),step=(a.getComponent(c)-b.getComponent(c)+d.getComponent(c)-alpha*l)/sum;
        e.lambda.setComponent(c,l+step);
        a.addScaledVector(axes[c],-wa*step);b.addScaledVector(axes[c],wb*step);rotate(e.frame,g,e.iw*step);
      }
    }
  }
  tie(a,b,rest,compliance=1e-7){
    if(!Number.isInteger(a)||!Number.isInteger(b)||!this.p[a]||!this.p[b]||a===b||!(rest>=0&&compliance>=0))throw Error('Invalid rod tie');
    (this.ties??=[]).push({a,b,rest,compliance,lambda:0});
  }
  solveTies(dt){
    for(const t of this.ties){
      const a=this.p[t.a],b=this.p[t.b],w=this.w[t.a]+this.w[t.b],alpha=t.compliance/(dt*dt);
      d.subVectors(b,a);const len=d.length();if(len<1e-10||!w)continue;
      const l=(t.rest-len-alpha*t.lambda)/(w+alpha);t.lambda+=l;
      a.addScaledVector(d,-l*this.w[t.a]/len);b.addScaledVector(d,l*this.w[t.b]/len);
    }
  }
  // Once its slack is exhausted a braided cord resists further extension.
  // Solve adjoining taut segments together, so a hand load travels beyond
  // the nearest particle within one iteration. Slack segments carry no load.
  limitExtension(){
    const rows=this.tension;
    for(let i=0;i<rows.length;i++){
      const r=rows[i],prev=rows[i-1],a=this.p[i],b=this.p[i+1],wa=this.w[i],wb=this.w[i+1];
      r.axis.subVectors(b,a);const len=r.axis.length(),excess=len-this.edges[i].len*(1+this.extensionLimit);
      r.active=!this.edges[i].cut&&excess>0&&wa+wb>0;r.lower=0;r.change=0;
      if(!r.active)continue;
      r.axis.divideScalar(len);r.pivot=wa+wb;r.rhs=-excess;
      if(prev?.active){
        r.lower=-wa*r.axis.dot(prev.axis);
        const ratio=r.lower/prev.pivot;r.pivot=Math.max(1e-10,r.pivot-ratio*r.lower);r.rhs-=ratio*prev.rhs;
      }
    }
    for(let i=rows.length-1;i>=0;i--){
      const r=rows[i];if(!r.active)continue;
      const next=rows[i+1];r.change=Math.min(0,(r.rhs-(next?next.lower*next.change:0))/r.pivot);
    }
    for(let i=0;i<rows.length;i++){
      const r=rows[i];if(!r.active)continue;
      this.p[i].addScaledVector(r.axis,-r.change*this.w[i]);this.p[i+1].addScaledVector(r.axis,r.change*this.w[i+1]);
    }
  }
  solveGrab(dt,grip=this.grab){
    const {index,target,lambda,t=0}=grip,next=t?index+1:index;
    const a=(1-t)*this.w[index],b=t*this.w[next],w=(1-t)*a+t*b;
    if(!w)return;
    const alpha=(grip.compliance??.004)/(dt*dt);
    d.copy(target).addScaledVector(this.p[index],t-1).addScaledVector(this.p[next],-t)
      .addScaledVector(lambda,-alpha).divideScalar(w+alpha);
    const maxImpulse=(grip.maxForce??8)*dt*dt;
    g.copy(lambda).add(d).clampLength(0,maxImpulse);d.subVectors(g,lambda);
    this.p[index].addScaledVector(d,a);if(t)this.p[next].addScaledVector(d,b);
    lambda.copy(g);
  }
  // The torsion constraints share only adjacent frames. Solve that tridiagonal
  // XPBD system together so a stiff double-ended cord distributes an imposed
  // turn along its length instead of storing it in the last visited joint.
  solveTwist(invDt2){
    const joints=this.joints,edges=this.edges;
    for(let i=0;i<joints.length;i++){
      const j=joints[i],a=edges[i],b=edges[i+1];
      if(a.cut||b.cut){
        j.lower=j.rhs=0;j.pivot=1;j.axis.setScalar(0);continue;
      }
      target.copy(a.frame).multiply(j.rest);j.axis.copy(Z).applyQuaternion(target);
      rel.copy(target).invert().multiply(b.frame);
      const angle=2*Math.atan2(rel.w<0?-rel.z:rel.z,Math.abs(rel.w));
      const alpha=Math.max(j.twist*invDt2,(a.iw+b.iw)*1e-11);
      j.pivot=Math.max(1e-15,a.iw+b.iw+alpha);j.rhs=-angle-alpha*j.lambda.z;
      j.lower=i?-a.iw*j.axis.dot(joints[i-1].axis):0;
      if(i){const prev=joints[i-1],ratio=j.lower/prev.pivot;j.pivot=Math.max(1e-15,j.pivot-ratio*j.lower);j.rhs-=ratio*prev.rhs;}
    }
    for(let i=joints.length-1;i>=0;i--){
      const j=joints[i],next=joints[i+1];
      j.change=(j.rhs-(next?next.lower*next.change:0))/j.pivot;j.lambda.z+=j.change;
    }
    for(let i=0;i<edges.length;i++){
      rotation.set(0,0,0);
      if(i)rotation.addScaledVector(joints[i-1].axis,joints[i-1].change);
      if(i<joints.length)rotation.addScaledVector(joints[i].axis,-joints[i].change);
      rotate(edges[i].frame,rotation,edges[i].iw);
    }
  }
  finish(dt){
    for(let i=0;i<this.p.length;i++)this.vel[i].subVectors(this.p[i],this.prev[i]).divideScalar(dt);
    for(const e of this.edges)logRotation(rel.copy(e.frame).multiply(target.copy(e.previous).invert()),e.omega).divideScalar(dt);
  }
  refreshBounds(){
    const {min,max}=this.bounds;min.copy(this.p[0]);max.copy(min);let radius=this.endRadius;
    for(let i=0;i<this.edges.length;i++){min.min(this.p[i+1]);max.max(this.p[i+1]);radius=Math.max(radius,this.edges[i].r);}
    min.addScalar(-radius);max.addScalar(radius);
  }
  maxStrain(){return Math.max(...this.edges.map((e,i)=>e.cut?0:Math.abs(this.p[i].distanceTo(this.p[i+1])/e.len-1)));}
  twistAt(i){
    const e=this.edges[i],next=this.edges[i+1];
    target.copy(e.frame).multiply(this.joints[i].rest);
    rel.copy(target).invert().multiply(next.frame);
    return 2*Math.atan2(rel.w<0?-rel.z:rel.z,Math.abs(rel.w));
  }
}

const u=v(),h=v(),offset=v(),normal=v(),motion=v(),tmp=v();
function contact(a,i,b,j,world,tip=false){
  if(a.edges[i].cut||b.edges[j].cut)return;
  const p=a.p[i],r=b.p[j],radius=(tip?a.endRadius:a.edges[i].r)+b.edges[j].r;
  u.subVectors(a.p[i+1],p);h.subVectors(b.p[j+1],r);offset.subVectors(p,r);
  const uu=u.lengthSq(),hh=h.lengthSq(),uh=u.dot(h),uo=u.dot(offset),ho=h.dot(offset),den=uu*hh-uh*uh;
  if(uu<1e-14||hh<1e-14)return;
  let s=den>1e-14*uu*hh?clamp01((uh*ho-uo*hh)/den):0,t=(uh*s+ho)/hh;
  if(t<0){t=0;s=clamp01(-uo/uu);}else if(t>1){t=1;s=clamp01((uh-uo)/uu);}
  if(tip){s=1;t=clamp01((uh+ho)/hh);}
  normal.copy(offset).addScaledVector(u,s).addScaledVector(h,-t);
  const depth=radius-normal.length();if(depth<=0)return;
  if(normal.lengthSq()<1e-16){normal.crossVectors(u,h);if(normal.lengthSq()<1e-16)normal.copy(Y);}
  normal.normalize();
  const wa=a.w[i]*(1-s),wb=a.w[i+1]*s,wc=b.w[j]*(1-t),wd=b.w[j+1]*t;
  const sum=wa*(1-s)+wb*s+wc*(1-t)+wd*t;if(!sum)return;
  motion.subVectors(p,a.prev[i]).multiplyScalar(1-s).addScaledVector(tmp.subVectors(a.p[i+1],a.prev[i+1]),s)
    .addScaledVector(tmp.subVectors(r,b.prev[j]),t-1).addScaledVector(tmp.subVectors(b.p[j+1],b.prev[j+1]),-t);
  motion.addScaledVector(normal,-motion.dot(normal));
  const mu=Math.sqrt(a.friction*b.friction),slip=motion.length();
  normal.multiplyScalar(depth).addScaledVector(motion,-Math.min(1,mu*depth/Math.max(1e-12,slip))).divideScalar(sum);
  p.addScaledVector(normal,wa);a.p[i+1].addScaledVector(normal,wb);
  r.addScaledVector(normal,-wc);b.p[j+1].addScaledVector(normal,-wd);
  world.contacts++;
}
export class RodWorld {
  constructor({gravity=-9.81,iterations=5,hz=240,floor=null}={}){
    if(!Number.isFinite(gravity)||!Number.isInteger(iterations)||iterations<1||!Number.isFinite(hz)||hz<=0)throw Error('Invalid rod clock');
    this.rods=new Set();this.gravity=gravity;this.iterations=iterations;this.hz=hz;this.floor=floor;this.remainder=0;this.ticks=0;this.contacts=0;
  }
  add(source){const rod=source instanceof XpbdRod?source:new XpbdRod(source);this.rods.add(rod);return rod;}
  advance(dt){
    if(!Number.isFinite(dt)||dt<0)throw Error('Invalid rod interval');
    const step=1/this.hz;this.remainder+=dt;
    while(this.remainder>=step-1e-10){
      for(const r of this.rods)r.begin(step,this.gravity);
      const rods=[...this.rods];
      for(let k=0;k<this.iterations;k++){
        for(const r of rods){r.solve(step,!!(k%2));if(r.ties)r.solveTies(step);if(r.grab)r.solveGrab(step);if(r.handGrip)r.solveGrab(step,r.handGrip);if(r.otherHandGrip)r.solveGrab(step,r.otherHandGrip);if(r.tension)r.limitExtension();r.refreshBounds();}
        for(const r of rods)if(r.selfContact){
          for(let i=2;i<r.edges.length;i++)for(let j=0;j<i-1;j++){
            if(r.arc[i]-r.arc[j+1]<=r.edges[i].r+r.edges[j].r)continue;
            contact(r,i,r,j,this);
          }
        }
        for(let a=0;a<rods.length;a++)for(let b=0;b<a;b++){
          const ra=rods[a],rb=rods[b],A=ra.bounds,B=rb.bounds;
          if(A.min.x>B.max.x||B.min.x>A.max.x||A.min.y>B.max.y||B.min.y>A.max.y||A.min.z>B.max.z||B.min.z>A.max.z)continue;
          for(let i=0;i<ra.edges.length;i++)for(let j=0;j<rb.edges.length;j++)contact(ra,i,rb,j,this);
          if(ra.endRadius>ra.edges.at(-1).r)for(let j=0;j<rb.edges.length;j++)contact(ra,ra.edges.length-1,rb,j,this,true);
          if(rb.endRadius>rb.edges.at(-1).r)for(let i=0;i<ra.edges.length;i++)contact(rb,rb.edges.length-1,ra,i,this,true);
        }
        if(this.rigidContacts)for(const r of rods){
          if(k===0||k===this.iterations-1||r.grab||r.handGrip||r.otherHandGrip)this.rigidContacts.project(r,step,k===0);
        }
        if(k===this.iterations-1)for(const r of rods)if(r.tension)r.limitExtension();
        if(this.floor&&k===this.iterations-1)for(const r of rods)for(let i=0;i<r.p.length;i++){
          if(!r.w[i])continue;
          const p=r.p[i],height=this.floor(p.x,p.z)+(i===r.edges.length?Math.max(r.endRadius,r.edges[i-1].r):r.edges[i].r);
          if(p.y<height)p.y=height;
        }
      }
      for(const r of rods)r.finish(step);
      this.ticks++;this.remainder-=step;
    }
  }
}

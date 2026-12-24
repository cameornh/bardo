// Follow the head's track at fixed link length. Re-solving from the previous step's
// joints alone would progressively cut the corners off every bend.
export const links=24;
const wave=11,amplitude=.62;
const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
export const spineLength=a=>(a.axial?a.len:a.size??1.1)*(a.sizeScale??1);

function articulate(s,length){
 const p=s.track,n=s.joints,r=length/links;
 let x=n[0]=s.x,z=n[1]=s.z,i=0;
 for(let j=2;j<=2*links;j+=2){
  // First crossing of a circle about the preceding joint. A very tight
  // turn can use up the stored track. Extend the oldest tangent in that case.
  while(i+2<p.length&&(p[i]-x)**2+(p[i+1]-z)**2<r*r)i+=2;
  const u=p[i-2],v=p[i-1],dx=p[i]-u,dz=p[i+1]-v;
  const b=(u-x)*dx+(v-z)*dz,c=(u-x)**2+(v-z)**2-r*r,d=dx*dx+dz*dz;
  const t=(Math.sqrt(Math.max(0,b*b-d*c))-b)/d;
  x=n[j]=u+t*dx;z=n[j+1]=v+t*dz;
 }
 p.length=Math.min(p.length,i+8);
}

function advanceTrack(s,x,z,length){
 const p=s.track;
 if((x-p[2])**2+(z-p[3])**2>(length/72)**2)p.unshift(x,z);
 else {p[0]=x;p[1]=z;}
 s.x=x;s.z=z;
}

export function fitSpine(a){
 const length=spineLength(a);
 let s=a.spine;
 if(!s){
  const phase=a.phase??0,course=a.yaw-amplitude*Math.sin(phase);
  s=a.spine={x:a.x,z:a.z,course,track:[a.x,a.z],joints:[]};
  let x=a.x,z=a.z;
  for(let i=0;i<92;i++){
   const theta=course+amplitude*Math.sin(phase-wave*(i+.5)/72);
   x-=length/72*Math.cos(theta);z-=length/72*Math.sin(theta);
   s.track.push(x,z);
  }
 }else{
  // Transport preserves the pose. Short displacements from the refuge
  // solver, on the other hand, lead the body into and out of the opening.
  const dx=a.x-s.x,dz=a.z-s.z,d=Math.hypot(dx,dz);
  if(d<1e-7){s.held=!!a.carried;return;}
  if(a.carried||s.held||d>.5*length){
   for(let i=0;i<s.track.length;i+=2){s.track[i]+=dx;s.track[i+1]+=dz;}
   s.x=a.x;s.z=a.z;
  }else{
   const count=Math.ceil(72*d/length);
   for(let i=count;i>0;i--)advanceTrack(s,s.x+dx/count,s.z+dz/count,length);
   s.course=Math.atan2(dz,dx);
   a.phase=(a.phase??0)+wave*d/length;
  }
 }
 s.held=!!a.carried;
 articulate(s,length);
}

export function crawl(a,distance,bearing,land,minHeight){
 fitSpine(a);
 if(distance<=0)return;
 const length=spineLength(a),s=a.spine;
 const count=Math.ceil(Math.min(72*distance/length,288)),ds=Math.min(distance/count,length/72);
 for(let i=0;i<count;i++){
  const turn=6.3*ds/length;
  const course=s.course+Math.max(-turn,Math.min(turn,wrap(bearing-s.course)));
  const theta=course+amplitude*Math.sin((a.phase??0)+.5*wave*ds/length);
  const x=a.x+ds*Math.cos(theta),z=a.z+ds*Math.sin(theta),bed=land.height(x,z);
  s.course=course;
  // A blocked head can still steer towards the next target. Do not
  // advance the wave or the body until there is room to move.
  if(bed<=minHeight){a.visits++;break;}
  advanceTrack(s,x,z,length);
  a.x=x;a.z=z;a.y=a.bed=bed;a.yaw=theta;
  a.phase=(a.phase??0)+wave*ds/length;
 }
 articulate(s,length);
}

// World-space offsets keep a change of gaze from rotating the entire animal.
// Both the contact envelope and the Gaussian skin use this exact pose.
export function spinePose(a,i,land){
 const s=a.spine,t=i/links;
 const x=a.x+(s.joints[i*2]-s.x),z=a.z+(s.joints[i*2+1]-s.z);
 if(s.radii)return [x,s.elevations[i],z,s.radii[i]];
 const radius=a.axial?.5*a.width*(1-.58*t*t):.018*spineLength(a)/1.1*(1-.91*t*t);
 if(s.elevations)return [x,s.elevations[i],z,radius];
 const ground=land?.height(x,z)??a.bed??a.y;
 const y=a.carried?Math.max(ground,a.y-.32*t*t):ground+(a.y-(a.bed??a.y));
 return [x,y+radius,z,radius];
}

// Retain one simulation interval for display between wildlife ticks.
// A pointer samples the same curve without writing anything to the animal.
export function rememberSpine(a){
 const s=a.spine;
 const p=s.previous??={joints:[]};
 for(let i=0;i<s.joints.length;i++)p.joints[i]=s.joints[i];
 if(s.elevations)p.elevations=s.elevations.slice();
 if(s.radii)p.radii=s.radii.slice();
 if(s.paddles)p.paddles=s.paddles.slice();
 if(s.reach)p.reach=s.reach.slice();
 p.yaw=a.yaw;p.y=a.y;p.bed=a.bed;
}

export function sampleSpine(a,lag){
 const s=a.spine,p=s?.previous,root=2*(s?.root??0);
 if(!p||!(lag>0)||a.carried||s.held||Math.hypot(a.x-p.joints[root],a.z-p.joints[root+1])>.25*spineLength(a))return a;
 lag=Math.min(1,lag);
 const joints=s.joints.map((v,i)=>v+lag*(p.joints[i]-v));
 const x=joints[root],z=joints[root+1];
 const reach=s.reach?.map((v,i)=>v+lag*((p.reach?.[i]??v)-v));
 const paddles=s.paddles?.map((v,i)=>v+lag*((p.paddles?.[i]??v)-v));
 const radii=s.radii?.map((v,i)=>v+lag*((p.radii?.[i]??v)-v));
 const elevations=s.elevations?.map((v,i)=>v+lag*((p.elevations?.[i]??v)-v));
 return {...a,x,z,y:a.y+(p.y-a.y)*lag,bed:a.bed+(p.bed-a.bed)*lag,
  yaw:a.yaw+wrap(p.yaw-a.yaw)*lag,spine:{x,z,joints,elevations,radii,paddles,reach,root:s.root}};
}

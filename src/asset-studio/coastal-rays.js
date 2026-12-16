// Contact in the displayed triangle mesh is a presentation correction only.
// Keep the true lift of swimming animals and ease out the slope on departure.
export function seatOnBed(out,first,a,bed,clearance,weight=1,dimensions=a){
 if(a.carried||!bed || weight<=0 || first===out.length)return;
 const x=a.x,z=a.z,h=bed.height(x,z), r=Math.max(.012,Math.min(dimensions.width,dimensions.len)*.36);
 const dx=(bed.height(x+r,z)-bed.height(x-r,z))/(2*r);
 const dz=(bed.height(x,z+r)-bed.height(x,z-r))/(2*r);
 for(let i=first;i<out.length;i++){
  const e=out[i];
  e.cy+=weight*(h+clearance-a.y+dx*(e.cx-x)+dz*(e.cz-z));
  e.ay+=weight*(dx*e.ax+dz*e.az);
  e.sy+=weight*(dx*e.sx+dz*e.sz);
  e.bedAligned=true;
 }
}

export function drawStingray(out,a,bed,full,mid,density,oval,segment,dimensions=a){
 const first=out.length;
 const f=Math.cos(a.yaw),s=Math.sin(a.yaw),L=dimensions.len*.5,W=dimensions.width*.5,H=dimensions.height*.5;
 const rig=a.rayRig?.ready?a.rayRig:null;
 const buried=a.state==='buried-resting'||a.state==='resting';
 const back=buried?[.49,.415,.286]:a.color;
 const border=back.map((v,i)=>v*[.82,.8,.75][i]);
 const lift=Math.max(0,a.y-(a.bedY??a.y)-Math.max(.01,.31*dimensions.height));
 const proximity=Math.max(0,1-lift/W*2.5);
 function pad(u,v,y,length,width,height,color){
  return oval(out,a.x+f*u*L-s*v*W,a.y+y*H,a.z+s*u*L+f*v*W,
   f*L*length,0,s*L*length,-s*W*width,0,f*W*width,H*height/(W*width),
   ...color,density,.09,1,.42);
 }
 // Spade snout, domed scapular ridge and a recessed pale ventral face.
 pad(.01,0,.02,.79,.56,.78,back);
 pad(.45,0,.15,.39,.29,.79,back);
 pad(.72,0,-.06,.29,.195,.31,back);
 pad(.90,0,-.09,.17,.088,.16,back);
 pad(.03,0,-.43,.68,.51,.31,a.accent);
 for(const side of [-1,1]){
  const nodes=side<0?rig?.left:rig?.right;
  // Interpolate the travelling wave across overlapping radial sections.
  // A narrowed chord towards the ends keeps the nose and tail root distinct.
  const count=full?12:mid?8:4;
  for(let i=0;i<=count;i++){
   const t=i/count,k=Math.min(3,Math.floor(t*4)),b=t*4-k;
   const u=.566-.29*(k+b)+.029*Math.max(0,k+b-3);
   const radius=W*Math.sqrt(Math.max(.07,1-((u+.056)/.76)**2))*.94;
   const dy=node=>node.y-a.y-proximity*((node.floor??a.bedY??a.y)-(a.bedY??a.y));
   const wave=nodes?dy(nodes[k])*(1-b)+dy(nodes[k+1])*b:0;
   const rise=wave-H*(buried?.49:.22);
   const chord=L*(.108+1.04/count)*(1-.27*Math.abs(2*t-1));
   const e=oval(out,a.x+f*u*L-s*side*radius*.54,a.y+rise*.54,a.z+s*u*L+f*side*radius*.54,
    -s*side*radius*.48,rise*.48,f*side*radius*.48,f*chord,0,s*chord,H*.29/chord,
    ...back,density,.09,1,.38);
   if(e){
    const m=side*rise/radius,n=1/Math.hypot(1,m);
    e.nx=s*m*n;e.ny=n;e.nz=-f*m*n;
   }
  }
  pad(-.63,.22*side,-.11,.23,.145,.27,border);
  if(mid){
   pad(.46,.158*side,.74,.137,.079,.4,back);
   const eye=pad(.49,.174*side,1.035,.054,.045,.205,[.017,.024,.019]);
   if(eye)eye.retroreflection=.32;
   pad(.335,.166*side,.82,.073,.047,.105,border);
   if(full)pad(.35,.166*side,.91,.046,.026,.075,[.095,.067,.042]);
  }
 }
 if(bed)seatOnBed(out,first,a,bed,H*(buried?.24:.59)+lift,proximity,dimensions);
 // Sample the sand under the whip independently of the disc's tangent plane.
 let prev=[a.x-.64*L*f,out[first]?.cy??a.y,a.z-.64*L*s];
 const n=mid?12:5;
 for(let i=1;i<=n;i++){
  const t=i/n,u=.64+2.74*t;
  const sample=Math.max(0,(u-.78)*3/2.6);
  const k=Math.min(2,Math.floor(sample)),b=sample-k;
  const prevNode=rig?.tail[k-1]??a,node=rig?.tail[k]??a;
  const offset=-s*((1-b)*prevNode.x+b*node.x-a.x)+f*((1-b)*prevNode.z+b*node.z-a.z);
  const x=a.x-u*L*f-s*offset,z=a.z-u*L*s+f*offset;
  const radius=H*(.075+.36*(1-t)**4);
  const floor=bed?bed.height(x,z)+radius*.72:(a.bedY??a.y-W);
  const y=((1-b)*prevNode.y+b*node.y)*(1-proximity)+floor*proximity;
  const next=[x,Math.max(y,floor),z];
  const before=out.length;
  segment(out,...prev,...next,radius,...border,density,.1,1);
  if(out.length>before)Object.assign(out[before],{bedAligned:true,nx:0,ny:1,nz:0});
  prev=next;
 }
}

// These carriers reconstruct the visible surface inside the covariance.
// Neither ellipsoid clustering nor limb blending can replace that surface.
export function carriesSurface(e){
 return e.clam||e.coquina||e.bird||e.scaleWing||e.fish||e.mouse||e.terrapin||e.barnacle||e.reefPigment||e.relief||e.valve||e.cowl||e.seaForm||e.porcelain||e.aggregate;
}

// Individual pigments can exceed unit intensity. Bound each channel before
// packing RGB into one exact float so it cannot wrap into its neighbor.
const byte=x=>Math.round(255*Math.max(0,Math.min(1,x)));
export function packJoinPigment(part){
 let {r,g,b,joinTint}=part;
 if(joinTint){
  r*=joinTint[0];g*=joinTint[1];b*=joinTint[2];
 }
 return byte(r)+256*byte(g)+65536*byte(b);
}

// Apply the same skin to each resolved pose, including site animals,
// visitors and benthos. Existing analytic bodies keep their shader tags.
// Below ~20 pixels the transition is smaller than one pixel.
export function connectActor(rows,start,a,eye,scale){
 if(rows.length-start<2)return;
 const e=rows[start];
 const length=(a.len||a.size||.02)*(a.sizeScale||1);
 if(eye&&scale&&((e.cx-eye.x)**2+(e.cy-eye.y)**2+(e.cz-eye.z)**2)>(scale*length/20)**2)return;
 connectPose(rows,start,length);
}

// Choose an anatomical neighbor within this animal only. Test the actual
// ellipsoid support in the direction of contact. Skip eyes, surface samples,
// plumage, markings and translucent membranes. Limit the work on dense coats.
export function connectPose(rows,first,length){
 const parts=[];
 // An explicit joint links to its parent in this pose. A crossing
 // limb, a separate eye or a missing parent at lower LOD cannot fuse.
 for(let i=first;i<rows.length&&parts.length<96;i++){
  const e=rows[i];
  if(e.eye||e.iris?.sclera)continue;
  if(e.skinParent!==undefined){
   if(e.skinParent){
    const parent=rows.indexOf(e.skinParent,first);
    if(parent>=first&&parent<i)e.mate=e.skinParent;
   }
   continue;
  }
  if(e.nx!=null||carriesSurface(e)||e.veil||e.mottle||e.plumage||e.trans||e.retroreflection||e.soft>.21||e.rough<.17||e.r+e.g+e.b<.055)continue;
  const a=Math.hypot(e.ax,e.ay,e.az),b=Math.hypot(e.sx,e.sy,e.sz),c=b*e.thirdRatio;
  if(Math.min(a,b,c)<length*.011||Math.max(a,b,c)<length*.042)continue;
  parts.push({e,a,b,c,reach:Math.max(a,b,c),best:-Infinity});
 }
 for(let i=0;i<parts.length;i++){
  const p=parts[i],a=p.e;
  for(let j=i-1;j>=0;j--){
   const q=parts[j],b=q.e;
   const x=b.cx-a.cx,y=b.cy-a.cy,z=b.cz-a.cz,d=x*x+y*y+z*z;
   if(d<1e-12||d>1.63*(p.reach+q.reach)**2)continue;
   const tint=Math.abs(a.r-b.r)+Math.abs(a.g-b.g)+Math.abs(a.b-b.b);
   if(tint>.48)continue;
   const u=support(p,x,y,z,d),v=support(q,x,y,z,d);
   const ratio=Math.sqrt(d)/(u+v);
   if(ratio>1.23||ratio<.28)continue;
   const score=1-Math.abs(ratio-.94)-tint*.5;
   if(score>p.best){p.best=score;a.mate=b;}
   if(score>q.best){q.best=score;b.mate=a;}
  }
 }
}

function support(p,x,y,z,d){
 const {e,a,b,c}=p;
 const u=(x*e.ax+y*e.ay+z*e.az)/(a*a),v=(x*e.sx+y*e.sy+z*e.sz)/(b*b);
 return Math.sqrt(d/(u*u+v*v+Math.max(0,d-u*u*a*a-v*v*b*b)/(c*c)));
}

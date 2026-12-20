import {Quaternion,Vector3} from 'three';

// A line element carries distributed mass as two endpoint lumps. Split
// it in material coordinates. The coincident free ends share no constraint.
export function cutRod(rod,i,t,book){
 const e=rod.edges[i];
 if(!e||e.cut)return;
 // Keep each new interval at least 0.2 mm long where possible so
 // the constraint at the new free end stays well conditioned.
 const eps=Math.min(.5,.0002/e.len);
 t=Math.max(eps,Math.min(1-eps,t));
 const m=e.mass;
 // The mass moved to the coincident tips takes the interpolated
 // velocity. Its lost kinetic energy is the weighted variance.
 if(book)book.remeshLoss+=.25*m*t*(1-t)*rod.vel[i].distanceToSquared(rod.vel[i+1]);
 const remap=j=>j>i?j+2:j;
 for(const g of [rod.grab,rod.handGrip,rod.otherHandGrip])if(g){
  if(g.index===i&&g.t){
   if(g.t<=t)g.t/=t;
   else{g.index+=2;g.t=(g.t-t)/(1-t);}
  }else g.index=remap(g.index);
 }
 for(const v of [rod.p,rod.prev,rod.vel]){
  const p=v[i].clone().lerp(v[i+1],t);
  v.splice(i+1,0,p,p.clone());
 }
 rod.mass[i]-=m*(1-t)/2;
 rod.mass[i+1]-=m*t/2;
 rod.mass.splice(i+1,0,m*t/2,m*(1-t)/2);
 rod.w.splice(i+1,0,1,1);
 for(let j=i;j<=i+3;j++)if(rod.w[j])rod.w[j]=1/rod.mass[j];
 const arc=rod.arc[i]+e.len*t;
 rod.arc.splice(i+1,0,arc,arc);
 function piece(f){
  const len=e.len*f,iw=1/(m*f*(len**2/12+e.r**2/2));
  return {...e,len,mass:m*f,stretch:e.stretch*f,iw,frame:e.frame.clone(),previous:e.previous.clone(),
   omega:e.omega.clone(),lambda:new Vector3(),kerf:0};
 }
 const first=piece(t),second=piece(1-t);
 if(!e.iw){first.unclampedInertia=first.iw;first.iw=0;}
 delete second.unclampedInertia;
 rod.edges.splice(i,1,first,{...e,cut:true,len:0,mass:0,iw:0,unclampedInertia:0},second);
 for(let k=0;k<2;k++){
  rod.joints.splice(i,0,{rest:new Quaternion(),lambda:new Vector3(),axis:new Vector3()});
  rod.tension?.splice(i,0,{axis:new Vector3(),lower:0,pivot:1,rhs:0,change:0,active:false});
 }
 if(rod.ties)rod.ties=rod.ties.flatMap(tie=>{
  const {a,b,rest}=tie;
  if(Math.min(a,b)===i&&Math.max(a,b)===i+1)
   return [{...tie,a:i,b:i+1,rest:rest*t},{...tie,a:i+2,b:i+3,rest:rest*(1-t)}];
  return [{...tie,a:remap(a),b:remap(b)}];
 });
 rod.onSplit?.(i,t);
 rod.refreshBounds();
 return t;
}

// Subdivide overlapping ellipsoids along their physical centreline. Use
// the same material interval for the rest and current configuration.
export function shortenRow(row,start,end,extent){
 const result={...row,kerf:0};
 for(const k of 'xyz'){
  result['c'+k]+=row['a'+k]*extent*(start+end-1);
  result['a'+k]*=end-start;
 }
 return result;
}

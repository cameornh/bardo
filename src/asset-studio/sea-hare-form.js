import {Vector3 as V} from 'three';

const {sin,cos}=Math;

// Origin at foot level. The neck pivots relative to the sole. Its
// contraction pulls both the oral lobes and sensory tubes towards the
// mantle. Eye spots sit at the tube bases and have no movable eyeballs.
function frame(a){
 const L=a.len,n=new V(a.nx,a.ny,a.nz);
 const f=new V(cos(a.yaw),0,sin(a.yaw));
 f.addScaledVector(n,-f.dot(n)).normalize();
 const z=f.clone().cross(n);
 const tip=f.clone().multiplyScalar(cos(a.neck)).addScaledVector(z,sin(a.neck));
 const side=tip.clone().cross(n);
 const base=new V().copy(a).addScaledVector(n,-.5*a.height);
 const body=(x,y,w=0)=>base.clone().addScaledVector(f,x*L).addScaledVector(n,y*L).addScaledVector(z,w*L);
 const root=body(.136,0);
 const head=(x,y,w=0)=>root.clone().addScaledVector(tip,x*L).addScaledVector(n,y*L).addScaledVector(side,w*L);
 const d=.047+.197*a.reach;
 const lip=head(d+.068,.096-.078*a.reach);
 return {n,f,z,tip,side,body,head,d,lip};
}

export const hareMouth=a=>frame(a).lip;

export function hareParts(a,detail=false){
 const {n,f,z,tip,side,body,head,d,lip}=frame(a);
 const L=a.len,parts=[],r=a.rank;
 const back=[.17+.15*r,.038+.071*(1-r),.022+.024*(1-r)];
 const fold=[.30+.13*r,.079+.093*(1-r),.037+.02*(1-r)];
 const amber=[.49,.236,.092],buff=[.79,.59,.31],soot=[.042,.014,.011];
 function oval(center,l,h,w,color,x=f,b=z,materialId='smooth-hide'){
  parts.push({center,x,y:b.clone().cross(x),z:b,l:l*L,h:h*L,w:w*L,color,materialId});
 }
 function span(p,q,h,w,color,b=z){
  const axis=q.clone().sub(p),l=axis.length()/L;
  if(l<1e-7)return;
  axis.normalize();
  const lateral=b.clone().addScaledVector(axis,-b.dot(axis)).normalize();
  oval(p.clone().lerp(q,.5),l*.5+.55*Math.min(w,h),h,w,color,axis,lateral);
 }
 const wave=.015*sin(a.phase)*a.pace;
 oval(body(-.056,.047),.374+wave,.047,.155,amber);
 oval(body(-.338,.034),.178,.034,.086,fold);
 oval(body(-.075,.17),.292,.169,.189,back);
 parts.at(-1).pattern=-.075;
 oval(body(-.122,.225),.23,.124,.14,fold);
 parts.at(-1).pattern=-.122;
 span(body(.046,.13),head(d,.103),.101,.112,fold,side);
 oval(head(d,.102),.109,.097,.112,fold,tip,side);
 span(head(d,.079),lip,.027,.056,amber,side);
 for(const k of [-1,1]){
  // Low folded swimming flaps form an undulating rim around the back.
  const ridge=(u,y,w)=>body(-.35+.54*u,y,k*w);
  oval(body(-.077,.182,k*.108),.27,.154,.096,fold);
  parts.at(-1).pattern=-.077;
  let last;
  for(let j=0;j<=19;j++){
   const u=j/19,t=sin(Math.PI*u),ripple=sin(13*u+k+a.rank*2);
   const y=.115+.294*t**.72+.024*ripple*t;
   const w=.063+(.06+.029*ripple)*t;
   const rim=ridge(u,y,w);
   if(last){
    span(last.lower,ridge(u,y-.059,w+.009),.052,.027,fold);
    span(last.rim,rim,.014,.017,soot);
    if(detail)span(last.band,ridge(u,y-.020,w+.017),.014,.014,buff);
   }
   last={rim,lower:ridge(u,y-.059,w+.009),band:ridge(u,y-.020,w+.017)};
  }
  // Rolled sensory tubes above, flattened oral tentacles below.
  const reach=a.reach,base=head(d-.035,.171,k*.057);
  const outside=k*(.097+.023*reach*sin(a.phase+.6*k));
  const end=head(d-.075*reach,.223+.116*reach,outside);
  const rim=base.clone().lerp(end,.86);
  span(base,rim,.037,.035,fold,side);
  span(rim,end,.034,.035,soot,side);
  if(detail){
   span(base.clone().lerp(end,.70),rim,.036,.037,buff,side);
   span(base.clone().lerp(end,.50).addScaledVector(tip,.031*L),end.clone().addScaledVector(tip,.027*L),.007,.008,back,side);
  }
  const eye=head(d+.033,.165,k*.079);
  oval(eye,.011,.012,.011,[.014,.006,.003],tip,side,'fauna-eye-gloss');
  const mouth=head(d+.066,.085,k*.063);
  const point=head(d+.086+.072*reach,.10+.031*reach,k*(.087+.059*reach));
  span(mouth,mouth.clone().lerp(point,.82),.033,.041,amber,side);
  span(mouth.clone().lerp(point,.78),point,.029,.028,soot,side);
 }
 return parts;
}

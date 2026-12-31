const {sin,cos,PI}=Math;

// The mandible tips and antennae travel with the head. Compound eyes
// are fixed, so the animal tracks a target by turning its whole head.
export function rovePose(a,L,dy=0){
 const c=cos(a.yaw),s=sin(a.yaw),pitch=sin(a.stride?.pitch??0);
 const point=(u,h,w=0)=>[a.x+L*(c*u-s*w),a.y+dy+L*(h+pitch*u),a.z+L*(s*u+c*w)];
 const weight=a.gazeWeight??0,turn=.65*(a.gazeYaw??0)*weight;
 const tilt=.4*(a.gazePitch??0)*weight-.29;
 const head=(u,h,w=0)=>point(.336+u*cos(turn)-w*sin(turn),h+u*tilt,u*sin(turn)+w*cos(turn));
 return {point,head,turn,jaw:head(.153,-.043)};
}

export function roveShape(a,out,span,dy=0,fine=true){
 const L=a.size*(a.sizeScale??1),{point:p,head,turn,jaw}=rovePose(a,L,dy);
 function line(u,v,r,col,flat=1,rough=.35){
  const q=span(out,...u,...v,L*r,...col,1,.01,0,flat,rough);
  if(q)q.micro=true;
 }
 const k=.8+.44*a.pigment;
 const coal=[.026*k,.018*k,.014*k],brown=[.087*k,.033*k,.014*k],elytra=[.174*k,.055*k,.021*k];
 const leg=[.31*k,.125*k,.037*k],amber=[.46*k,.21*k,.064*k],black=[.007,.005,.004];
 line(p(-.059,0),p(.318,0),.085,coal,.74);
 line(p(.149,.004),p(.328,.005),.092,brown,.84);
 line(head(-.037,.007),head(.119,.004),.09,coal,.81,.28);
 let back=p(-.045,-.01);
 const nodes=a.stride.tail.nodes;
 for(let i=0;i<nodes.length;i++){
  const n=nodes[i],tip=[n.x,n.y+dy,n.z],t=(i+.5)/nodes.length;
  const r=.09+.014*sin(PI*t)-.054*t**3;
  const from=back.map((u,j)=>u+.25*(u-tip[j]));
  const to=tip.map((u,j)=>u+.32*(u-back[j]));
  line(from,to,r,coal,.71);
  if(fine){
   const band=back.map((u,j)=>u*.79+tip[j]*.21);
   band[1]+=.012*L;
   line(from,band,.95*r,brown,.65);
  }
  back=tip;
 }
 for(const side of [-1,1]){
  // Paired short wing cases leave the articulated abdomen exposed.
  line(p(-.068,.016,side*.055),p(.178,.014,side*.047),.059,elytra,1.1,.31);
  if(!fine)continue;
  line(head(.023,.021,.078*side),head(.073,.022,.079*side),.022,black,1,.2);
  const hook=head(.138,-.038,side*.035);
  line(head(.071,-.017,side*.046),hook,.018,brown);
  line(hook,jaw,.01,coal);
  const palp=head(.144,-.015,side*.067);
  line(head(.08,-.027,side*.06),palp,.009,leg);
  line(palp,head(.174,.004,side*.056),.006,amber);
  let base=head(.085,.009,side*.064);
  for(let j=1;j<=11;j++){
   const t=j/11,sweep=.036*sin(a.phase*2+side)+.17*turn;
   const end=head(.085+.3*t,.012+.144*t+.07*sin(PI*t),side*(.064+.227*t+.044*sin(PI*t))+sweep*t);
   line(base,end,.011+.005*t,j<3?leg:brown);
   base=end;
  }
 }
 if(!fine)return;
 for(const f of a.stride.feet){
  const knee=[f.kx,f.ky+dy,f.kz],foot=[f.x,f.y+dy,f.z];
  line([f.hx,f.hy+dy,f.hz],knee,.026,leg);
  line(knee,foot,.015,amber);
  line(foot,[f.x+.052*L*cos(f.yaw),foot[1],f.z+.052*L*sin(f.yaw)],.009,leg);
 }
}

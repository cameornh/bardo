const {cos,sin,PI}=Math;

// The eyes, feelers and paired mandibles all ride on the same turning
// head. Local dimensions are fractions of the individual's body length.
function feedingPose(a,L,dy,neck,drop,nod){
 const c=cos(a.yaw),s=sin(a.yaw),pitch=sin(a.stride?.pitch??0);
 const point=(u,h,w=0)=>[a.x+L*(c*u-s*w),a.y+dy+L*(h+pitch*u),a.z+L*(s*u+c*w)];
 const weight=a.gazeWeight??0,turn=.64*(a.gazeYaw??0)*weight;
 const tilt=nod-.58*(a.gazePitch??0)*weight;
 const head=(u,h,w=0)=>{
  const along=u*cos(tilt)+h*sin(tilt);
  return point(neck+along*cos(turn)-w*sin(turn),h*cos(tilt)-u*sin(tilt)-drop,along*sin(turn)+w*cos(turn));
 };
 return {point,head,turn,jaw:head(.153,-.043)};
}

export const springtailPose=(a,L,dy=0)=>feedingPose(a,L,dy,.349,.012,.34);
export const beetlePose=(a,L,dy=0)=>feedingPose(a,L,dy,.366,.065,.65);

function pen(out,span,L){
 return (u,v,r,col,flat=1,rough=.51)=>{
  const q=span(out,...u,...v,r*L,...col,1,.014,0,flat,rough);
  if(q)q.micro=true;
 };
}

function legs(a,line,L,dy,col,r){
 for(const f of a.stride.feet){
  const knee=[f.kx,f.ky+dy,f.kz],foot=[f.x,f.y+dy,f.z];
  line([f.hx,f.hy+dy,f.hz],knee,r,col);
  line(knee,foot,r*.64,col);
  line(foot,[f.x+.056*L*cos(f.yaw),foot[1],f.z+.056*L*sin(f.yaw)],r*.4,col);
 }
}

export function springtailShape(a,out,span,dy=0,fine=true){
 const L=a.size*(a.sizeScale??1),{point:p,head,jaw}=springtailPose(a,L,dy);
 const line=pen(out,span,L),k=.76+.56*a.pigment;
 const slate=[.049*k,.074*k,.105*k],blue=[.067*k,.101*k,.139*k],ink=[.009,.013,.018];
 const grey=[.155*k,.195*k,.233*k];
 // Short setae stand irregularly around the shoulders of each segment.
 function segment(from,to,r,i){
  const inner=from.map((v,j)=>v+.47*(v-to[j]));
  const outer=to.map((v,j)=>v+.47*(v-from[j]));
  line(inner,outer,r,slate,.83,.69);
  if(!fine)return;
  const yaw=Math.atan2(from[2]-to[2],from[0]-to[0]);
  const offset=(t,h,w)=>[from[0]+L*(t*cos(yaw)-w*sin(yaw)),from[1]+L*h,from[2]+L*(t*sin(yaw)+w*cos(yaw))];
  for(const side of [-1,1]){
   line(offset(.01,.042,side*r*.42),offset(-.075,.047,side*r*.41),.51*r,blue,.85,.69);
   for(let j=0;j<5;j++){
    const angle=.36*j+.12+.09*sin(7*i+side+2*j);
    const h=.83*r*cos(angle),w=side*r*sin(angle);
    line(offset(-.035,h*.94,w*.94),offset(-.062-.022*cos(8*i+4*j),h*1.28,w*1.19),.0026,grey);
   }
  }
 }
 for(let i=0;i<3;i++)segment(p(.3-.1*i,0),p(.2-.1*i,0),.113+.009*i,i);
 let prev=p(0,0);
 for(const [j,q] of a.stride.tail.nodes.entries()){
  const end=[q.x,q.y+dy,q.z];
  segment(prev,end,1.22*q.r/L,j+3);
  prev=end;
 }
 line(head(-.098,.004),head(.113,0),.113,slate,.92,.64);
 if(!fine)return;
 for(const side of [-1,1]){
  line(head(.012,.039,.10*side),head(.057,.033,.096*side),.022,ink,1,.29);
  line(head(.064,-.015,side*.045),jaw,.024,blue);
  let root=head(.042,.052,side*.06);
  for(let j=1;j<=4;j++){
   const t=j/4;
   const end=head(.042+.19*t,.052+.115*t+.034*sin(PI*t),side*(.06+.123*t));
   line(root,end,.028-.002*j,blue,.97,.56);
   root=end;
  }
 }
 legs(a,line,L,dy,grey,.024);
}

export function carrionShape(a,out,span,dy=0,fine=true){
 const L=a.size*(a.sizeScale??1),{point:p,head,jaw}=beetlePose(a,L,dy);
 const line=pen(out,span,L),k=.83+.29*a.pigment;
 const black=[.014*k,.011*k,.009*k],shield=[.027*k,.025*k,.024*k];
 const leg=[.054*k,.034*k,.022*k],straw=[.84*k,(.54+.14*a.pigment)*k,.122*k];
 line(p(-.44,-.035),p(.263,-.041),.244,black,.59);
 line(head(-.083,.012),head(.113,0),.119,black,.8,.37);
 for(const side of [-1,1]){
  // Paired forewings curve down at the outer margin. Narrow raised
  // longitudinal ribs share the wing case material.
  line(p(-.46,.007,side*.121),p(.18,.014,side*.122),.166,shield,.78,.38);
  if(fine)for(let i=0;i<4;i++){
   const v=(i-1.5)*.45;
   const ridge=t=>p(-.14+.412*t,.011+.0045*t+.13*Math.sqrt((1-t*t)*(1-v*v)),
    side*(.122+.166*v*Math.sqrt(1-t*t)));
   let prev=ridge(-.91);
   for(let j=1;j<=8;j++){
    const end=ridge(-.91+.22*j);
    line(prev,end,.009,shield,.89,.38);
    prev=end;
   }
  }
 }
 // A broad ochre collar with a dark central patch and flared corners.
 line(p(.058,.038),p(.323,.018),.236,straw,.49,.44);
 line(p(.109,.112),p(.284,.098),.122,black,.416,.43);
 if(!fine)return;
 for(const side of [-1,1]){
  line(head(.018,.022,.105*side),head(.07,.022,.102*side),.026,black,1,.2);
  const hook=head(.136,-.021,.041*side);
  line(head(.046,0,.061*side),hook,.022,leg);
  line(hook,jaw,.011,black);
  let base=head(.051,.016,.084*side);
  for(let i=1;i<=11;i++){
   const t=i/11;
   const end=head(.051+.178*t-.065*t*t,.016+.202*t+.066*sin(PI*t),side*(.084+.296*t));
   line(base,end,i<8?.011:.016+.009*sin(PI*(i-7)/5),i<8?leg:shield);
   base=end;
  }
 }
 legs(a,line,L,dy,leg,.033);
}

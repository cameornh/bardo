const {sin,cos,atan2}=Math;

// The eyes are fixed to the head. Steering the head moves the mandibles
// and antenna bases, including when the feet have yet to turn the trunk.
export function earwigPose(a,L,dy=0){
 const c=cos(a.yaw),s=sin(a.yaw),pitch=sin(a.stride?.pitch??0);
 const point=(u,h,w=0)=>[a.x+L*(c*u-s*w),a.y+dy+L*(h+pitch*u),a.z+L*(s*u+c*w)];
 const weight=a.gazeWeight??0,turn=.57*(a.gazeYaw??0)*weight;
 const tilt=.43*(a.gazePitch??0)*weight-.27;
 const head=(u,h,w=0)=>point(.228+u*cos(turn)-w*sin(turn),h+u*tilt,u*sin(turn)+w*cos(turn));
 return {point,head,turn,jaw:head(.159,-.044)};
}

export function earwigShape(a,out,span,dy=0,fine=true){
 const L=a.size*(a.sizeScale??1),{point:p,head,turn,jaw}=earwigPose(a,L,dy);
 const line=(u,v,r,col,h=1,rough=.34)=>span(out,...u,...v,L*r,...col,1,.014,0,h,rough);
 const k=.69+.62*a.pigment;
 const shell=[.045*k,.023*k,.013*k],copper=[.118*k,.046*k,.017*k],edge=[.021*k,.012*k,.009*k];
 const straw=[.617*k,.325*k,.073*k],joint=[.35*k,.144*k,.032*k],black=[.012,.007,.004];
 // Exposed plates down the back, without wing cases.
 line(p(-.065,0),p(.277,0),.077,edge,.68);
 line(head(-.009,.006),head(.126,.003),.075,shell,.77);
 for(let i=0;i<3;i++){
  const u=.186-.096*i;
  line(p(u-.059,.004),p(u+.051,.006),.081,i?shell:copper,.71);
 }
 let back=p(-.048,-.01),angle=a.yaw;
 const nodes=a.stride.tail.nodes;
 for(let i=0;i<nodes.length;i++){
  const q=nodes[i],v=[q.x,q.y+dy,q.z],r=.076+.02*sin(Math.PI*(i+.5)/nodes.length);
  angle=atan2(back[2]-v[2],back[0]-v[0]);
  const forward=back.map((value,k)=>value+.32*(value-v[k]));
  const rear=v.map((value,k)=>value+.32*(value-back[k]));
  line(forward,rear,r,i===nodes.length-1?shell:edge,.68);
  if(fine){
   // A gently domed tergite overlaps the flexible joint behind it.
   const u=[back[0],back[1]+.018*L,back[2]];
   line(u,[rear[0],rear[1]+.012*L,rear[2]],r*1.02,shell,.58);
  }
  back=v;
 }
 // The terminal plate carries either curved asymmetric hooks or a
 // straighter, narrow pair. The whole pair follows the final link.
 const tail=(u,h,w)=>[back[0]-L*(u*cos(angle)+w*sin(angle)),back[1]+h*L,back[2]+L*(w*cos(angle)-u*sin(angle))];
 for(const side of [-1,1]){
  const arc=a.curved?(side>0?.091:.075):.052;
  const end=a.curved?(side>0?.174:.15):.177;
  let last=tail(-.018,0,.046*side);
  for(let j=1;j<=6;j++){
   const t=j/6;
   const w=.049*(1-t)+.009*t+(arc-.03)*sin(t*Math.PI);
   const tip=tail(end*t,.021*t+.037*t*t,side*w);
   line(last,tip,.033-.026*t,j<=2?copper:shell);
   last=tip;
  }
  if(!fine)continue;
  line(head(.051,.031,.066*side),head(.085,.027,.068*side),.021,black,1,.2);
  line(head(.106,-.021,.04*side),jaw,.016,copper);
  const palp=head(.156,.012,.046*side);
  line(head(.092,-.023,.046*side),palp,.011,joint);
  line(palp,head(.188,.035,.059*side),.007,straw);
  let base=head(.101,.015,.05*side);
  const sweep=turn*.19+.038*sin(3*a.phase+side);
  for(let j=1;j<=12;j++){
   const t=j/12;
   const tip=head(.101+.35*t,.016+.094*t+.09*sin(2.63*t),(.05+.33*t**1.28)*side+t*sweep);
   line(base,tip,.014-.0065*t,j<3?joint:j===10?straw:shell);
   base=tip;
  }
 }
 if(!fine)return;
 for(const f of a.stride.feet){
  const knee=[f.kx,f.ky+dy,f.kz],foot=[f.x,f.y+dy,f.z];
  line([f.hx,f.hy+dy,f.hz],knee,.022,straw);
  line(knee,foot,.013,straw);
  line(foot,[f.x+.044*L*cos(f.yaw),foot[1],f.z+.044*L*sin(f.yaw)],.009,joint);
 }
}

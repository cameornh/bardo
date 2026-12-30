const {cos,sin}=Math;

// Flat head with two fixed pairs of eyes. The feeding fans and antennae
// turn with the head. World coordinates serve drawing, probing and touch.
export function amphipodPose(a,dy=0){
 const L=a.len*a.sizeScale,c=cos(a.yaw),s=sin(a.yaw),pitch=sin(a.stride.pitch);
 const point=(u,h,w=0)=>[a.x+L*(u*c-w*s),a.y+dy+L*(h+pitch*u),a.z+L*(u*s+w*c)];
 const yaw=.42*(a.gazeYaw??0)*(a.gazeWeight??0),tilt=.37*(a.gazePitch??0)*(a.gazeWeight??0);
 const head=(u,h,v=0)=>point(.237+u*cos(yaw)-v*sin(yaw),h+tilt*u,v*cos(yaw)+u*sin(yaw));
 const mouth=head(.188,-.082);
 return {L,point,head,mouth};
}

const amber=[.49,.272,.116],pearl=[.84,.672,.404],honey=[.66,.413,.177];
export function amphipodShape(a,out,span,dy=0,fine=true,visibility=1){
 const {L,point:p,head,mouth}=amphipodPose(a,dy);
 const line=(u,v,r,col,h=1,rough=.43,trans=.12)=>{
  const e=span(out,...u,...v,L*r,...col,visibility,.014,a.ashore?0:1,h,rough,0,trans);
  if(e)e.micro=e.bedAligned=true;
 };
 line(p(-.264,-.027),p(.29,0),.092,honey,1.44);
 line(head(.003,.008),head(.218,-.032),.096,[.791,.546,.243],1.21);
 let base=p(-.245,-.035);
 for(const q of a.stride.tail.nodes){
  const next=[q.x,q.y+dy,q.z];
  line(base,next,q.r/L,amber,1.22);
  base=next;
 }
 if(!fine)return;
 for(let i=-3;i<=3;i++){
  const u=.076*i,h=.024-.006*i*i,plate=1-.035*i*i;
  line(p(u-.016,h,-.03),p(u+.016,h,.03),.075,[.614+.032*i,.357+.026*i,.146+.012*i],1.78*plate);
  for(const side of [-1,1]){
   line(p(u+.014,h+.082,.049*side),p(u-.024,h-.081,.094*side),
    .048*plate,[.636+.043*i,.384+.026*i,.164+.012*i],.84);
  }
 }
 for(const side of [-1,1]){
  for(const level of [1,-1]){
   const u=level>0?.119:.17,h=level>0?.04:-.067;
   line(head(u-.017,h,.088*side),head(u+.016,h,.089*side),.021,[.027,.012,.007],1,.27,0);
   const length=level>0?.223:.328;
   const end=.134*side+.038*sin(a.gait*1.6+side);
   const joint=head(.216+.34*length,.089*level,.113*side);
   line(head(.18,.036*level,.056*side),joint,.014,honey);
   const tip=head(.21+length,.093*level+.05,end);
   line(joint,tip,.006,pearl);
   line(tip,head(.26+length,.115*level+.05,end+.019*side),.0034,pearl);
   const wave=sin(a.gait+level*.68);
   const elbow=head(.129+.037*level,-.119+.02*level,(.119+.017*level)*side);
   const wrist=head(.214+.053*wave,-.141+.024*level,(.132+.013*level)*side);
   line(head(.086,-.054,.065*side),elbow,.018,amber);
   line(elbow,wrist,.014,honey);
   for(let i=-1;i<=1;i++)line(wrist,head(.258+.083*wave+.031*i,-.064+.026*i,side*(.086-.026*i)),.006,pearl);
  }
  line(head(.11,-.087,.052*side),mouth,.018,honey);
 }
 for(const f of a.stride.feet){
  const knee=[f.kx,f.ky+dy,f.kz];
  line([f.hx,f.hy+dy,f.hz],knee,.018,honey);
  line(knee,[f.x,f.y+dy,f.z],.011,pearl);
 }
}

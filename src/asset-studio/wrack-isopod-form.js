const {sin,cos}=Math;

// The short head swivels below the leading plate. The compound eyes are
// fixed to it. The second antennae turn with it and sweep toward the cue.
export function isopodPose(a,L,dy=0){
 const c=cos(a.yaw),s=sin(a.yaw),pitch=sin(a.stride?.pitch??0);
 const point=(u,h,w=0)=>[a.x+L*(c*u-s*w),a.y+dy+L*(h+u*pitch),a.z+L*(s*u+c*w)];
 const turn=.34*(a.gazeYaw??0)*(a.gazeWeight??0),ct=cos(turn),st=sin(turn);
 const head=(u,h,w=0)=>point(.328+u*ct-w*st,h+u*((a.gazePitch??0)*.28-.25),u*st+w*ct);
 const jaw=head(.155,-.092);
 return {point,head,turn,jaw};
}

// Drawing and touch use the same overlapping transverse plates, limbs
// and feelers. Only drawing at a distance may omit the finer geometry.
export function isopodShape(a,out,span,dy=0,fine=true){
 const L=a.size*(a.sizeScale??1),{point:p,head,turn,jaw}=isopodPose(a,L,dy);
 const line=(u,v,r,col,h=1,rough=.53)=>span(out,...u,...v,L*r,...col,1,.012,0,h,rough);
 const tint=a.pigment,k=.72+.43*tint;
 const sand=[.63*k,.524*k,.356*k],shell=[.324*k,.276*k,.186*k],slate=[.154*k,.126*k,.086*k];
 const limb=[.608*k,.456*k,.297*k],fleck=[.244*k,.214*k,.151*k];
 line(p(-.354,0),p(.254,0),.186,shell,.61);
 line(head(.077,.014,-.146),head(.077,.014,.146),.084,slate,1.26);
 if(!fine)return;
 // The last four plates narrow towards the tucked hind end.
 for(let i=0;i<11;i++){
  const u=i<7?.29-.09*i:-.313-.05*(i-7);
  const arch=1-2.24*(u+.021)**2,w=.204*arch,r=i<7?.064:.041;
  const h=.026*arch;
  line(p(u,h,-w),p(u,h,w),r,shell,.108*arch/r);
  for(const side of [-1,1]){
   line(p(u+.009,h+.011,w*.63*side),p(u-.039,-.045,w*1.16*side),r*.79,sand,1.15);
   if(i<7){
    const band=.42+.073*sin(i*3+7*tint);
    line(p(u-.019,h+.104*arch,w*band*side),p(u+.026,h+.099*arch,w*(band+.15)*side),.024,fleck,.8);
   }
  }
 }
 for(const side of [-1,1]){
  line(head(.075,.08,.145*side),head(.113,.074,.142*side),.036,[.012,.008,.005],1,.28);
  const bend=head(.218,.108,.154*side+.06*turn);
  const spread=.233*side+.145*turn+.024*sin(2*a.phase+side);
  const tip=head(.337,.116,spread);
  line(head(.127,.043,.092*side),bend,.021,sand);
  line(bend,tip,.013,limb);
  line(tip,head(.39,.093,spread+.029*side),.009,slate);
  line(head(.089,-.041,.049*side),jaw,.019,limb);
 }
 for(const f of a.stride?.feet??[]){
  const knee=[f.kx,f.ky+dy,f.kz],foot=[f.x,f.y+dy,f.z];
  line([f.hx,f.hy+dy,f.hz],knee,.024,limb);
  line(knee,foot,.014,sand);
  line(foot,[f.x+.036*L*cos(f.yaw),foot[1],f.z+.036*L*sin(f.yaw)],.009,slate);
 }
}

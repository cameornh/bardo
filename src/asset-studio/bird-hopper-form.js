// One posed axis for drawing, reach and contact. Coordinates in 48ths
// of body length. The eyes and antennae move with the head capsule.
const {sin,cos}=Math;
export function birdHopperPose(a,length,dy=0,feeding=a.feeding){
 const c=cos(a.yaw),s=sin(a.yaw),k=length/48,pitch=sin(a.stride?.pitch??0);
 const turn=.55*(a.gazeYaw??0)*(a.gazeWeight??0);
 const nod=feeding?-.39:.36*(a.gazePitch??0)*(a.gazeWeight??0);
 const point=(x,y,z=0)=>[a.x+k*(c*x-s*z),a.y+dy+k*(y+x*pitch),a.z+k*(s*x+c*z)];
 const head=(x,y,z=0)=>point(11+x*cos(turn)-z*sin(turn),y+x*nod,x*sin(turn)+z*cos(turn));
 const b=a.stride?.wings;
 const spread=a.adult&&b?Math.min(1,b.amplitude*1.55):0;
 const stroke=spread*(.23+.72*sin(b?.phase??0));
 function wing(side,t,chord=0){
  const sweep=spread*1.24;
  const span=(a.adult?33:13)*t;
  return point(7-span*cos(sweep)+chord*sin(sweep),4.19-t*2.36+span*sin(stroke),
   side*(3.04-t*1.97+span*sin(sweep)*cos(stroke)+chord*cos(sweep)));
 }
 return {point,head,mouth:head(7.1,-4),wing,spread};
}

export function drawBirdHopper(a,length,dy,distance,out,span){
 const {point,head,mouth,wing,spread}=birdHopperPose(a,length,dy);
 const k=length/48;
 const line=(p,q,r,col,flat=1,rough=.51,trans=0)=>span(out,...p,...q,k*r,...col,1,.025,0,flat,rough,0,trans);
 const adult=a.adult,detail=distance<2.8;
 const tawny=[.49,.263,.080],chestnut=[.214,.091,.029],ink=[.066,.033,.015],buff=[.82,.625,.258];
 const coat=adult?tawny:[.234,.398,.070],edge=adult?buff:[.586,.691,.208];
 const flank=adult?chestnut:[.105,.205,.032],wingCase=adult?[.334,.176,.072]:coat;
 line(point(-20,-.9),point(4,.1),4.5,flank,.94);
 line(point(-12,-.8),point(9,0),4.85,coat,1.05);
 line(point(1,.74),point(12,.82),5.28,coat);
 line(head(-1,1),head(8,1.1),4.26,coat,1.26);
 line(head(3,-.75),mouth,3.15,edge);
 for(const side of [-1,1]){
  const w=(t,chord)=>wing(side,t,chord);
  line(w(0),w(1),3.03,wingCase,.69);
  line(w(.03,-1.3),w(.92,-.3),1.7,edge,.47);
  if(spread>.04){
   // The broad pleated hindwing opens behind the narrow forewing.
   for(let i=1;i<=5;i++){
    const end=w(.97-.071*i,-3.08*i*spread);
    line(w(.046),end,2.85*spread,[.68,.515,.226],.093,.35,.62);
    if(detail)line(w(.046),end,.18,chestnut);
   }
  }
  if(!detail)continue;
  line(head(1.12,2.8,side*3.76),head(4.88,.57,side*4.23),1.88,[.041,.016,.006],1.08,.26);
  line(head(3.22,-.35,side*3.85),head(6.62,-2.6,side*3.06),.6,edge);
  line(head(4.51,-.65,side*3.57),head(5.95,-3.24,side*2.82),.38,flank);
  line(head(4.91,-2.93,side*2.65),head(7.49,-4.8,side*1.98),.49,flank);
  line(head(1.65,-.78,side*4),head(3.92,-3.77,side*2.9),.72,flank);
  line(head(4.93,2.12,side*2.13),head(11.6,6.6,side*4.1),.35,chestnut);
  line(head(11.6,6.6,side*4.1),head(19.8,9.05,side*5.8),.232,ink);
  line(point(2,.75,side*4.87),point(11,.58,side*4.96),1.26,ink,.8);
  line(point(8,1.85,side*5.18),point(11,2.26,side*4.49),.65,flank,.72);
  line(point(3,2.1,side*4.71),point(11,1.97,side*4.91),.69,edge,.84);
  if(adult){
   // Broken pigment bars on the same moving forewing.
   for(const [t,b,r] of [[.14,1.25,.87],[.23,.16,.92],[.35,1.43,.77],[.39,.14,1.34],
    [.54,1.36,.85],[.62,-.74,.98],[.71,.83,.71],[.79,-.14,.57]]){
    const spot=u=>{
     const p=w(u,b);
     const cap=Math.sqrt(Math.max(0,1-((2*t-1)/1.1)**2-(b/3.05)**2));
     p[1]+=k*2.09*cap;
     return p;
    };
    line(spot(t-.029),spot(t+.036),r,ink,.44);
   }
  }
 }
 if(detail){
  line(head(-.04,5.87),head(6,6.04),1.04,edge,.56);
  line(point(1,6.13),point(12,6.09),1.09,edge,.59);
  if(spread<.05)line(point(a.adult?-20:-6,3.96),point(3,5.8),1.05,edge,.43);
 }
 for(const f of a.stride?.feet??[]){
  const hip=[f.hx,f.hy+dy,f.hz],knee=[f.kx,f.ky+dy,f.kz],foot=[f.x,f.y+dy,f.z];
  line(hip,knee,f.extensor?2.36:.81,coat,f.extensor?1.22:1);
  line(knee,foot,f.extensor?.86:.55,f.extensor&&adult?[.56,.101,.028]:flank);
  if(!detail)continue;
  if(f.extensor){
   const leg=t=>hip.map((x,i)=>x+t*(knee[i]-x));
   line(leg(.03),leg(.58),2.53,coat,1.19);
   line(leg(.44),leg(.58),2.39,flank,1.24);
   line(leg(.68),leg(.8),1.97,flank,1.31);
   line(leg(.81),knee,1.52,edge);
   for(const t of [.2,.37,.54,.71]){
    const q=knee.map((x,i)=>x+t*(foot[i]-x));
    line(q,[q[0]-2.08*k*cos(a.yaw),q[1]+1.62*k,q[2]-2.08*k*sin(a.yaw)],.22,chestnut);
   }
   line(leg(.94),knee,1.05,ink);
  }
  line(foot,[foot[0]+k*3.46*cos(a.yaw),foot[1],foot[2]+k*3.46*sin(a.yaw)],.59,flank);
  const toe=[foot[0]+k*3.31*cos(a.yaw),foot[1],foot[2]+k*3.31*sin(a.yaw)];
  line(toe,[toe[0]+k*1.75*cos(a.yaw),toe[1]-.22*k,toe[2]+k*1.75*sin(a.yaw)],.4,ink);
 }
}

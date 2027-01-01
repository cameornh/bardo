import {arrowFrame,arrowLimbs,shrimpSpine} from './arrow-shrimp.js';

// The abdomen, stalks and walking legs all use the solved posture. Only
// the thin shell edges, paddle fringes and feelers drop out with distance.
export function drawArrow(a,out,density,close,segment,oval){
 const first=out.length,L=a.len*a.sizeScale,at=arrowFrame(a),r=a.arrow,nodes=shrimpSpine(a,at);
 const {sin,cos}=Math,s=sin(a.yaw),c=cos(a.yaw);
 const pink=r.sifter;
 const shell=a.color,edge=a.accent,iris=[.032,.026,.014],grain=[.27,.17,.048];
 const stick=(p,q,w,col=shell,d=.88,flat=1,t=.3)=>
  segment(out,p.x,p.y,p.z,q.x,q.y,q.z,w*L,...col,density*d,.12,1,flat,.2,0,t,.002);
 const bead=(p,w,col,rough=.21)=>
  oval(out,p.x,p.y,p.z,w*L,0,0,0,w*L,0,1,...col,density,.09,1,rough,0,0,.002);
 const shift=(p,v)=>({x:p.x-L*s*v,y:p.y,z:p.z+L*c*v});
 const lerp=(p,q,t)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t});
 // Overlapping abdominal shields and the longer, laterally compressed head.
 for(let i=1;i<=8;i++){
  const p=nodes[i-1],q=nodes[i],w=(p.r+q.r)*.5;
  const u=lerp(p,q,i===7?-.18:-.13),v=lerp(p,q,1.14);
  stick(u,v,w*.82,shell,.86,1.28,.36);
  if(pink&&i===4)for(const side of [-1,1])
   bead(shift(lerp(p,q,.5),w*.81*side),.014,[.125,.044,.033]);
  if(!close)continue;
  for(const side of [-1,1]){
   const flank=shift(lerp(p,q,.46),w*.764*side);
   stick(shift(lerp(p,q,.02),w*.705*side),flank,.0043,edge,.81,.76,.15);
   stick(flank,shift(lerp(p,q,.96),w*.731*side),.0036,edge,.81,.72,.15);
   bead(shift(lerp(p,q,.62),w*.827*side),.0029,grain);
  }
 }
 const base=nodes[8],bend=nodes[9],tip=nodes[10];
 // Fine toothed lower edge and slightly upswept, needle-like tip.
 for(let i=0;i<5;i++)stick(lerp(base,bend,i/5-.05),lerp(base,bend,(i+1)/5+.044),.013-i*.00175,shell,.93,1.13);
 stick(lerp(base,bend,.96),lerp(bend,tip,.61),.0047,edge);
 stick(lerp(bend,tip,.49),tip,.0022,edge);
 if(close&&!pink)for(let i=0;i<10;i++){
  const u=i*.021;
  stick(at(.182+u,-.002+u*.06),at(.197+u,-.012+u*.08),.0022,edge,.78);
 }
 // Thin tail fan spreads on the power stroke.
 const fan=.36+.64/(1+Math.exp(-r.tail[5].rate*.48));
 for(let j=-2;j<=2;j++)stick(nodes[1],shift(lerp(nodes[1],nodes[0],1.4-.081*Math.abs(j)),(pink?.037:.017)*j*fan),
   pink?.022:.012,j?edge:shell,.73,.38,.44);
 for(const side of [-1,1]){
  const e=r.eyes[side===1?1:0],eye=at((pink?.158:.128)+.03*cos(e.pan),(pink?.046:.029)+.021*sin(e.tilt),side*((pink?.041:.029)+.027*sin(e.pan)));
  const stalk=at(.104,.012,.014*side);
  stick(stalk,lerp(stalk,eye,.68),.01,edge);
  bead(eye,.017,iris,.12);
  if(!close)continue;
  stick(at(.132,-.011,.01*side),at(.205,-.022,.039*side),.0075,edge,.67,.61);
  const mid=at(.281,-.035,.058*side);
  stick(at(.167,-.013,.029*side),mid,.0028,edge,.82);
  if(pink){
   let last=mid;
   for(let j=1;j<=6;j++){
    const t=j/6,end=at(.281+.64*t-.18*t*t,-.035+.13*t-.07*t*t,side*(.058+.23*t*t));
    stick(last,end,.0027-.0015*t,edge,.7);last=end;
   }
   for(let j=0;j<6;j++){
    const p=lerp(base,bend,.19+.129*j);
    stick(p,{...p,x:p.x+.014*c*L,y:p.y+.016*L,z:p.z+.014*s*L},.003,edge);
   }
  }else stick(mid,at(.442,-.088,.089*side),.0018,edge,.73);
  stick(at(.157,.01,.014*side),at(.32,.052,.044*side),.0018,edge,.79);
  for(let i=0;i<5;i++){
   const root=shift(nodes[6-i],.019*side);
   const phase=r.beat-i*1.04;
   const sweep=.058*sin(phase)*r.effort,travel=pink?L*sweep:sweep;
   const offset=at(-.029-(r.row?0:sweep),-.064,.013*side);
   const end={x:root.x+offset.x-a.x-travel*(r.row?.x??0),
    y:root.y+offset.y-a.y-travel*(r.row?.y??0),z:root.z+offset.z-a.z-travel*(r.row?.z??0)};
   stick(root,end,.01,edge,.65,cos(phase)>0?1:.45,.43);
  }
 }
 if(close)arrowLimbs(a,(hip,knee,foot,i,side)=>{
  stick(hip,knee,.0056,shell);
  stick(knee,foot,.0037,edge);
  if(i>=3)stick(shift(lerp(knee,foot,.74),side*.008),foot,.0034,edge);
 });
 // Millimetre-scale parts use the ellipsoid gradient for lighting.
 for(let i=first;i<out.length;i++)out[i].micro=true;
}

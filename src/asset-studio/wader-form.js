import {throatPoint,throatRadius} from './wader-neck.js';
import {birdMaterials} from './organism-materials.js';

const white=[.92,.916,.885],ink=[.022,.021,.024],gold=[.97,.59,.039];
const up=[0,1,0],zero=[0,0,0,0];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const add=(a,b,k)=>a.map((x,i)=>x+k*b[i]);
const lerp=(a,b,t)=>add(a,sub(b,a),t);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=v=>{const length=Math.sqrt(dot(v,v));return v.map(x=>x/length);};

// The stated length includes the bill. Keep that empty reach out of
// the torso for both physical contact and drawing.
export function waderTrunk(p,body,link){
 link('breast',10,body(.222,.023,0),body(-.295,.02,0),p.keel,p.width);
 link('crop',3,body(.222,.053,0),body(-.058,-.008,0),.086,.079);
 link('tail',10,body(-.137,.018,0),body(-p.tailLength,.044,0),.021,.059);
}

// A shaft follows its two actual endpoints. Use the same sections as
// beach birds for tapered vanes, mandibles, rounded joints and long legs.
// Their ray tests also serve the pointer, including the gaps between toes.
export function drawWader(a,p,L,body,face,tip,neck,wing,out,oval,options){
 const {density,full,mid,detail,gape,day}=options;
 const {feather,bill,leg,eye}={...birdMaterials,...options.materials};
 const rig=a.bipedRig,spread=rig?.spread??(a.airborne?1:0);
 const forward=[Math.cos(a.yaw),0,Math.sin(a.yaw)],side=[-forward[2],0,forward[0]];
 const normal=unit(sub(face(0,1,0),face(0,0,0)));
 // Stable ordinals within each tract. Opening a bill or folding a
 // wing must never reshuffle the down covering another part.
 const tracts={};
 function dress(row,name){
  const ordinal=tracts[name]??0;
  tracts[name]=ordinal+1;
  row.down={L,ordinal,rank:a.rank??.5};
 }
 function link(name,type,A,B,h,w,tint=white,material=feather,guide=up,opacity=1){
  const axis=sub(B,A),len=Math.hypot(...axis);
  if(len<1e-7||opacity<.002)return;
  const u=axis.map(x=>x/len);
  if(Math.abs(dot(u,guide))>.999)guide=Math.abs(u[1])<.9?up:side;
  const v=unit(add(guide,u,-dot(u,guide)));
  const row=oval(out,...lerp(A,B,.5),...axis.map(x=>.5*x),...v.map(x=>L*h*x),w/h,
   ...tint,density*opacity,.057,0,material===eye?.12:material===feather?.56:.29);
  if(!row)return;
  row.bird={name,tag:[type,-1,0,-9],frame:zero,pose:zero};
  row.materialId=material;
  row.proceduralPigment=type===10;
  if(material===feather)dress(row,name);
  row.micro=true;
  return row;
 }
 // Thin quills turn in the plane of their tract. Overlap the vanes
 // around the bend so the fine tip grows out of a broader root.
 function spray(name,start,mid,end,r,guide){
  const elbow=lerp(lerp(start,mid,.5),lerp(mid,end,.5),.5);
  link(name,10,start,lerp(elbow,end,.29),r,r*.63,white,feather,guide,detail);
  link(name,10,lerp(start,elbow,.67),end,.51*r,.36*r,white,feather,guide,detail);
 }
 // The rising rump tapers into the tail. The neck starts inside the crop.
 waderTrunk(p,body,link);
 const {start,d,length,offset}=neck;
 const row=oval(out,...add(start,d,.5),...d.map(x=>.625*x),...neck.side.map(x=>.16*L*x),
  .079/.16,...white,density,.057,0,.52);
 if(row){
  row.bird={name:'throat',tag:[offset/L,length/L,0,-11.75],frame:zero,pose:zero};
  row.materialId=feather;row.micro=true;
  dress(row,'throat');
 }
 // A shallow crown and narrowing cheeks lead into the bare yellow lores.
 const r=p.head;
 link('crown',10,face(-1.41*r,0,0),face(1.37*r,0,0),.83*r,.84*r,white,feather,normal);
 const hinge=face(.017,-.006,0);
 link('bill',2,hinge,face(...tip,0),.0092,.0082,ink,bill,normal);
 const angle=.36*gape,run=tip[0]-.017;
 if(mid)link('bill',2,face(.017,-.012,0),face(.017+run*Math.cos(angle),-.012-run*Math.sin(angle),0),
  .0064,.0075,ink,bill,normal);
 // A seasonal feather envelope on the crown, chest and scapulars.
 const summer=Math.max(0,Math.cos(2*Math.PI*((day??155)-138)/365));
 const plume=(.26+.74*summer)*(1-.68*spread);
 for(const s of [-1,1]){
  if(full){
   const x=.27*r,y=.14*r,z=s*.79*r;
   link('lore',2,face(x-.012,y,z),face(.066,-.006,s*.005),.010,.0063,gold,bill,normal);
   link('iris',3,face(x-.009,y,z),face(x+.009,y,z),.009,.005,[.98,.73,.105],eye,normal);
   link('pupil',3,face(x-.0055,y,z+s*.0035),face(x+.0055,y,z+s*.0035),.0055,.003,[.005,.005,.006],eye,normal);
  }
  if(detail>.002)for(let i=0;i<9;i++){
   const f=i/8,t=.84+.17*Math.sin(3.8*i+s);
   spray('crest',face(-.007,.029-.013*f,.023*f*s),
    face(-.063,.054-.027*f,s*.027*f),
    face(-.055-plume*t*(.058+.031*f),.019+plume*(.013-.058*f),s*(.007+.025*f)),
    .0056,normal);
  }
  if(spread<.35){
   link('fold',10,body(.145,.027,s*.054),body(-.359,.041,s*.022),.073,.047,
    white,feather,up,1-spread/.35);
   if(detail>.002)for(let i=0;i<7;i++){
    const t=i/6,edge=Math.sin(t*Math.PI),height=.085-.113*t;
    const w=.079+.024*edge;
    link('covert',10,body(.112-.028*t,height,s*(w-.031)),
     body(-.117-.064*edge,height-.009,s*w),.021,.012,white,feather,up,detail);
    link('quill',10,body(-.028,height,s*(w-.012)),
     body(-.346+.079*t,.047-.061*t,s*(.046+.026*edge)),.022,.011,white,feather,up,detail);
   }
  }
  if(spread>.02){
   const {sh,wrist,tip:end}=wing(s);
   const root=body(...sh),wristPt=body(...wrist),ext=body(...end);
   // A continuous leading edge rounds the carpal joint. Carry each
   // overlapping vane in its local plane, including on the upstroke.
   function edge(t){
    const u=Math.max(0,Math.min(1,(t-.32)/.36));
    const inner=lerp(root,wristPt,2*t),outer=lerp(wristPt,ext,2*t-1);
    return lerp(inner,outer,u*u*(3-2*u));
   }
   const n=detail>.002?20:12;
   const width=p.chord*spread;
   for(let i=0;i<n;i++){
    const t=(i+.5)/n,v=Math.max(0,2*t-1);
    const axis=unit(sub(edge(t+.01),edge(t-.01)));
    const reach=width*(1.19+.21*Math.sin(Math.PI*t)-.84*v**3);
    const shaft=edge(t-.19*v*v);
    const leading=add(shaft,forward,width*L*(.53-.27*v*v));
    const trailing=add(edge(t),forward,-L*reach);
    const radius=(1.19-.19*v)*spread/n+.006;
    link(v?'primary':'secondary',10,leading,trailing,radius,.009,white,feather,axis);
    if(detail>.002)link(v?'hand':'arm',10,leading,lerp(leading,trailing,.71),radius*1.14,
     .023-.014*v,white,feather,axis,detail);
   }
  }
  if(detail>.002)for(let i=0;i<9;i++){
   const t=i/8,ripple=.014*Math.sin(i*4.6+s);
   spray('mantle',body(.078,.072-.021*t,s*(.025+.043*t)),
    body(-.166,.127-.058*t,s*(.047+.052*t)),
    body(-.194-(.145+ripple*2)*plume,.056-.035*t+ripple,s*(.024+.031*t)),.009,up);
   const u=.166+.165*t,tuft=throatPoint(neck,u);
   const base=add(tuft,side,s*(.006+.024*t)*L);
   const front=add(base,forward,L*(throatRadius(u)-.054*spread));
   spray('bib',base,add(add(front,up,-L*.048),forward,.024*L),
    add(add(add(front,up,-L*(.069+(.043+ripple)*plume)),forward,L*(-.024-.054*t+ripple-.069*spread)),side,s*(.009+.052*t)*L),.009,side);
  }
 }
 if(!mid||a.tucked)return;
 for(const b of rig?.legs??[]){
  const joint=key=>[b[key+'X'],b[key+'Y'],b[key+'Z']];
  const hip=joint('hip'),heel=joint('knee'),foot=joint('foot');
  link('thigh',10,add(hip,up,.056*L),lerp(hip,heel,.30),.026,.027,white,feather,side);
  link('leg',9,hip,heel,.0069,.0069,ink,leg,side);
  link('leg',9,heel,foot,.006,.006,ink,leg,side);
  link('joint',3,add(heel,up,-.012*L),add(heel,up,.012*L),.009,.009,ink,leg,side);
  if(!full)continue;
  const yaw=b.footYaw??a.yaw,c=Math.cos(yaw),sn=Math.sin(yaw);
  link('foot',3,add(foot,up,-.006*L),add(foot,up,.012*L),.01,.01,gold,leg,side);
  // Three spreading front toes and a shorter opposing hind toe. Fold
  // them back with the trailing foot as it leaves the bed.
  const trail=b.inSwing?spread:0;
  for(const k of [-1,0,1,2]){
   const f=k===2?-.052:.116-.038*Math.abs(k),w=k===2?0:k*.058;
   const x=f*(1-trail)-trail*Math.abs(f),z=w*(1-.76*trail);
   const end=add(foot,[c*x-sn*z,b.inSwing?-.024*(1-trail):-.003,sn*x+c*z],L);
   link('toe',2,lerp(foot,end,-.085),end,.0042,.0053,gold,leg);
  }
 }
}

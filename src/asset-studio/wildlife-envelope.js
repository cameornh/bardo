import {arrowLimbs,shrimpSpine} from './arrow-shrimp.js';
import {frogShape} from './treefrog-form.js';
import {dorsalRig} from './lined-seahorse.js';
import {shellContacts} from './clam-form.js';
import {urchinShape} from './urchin-form.js';
import {grazerContacts} from './meadow-forms.js';
import {galleryShape} from './gallery-forms.js';
import {amphipodShape} from './amphipod-form.js';
import {springtailShape,carrionShape} from './strand-forms.js';
import {roveShape} from './rove-form.js';
import {earwigShape} from './earwig-form.js';
import {bankShape} from './bank-form.js';
import {isopodShape} from './wrack-isopod-form.js';
import {birdHopperPose} from './bird-hopper-form.js';
import {darklingPose} from './beach-darkling.js';
import {rowerShape} from './backswimmer-form.js';
import {striderPose} from './surface-stride.js';
import {pondhawkPose} from './pondhawk-body.js';
import {wingChords} from './buckeye-wing.js';
import {duneWingPose} from './dune-wings.js';
import {buckeyePose} from './buckeye.js';
import {beePose} from './sweat-bee.js';
import {sandShellParts} from './sand-shell-form.js';
import {reefParts} from './reef-form.js';
import {porcelainParts,porcelainId} from './porcelain-form.js';
import {raccoonParts} from './raccoon-form.js';
import {drawSwimmer} from './raft-forms.js';
import {drawEyedCrab} from './sketch-fauna/eyed-crab.js';
import {drawVault} from './lantern-form.js';
import {nightShape} from './night-life/forms.js';
import {drillPose} from './drill-form.js';
import {valves} from './oyster-form.js';
import {shellFrame,cirri,cirrusRadius} from './barnacle-form.js';
import {aperturePose,housePose,whorls} from './hermit-house.js';
import {whorl,radii,hood,hoodRadii,opening,crown,arm} from './sketch-fauna/nautilus.js';
import {shellPose,skipperPose,footPath} from './sketch-fauna/posture.js';
import {nosePath} from './sketch-fauna/shingle.js';
import {shellFit,shellSurface} from './sketch-fauna/shell.js';
import {armPath,armRadius,finSection} from './brief-squid.js';
import {tailPose,horseshoe} from './benthic-walker.js';
import {projection,spineRadius} from './shield-geometry.js';
import {Vector3} from 'three';
import {throatPoint,throatRadius,spans as neckSpans} from './wader-neck.js';
import {waderTrunk} from './wader-form.js';
import {liveBirdForms as shorebirdForms,birdAnatomy,shorebirdWing,tailHalfSpan,tailVaneWidth} from './shorebird-form.js';
import {axisPoint,reptileFrame,reptileHead} from './reptile-anatomy.js';
import {mouseLandmarks} from './beach-mouse.js';
import {beachBirds,beachWing,billLandmarks} from './beach-birds.js';
import {links,spinePose} from './serpentine.js';
import {buildBodyBasis} from './coastal-kinematics.js';
import {earlyHermit} from './crab-form.js';
import {firstHermit} from './hermit-form.js';
import {pipeHull} from './gulf-pipefish.js';
import {fishPose} from './fish-form.js';
import {jointExtent,spinePoint} from './wildlife-anatomy.js';

// Each ellipsoid has three orthogonal unit axes and three half extents.
// A ray and a spherical hand query exactly the same posed body parts.
const V=Vector3,up=new V(0,1,0);

function oval(center,x,y,z,l,h,w){
 return {center,x,y,z,l,h,w};
}
function segment(out,a,b,r,width=r,across=up){
 const x=b.clone().sub(a),span=x.length();
 if(!(span>0))return;
 x.divideScalar(span);
 const z=new V().crossVectors(x,across);
 if(z.lengthSq()<1e-9)z.crossVectors(x,new V(1,0,0));
 z.normalize();
 out.push(oval(a.clone().lerp(b,.5),x,new V().crossVectors(z,x),z,span*.5+r,width,r));
}

function joints(out,limbs,keys,r,fold){
 for(const limb of limbs??[]){
  let prev;
  for(const k of keys){
   const x=limb[k+'X'],y=limb[k+'Y'],z=limb[k+'Z'];
   if(!Number.isFinite(x+y+z))break;
   const next=new V(x,y,z);
   if(fold)next.lerp(fold.target,1-fold.t);
   if(prev)segment(out,prev,next,r);
   prev=next;
  }
 }
}

function wings(out,a,l,forward,point){
 const shore=shorebirdForms[a.speciesId],beach=beachBirds[a.speciesId];
 const span=a.wingSpan*(a.sizeScale??1);
 if(!shore){
  if(span>0&&(a.airborne||a.wingFore!=null||a.flightTimer!=null)){
   for(const side of [-1,1])segment(out,point(0,0,0),point(0,(a.wingFore??0)*.31*span,side*.5*span),.015*l,.11*l,forward);
  }
  return;
 }
 const p=birdAnatomy(a.speciesId,a.plumageAge,a.natalSite?.plan?.flight??a.natalSite?.plan?.young);
 const size={wingSpan:span};
 for(const side of [-1,1]){
  const feint=beach&&a.distraction>0&&!a.airborne&&side===(a.sex==='M'?1:-1);
  const spread=feint?a.distraction:a.bipedRig?.spread??(a.airborne?1:a.wingPractice||0);
  if(spread<=.02)continue;
  const wing=beach?beachWing(a,beach,side,l,size,spread,feint):shorebirdWing(a,p,side,l,size);
  const [root,wrist,tip]=[wing.sh,wing.wrist,wing.tip].map(([x,y,z])=>point(x*l,y*l,z*l));
  segment(out,root,wrist,.022*l,p.chord*l,forward);
  segment(out,wrist,tip,.016*l,.72*p.chord*l,forward);
 }
}

// Project the same tilted shell, offset spire and short limb spans into
// the hand query. This uses the full pose regardless of viewing distance.
function ellipsoid(out,cx,cy,cz,ax,ay,az,sx,sy,sz,ratio){
 const axis=new V(ax,ay,az),side=new V(sx,sy,sz),w=side.length(),l=axis.length();
 if(l>0&&w>0)out.push(oval(new V(cx,cy,cz),axis.normalize(),
  side.clone().cross(axis).normalize(),side.normalize(),l,w*ratio,w));
}
function span(out,x,y,z,u,v,w,r,red,green,blue,density,soft,wet,flat=1){
 const from=new V(x,y,z),to=new V(u,v,w),half=from.distanceTo(to)*.5;
 if(half<1e-5)return;
 segment(out,from,to,r,r*flat);
 out.at(-1).l=half*jointExtent(half,r);
}

const strandShapes={'wrack-isopod':isopodShape,'beach-earwig':earwigShape,'rove-beetle':roveShape,
 'wrack-springtail':springtailShape,'carrion-beetle':carrionShape};

export function envelope(a,{l,w,h},land,mouth,surface=false){
 if(a.shellBody){
  const parts=[];
  shellContacts(a,parts,ellipsoid);
  return parts;
 }
 if(a.kind==='raccoon')return raccoonParts(a);
 if(a.urchin){
  const parts=[];
  urchinShape(a,parts,span);
  return parts;
 }
 if(a.browse||a.stride?.walker==='mud'||a.speciesId==='parchment-tube-worm'){
  const parts=[];
  const shape=a.browse?grazerContacts:galleryShape;
  shape(a,parts,span);
  return parts;
 }
 if(a.stride?.walker==='amphipod'){
  const parts=[];
  amphipodShape(a,parts,span);
  return parts;
 }
 if(a.stride?.walker==='bank'){
  const parts=[];
  bankShape(a,parts,span);
  return parts;
 }
 if(strandShapes[a.kind]){
  const parts=[];
  const shape=strandShapes[a.kind];
  shape(a,parts,span);
  return parts;
 }
 if(a.frog){
  const parts=[];
  frogShape(a,parts,span,ellipsoid);
  return parts;
 }
 if(a.oars){
  const parts=[];
  rowerShape(a,parts,span);
  return parts;
 }
 if(a.skate){
  const parts=[],{point,head,legs}=striderPose(a);
  const link=(p,q,r)=>segment(parts,new Vector3(...p),new Vector3(...q),l*r);
  link(point(-.54),point(.34),.079);
  link(head(0),head(.14),.077);
  for(const {root,knee,foot,tip} of legs){
   link(root,knee,.015);link(knee,foot,.011);link(foot,tip,.008);
  }
  return parts;
 }
 if(a.sandShell)return sandShellParts(a);
 if(a.reefMobile||a.speciesId==='dwarf-sea-hare')return reefParts(a);
 if(a.speciesId===porcelainId)return porcelainParts(a);
 if(a.arrow){
  const parts=[],nodes=shrimpSpine(a),L=a.len*a.sizeScale;
  const link=(p,q,r)=>segment(parts,new V().copy(p),new V().copy(q),L*r);
  for(let i=1;i<nodes.length;i++){
   const p=nodes[i-1],q=nodes[i];
   link(p,q,(p.r+q.r)*.5);
  }
  arrowLimbs(a,(p,q,t)=>{link(p,q,.005);link(q,t,.004);});
  return parts;
 }
 if(dorsalRig(a)){
  const parts=[];
  pipeHull(a,(p,q,r,h)=>segment(parts,new V(p.x,p.y,p.z),new V(q.x,q.y,q.z),r,h));
  return parts;
 }
 const center=new V(a.x,a.y,a.z);
 const yaw=a.bodyYaw??a.yaw??0;
 const basis=a.climbAngle?buildBodyBasis(a,{}):null;
 const forward=basis?new V(basis.fx,basis.fy,basis.fz):mouth?new V(-mouth.dx,-mouth.dy,-mouth.dz):
  new V(Math.cos(yaw),-(a.pitch||0),Math.sin(yaw)).normalize();
 const side=forward.clone().cross(up);
 if(side.lengthSq()<1e-9)side.set(-Math.sin(yaw),0,Math.cos(yaw));
 side.normalize().applyAxisAngle(forward,basis?0:a.roll||0);
 const vertical=side.clone().cross(forward);
 const point=(x,y,z)=>center.clone().addScaledVector(forward,x).addScaledVector(vertical,y).addScaledVector(side,z);
 const out=[];
 function skin(form,seed,d,position,rot=p=>p){
  const axis=p=>{
   const [f,u,b]=rot(p);
   return forward.clone().multiplyScalar(f).addScaledVector(vertical,u).addScaledVector(side,b);
  };
  for(const row of shellSurface(form,seed,1)){
   const x=axis(row.a),y=axis(row.b),z=axis(row.normal);
   const l=d*x.length(),h=d*y.length();
   out.push(oval(position(row.p),x.normalize(),y.normalize(),z.normalize(),l,h,d*row.thickness));
  }
 }
 if(a.motor){
  drawSwimmer(a,out,ellipsoid,span,true,true);
  return out;
 }
 if(a.clubbed){
  drawEyedCrab(a,out,ellipsoid,span,1);
  return out;
 }
 if(a.vault){
  drawVault(a,out,ellipsoid,span,1,0,1,true);
  return out;
 }
 if(a.speciesId==='checker-curl'){
  const local=([x,y,z])=>point(x*l,y*l,z*l);
  for(const [p,r] of [[whorl,radii],[hood,hoodRadii]]){
   out.push(oval(local(p),forward,vertical,side,l*r[0],l*r[1],l*r[2]));
  }
  segment(out,local(opening),local(crown),.17*l);
  for(let i=0;i<5;i++){
   const path=arm(a,i).map(local);
   for(let j=1;j<path.length;j++)segment(out,path[j-1],path[j],l*(.051-.011*j));
  }
  return out;
 }
 if(a.worm){
  const s=a.spine;
  let prev;
  for(let i=0;i<s.radii.length;i++){
   const p=new V(s.joints[2*i],s.elevations[i],s.joints[2*i+1]);
   if(prev)segment(out,prev,p,(s.radii[i-1]+s.radii[i])*.5);
   prev=p;
  }
  return out;
 }
 if(a.decomposer&&(a.stride||a.spine||a.jet)){
  const v=p=>new V(p.x,p.y,p.z);
  nightShape(a,(p,rx,ry,rz,c,yaw,tilt=0,alpha,soft,axes)=>{
   const x=axes?v(axes.forward):new V(Math.cos(yaw)*Math.cos(tilt),Math.sin(tilt),Math.sin(yaw)*Math.cos(tilt));
   const z=axes?v(axes.side):new V(-Math.sin(yaw),0,Math.cos(yaw));
   out.push(oval(v(p),x,z.clone().cross(x),z,rx,ry,rz));
  },(p,q,r)=>segment(out,v(p),v(q),r));
  return out;
 }
 if(!mouth&&earlyHermit(a)){
  firstHermit(a,null,out,ellipsoid,span,1,0,true);
  return out;
 }
 if(a.speciesId==='eastern-oyster'||a.crested||a.byssus)return valves(a);
 if(a.speciesId==='atlantic-oyster-drill'){
  const {whorls,flesh,canal,head,tip,tentacles}=drillPose(a);
  out.push(...whorls,...flesh);
  segment(out,whorls[0].center,canal,.069*l);
  if(a.extension>0)segment(out,head,tip,.022*l);
  for(const {root,end} of tentacles)segment(out,root,end,.012*l);
  return out;
 }
 if(a.baseId!=null){
  const frame=shellFrame(a),{pos,u,n,v,lean,r,shoulder}=frame;
  // Basal skirt and narrower, offset summit approximate the continuous
  // wall. The moving feeding fan is picked along its shafts, not each hair.
  out.push(oval(pos(0,.27,0),u,n,v,.98*r,.275*h,.98*r),
   oval(pos(.69*lean,.63,0),u,n,v,r*(shoulder+.12),.338*h,r*(shoulder+.025)));
  for(const path of cirri(a,frame))for(let i=1;i<path.length;i++)
   segment(out,path[i-1],path[i],cirrusRadius(frame,(i-1)/(path.length-2)));
  return out;
 }
 if(a.walk){
  const {root,tip}=tailPose(a.walk);
  const p=([u,v,t])=>point(u*l,v*l,t*l);
  out.push(oval(point(.102*l,.009*l,0),forward,vertical,side,.203*l,.41*h,.5*w));
  segment(out,p([horseshoe.hinge,0,0]),p(root),.132*l,.047*l);
  for(const side of [-1,1])segment(out,p([.076,0,.18*side]),p([-.162,-.035,.236*side]),.032*l);
  const mid=root.map((v,i)=>(v+tip[i])*.5);
  if(a.walk.tailScale!==0){
   segment(out,p(root),p(mid),.015*l);segment(out,p(mid),p(tip),.009*l);
   for(const side of [-1,1])segment(out,p(projection(a.walk,side,0)),p(projection(a.walk,side,1)),spineRadius*l);
  }
  for(const lock of a.walk.fringe?.locks??[]){
   let from=new V().copy(lock.root);
   for(const q of lock.nodes){
    const to=new V().copy(q);
    segment(out,from,to,q.r);from=to;
   }
  }
  for(const f of a.walk.feet)segment(out,p([f.kx,f.ky,f.kz]),p([f.fx,f.fy,f.fz]),.011*l);
  return out;
 }
 // A coachwhip is anchored at its head. Trace the same tapered spine
 // along the supporting bed instead of extending half a body ahead of it.
 if(a.kind==='snakes'){
  let prev;
  const lift=a.y-(land?.height(a.x,a.z)??a.y);
  for(let i=0;i<=links;i++){
   const t=i/links,node=a.spine&&spinePose(a,i,land);
   const p=node?new V(...node):point(...spinePoint(a,t,l)),r=node?node[3]:.018*l/1.1*(1-.91*t*t);
   if(!node)p.y=(land?.height(p.x,p.z)??a.y)+lift+r;
   if(prev)segment(out,prev,p,r);
   else if(a.spine?.elevations){
    const k=l/1.1;
    out.push(oval(point(.014*k,.019*k,0),forward,vertical,side,.034*k,.017*k,.021*k));
   }else out.push(oval(p,forward,vertical,side,.034*l/1.1,h*.6,w*.81));
   prev=p;
  }
  return out;
 }
 if(a.stride?.reptile){
  const rig=a.stride,frame=reptileFrame(a);
  const {head,nose,base}=reptileHead(a);
  const v=q=>new V(q.x,q.y,q.z);
  let prev=v(axisPoint(a,frame.root,frame.lift));
  const radius=frame.webArea?.068*l:.047*l;
  if(frame.webArea){
   out.push(oval(point(-.076*l,.004*l,0),forward,vertical,side,.388*l,.164*l,.284*l));
  }else{
   segment(out,prev,center,.052*l);
   segment(out,center,v(base),.053*l);
  }
  segment(out,v(base),v(head),radius);
  segment(out,v(head),v(nose),.68*radius);
  for(const q of rig.tail.nodes){
   const next=v(q);
   segment(out,prev,next,q.r);
   prev=next;
  }
  for(const f of rig.feet){
   const knee=new V(f.kx,f.ky,f.kz);
   segment(out,new V(f.hx,f.hy,f.hz),knee,(frame.webArea?.06:.018)*l);
   segment(out,knee,v(f),(frame.webArea?.043:.012)*l);
  }
  return out;
 }
 if(a.stride?.biped){
  const shell=a.stride.biped==='shell';
  const position=([f,y,z])=>point(l*f,l*y,l*z);
  const chain=(path,r)=>{
   for(let i=1;i<path.length;i++)segment(out,position(path[i-1]),position(path[i]),l*r);
  };
  if(shell){
   const {fit,local,form,seed,rot}=shellPose(a);
   if(surface)skin(form,seed,l,p=>position(local(p)),rot);
   else for(const tube of fit.tubes)for(const p of tube){
    const r=p[3]*l;
    out.push(oval(position(local(p)),forward,vertical,side,r,r,r));
   }
   if(a.footExtension<=.01)return out;
  }else{
   const pose=skipperPose(a),{root,eye}=pose;
   chain([root(-.025,-.24,0),root(0,.04,0),root(.03,.34,0)],.163);
   chain(nosePath(a,pose),.054);
   for(const sign of [-1,1])chain([root(.076,.375,sign*.064),eye(sign)],.021);
  }
  for(const f of a.stride.feet)chain(footPath(a,f,shell?.039*a.footExtension:.109),shell?.016:.048);
  return out;
 }
 if(a.buzz){
  const link=(p,q,r)=>segment(out,new V(...p),new V(...q),l*r);
  if(a.kind==='common-buckeye'||a.buzz.scaleWings){
   const {point,head,wing,base,tip,legs,tail}=a.buzz.scaleWings?duneWingPose(a):buckeyePose(a);
   if(a.buzz.scaleWings){
    link(tail(.54),tail(0),a.buzz.brushFeet?.056:.091);
    link(point(-.107,0),head(.11,0),.106);
   }else link(point(-.54,0),head(.11,0),.09);
   if(tip)link(base,tip,.009);
   for(const side of [-1,1]){
    const span=new V(...wing(side,0,1)).sub(new V(...wing(side,0,0)));
    const reach=a.buzz.scaleWings?span.length():l;
    span.normalize();
    for(const {w,rear,front,width,level} of wingChords){
     const start=new V(...wing(side,rear,w,level)),end=new V(...wing(side,front,w,level));
     segment(out,start,end,l*.009,reach*width,span);
    }
   }
   for(const {root,knee,foot} of legs){link(root,knee,.012);link(knee,foot,.01);}
   return out;
  }
  if(a.buzz.coupled){
   const {point,head,tail,wing,legs}=pondhawkPose(a);
   link(point(-.11,0),point(.1,0),.121);
   link(head(.037,0,-.073),head(.037,0,.073),.092);
   const single=a.speciesId==='shore-fly';
   link(tail(.086),tail(.38),.115);
   if(!single)link(tail(.38),tail(.55),.07);
   for(const side of [-1,1])for(const hind of [false,true]){
    if(single){
     if(!hind)link(wing(side,false,0,0,.063),wing(side,false,.037,.736,.063),.094);
     continue;
    }
    const r=hind?.49:.68;
    link(wing(side,hind,0,0),wing(side,hind,0,r),.069);
   }
   for(const {root,knee,foot} of legs){link(root,knee,.017);link(knee,foot,.012);}
   if(a.provision?.brushes){
    for(const i of [2,5]){
     const {foot,knee}=legs[i];
     link(knee,foot,a.provision.w/(2*l));
    }
   }else if(a.provision)link(point(-a.provision.l/(2*l),-.18),point(a.provision.l/(2*l),-.18),a.provision.w/(2*l));
   return out;
  }
  if(a.kind==='eastern-pondhawk'){
   const {point,head,tail,wing,legs}=pondhawkPose(a);
   link(point(-.096,0),point(.096,0),.083);
   link(head(.046,0,-.055),head(.046,0,.055),.062);
   link(tail(0),tail(.7),.038);
   for(const side of [-1,1])for(const hind of [false,true]){
    const edge=hind?-.105:.036;
    link(wing(side,hind,0,0),wing(side,hind,edge,.45),.069);
    link(wing(side,hind,edge,.45),wing(side,hind,edge+.035,.802),.051);
   }
   for(const {root,knee,foot} of legs){link(root,knee,.011);link(knee,foot,.008);}
   return out;
  }
  const {point,head,tip,legs}=beePose(a);
  link(point(-.49,0),point(.2,0),.15);
  link(head(.04,0),head(.184,0),.135);
  link(head(.189,-.08),tip,.015);
  for(const {root,knee,ankle,foot,hind} of legs){
   link(root,knee,hind?.027:.021);link(knee,ankle,hind?.029:.017);link(ankle,foot,hind?.015:.010);
  }
  return out;
 }
 if(a.stride?.hopper||a.stride?.walker==='beetle'){
  const beetle=a.stride.walker==='beetle';
  if(beetle){
   const {point,head}=darklingPose(a,l);
   out.push(oval(new V(...point(-.08,0)),forward,vertical,side,.407*l,.48*h,.5*w));
   segment(out,new V(...head(.013,0)),new V(...head(.175,0)),l*.139);
  }else if(a.kind==='american-bird-grasshopper'){
   const {point,head,mouth,wing,spread}=birdHopperPose(a,l);
   const link=(p,q,r,depth=r)=>segment(out,new V(...p),new V(...q),l*r,l*depth);
   link(point(-14.64,0),point(8,0),.099,.112);
   link(head(.6,1),head(5.4,.8),.092,.109);
   link(head(3,-.75),mouth,.053);
   for(const d of [-1,1]){
    link(wing(d,0),wing(d,1),.062,.039);
    if(spread>.04)for(const i of [1,3,5])link(wing(d,.046),wing(d,.97-.071*i,-3.08*i*spread),.067*spread,.009);
   }
  }else out.push(oval(center,forward,vertical,side,.49*l,.48*h,.47*w));
  for(const f of a.stride.feet){
   const knee=new V(f.kx,f.ky,f.kz);
   segment(out,new V(f.hx,f.hy,f.hz),knee,l*(f.extensor?.052:beetle?.036:.019));
   segment(out,knee,new V(f.x,f.y,f.z),l*(f.extensor?.02:beetle?.022:.012));
  }
  return out;
 }
 if(a.speciesId==='gulf-flounder'){
  const {at}=fishPose(a);
  // Broad horizontal trunk, then two narrow spans along the moving tail.
  const axis=t=>new V().copy(at(t));
  out.push(oval(axis(.365),forward,vertical,side,.368*l,.5*h,.48*w));
  segment(out,axis(.572),axis(.808),.37*h);
  const tail=axis(.816).sub(axis(.97)).normalize(),cross=tail.clone().cross(vertical).normalize();
  out.push(oval(axis(.89),tail,cross.clone().cross(tail),cross,.114*l,.16*h,.215*w));
  return out;
 }
 if(a.speciesId==='bluefish'||a.speciesId==='spot'||a.speciesId==='atlantic-croaker'||a.speciesId==='striped-mullet'||a.speciesId==='gulf-menhaden'||a.speciesId==='scaled-sardine'){
  const {at}=fishPose(a);
  const axis=t=>new V().copy(at(t));
  out.push(oval(axis(.353),forward,vertical,side,l*.349,.5*h,.5*w));
  const joint=axis(.813);
  segment(out,axis(.573),joint,w*.34);
  segment(out,joint,axis(.973),w*.18);
  return out;
 }
 if(a.stride?.feet){
  const rig=a.stride,{head,nose}=mouseLandmarks(a);
  const v=q=>new V(q.x,q.y,q.z);
  out.push(oval(point(-.009,.019,0),forward,vertical,side,.031,.017,.017));
  out.push(oval(v(head),forward,vertical,side,.013,.011,.011));
  segment(out,v(head),v(nose),.005);
  let prev=point(-.034,.015-.034*Math.sin(rig.pitch),0);
  for(const q of rig.tail.nodes){
   const next=v(q);
   segment(out,prev,next,q.r);
   prev=next;
  }
  for(const f of rig.feet){
   const knee=new V(f.kx,f.ky,f.kz);
   segment(out,new V(f.hx,f.hy,f.hz),knee,.0028);
   segment(out,knee,v(f),.002);
  }
  return out;
 }
 let fold;
 if(a.hermit?.home){
  const {len:d,spiral,form,seed}=a.hermit.home,[x,y,z]=housePose(a);
  if(spiral){
   for(const [f,u,b,v] of whorls(d))out.push(oval(point(x+f*d,y,z),forward,vertical,side,d*u,d*v,d*b));
  }else if(surface){
   skin(form,seed,d,([u,v,b])=>point(x+u*d,y+v*d,z+b*d));
  }else{
   for(const tube of shellFit(form,seed).tubes){
    for(const [u,v,b,r] of tube)out.push(oval(point(x+u*d,y+v*d,z+b*d),forward,vertical,side,d*r,d*r,d*r));
   }
  }
  fold=aperturePose(a,point);
  if(!fold.t)return out;
 }
 if(!mouth&&shorebirdForms[a.speciesId]?.longNeck){
  const p=birdAnatomy(a.speciesId,a.plumageAge,a.natalSite?.plan?.flight??a.natalSite?.plan?.young);
  waderTrunk(p,(x,y,z)=>point(x*l,y*l,z*l),(_,type,start,end,height,width)=>{
   const axis=end.clone().sub(start),length=axis.length();
   axis.normalize();
   out.push(oval(start.lerp(end,.5),axis,side.clone().cross(axis),side,length*.5,height*l,width*l));
  });
 }else{
  const foot=a.kind&&a.height==null&&a.perch==null&&a.refuge?.gap==null;
  const torso=point(0,foot?.5*h:0,0);
  if(fold)torso.lerp(fold.target,1-fold.t);
  const radius=.5*(fold?.spread??1);
  out.push(oval(torso,forward,vertical,side,(a.bipedRig?.motion?.tail ? .235 : radius)*l,radius*h,radius*w));
 }
 if(mouth)return out;
 if(a.armPose){
  const r=a.size;
  for(let i=0;i<5;i++){
   const f=finSection(a,(i+.5)/5,5);
   for(const sign of [-1,1]){
    const width=side.clone().addScaledVector(vertical,f.slope*sign);
    const span=width.length();
    width.normalize();
    out.push(oval(point(f.x*r,f.y*r,sign*f.z*r),forward,width.clone().cross(forward),width,
     f.length*r,f.height*r,f.width*r*span));
   }
  }
  for(let i=0;i<10;i++){
   let prev;
   const path=armPath(a,i);
   for(const [j,[x,y,z]] of path.entries()){
    const tip=point(x*a.size,y*a.size,z*a.size);
    if(prev)segment(out,prev,tip,r*armRadius(i,(j-.5)/(path.length-1)));
    prev=tip;
   }
  }
 }
 if(a.bipedRig&&(beachBirds[a.speciesId]||a.bipedRig.motion)){
  const {eye,tip,radius,neck,hinge,upper}=billLandmarks(a);
  const head=new V(eye.x,eye.y,eye.z);
  if(neck){
   let last=new V(...neck.start);
   for(let i=1;i<=neckSpans;i++){
    const next=new V(...throatPoint(neck,i/neckSpans));
    segment(out,last,next,l*throatRadius((i-.5)/neckSpans));
    last=next;
   }
   segment(out,last,head,.041*l);
  }else segment(out,center,head,.08*l);
  if(hinge){
   const base=new V(hinge.x,hinge.y,hinge.z);
   segment(out,head,base,.048*l);
   for(const q of [tip,upper])segment(out,base,new V(q.x,q.y,q.z),radius);
  }else segment(out,head,new V(tip.x,tip.y,tip.z),radius);
 }
 if(a.bipedRig?.motion?.tail){
  let prev=point(-.20*l,.045*l,0);
  const nodes=a.bipedRig.motion.tail.nodes,profile=shorebirdForms[a.speciesId];
  const vane=tailVaneWidth(profile,a.bipedRig.spread);
  for(const [i,q] of nodes.entries()){
   const next=new V(q.x,q.y,q.z);
   const half=tailHalfSpan(profile,a.bipedRig.spread,(i+.5)/nodes.length);
   const length=prev.distanceTo(next);
   segment(out,prev,next,.013*l,(half+vane)*l,side);
   // Adjacent vanes overlap through a bend. Allow 80% of the
   // local half-width to remain in contact at each joint.
   if(vane>0&&length>0)out.at(-1).l=length/1.2;
   prev=next;
  }
 }
 if(a.wingSpan||a.bipedRig)wings(out,a,l,forward,point);
 joints(out,a.crabRig?.claws,['sh','el','tip'],.065*w,fold);
 joints(out,a.crabRig?.legs,['hip','knee','foot'],.028*w,fold);
 if(!a.airborne||a.bipedRig?.motion)joints(out,a.bipedRig?.legs,['hip','knee','foot'],.012*l);
 return out;
}

export function rayDistance(e,ray){
 const p=new V().subVectors(ray.origin,e.center),d=ray.direction;
 const x=p.dot(e.x)/e.l,y=p.dot(e.y)/e.h,z=p.dot(e.z)/e.w;
 const u=d.dot(e.x)/e.l,v=d.dot(e.y)/e.h,w=d.dot(e.z)/e.w;
 const a=u*u+v*v+w*w,b=x*u+y*v+z*w,c=x*x+y*y+z*z-1;
 if(c<=0)return 0;
 if(b>=0||b*b<a*c)return Infinity;
 return c/(-b+Math.sqrt(b*b-a*c));
}

// Euclidean closest point on a triaxial ellipsoid. Adding the hand radius
// to each axis overestimates some overlaps and misses others near a tip.
// The outside solution has one nonnegative Lagrange multiplier.
export function nearestPoint(e,p){
 const delta=new V().subVectors(p,e.center);
 const x=delta.dot(e.x),y=delta.dot(e.y),z=delta.dot(e.z);
 const l=e.l*e.l,h=e.h*e.h,w=e.w*e.w;
 if(x*x/l+y*y/h+z*z/w<=1)return new V().copy(p);
 let lo=0,hi=Math.sqrt(l*x*x+h*y*y+w*z*z);
 for(let i=0;i<28;i++){
  const t=(lo+hi)*.5;
  if(l*x*x/(l+t)**2+h*y*y/(h+t)**2+w*z*z/(w+t)**2>1)lo=t;
  else hi=t;
 }
 return e.center.clone().addScaledVector(e.x,x*l/(l+hi))
  .addScaledVector(e.y,y*h/(h+hi)).addScaledVector(e.z,z*w/(w+hi));
}

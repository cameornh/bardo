import {hasChelae} from '../crab-form.js';
import {skipperSkin,starSkin,proboscisSkin} from './skin.js';
import {noseGrip} from './shingle.js';
import {shellSurface,shellFit} from './shell.js';
import {sketchById} from './residents.js';

const flatBend=[0,0,0,0];
const ink=[.012,.009,.012],white=[.87,.81,.705],chalk=[.695,.609,.489],pearl=[.81,.743,.632],
 coral=[.472,.217,.237],sandstone=[.667,.529,.388],deepPlum=[.025,.010,.037],tau=2*Math.PI;
const {cos,sin,PI}=Math;
const tint=(color,k)=>color.map(c=>Math.min(1,c*k));

// All sculpt coordinates are in body lengths, forward/up/side. Articulate
// around the physical centre. LOD changes only the emitted covariances.
export function drawSketch(a,L,density,detail,mid,out,ellipsoid,segment,close=detail,layered=false){
 const id=a.speciesId,spec=sketchById.get(id),water=spec.swims&&!a.ashore?1:0;
 const F=cos(a.yaw),Z=sin(a.yaw),C=spec.color;
 const struggling=a.carried||a.releaseAlarm,t=struggling?2.5*a.phase:a.gait,move=struggling?1:Math.min(1,(a.speed??0)/spec.pace);
 const X=a.x,Y=a.y+(a.onPerch?a.perch?.displayOffset?.()??0:0),W=a.z;
 const pose=([f,h,s])=>[X+L*(F*f-Z*s),Y+L*h,W+L*(Z*f+F*s)];
 function oval(f,h,s,x,y,z,color,angle=0,rough=.48){
  const c=cos(angle),u=sin(angle);
  return ellipsoid(out,...pose([f,h,s]),F*x*L*c,x*L*u,Z*x*L*c,-Z*z*L,0,F*z*L,
   y/z,...color,density,.105,water,rough);
 }
 function line(p,q,r,color,flat=1){
  segment(out,...pose(p),...pose(q),L*r,...color,density,.11,water,flat);
 }
 // A shallow blanket of overlapping, nearly isotropic Gaussian densities.
 // Share the underlying skin normal so the coat shades as a surface.
 function down(f,h,b,r,nx,ny,nz,color,opacity){
  const d=r*L;
  const e=ellipsoid(out,...pose([f,h,b]),F*d,0,Z*d,-Z*d,0,F*d,1,
   ...color,density*opacity,.96,water,.83);
  if(!e)return;
  const inv=1/Math.hypot(nx,ny,nz);
  e.nx=(F*nx-Z*nz)*inv;e.ny=ny*inv;e.nz=(Z*nx+F*nz)*inv;
  e.bend=flatBend;e.skin=e.micro=true;
 }
 function eye(f,h,s,r){
  oval(f,h,s,r,r*1.06,r,ink,0,.38);
 }
 function ribbon(points,r,color,tip=.6){
  for(let i=1;i<points.length;i++)line(points[i-1],points[i],r*(1+(tip-1)*(i-1)/Math.max(1,points.length-2)),color);
 }
 function surface(rows,transform=v=>v,origin=[0,0,0],rough=.65){
  const rot=v=>{const [f,h,b]=transform(v);return [F*f-Z*b,h,Z*f+F*b];};
  const [ox,oy,oz]=pose(origin);
  for(const row of rows){
   const [x,y,z]=rot(row.p),axis=rot(row.a),side=rot(row.b);
   const e=ellipsoid(out,ox+L*x,oy+L*y,oz+L*z,axis[0]*L,axis[1]*L,axis[2]*L,
    side[0]*L,side[1]*L,side[2]*L,row.thickness/Math.hypot(...side),...row.color,density,.062,water,rough);
   if(!e)break;
   [e.nx,e.ny,e.nz]=rot(row.normal);
   e.bend=row.bend;e.etch=row.etch;e.skin=true;e.micro=true;
  }
 }
 const shape={oval,line,eye,ribbon,C,t,move,detail,mid,surface,close,down};
 if(id==='hobbleshell'){
  const fold=!struggling&&(a.retracted||a.state==='resting');
  const extension=fold?0:struggling?1:a.footExtension??1;
  const roll=fold?0:struggling?.21*sin(t):a.shellRoll??0;
  const form=a.shellForm??0,seed=a.shellSeed??a.id;
  const {sole,pivot:[px,py,pz,r]}=shellFit(form,seed);
  const c=cos(roll),s=sin(roll),height=-spec.height*.5+.134*extension-sole;
  const rot=([f,h,b])=>[f,h*c-b*s,h*s+b*c];
  const base=[0,height+sole*(1-c)+pz*s,pz*(1-c)-sole*s];
  surface(shellSurface(form,seed,detail?2:mid?1:0),rot,base,.72);
  if(extension>.04)for(const side of [-1,1]){
   const cycle=struggling?t:a.stepPhase??0,k=side*sin(cycle);
   const run=Math.min(1,move);
   const root=rot([px,py-.48*r,pz+side*.42*r]).map((v,i)=>v+base[i]);
   const x=px+.057*k*extension,h=-.44+.067*Math.max(0,-side*cos(cycle))*run*extension;
   const ankle=[x,h,pz+side*.064];
   ribbon([root,[px+.026*k*extension,-.44+.074*extension,pz+.055*side],ankle,[x+.039*extension,h-.005,pz+.066*side]],.016,deepPlum,.74);
  }
  return;
 }
 if(id==='blue-veilfin'){veil(shape,layered?a:null);return;}
 if(id==='checker-curl'){curl(shape,a.grounded);return;}
 if(id==='violet-lookout'){
  const jump=a.jumping||struggling;
  const grain=!jump&&(a.probe||a.haulId)&&a.pebbleSite?.finds[a.fetchIndex]?.grain;
  const bow=grain?a.probe?.bow??0:0,curl=grain?a.probe?.curl??1:0;
  const lean=jump?.30:move*.18+.94*bow;
  const body=([x,h,s])=>[x*cos(lean)+h*sin(lean),h*cos(lean)-x*sin(lean),s];
  const bob=move*.022*(1-cos(2*t))+.024*(a.turnStep??0)-.294*bow;
  const forward=.186*bow;
  const root=(f,h,b)=>{const p=body([f,h,b]);p[0]+=forward;p[1]+=bob;return p;};
  if(mid)surface(skipperSkin(detail,!!grain),body,[forward,bob,0]);
  else{
   oval(...root(-.025,-.18,0),.146,.219,.163,C,-lean);
   oval(...root(0,.145,0),.136,.289,.148,C,-lean);
   if(!grain)ribbon([root(.092,.304,0),root(.222,.247,0),root(.253,.092,0)],.063,C,.91);
  }
  if(grain){
   const [x,y,z]=noseGrip(a);
   const length=a.len*a.sizeScale,r=Math.min(.153,.45*grain.length/length),h=.5*grain.thickness/length;
   const reach=Math.max(bow,curl);
   const blend=(p,q)=>p.map((v,i)=>v+(q[i]-v)*reach);
   // On contact, cup the far edge. Tuck the tip under the stone only
   // once there is room between its underside and the sand.
   const wrap=curl*(1-bow);
   const path=[root(.178,.297,0),root(.206,.278,0),
    blend(root(.237,.223,0),[x+.012,y+h+.105,z*.55]),
    blend(root(.247,.169,0),[x+r+.021,y+h+.034,z]),
    blend(root(.253,.132,0),[x+r+.069-.035*curl,y+h+.018-curl*h,z]),
    blend(root(.253,.109,0),[x+r+.082-.07*curl,y+h+.01-curl*h-wrap*(h+.024),z]),
    blend(root(.253,.089,0),[x+r+.086-curl*(.079+r*(.38+.72*wrap)),y+h+.008-curl*(h-.016)-wrap*(h+.058),z])];
   if(detail)surface(proboscisSkin(path));
   else ribbon(path,.052,C,.84);
   oval(...path.at(-1),.052,.052,.053,[.095,.074,.102]);
  }
  for(const side of [-1,1]){
   // Start beneath the brow so the stalks stay seated as the head leans.
   const tip=root(.143,.517,side*.111);
   ribbon([root(.076,.375,side*.064),root(.107,.45,side*.091),tip],.024,C,.62);
   eye(...tip,.017);
   const k=side*(move*sin(t)+(1-move)*(a.turnPose??0)),f=.037+.181*k;
   const h=-.618+.115*Math.max(0,k)+(jump?.12:0);
   const hip=root(-.025,-.27,.078*side);
   const knee=[f*.49+.065+.075*bow,-.447-.071*bow+.074*Math.max(0,k),.132*side];
   ribbon([hip,knee,[f,h,.143*side],[f+.109,h-.009,.164*side]],.055,C,.57);
  }
  return;
 }
 if(id==='pink-thread'){
  const n=detail?17:8,bend=.5+.5*cos(t);
  let prev;
  for(let i=0;i<=n;i++){
   const u=i/n,arch=sin(PI*u);
   const p=[(u-.5)*(.86-.235*bend),-.043+.176*bend*arch**2+.094*u**6,.084*sin(5*u+t)];
   const r=.059+.026*arch+.039*u**9;
   if(prev)line(prev,p,r,tint(C,.89+.068*cos(i*2.6)));
   oval(...p,.061,r,r*.96,tint(C,1+.105*cos(i*2.6)));
   if(detail){
    const count=close?112:24;
    for(let j=0;j<count;j++){
     const q=j*2.39996+i*2.1,w=.5+.5*sin(j*33.331+i*85.18);
     const c=cos(q),s=sin(q),f=(j+.5)/count-.5;
     // Conform to the curved ends and preserve the eye openings.
     const u=f*(i===0||i===n?1.94:1.05);
     if(i===n&&u>.37)continue;
     const radius=r*(1.085+.13*w)*Math.sqrt(1-u*u);
     down(p[0]+u*.069,p[1]+c*radius,p[2]+s*radius,
      (close?.011:.019)*(.86+.32*w),u*.5,c,s,tint(C,1.05+.19*w),.36);
    }
   }
   prev=p;
  }
  if(mid)for(const side of [-1,1])eye(prev[0]+.048,prev[1]+.046,prev[2]+side*.062,.016);
  return;
 }
 if(id==='milk-star'){
  surface(starSkin(detail));
  return;
 }
 if(id==='mudbean'){
  oval(0,-.02,0,.205,.157,.374,C);
  if(!mid)return;
  for(const side of [-1,1]){
   eye(.136,.114,side*.149,.044);
   if(hasChelae(a)){
    // Swing both links about the joints. The forks ride the wrist without
    // changing size as the animal waves or raises its arms in alarm.
    const wave=sin(t*.55+side),raised=struggling||a.state==='scurrying away';
    const lift=.17+.056*wave+(raised?.21:0),swing=-.23+.22*wave;
    const elbow=[.02,-.035+.64*sin(lift),side*(.223+.64*cos(lift))];
    const h=elbow[1]+.59*cos(swing),u=elbow[2]+side*.59*sin(swing);
    ribbon([[0,-.035,side*.223],elbow,[.113,h,u]],.061,C,.89);
    oval(...elbow,.047,.051,.052,C);
    line([.099,h-.063,u],[.133,h+.073,u-.081*side],.066,tint(C,1.13));
    line([.115,h-.025,u],[.116,h+.131,u+.069*side],.035,tint(C,1.18));
   }
   for(let i=0;i<3;i++){
    const f=.13-.122*i;
    ribbon([[f,-.088,side*.162],[f,.008,side*(.319+.064*sin(i+1))],
     [f*1.54+.068*move*sin(t+3*i+side),-.258,side*(.392+.044*sin(i))]],.034,C,.54);
   }
   if(detail)for(let i=0;i<13;i++){
    const f=.135*cos(i*1.3),z=.26*side*sin(i*3.7)**2;
    oval(f,-.02+.156*Math.sqrt(Math.max(0,1-(f/.205)**2-(z/.374)**2)),z,.019,.009,.024,tint(C,.61+.69*(i%2)));
   }
  }
  return;
 }
 // Radiating guard hairs fall over a shorter undercoat. Keep the muzzle clear.
 oval(-.068,-.012,0,.301,.203,.279,C);
 oval(.178,.073,0,.171,.149,.185,C);
 oval(.348,.115,0,.116,.061,.074,tint(C,.87),.21);
 oval(.449,.14,0,.058,.052,.066,[.218,.081,.048]);
 if(!mid)return;
 for(const side of [-1,1]){
  eye(.279,.131,.123*side,.043);
  for(let j=0;j<4;j++){
   const f=.186-.121*j,stroke=sin(t+PI*j+side*1.5)*move;
   ribbon([[f,-.036,.132*side],[f,-.15,.269*side],[f*1.26+.039*stroke,-.228+.039*stroke,.311*side]],.026,C,.49);
  }
 }
 if(detail)for(let j=0;j<64;j++){
  const z=.242*sin(j*2.397),x=.106*cos(j*3.697),h=.228-.094*(z/.249)**2;
  line([x,h-.043,z*.69],[x-.183,h+.019*sin(j),z],.011,[.579,.414,.304]);
 }
 const n=detail?118:26;
 for(let i=0;i<n;i++){
  const q=.671+(tau-1.342)*(i+.5)/n,f=cos(q),s=sin(q);
  const u=.5+.5*sin(i*82.71),r=.36+.067*u,b=.062*cos(i*37.7);
  const hue=[.54+.17*u,.42+.169*u,.339+.151*u];
  const root=[-.032+.164*f,.218+.044*f+.03*u,.073*s];
  const arch=[-.088+.341*f,.094+.055*u+.019*f,.302*s];
  const tip=[-.099+r*f+b,-.19+.083*u+.036*f,r*s];
  const kink=[.56*arch[0]+.44*tip[0]+b*.28,.48*(arch[1]+tip[1]),.53*arch[2]+.56*tip[2]];
  ribbon([root,arch,kink,tip],detail?.015+.008*u:.043,hue,.34);
  if(detail){
   line([arch[0],arch[1]-.041,arch[2]],[tip[0]+.051*f,tip[1]-.021,tip[2]+.048*s],.005,tint(hue,1.13));
   if(i%2===0)line([-.036+.116*f,.211,.085*s],[arch[0]-.031,arch[1]+.048,arch[2]],.009,tint(hue,.86));
  }
 }
}

function curl({oval,line,ribbon,eye,C,t,detail,mid,move},grounded){
 // The neck bends up into a pale hook. Stagger the colored scales around
 // its circumference so the pattern remains readable from below.
 oval(.078,.137,0,.235,.226,.207,C,-.38);
 line([-.232,-.116,0],[-.051,.167,0],.175,pearl);
 oval(.255,.092,0,.147,.158,.16,pearl);
 if(!mid)return;
 for(const side of [-1,1]){
  oval(.306,.063,.113*side,.084,.076,.047,chalk);
  eye(.347,.081,.145*side,.035);
 }
 for(let i=0;i<5;i++){
  const s=(i-2)*.052,f=-.238+.067*cos(3*i);
  const wave=.084*sin(1.4*t+1.51*i);
  if(grounded){
   const stride=move*sin(t+i*2.4);
   const toe=.092+.235*cos(i*1.27)+.112*stride;
   ribbon([[f,-.122,s],[f-.053,-.262,s*1.36],[(f+toe)*.5,-.338+.045*stride,s*2.38],[toe,-.36+.053*Math.max(0,stride),s*2.83]],.044,coral,.44);
  }else ribbon([[f,-.122,s],[f-.077,-.242,s*1.35],[f+wave-.12,-.37,s*1.55],[f+wave-.196,-.41+.032*i,s*1.84]],.04,i%2?coral:[.376,.173,.201],.44);
 }
 if(!detail)return;
 for(let row=0;row<4;row++){
  const f=-.167+.039*row,h=-.016+.057*row;
  for(let i=0;i<8;i++){
   const angle=(i+.5*(row%2))*PI/4;
   oval(f+.141*cos(angle),h-.097*cos(angle),.168*sin(angle),.032,.036,.036,sandstone,.83);
  }
 }
 for(let j=0;j<2;j++)oval(-.237+.043*j,-.121+.05*j,0,.191,.038,.192,white,-.53);
}

function veil({oval,line,eye,C,t,detail,mid,down,close},animal){
 // A continuous mantle. The chromatophores follow the animal's local
 // surface coordinates in the fragment shader, including when it rolls.
 const blue=[.071,.146,.206],pink=[.266,.132,.157];
 // Shorter spacing than the brief squid shifts the reflectance peak
 // into the blue. A sparse layer leaves the intrinsic pigment dominant.
 const spacing=.827+.012*sin(53*(animal?.len??0));
 function tissue(e,depth){
  if(!e)return;
  e.squidIridophore=true;e.spacing=spacing;e.coverage=.23;
  e.density*=1-Math.exp(-depth);
  e.soft=.44;
 }
 if(animal&&mid){
  const core=oval(-.084,-.004,0,.366,.142,.208,tint(C,.91),.045,.41);
  if(core)core.veil=true;
 }
 const mantle=oval(-.105,0,0,.411,.159,.241,C,.045,.29);
 if(mantle){
  mantle.veil=true;
  if(animal&&mid)tissue(mantle,1.19);
 }
 if(detail){
  // Distribute a translucent nap over both sides of the mantle.
  const count=close?2230:376;
  for(let i=0;i<count;i++){
   const w=.5+.5*sin(i*86.31+13*sin(i*3.1));
   const u=(i+.5)/count*1.73-.997,v=Math.sqrt(1-u*u),q=i*2.399963+.061*sin(i*14.8);
   const f=.411*u,y=.159*v*cos(q),b=.241*v*sin(q),k=1.125+.074*w;
   down(-.105+k*(f-.045*y),(y+.045*f)*k,b*k,
    (close?.017:.026)*(.87+.25*w),u/.411,v*cos(q)/.159,v*sin(q)/.241,
    tint(C,1.07+.27*w),.28);
  }
 }
 oval(.276,.012,0,.152,.116,.175,pink,.04);
 if(!mid)return;
 oval(.405,.059,0,.068,.047,.074,[.266,.128,.144],.18);
 oval(.462,.069,0,.024,.022,.046,[.16,.079,.09]);
 for(const side of [-1,1]){
  if(animal){
   oval(.321,.037,side*.149,.063,.061,.042,[.29,.182,.17]);
   const lens=oval(.331,.041,side*.166,.053,.052,.041,[.24,.38,.44],0,.13);
   if(lens){
    const gaze=animal.gazeWeight??0;
    lens.iris={side,round:true,f:.075+.28*side*gaze*sin(animal.gazeYaw??0),
     h:.055+.3*gaze*sin(animal.gazePitch??0)};
    lens.micro=true;
   }
  }else{
   oval(.321,.037,side*.149,.063,.061,.042,[.384,.268,.235]);
   eye(.338,.044,.179*side,.035);
  }
  // An overlapping skirt with a travelling wave along its free edge.
  const n=detail?30:10;
  for(let j=0;j<=n;j++){
   const u=(j+.5)/(n+1),s=sin(PI*u),f=-.496+.736*u;
   const h=.043*sin(10*u+t*1.8)*s-.013;
   const fin=oval(f,h,side*(.029+.185*s**.72),detail?.048:.078,.017,.117*s**.57,blue,
    .37*cos(10*u+t*1.8)*s,.34);
   if(animal)tissue(fin,(detail?.56:.91)*(.75+.52*s));
   if(detail){
    const z=.029+.185*s**.72+.131*s**.57;
    for(let k=0;k<(close?7:2);k++){
     const w=.5+.5*cos((k+3.1*j)*52.7+side);
     const x=f+.026*w;
     down(x,h+.009*sin(j+2*k),side*(z+.009*w),.010,0,.7,side,tint(blue,.93+.16*w),.31);
    }
   }
  }
  // Each arm is a tapered sweep. Extend the longitudinal covariance
  // through the next sample so its cross-section stays round at a bend.
  for(let i=0;i<4;i++){
   const reach=i===1?.29:.158+.027*cos(i*1.8),n=detail?12:6;
   const at=u=>{
    const q=t*1.41+i*1.39+.48*side;
    return [.361+reach*u-.041*u**4,
     -.022-.02*i+u*(.044*sin(q+u*3.25)+.017*i)-.036*u*u,
     side*(.017+.03*i+u*(.021*i+.026*sin(q+u*3.9)))];
   };
   for(let j=0;j<n;j++){
    const u=j/n,r=(.03-.023*u)*(i===1?.87:1);
    const tip=i===1&&u>.74;
    line(at(Math.max(0,u-1.3/n)),at(Math.min(1,u+1.8/n)),tip?.014:r,tip?[.328,.184,.192]:pink);
   }
  }
 }
}

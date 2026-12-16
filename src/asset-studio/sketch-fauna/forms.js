import {shellSurface} from './shell.js';
import {sketchById} from './residents.js';

const ink=[.012,.009,.012],white=[.87,.81,.705],chalk=[.695,.609,.489],pearl=[.81,.743,.632],
 coral=[.472,.217,.237],apricot=[.569,.281,.097],tau=2*Math.PI;
const {cos,sin,PI}=Math;
const tint=(color,k)=>color.map(c=>Math.min(1,c*k));

// All sculpt coordinates are in body lengths, forward/up/side. Articulate
// around the physical centre. LOD changes only the emitted covariances.
export function drawSketch(a,L,density,detail,mid,out,ellipsoid,segment){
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
 function eye(f,h,s,r){
  oval(f,h,s,r,r*1.06,r,ink,0,.38);
 }
 function ribbon(points,r,color,tip=.6){
  for(let i=1;i<points.length;i++)line(points[i-1],points[i],r*(1+(tip-1)*(i-1)/Math.max(1,points.length-2)),color);
 }
 const shape={oval,line,eye,ribbon,C,t,move,detail,mid};
 if(id==='hobbleshell'){
  const fold=a.retracted,roll=fold?0:struggling?.27*sin(t):a.shellRoll??0;
  const c=cos(roll),s=sin(roll),drop=fold?-.185:0;
  const rot=([f,h,b])=>[F*f-Z*(h*s+b*c),h*c-b*s,Z*f+F*(h*s+b*c)];
  for(const row of shellSurface(a.shellForm??0,a.shellSeed??a.id,detail?2:mid?1:0)){
   const [x,y,z]=rot(row.p),axis=rot(row.a),side=rot(row.b);
   const lobe=ellipsoid(out,X+L*x,Y+L*(y+drop),W+L*z,axis[0]*L,axis[1]*L,axis[2]*L,
    side[0]*L,side[1]*L,side[2]*L,row.thickness/Math.hypot(...side),...row.color,density,.08,water,.82);
   if(lobe&&row.normal)[lobe.nx,lobe.ny,lobe.nz]=rot(row.normal);
  }
  if(!fold)for(const side of [-1,1]){
   const cycle=struggling?t:a.stepPhase??0,k=side*sin(cycle);
   const x=.115*k+.014,h=-.428+.121*Math.max(0,-side*cos(cycle))*(struggling?1:move);
   ribbon([[-.056,-.103,.075*side],[-.019+.05*k,-.291,.094*side],[x,h,.118*side],[x+.072,h-.009,.127*side]],.028,ink,.77);
  }
  return;
 }
 if(id==='blue-veilfin'){veil(shape);return;}
 if(id==='checker-curl'){curl(shape,a.grounded);return;}
 if(id==='violet-lookout'){
  // One long blunt profile. Keep feet, flanks and face the same slate tone.
  const jump=a.jumping||struggling,lean=jump?.38:move*.26;
  const body=(x,h,s)=>[x*cos(lean)+h*sin(lean),h*cos(lean)-x*sin(lean),s];
  oval(...body(0,.064,0),.182,.486,.196,C,-lean);
  for(const side of [-1,1]){
   eye(...body(.158,.292,side*.08),.026);
   if(!mid)continue;
   const k=side*move*sin(t),f=.041+.219*k;
   const h=-.623+.119*Math.max(0,k)+(jump?.15:0);
   const hip=body(0,-.224,.073*side);
   const knee=[f*.44+.047,-.443+.091*Math.max(0,k),.138*side];
   ribbon([hip,knee,[f,h,.157*side],[f+.11,h-.008,.17*side]],.054,C,.59);
   const palm=a.haulId?[.267,-.096,.066*side]:[-.047-.111*k,jump?.19:-.071+.035*k,.358*side];
   ribbon([body(.007,.05,.144*side),[.015-.048*k,.011,.26*side],palm],.033,C,.68);
   if(detail)for(let i=0;i<3;i++)line(palm,[palm[0]+.039-.027*i,palm[1]-.036,palm[2]+side*.026],.009,C);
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
   if(detail&&i%2===0)for(const sign of [-1,1])
    line([p[0],p[1]-.025,p[2]+sign*r*.73],[p[0]-.026,p[1]-.052,p[2]+sign*r*1.34],.004,chalk);
   prev=p;
  }
  if(mid)for(const side of [-1,1])eye(prev[0]+.048,prev[1]+.046,prev[2]+side*.062,.016);
  return;
 }
 if(id==='milk-star'){
  oval(0,-.036,0,.32,.147,.314,C);
  for(let j=0;j<3;j++){
   const a=j*tau/3,f=cos(a),s=sin(a);
   const at=(r,h,b=0)=>[r*f-s*b,h,r*s+f*b];
   oval(...at(-.29,-.058),.143,.091,.143,pearl);
   line(at(.113,-.045),at(.386,.089),.128,C);
   oval(...at(.369,.093),.114,.084,.114,chalk);
   oval(...at(.392,.153),.078,.04,.078,[.355,.274,.18]);
   if(!detail)continue;
   for(let i=0;i<12;i++){
    const q=tau*i/12;
    oval(...at(.387+.089*cos(q),.155-.02*cos(q),.089*sin(q)),.032,.025,.032,pearl);
    const b=.129*sin(q);
    if(i>=3&&i<=9)line(at(.051,.107,b*.45),at(.30,.114,b*.81),.013,pearl);
   }
   for(let i=0;i<5;i++){
    const q=a+PI+.33*(i-2);
    line([.13*cos(q),.091,.13*sin(q)],[.394*cos(q),-.021,.394*sin(q)],.012,tint(chalk,.88+.034*i));
   }
  }
  return;
 }
 if(id==='mudbean'){
  oval(0,-.02,0,.205,.157,.374,C);
  if(!mid)return;
  for(const side of [-1,1]){
   eye(.136,.114,side*.149,.044);
   const wave=.093*sin(t*.55+side),u=side*(.478+wave);
   ribbon([[0,-.035,side*.223],[.011,.051,side*.54],[.1,.319,u]],.061,C,.89);
   line([.086,.225,u],[.12,.37+wave*.5,u-.081*side],.066,tint(C,1.13));
   line([.102,.296,u],[.103,.429+wave*.5,u+.069*side],.035,tint(C,1.18));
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
   oval(f+.141*cos(angle),h-.097*cos(angle),.168*sin(angle),.032,.036,.036,apricot,.83);
  }
 }
 for(let j=0;j<2;j++)oval(-.237+.043*j,-.121+.05*j,0,.191,.038,.192,white,-.53);
}

function veil({oval,line,ribbon,eye,C,t,detail,mid}){
 const blue=[.074,.155,.213],pale=[.164,.272,.31],pink=[.266,.132,.157];
 oval(-.093,0,0,.386,.157,.238,C,.045,.29);
 oval(-.287,-.015,0,.238,.105,.155,C);
 oval(.278,.011,0,.145,.116,.179,pink);
 if(!mid)return;
 for(const side of [-1,1]){
  oval(.321,.037,side*.149,.063,.061,.042,[.384,.268,.235]);
  eye(.338,.044,.179*side,.035);
  const n=detail?18:7;
  let prev;
  for(let j=0;j<=n;j++){
   const u=j/n,s=sin(PI*u),f=-.498+.747*u;
   const h=.039*sin(10*u+t*1.8)*s;
   const p=[f,h-.016,side*(.035+.285*s**.69)];
   line([f,h*.2,side*.142*s],p,.049,blue,.42);
   if(prev)line(prev,p,.014,pale);
   prev=p;
  }
  for(let i=0;i<3;i++){
   const s=side*(.023+i*.031),w=.028*sin(t+i);
   ribbon([[.346,.011,s],[.436,w+.038,s*1.32],[.493+i*.015,w,s*1.52],[.54-i*.02,w-.023,s*1.82]],.025,pink,.44);
  }
  if(detail)for(let j=0;j<10;j++){
   const f=-.39+.055*j,x=(f+.093)/.386,r=Math.sqrt(1-x*x);
   const z=side*r*(.105+.03*sin(j*.8)),h=.154*Math.sqrt(Math.max(0,1-x*x-(z/.238)**2));
   oval(f,h,z,.021,.012,.045+.01*cos(j),j%3?pale:blue,.15);
   oval(f,h*.67,side*.19*r,.012,.012,.018,pale);
  }
 }
}

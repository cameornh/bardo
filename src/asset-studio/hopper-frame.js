import {insectScale} from './wildlife-anatomy.js';

// Alternating tripods. The two long femora fold up alongside the tegmina.
// Lengths are in metres, spring work in joules per kilogram of animal.
const frames=new Map();
export function hopperFrame(a){
 const L=(a.size??.035)*insectScale(a)*(a.sizeScale??1);
 if(frames.has(L))return frames.get(L);
 const feet=[];
 for(const side of [-1,1]){
  const leg=(hip,f,z,upper,lower,pair,pole,extensor=false)=>feet.push({
   hip:hip*L,up:0,hipZ:side*.086*L,f:f*L,z:side*z*L,side,pair:pair*side,
   l1:upper*L,l2:lower*L,pole,outward:side*.23,extensor
  });
  leg(.22,.36,.235,.184,.22,1,-.75);
  leg(.07,.004,.29,.21,.24,-1,-.75);
  leg(-.04,-.234,.267,.408,.476,1,-.49,true);
 }
 const frame={feet,length:L,tailless:true,span:.36*L,root:0,tailSpan:0,base:.225*L,reach:.29*L,
  bodyRadius:.115*L,inertia:.105*L*L,stride:.21*L,clearance:.10*L,stepTime:.047,
  maxTurn:8,sole:.013*L,solverHz:240,spring:{travel:.24*L,accel:250,slope:.62,recovery:.72}};
 if(frames.size<32)frames.set(L,frame);
 return frame;
}

// Short paired legs carry the domed wing cases. As on the larger hopper,
// opposing tripods alternate, but all six limbs supply ordinary traction.
export function beetleFrame(a){
 const L=a.size*(a.sizeScale??1),feet=[];
 for(const side of [-1,1])for(const i of [-1,0,1]){
  feet.push({hip:(.18*i+.045)*L,up:-.065*L,hipZ:.147*L*side,f:.328*i*L,z:(.49-.064*i*i)*L*side,
   l1:.25*L,l2:.27*L,pole:.54*i-.18,outward:side*.41,pair:i?side:-side,side});
 }
 return {walker:'beetle',tailless:true,feet,length:L,span:.45*L,root:0,tailSpan:0,
  massFraction:0,base:.234*L,reach:.31*L,bodyRadius:.25*L,inertia:.174*L*L,
  stride:.20*L,clearance:.088*L,stepTime:.032,solverHz:180,maxTurn:10,sole:.016*L,
  contactTolerance:.26*L,turnResponse:22,variableCadence:true};
}

// The front half bears three closely spaced pairs of feet. The
// six broad abdominal segments follow as a flexible load.
export function springtailFrame(a){
 const L=a.size*(a.sizeScale??1),feet=[];
 for(const side of [-1,1])for(let i=-1;i<=1;i++){
  feet.push({hip:(.151+.099*i)*L,up:-.057*L,hipZ:.086*L*side,
   f:(.154+.174*i)*L,z:(.226-.024*i*i)*L*side,
   l1:.125*L,l2:.149*L,pole:.7*i-.08,outward:side*.48,pair:i?side:-side,side});
 }
 return {walker:'springtail',feet,length:L,span:.3*L,root:0,lift:0,tailSpan:.452*L,
  links:6,massFraction:.47,tailRadius:.098*L,tailProfile:t=>L*(.097+.016*Math.sin(Math.PI*t)-.034*t**5),
  bend:.32,stiffness:76,drag:19,friction:10,base:.131*L,reach:.165*L,bodyRadius:.113*L,inertia:.083*L*L,
  stride:.138*L,clearance:.046*L,stepTime:.035,solverHz:240,maxTurn:11,sole:.009*L,
  contactTolerance:.139*L,turnResponse:22,variableCadence:true};
}

// Three short thoracic segments carry the legs. The heavier abdomen
// trails behind them and transfers drag and contact back to the thorax.
export function earwigFrame(a){
 const L=a.size*(a.sizeScale??1),feet=[];
 for(const side of [-1,1])for(let i=-1;i<=1;i++){
  feet.push({hip:(.092+.095*i)*L,up:-.036*L,hipZ:.056*L*side,
   f:(.076+.216*i)*L,z:(.246-.031*i*i)*side*L,
   l1:.14*L,l2:.163*L,pole:.74*i-.14,outward:side*.36,pair:i?side:-side,side});
 }
 return {walker:'earwig',feet,length:L,span:.25*L,root:-.048*L,lift:-.01*L,tailSpan:.43*L,
  links:6,massFraction:.37,tailRadius:.063*L,tailProfile:t=>L*(.056+.012*Math.sin(Math.PI*t)),
  bend:.42,stiffness:56,drag:18,friction:12,
  base:.103*L,reach:.17*L,bodyRadius:.089*L,inertia:.089*L*L,
  stride:.157*L,clearance:.056*L,stepTime:.035,solverHz:180,maxTurn:9,sole:.009*L,
  contactTolerance:.127*L,turnResponse:23,variableCadence:true};
}

// The wing cases end just behind the hind coxae. Seven exposed
// abdominal segments bend behind them, narrowing towards the tip.
export function roveFrame(a){
 const L=a.size*(a.sizeScale??1),feet=[];
 for(const side of [-1,1])for(let i=-1;i<=1;i++){
  feet.push({hip:(.141+.107*i)*L,up:-.044*L,hipZ:.067*L*side,
   f:(.084+.252*i)*L,z:(.302-.045*i*i)*side*L,
   l1:.17*L,l2:.195*L,pole:.72*i-.18,outward:side*.37,pair:i?side:-side,side});
 }
 return {walker:'rove',feet,length:L,span:.32*L,root:-.045*L,lift:-.01*L,tailSpan:.456*L,
  links:7,massFraction:.35,tailRadius:.065*L,tailProfile:t=>L*(.064+.013*Math.sin(Math.PI*t)-.032*t**3),
  bend:.48,stiffness:65,drag:17,friction:10,
  base:.123*L,reach:.181*L,bodyRadius:.103*L,inertia:.093*L*L,
  stride:.184*L,clearance:.067*L,stepTime:.031,solverHz:240,maxTurn:12,sole:.01*L,
  contactTolerance:.133*L,turnResponse:26,variableCadence:true};
}

// Seven pairs under the thoracic plates. Opposite feet in each row
// alternate loads, with the next row already bracing as a foot lifts.
export function isopodFrame(a){
 const L=a.size*(a.sizeScale??1),feet=[];
 for(const side of [-1,1])for(let i=-3;i<=3;i++){
  feet.push({hip:(.036+.091*i)*L,up:-.062*L,hipZ:.154*L*side,
   f:(.02+.131*i)*L,z:(.313-.006*i*i)*L*side,
   l1:.127*L,l2:.16*L,pole:.23*i-.12,outward:side*.36,pair:i%2?side:-side,side});
 }
 return {walker:'isopod',tailless:true,feet,length:L,span:.39*L,root:0,tailSpan:0,
  massFraction:0,base:.161*L,reach:.217*L,bodyRadius:.233*L,inertia:.124*L*L,
  stride:.124*L,clearance:.046*L,stepTime:.037,solverHz:180,maxTurn:8,sole:.011*L,
  contactTolerance:.136*L,turnResponse:19,variableCadence:true};
}

// Four walking pairs behind the filtering claws. The abdomen widens
// towards its fourth segment, with a narrower joint at the tail fan.
export function mudFrame(a){
 const L=a.len*a.sizeScale,feet=[];
 for(const side of [-1,1])for(let i=0;i<4;i++){
  const x=.116-i*.075;
  feet.push({hip:x*L,up:-.048*L,hipZ:side*.074*L,
   f:(x+.06*(1.5-i))*L,z:side*(.19+.018*Math.sin(i))*L,
   l1:.12*L,l2:.138*L,pole:i<2?.55:-.72,outward:side*.31,pair:i%2?side:-side,side});
 }
 return {walker:'mud',feet,length:L,span:.283*L,root:-.127*L,lift:-.005*L,tailSpan:.434*L,
  massFraction:.34,links:6,tailRadius:.074*L,tailProfile:t=>L*(.063+.024*Math.sin(t*2.85)-.023*t**5),
  bend:.51,stiffness:52,drag:18,friction:13,base:.129*L,reach:.185*L,bodyRadius:.095*L,
  inertia:.097*L*L,contactTolerance:.095*L,stride:.145*L,clearance:.05*L,stepTime:.068,
  solverHz:180,maxTurn:5.3,sole:.009*L,turnResponse:16,variableCadence:true,wade:true,
  depth:.213*L,frontalArea:.036*L*L,planArea:.143*L*L};
}

// Five walking pairs behind two pairs of feeding appendages. The curved
// rear abdomen carries a small part of the mass and trails in the flow.
export function amphipodFrame(a){
 const L=a.len*(a.sizeScale??1),feet=[];
 for(const side of [-1,1])for(let i=-2;i<=2;i++){
  const hip=.087*i-.009;
  feet.push({hip:hip*L,up:-.059*L,hipZ:.079*L*side,
   f:(hip+.075*i)*L,z:side*(.226-.012*i*i)*L,
   l1:.153*L,l2:.178*L,pole:i<0?-.65:.58,outward:side*.37,pair:i%2?side:-side,side});
 }
 return {walker:'amphipod',feet,length:L,span:.34*L,root:-.245*L,lift:-.035*L,tailSpan:.255*L,
  massFraction:.097,links:3,tailRadius:.089*L,bend:.85,stiffness:26,drag:18,friction:14,
  base:.191*L,reach:.242*L,bodyRadius:.128*L,inertia:.084*L*L,contactTolerance:.13*L,
  stride:.137*L,clearance:.048*L,stepTime:.039,solverHz:180,maxTurn:8,sole:.009*L,
  turnResponse:24,variableCadence:true,wade:true,depth:.32*L,frontalArea:.048*L*L,planArea:.139*L*L};
}

import {Vector3 as V} from 'three';
import {axisPoint} from './reptile-anatomy.js';

const frames=new WeakMap();
export function raccoonFrame(a){
 const L=a.len*(a.sizeScale??1),cached=frames.get(a);
 if(cached?.length===L)return cached;
 const feet=[];
 for(const side of [-1,1])for(const rear of [false,true]){
  const f=(rear?-.225:.17)*L;
  feet.push({side,rear,hip:f,hipZ:side*.10*L,up:0,f,z:side*.116*L,
   l1:.19*L,l2:.197*L,pole:rear?1:-1,pair:rear?side:-side});
 }
 const frame={walker:'raccoon',hip:true,length:L,feet,base:.36*L,span:.22*L,centerHeight:0,
  root:-.37*L,lift:.026*L,tailSpan:.56*L,tailRadius:.075*L,links:10,tailProfile:t=>L*(.079-.036*t**3),
  massFraction:.037,bend:.57,stiffness:20,drag:13,friction:9,reach:.12*L,bodyRadius:.17*L,
  inertia:.068*L*L,stride:.24*L,clearance:.065*L,stepTime:.18,maxTurn:4,sole:.022*L,
  contactTolerance:.046*L,variableCadence:true,minFreeboard:-.045};
 frames.set(a,frame);
 return frame;
}

function basis(yaw,pitch=0){
 const z=new V(-Math.sin(yaw),0,Math.cos(yaw));
 const x=new V(z.z*Math.cos(pitch),Math.sin(pitch),-z.x*Math.cos(pitch));
 return {x,y:z.clone().cross(x),z};
}
function local(p,axes,L){
 return (f,h,w=0)=>p.clone().addScaledVector(axes.x,f*L).addScaledVector(axes.y,h*L).addScaledVector(axes.z,w*L);
}

// One neck pivot. The projected length of the reach depends on the
// height of the morsel. Turning the head does not rotate planted feet.
const neck=.218,snout=.211;
function shoulder(a,L){return new V().copy(axisPoint(a,.18*L,.02*L));}
export function muzzleReach(a,y){
 const L=raccoonFrame(a).length;
 return .18*L+Math.sqrt(Math.max(0,((neck+snout)*L)**2-(shoulder(a,L).y-y)**2));
}
export function raccoonHead(a){
 const L=raccoonFrame(a).length,root=shoulder(a,L);
 const weight=a.gazeWeight||0,lower=a.stoop||0;
 const rest=-.10+.56*weight*(a.gazePitch||0);
 const pitch=Math.asin(Math.max(-.97,Math.min(.5,((a.attention?.y??a.bed??root.y)-root.y)/((neck+snout)*L))));
 const axes=basis(a.yaw+.88*(a.gazeYaw||0)*weight,rest+lower*(pitch-rest));
 const head=root.clone().addScaledVector(axes.x,L*neck);
 const face=local(head,axes,L);
 // Move around the curved mask, keeping the eyes seated at the
 // same distance from the head pivot. Sight uses their midpoint.
 const socket=side=>face(.113,.024,side*.107);
 return {root,head,face,axes,socket,eye:socket(0),nose:face(snout,0)};
}

const charcoal=[.055,.041,.034],black=[.012,.009,.009],cream=[.76,.69,.56],silver=[.39,.35,.29];
export function raccoonParts(a,detail=true){
 const parts=[],frame=raccoonFrame(a),L=frame.length;
 const body=basis(a.yaw,a.stride?.pitch),at=local(new V().copy(a),body,L);
 function add(center,axes,l,h,w,color,mark=false,materialId='animal-hide'){
  parts.push({center,...axes,l:l*L,h:h*L,w:w*L,color,mark,materialId});
 }
 function link(p,q,r,color,mark=false){
  const d=q.clone().sub(p),span=d.length()/L;
  if(span<1e-6)return;
  const axes=basis(Math.atan2(d.z,d.x),Math.atan2(d.y,Math.hypot(d.x,d.z)));
  add(p.clone().lerp(q,.5),axes,.5*span+r*.75,r,r,color,mark);
 }
 const coat=[.28,.241,.192].map(v=>v*(.8+.38*(a.rank??.5)));
 add(at(-.045,.008),body,.37,.172,.152,coat);
 add(at(-.196,.022),body,.224,.187,.163,coat);
 const {root,head,face,axes,socket}=raccoonHead(a);
 link(root,head,.122,coat);
 add(head,axes,.141,.123,.148,silver);
 add(face(.111,-.014),axes,.094,.057,.066,cream);
 add(face(.17,-.014),axes,.044,.036,.049,cream);
 add(face(.202,.002),axes,.022,.022,.032,black,true);
 for(const s of [-1,1]){
  add(face(-.05,.11,.096*s),axes,.042,.069,.054,cream,true);
  add(face(-.026,.112,.095*s),axes,.031,.056,.045,charcoal,true);
  add(face(.021,-.045,.09*s),axes,.103,.058,.074,cream);
  const cheek=basis(Math.atan2(axes.x.z,axes.x.x)-s*.78,Math.asin(axes.x.y)+.17);
  add(face(.082,.012,s*.097),cheek,.107,.051,.046,charcoal,true);
  add(face(.068,.069,s*.091),cheek,.078,.018,.042,cream,true);
  // Resolve the two sight lines separately as the animal lowers its
  // muzzle. Keep the pupil on its own globe even for a nearby target.
  const eye=socket(s);
  const sight=axes.x.clone().addScaledVector(axes.z,s*.49).normalize();
  const target=a.attention;
  if(target&&a.gazeWeight){
   const ray=new V().copy(target).sub(eye).normalize();
   sight.lerp(ray,.44*a.gazeWeight).normalize();
  }
  add(eye,axes,.024,.023,.023,[.108,.055,.021],true,'fauna-eye-gloss');
  add(eye.clone().addScaledVector(sight,.013*L),axes,.016,.017,.017,black,true,'fauna-eye-gloss');
 }
 for(const [i,f] of (a.stride?.feet??[]).entries()){
  const hip=new V(f.hx,f.hy,f.hz),knee=new V(f.kx,f.ky,f.kz),paw=new V().copy(f);
  const back=frame.feet[i].rear;
  link(hip,knee,back?.082:.061,coat);
  link(knee,paw,back?.041:.034,charcoal);
  const foot=basis(f.yaw),toe=local(paw,foot,L);
  add(toe(.018,0),foot,.063,.023,.035,charcoal);
  if(detail)for(let j=-2;j<=2;j++)add(toe(.067-.005*j*j,-.009,j*.014),foot,.031,.012,.008,black,true);
 }
 let p=at(frame.root/L,frame.lift/L);
 for(const [i,n] of (a.stride?.tail?.nodes??[]).entries()){
  const q=new V().copy(n);
  link(p,q,n.r/L,i%2?charcoal:silver,true);
  p=q;
 }
 return parts;
}

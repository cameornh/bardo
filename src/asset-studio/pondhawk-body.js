// The thorax carries four independent wing roots and three pairs of legs.
// Coordinates here are fractions of body length, positive forward and up.
const {cos,sin,hypot,max,min,atan,sqrt}=Math;
export const bodySize=a=>a.size*(a.sizeScale??1);

export function hawkFrame(a){
 const L=bodySize(a),b=a.buzz,c=cos(a.yaw),s=sin(a.yaw);
 const coupled=b.coupled;
 const pitch=atan(b.tilt+(b.slopeX??0)*c+(b.slopeZ??0)*s);
 const roll=atan(((b.slopeZ??0)*c-(b.slopeX??0)*s)*cos(pitch));
 const point=(x,y,z=0)=>{
  const v=y*cos(roll)+z*sin(roll),w=z*cos(roll)-y*sin(roll),u=x*cos(pitch)-v*sin(pitch);
  return [a.x+L*(u*c-w*s),a.y+L*(v*cos(pitch)+x*sin(pitch)),a.z+L*(u*s+w*c)];
 };
 // Compound eyes move with the head, not independently within it.
 const angle=(a.gazeWeight??0)*(a.gazeYaw??0)*.67,nod=(a.gazeWeight??0)*(a.gazePitch??0)*.58;
 const head=(x,y,z=0)=>{
  const f=x*cos(nod)-y*sin(nod);
  return point((coupled?.195:.108)+f*cos(angle)-z*sin(angle),.018+x*sin(nod)+y*cos(nod),z*cos(angle)+f*sin(angle));
 };
 const tail=(d,y=0,z=0)=>point(-.08-d*cos(b.swing)*cos(b.elevation),y+d*sin(b.elevation),z+d*sin(b.swing)*cos(b.elevation));
 // Coupled wing pairs share a downstroke and sweep back over the
 // abdomen as wing effort subsides.
 point.coupled=coupled;
 point.brushFeet=b.brushFeet;
 const wing=(side,hind,chord,r,y=0)=>{
  if(coupled){
   const stroke=.1+b.amplitude*.96*sin(b.phase);
   const sweep=1.04-.76*min(1,b.amplitude*1.46),span=r*cos(stroke)-y*sin(stroke);
   return point((hind?-.058:.046)+chord*cos(sweep)-span*sin(sweep),
    .109+r*sin(stroke)+y*cos(stroke)-(hind?.013:0),
    side*(.093+chord*sin(sweep)+span*cos(sweep)));
  }
  const stroke=.075+b.amplitude*.89*sin(b.phase+(hind?1.32:0));
  return point((hind?-.057:.052)+chord,.061+r*sin(stroke)+y*cos(stroke)-(hind?.013:0),
   side*(.043+r*cos(stroke)-y*sin(stroke)));
 };
 return {point,head,tail,wing};
}

export function footTarget(p,i,tuck=0){
 const j=i%3,side=i<3?-1:1;
 if(p.brushFeet){
  if(j===0)return p(.187,-.12,side*.063);
  return p((j===1?.18:-.22)*(1-.64*tuck),-.222+.04*tuck,side*(.212+.031*j-.17*tuck));
 }
 if(p.coupled)return p((.245-.247*j)*(1-.64*tuck),-.222+.04*tuck,side*(.212+.031*j-.17*tuck));
 // Hind legs sweep forward to form the rear of the catching basket.
 return p(.179-.18*j+tuck*(.026+.108*j),-.139+.034*tuck,side*(.139+.014*j-.092*tuck));
}

export function pondhawkPose(a){
 const frame=hawkFrame(a),{point}=frame,L=bodySize(a),b=a.buzz,legs=[];
 for(let i=0;i<6;i++){
  const j=i%3,side=i<3?-1:1;
  const root=b.coupled?point(.112-.103*j,-.075,.081*side):point(.057-.05*j,-.029,.043*side);
  const foot=b.feet[i]??footTarget(point,i,min(1,b.amplitude*1.62));
  const [dx,dy,dz]=foot.map((v,k)=>v-root[k]);
  const d=hypot(dx,dy,dz),r=hypot(dx,dz)||1e-9;
  const k=sqrt(max(0,(L*((b.coupled?.189:.133)+.008*j))**2-.25*d*d))/(d||1);
  const knee=[root[0]+dx*(.5-k*dy/r),root[1]+dy*.5+k*r,root[2]+dz*(.5-k*dy/r)];
  legs.push({root,knee,foot});
 }
 return {...frame,legs};
}

// The three pairs span a tapered opening. A fly off either side or
// above the tucked legs cannot be counted as caught.
export function basketContact(a,prey){
 const feet=pondhawkPose(a).legs.map(leg=>leg.foot);
 return withinFeet(feet,prey,.5*prey.len*(prey.sizeScale??1)+.036*bodySize(a));
}

function withinFeet(feet,prey,r){
 for(let j=0;j<3;j++){
  const u=feet[j],v=feet[j+3];
  const dx=v[0]-u[0],dy=v[1]-u[1],dz=v[2]-u[2];
  const x=prey.x-u[0],y=prey.y-u[1],z=prey.z-u[2];
  const f=max(0,min(1,(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1)));
  if(hypot(x-f*dx,y-f*dy,z-f*dz)<=r)return true;
 }
 return false;
}

// Use observed positions on successive ticks. A velocity forecast is
// useful for steering but cannot establish a catch. Interpolate in the
// fly's frame, with at most one contact radius between samples.
export function trackQuarry(a,p,dt,time){
 const b=a.buzz,old=b.track;
 if(!p){delete b.track;return;}
 const prior=old&&old.id===p.id&&old.time<time?old:null;
 const vy=prior?(p.y-prior.y)/(time-prior.time):(p.vy??0);
 const now=b.track={id:p.id,y:p.y,vy,time};
 if(!a.airborne)return false;
 const r=.5*p.len*(p.sizeScale??1)+.036*bodySize(a);
 // Only store foot positions within one relative flight step of reach.
 const speed=hypot(a.vx-(p.vx??0),a.vy-vy,a.vz-(p.vz??0));
 const close=hypot(a.x-p.x,a.y-p.y,a.z-p.z)<=bodySize(a)+r+dt*speed;
 if(!prior?.feet&&!close)return false;
 const feet=pondhawkPose(a).legs.map(({foot:[x,y,z]})=>[x-p.x,y-p.y,z-p.z]);
 const origin={x:0,y:0,z:0};
 const travel=(f,g)=>hypot(f[0]-g[0],f[1]-g[1],f[2]-g[2]);
 if(close)now.feet=feet;
 if(withinFeet(feet,origin,r))return true;
 if(!prior?.feet)return false;
 const steps=Math.ceil(max(...feet.map((f,i)=>travel(f,prior.feet[i])))/r);
 for(let j=1;j<steps;j++){
  const blend=feet.map((f,i)=>f.map((v,k)=>v+(prior.feet[i][k]-v)*j/steps));
  if(withinFeet(blend,origin,r))return true;
 }
 return false;
}

// Small-angle damped pendulum at the abdomen base. Both lateral
// acceleration and lift load the joint. Clamp against the local bed.
export function trailAbdomen(a,dt,land,ax,ay,az){
 const b=a.buzz,L=bodySize(a),lever=(b.coupled?.28:.36)*L;
 const reach=(b.coupled?.52:.69)*L,weight=b.coupled?.34:.2;
 const lateral=az*cos(a.yaw)-ax*sin(a.yaw);
 b.sideRate+=dt*(-lateral/lever-810*b.swing-48*b.sideRate);
 b.riseRate+=dt*(-ay/lever+810*(.048-b.elevation)-48*b.riseRate);
 b.swing+=dt*b.sideRate;
 b.elevation+=dt*b.riseRate;
 if(Math.abs(b.swing)>.38){b.swing=Math.sign(b.swing)*.38;b.sideRate=0;}
 if(Math.abs(b.elevation)>.46){b.elevation=Math.sign(b.elevation)*.46;b.riseRate=0;}
 if(a.y-a.bed>L)return;
 const [x,y,z]=hawkFrame(a).tail(reach/L);
 const gap=y-land.height(x,z)-(b.coupled?.066:.021)*L;
 if(gap>=0)return;
 const raise=min(.46-b.elevation,-gap/reach);
 b.elevation+=raise;
 a.y+=max(0,-gap-raise*reach);
 // Inelastic tip contact, slender rod with a fraction of total body mass.
 const speed=a.vy+b.riseRate*reach;
 const impulse=max(0,-speed)/(1+3/weight);
 a.vy+=impulse;b.riseRate+=3*impulse/(weight*reach);
}

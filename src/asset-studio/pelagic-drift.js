import {randomSequence} from './family.js';

// Representative Lagrangian samples of the regional occurrence field. Metres
// along the coast and inland, relative to the integrated bulk transport.
// The periodic boundary applies to water and contact, not the shore or stock.
export const reach=60;
export const frondDensity=1060;
export const frondMaterial='sargassum-tissue';
const tau=2*Math.PI,k=tau/reach,water=1025,air=1.2,g=9.81;

// Vertical drag at terminal speed. Use tissue volume as the unit, with
// gas volume relative to it at one atmosphere. Tissue spans the whole
// canopy, bladders its upper half. Positive depth points into the water.
// thickness = tissue volume / effective drag area (including Cd).
export function buoyancy(gas,thickness,density=water,tissue=frondDensity){
 const weight=(tissue+air*gas)/density;
 const excess=1+gas-weight;
 return {gas,weight,drag:2*g*thickness,rise:Math.sign(excess)*Math.sqrt(2*g*thickness*Math.abs(excess))};
}

// Displaced volume in tissue units. immerse() inverts this curve for
// sustained drag. A fast pressure pulse can only wet the remaining volume.
export function displacedVolume({h,gas},depth){
 const q=Math.max(-1,Math.min(1,depth/h));
 return .5*(1+q)+gas*Math.max(0,q);
}

export function immerse(p,down,dt){
 const {h,weight,gas,drag,rise}=p;
 // Equate buoyancy to weight plus the vertical drag of the descending
 // water in the wave-following frame. Inside the canopy the relaxation
 // time is short. Solve the fraction submerged implicitly to avoid
 // bouncing across the interface. Outside it integrate actual slip.
 const load=weight+down*Math.abs(down)/drag;
 const draft=h*(load<.5?2*load-1:(load-.5)/(.5+gas));
 if(p.depth<=h&&load<=1+gas)return Math.max(-h,draft);
 return Math.max(-h,Math.min(h,draft),p.depth+dt*(down-rise));
}

// Changing the bulk material replaces mass at fixed tissue volume. Keep
// the gas, orientation and position. The next drift step resolves the draft.
export function setFrondDensity(field,tissue=frondDensity){
 if(!field||(field.tissue??frondDensity)===tissue)return;
 field.tissue=tissue;
 for(const p of field.parts)Object.assign(p,buoyancy(p.gas,p.drag/(2*g),water,tissue));
}

export function driftField(seed,count=144,tissue=frondDensity){
 const rand=randomSequence(seed^0x8253b7);
 const field={phase:tau*rand(),time:0,drift:0,tissue,parts:[]};
 for(let i=0;i<count;i++){
  const u=rand()*reach,v=rand()*reach,r=.19+.31*rand();
  const gas=.079+.06*rand(),h=.115*r;
  const p={u,v,r,h,yaw:rand()*tau,depth:0,...buoyancy(gas,.00235,water,tissue)};
  p.depth=immerse(p,0,0);
  field.parts.push(p);
 }
 return field;
}

// Crossing circulation cells in the translating parcel. For q = |k|d,
// the horizontal speed along k is -U sin(phase) F'(q) and the downward
// speed is U cos(phase) F(q). Divergence and spatial mean both vanish.
// These are fluxes through the stirred layer beneath the waves, rather
// than a normal velocity imposed at a flat air-water boundary.
function mode(a,b,phase,speed){
 const m=Math.hypot(a,b);
 return {a:a*k,b:b*k,x:a/m,y:b/m,k:m*k,phase,speed};
}
function streaks(field,f,dt){
 const speed=f.windSpeed;
 if(!(speed>0))return [];
 const x=f.alongWind/speed,y=f.onshoreWindMs/speed;
 const m=Math.round(8*y),n=-Math.round(8*x);
 const u=.056*Math.tanh(.108*speed),a=field.phase;
 const mix=Math.min(.11,.011*f.waveEnergy);
 // Integrate the travelling phase. Re-evaluating its entire history
 // at today's wave energy would move a streak with every gust.
 const shift=dt*(.015+mix*.16);
 const drift=field.drift+shift/2,t=field.time+dt/2;
 if(dt)field.drift+=shift;
 // Wrapping requires integer wave numbers. Superposition gives the
 // moving, strengthening and fading convergence lines. Strong waves
 // drive shorter, faster cells which can break up a raft.
 return [
  mode(m,n,a+1.3*Math.sin(.021*t+a),u*.91),
  mode(Math.round(m-n/3),Math.round(n+m/3),drift-a,.57*u),
  mode(Math.round(5*x+2*y),Math.round(5*y-2*x),a+1.2*Math.cos(.029*t),u*.61),
  mode(Math.round(13*x+7*y),Math.round(13*y-7*x),.18*t+2*a,mix)
 ];
}

// Porous crowns interleave. Resolve contact of the denser central twigs
// only when the vertical spans overlap. Opposite displacements weighted
// by wet mass (proportional to plan area) conserve the centre of mass.
// No bond or attraction is needed to maintain a mat under compression.
const bins=reach,heads=new Int32Array(bins*bins);
let next=new Int32Array(160);
const wrap=u=>u-reach*Math.round(u/reach);
export function separate(parts){
 heads.fill(-1);
 if(next.length<parts.length)next=new Int32Array(parts.length);
 for(let i=0;i<parts.length;i++){
  const p=parts[i];
  const x=Math.floor(p.u)-bins*Math.floor(p.u/reach),y=Math.floor(p.v)-bins*Math.floor(p.v/reach);
  for(let v=y-1;v<=y+1;v++)for(let u=x-1;u<=x+1;u++){
   const cell=(u+bins)%bins+bins*((v+bins)%bins);
   for(let j=heads[cell];j>=0;j=next[j]){
    const q=parts[j],z=(p.depth-q.depth)/(p.h+q.h);
    if(Math.abs(z)>=1)continue;
    let du=wrap(p.u-q.u),dv=wrap(p.v-q.v);
    // Coincident centres have no separating normal. Use the stem axis.
    if(du===0&&dv===0){du=1e-9*Math.cos(p.yaw);dv=1e-9*Math.sin(p.yaw);}
    const r=.445*(p.r+q.r),s=du*du+dv*dv;
    if(s>=r*r*(1-z*z))continue;
    const push=Math.sqrt(r*r*(1-z*z)/s)-1;
    const mp=p.r*p.r*p.weight,mq=q.r*q.r*q.weight;
    const a=push*mq/(mp+mq),b=push-a;
    p.u+=du*a;p.v+=dv*a;q.u-=du*b;q.v-=dv*b;
   }
  }
  const index=x+bins*y;
  next[i]=heads[index];heads[index]=i;
 }
}

// Sample the same current on either side of a frond. Down is measured
// relative to the local wave. A free swimmer has no buoyancy slip of its own.
export function circulation(field,f,dt=0){
 return {waves:streaks(field,f,dt),shear:Math.min(.15,.005*f.windSpeed+.009*f.waveEnergy),time:field.time+dt};
}

export function driftVelocity(out,{waves,shear,time},u,v,depth){
 let du=0,dv=0,down=0;
 for(const wave of waves){
  const phase=wave.a*u+wave.b*v+wave.phase;
  // F(q) = (1+q) exp(-4q²). The return flow below a streak can
  // carry a weakly buoyant piece out of a mat and back into rising water.
  const q=wave.k*depth,speed=wave.speed*Math.exp(-4*q*q);
  const across=-speed*Math.sin(phase)*(1-8*q*(1+q));
  du+=across*wave.x;dv+=across*wave.y;
  down+=speed*Math.cos(phase)*(1+q);
 }
 const a=3*k*v+.037*time,b=5*k*u-.025*time;
 out.u=du+shear*Math.sin(a);
 out.v=dv+shear*Math.cos(b);
 out.down=down;
 out.spin=-.5*shear*k*(5*Math.sin(b)+3*Math.cos(a));
 return out;
}

export function advanceDrift(field,seconds,f){
 if(!(seconds>0))return;
 // In accelerated calendar steps bound travel through a convergence
 // band. Interactive ticks already resolve the much faster surface roll.
 const steps=Math.ceil(seconds*(f.windSpeed>10?1.6:.64)),dt=seconds/steps;
 const flow={};
 for(let step=0;step<steps;step++){
  const current=circulation(field,f,dt);
  field.time=current.time;
  for(const p of field.parts){
   driftVelocity(flow,current,p.u,p.v,p.depth);
   p.yaw+=dt*flow.spin;
   p.u+=flow.u*dt;p.v+=flow.v*dt;
   p.depth=immerse(p,flow.down,dt);
  }
  separate(field.parts);
 }
}

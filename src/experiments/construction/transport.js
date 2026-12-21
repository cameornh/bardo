// A prescribed shaft carries finite pockets through two stationary ports.
// Port elevations set gravitational work. Both intake (inelastic capture)
// and discharge into a stationary bed dissipate relative kinetic energy.
// SI internally. Inventories in mg and work in µJ keep long ledgers exact.
import {CycleObserver} from './recurrence.js';

export const Hz=128;
const tau=2*Math.PI,g=9.81;
const open=[-Infinity,Infinity];
const [source,bin,turns,work,bearing,capture,impact,lift]=[0,1,2,3,4,5,6,7];
const positiveInt=x=>Number.isSafeInteger(x)&&x>0;
const crossed=(start,end,port)=>end<start?port>start||port<=end:port>start&&port<=end;

export class PocketWheel {
 constructor({stock=30000000,capacity=20000000,pockets=4,dose=10000,radius=.28,inertia=.024,
  speed=1,drag=.026,normal=0,friction=.32}={}){
  if(![stock,capacity,pockets,dose].every(positiveInt)||pockets>128||
   ![radius,inertia,friction].every(x=>Number.isFinite(x)&&x>0))throw RangeError('Invalid geometry or mass');
  this.radius=radius;
  this.inertia=inertia;
  this.friction=friction;
  this.capacity=capacity;
  this.dose=dose;
  this.payload=Array(pockets).fill(0);
  this.inlet=this.payload.map((_,i)=>i?1-i/pockets:0);
  this.outlet=this.inlet.map(q=>q>=.5?q-.5:q+.5);
  this.accounts=[stock,0,0,0,0,0,0,0];
  this.bounds=[[0,Infinity],[-1,capacity],open,open,open,open,open,open];
  this.phase=this.omega=this.energy=this.load=this.port=this.revision=0;
  this.event=false;
  this.setDrive({speed,drag,normal});
 }
 setDrive({speed=this.speed,drag=this.drag,normal=this.normal}){
  if(![speed,drag,normal].every(x=>Number.isFinite(x)&&x>=0)||speed>=Hz/2)
   throw RangeError('Drive must resolve both ports in one revolution');
  this.speed=speed; // rev/s
  this.drag=drag; // bearing torque, Nm
  this.normal=normal; // pad normal force, N
  this.revision++;
 }
 frame(){
  return {state:[this.phase,this.omega,this.speed,this.drag,this.normal,this.load,
   this.port,this.energy,...this.payload],accounts:this.accounts,event:this.event,revision:this.revision};
 }
 step(){
  const a=this.accounts,r=this.radius,m=this.payload,step=this.speed/Hz;
  const angle=step*tau,v=this.speed*tau*r;
  const frictionWork=Math.round(1e6*angle*(this.drag+this.friction*this.normal*r));
  this.omega=this.speed*tau;
  let stored=1e6*.5*this.inertia*this.omega**2;
  let out=frictionWork;
  a[bearing]+=frictionWork;
  this.port=0;
  const start=this.phase;
  this.phase+=step;
  this.event=this.phase>=1;
  if(this.event){this.phase--;a[turns]++;}
  for(let i=0;i<m.length;i++){
   if(crossed(start,this.phase,this.inlet[i])){
    const dm=Math.min(this.dose-m[i],a[source]);
    const loss=Math.round(.5*dm*v*v);
    a[source]-=dm;
    m[i]+=dm;
    a[capture]+=loss;
    out+=loss;
    this.port|=1;
   }else if(crossed(start,this.phase,this.outlet[i])){
    const dm=Math.min(m[i],this.capacity-a[bin]);
    const potential=Math.round(dm*g*2*r),loss=Math.round(.5*dm*v*v);
    m[i]-=dm;
    a[bin]+=dm;
    a[lift]+=potential;
    a[impact]+=loss;
    out+=potential+loss;
    this.port|=2;
   }
   stored+=m[i]*(.5*v*v+g*r*(1-Math.cos((this.phase+i/m.length)*tau)));
  }
  const next=Math.round(stored);
  // Signed work at the imposed velocity boundary, including acceleration.
  this.load=next-this.energy+out;
  a[work]+=this.load;
  this.energy=next;
 }
 read(){
  const a=this.accounts;
  return {source:a[source],bin:a[bin],turns:a[turns],payload:this.payload.slice(),phase:this.phase,
   work:a[work],heat:a[bearing]+a[capture]+a[impact],bearing:a[bearing],capture:a[capture],
   impact:a[impact],potential:a[lift],stored:this.energy,load:this.load,omega:this.omega,port:this.port};
 }
}

// Integrate up to a requested physical time. The only possible external
// contacts in this fixture are prescribed changes at the brake and shaft.
// Unknown future inputs give a zero horizon in the observer.
export function runTransport({ticks=640*Hz,edits=[],mode='guarded',checkpoints=[],...config}={}){
 const wheel=new PocketWheel(config),a=wheel.accounts;
 const observer=mode==='full'?null:new CycleObserver(wheel.bounds);
 const events=[],samples=[],spans=[];
 let tick=0,edit=0,probe=0;
 for(const times of [edits.map(x=>x.tick),checkpoints]){
  if(times.some((t,i)=>!Number.isSafeInteger(t)||t<0||t>ticks||i&&t<times[i-1]))
   throw RangeError('Expected ordered observations within the run');
 }
 if(!Number.isSafeInteger(ticks)||ticks<0)throw RangeError('Invalid tick count');
 while(true){
  while(edits[edit]?.tick===tick){
   const input=edits[edit++];
   wheel.setDrive(input);
   observer?.invalidate();
   events.push({tick,input});
  }
  while(checkpoints[probe]===tick){
   samples.push({tick,...wheel.read()});
   probe++;
  }
  if(tick===ticks)break;
  if(mode==='guarded'&&observer.ready){
   const stop=Math.min(ticks,edits[edit]?.tick??ticks,checkpoints[probe]??ticks);
   const skipped=observer.advance(wheel.frame(),stop-tick);
   if(skipped){
    spans.push([tick,tick+skipped]);
    tick+=skipped;
    continue;
   }
  }
  const from=a[source],to=a[bin];
  wheel.step();
  tick++;
  if(from&&a[source]===0)events.push({tick,limit:'empty source'});
  if(to!==wheel.capacity&&a[bin]===wheel.capacity)events.push({tick,limit:'full receiver'});
  observer?.sample(wheel.frame());
 }
 return {end:wheel.read(),events,samples,spans,skipped:observer?.skipped??0,solved:ticks-(observer?.skipped??0)};
}

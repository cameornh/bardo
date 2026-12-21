import {CycleObserver} from './recurrence.js';

// One damped link or two freely tumbling links. Unit pendulum lengths
// and bob masses. Angles measured from the downward vertical.
const g=9.81;
function rates([a,b,u,v],double,drag){
 if(!double)return [u,0,-g*Math.sin(a)-drag*u,0];
 const c=Math.cos(a-b),s=Math.sin(a-b);
 // Solve the coupled 2 x 2 mass matrix for angular accelerations.
 const f=-2*g*Math.sin(a)-s*v*v-drag*u,h=s*u*u-g*Math.sin(b)-drag*v;
 return [u,v,(f-c*h)/(2-c*c),(2*h-c*f)/(2-c*c)];
}
function energy([a,b,u,v],double){
 const first=.5*u*u+g*(1-Math.cos(a));
 return double?2*first+.5*v*v+u*v*Math.cos(a-b)+g*(1-Math.cos(b)):first;
}

export function runSwing({double=false,drag=double?0:.16,ticks=6144,hz=256}={}){
 let state=double?[2.6,2.95,0,0]:[.98,0,0,0],skipped=0,drift=0;
 const start=energy(state,double),crossings=[],observer=new CycleObserver();
 const slope=x=>rates(x,double,drag);
 for(let tick=0;tick<ticks;tick++){
  const at=(k,h)=>state.map((x,i)=>x+h*k[i]/hz);
  const a=slope(state),b=slope(at(a,.5)),c=slope(at(b,.5)),d=slope(at(c,1));
  const prev=state[0];
  state=state.map((x,i)=>x+(a[i]+2*b[i]+2*c[i]+d[i])/(6*hz));
  const event=Math.sin(prev)<0&&Math.sin(state[0])>=0&&Math.cos(state[0])>0;
  if(event)crossings.push(tick+1);
  const frame={state:[...state,drag],accounts:[],event,revision:0};
  observer.sample(frame);
  skipped+=observer.advance(frame,ticks-tick-1);
  drift=Math.max(drift,Math.abs(energy(state,double)-start));
 }
 return {start,end:energy(state,double),drift,crossings,rejected:observer.rejected,skipped};
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {bindWalkMouse} from '../src/asset-studio/walk.js';
import {sweepChain} from '../src/asset-studio/chain-sweep.js';
import {constrain} from '../src/asset-studio/passive-chain.js';
import {beachDecisionSteps} from '../src/asset-studio/playback-pacing.js';
import {advanceIsland} from '../src/asset-studio/island-clock.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';

test('Control-primary and secondary drag give the same walk displacement without pointer lock',()=>{
 const canvas=new EventTarget(),doc=new EventTarget(),turns=[];
 doc.defaultView=new EventTarget();canvas.ownerDocument=doc;
 const mouse=bindWalkMouse(canvas,{enabled:true,look:(...v)=>turns.push(v)},{controlDrag:true});
 function drag(button,ctrlKey){
  const props={pointerId:5,pointerType:'mouse',button,ctrlKey,clientX:23,clientY:7};
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'),props));
  // Releasing Control halfway should not hand the gesture back to the tool.
  doc.dispatchEvent(Object.assign(new Event('pointermove'),props,{ctrlKey:false,buttons:button?2:1,clientX:34,clientY:4}));
  doc.dispatchEvent(Object.assign(new Event('pointerup'),props));
 }
 drag(0,false);drag(0,true);drag(2,false);
 assert.deepEqual(turns,[[11,-3],[11,-3]]);mouse.dispose();
});

test('packed free links match individual mass, bend and support projections',()=>{
 const dt=1/120;
 for(const mount of [true,false])for(const count of [2,9,37,3]){
  const point=i=>({x:i*.03,y:.02*Math.sin(i),z:.016*Math.cos(i),m:i<=0?2:1/(i+1),normal:0,
   ground:i%3*.002,r:.004,chord:.087,span:.045+i*.0003,share:.4+i*.001});
  const actual=Array.from({length:count},(_,i)=>point(i+1)),expected=structuredClone(actual);
  const base=point(0),guide=point(-1),chain=mount?[structuredClone(guide),structuredClone(base),...expected]:expected;
  sweepChain(actual,11,dt,mount?base:null,guide,.049,.09);
  for(let j=0;j<11;j++){
   const start=mount?2:1,backward=mount?!(j%2):j%2;
   for(let i=start;i<chain.length;i++){
    const k=backward?chain.length-i+start-1:i;
    const p=chain[k-1],q=chain[k];
    const r=mount?chain[k-2]:p,s=mount?q:chain[k+1],min=mount?.09:q.chord;
    if(s&&(s.x-r.x)**2+(s.y-r.y)**2+(s.z-r.z)**2<min*min)constrain(r,s,min);
    constrain(p,q,mount?.049:q.span,mount?undefined:q.share);
   }
   for(const q of expected){
    const floor=q.ground+(mount?q.r:0);
    if(q.y>=floor)continue;
    if(!mount)q.normal+=(floor-q.y)/dt;
    q.y=floor;
   }
  }
  assert.deepEqual(mount?[guide,base,...actual]:actual,chain);
 }
});

test('irregular drawing intervals retain every 120 Hz step and every full beach decision',()=>{
 const clock={animalSteps:0,wildlifeStride:beachDecisionSteps},intervals=[];
 let count=0;
 const physics={stand:{},islandClock:clock,accumulator:0,advance:StudioPhysics.prototype.advance,step(){count++;}};
 const fauna={sim:{agents:[],stimuli:{setPlayer(){}}},advance(...args){intervals.push(args[4]);}};
 const view={garden:{fauna}};
 for(let i=0;i<4;i++)for(const steps of [4,19,7])advanceIsland(physics,view,{},steps/120);
 assert.equal(count,120);
 assert.deepEqual(intervals,Array(8).fill(.125));
 assert.equal(clock.animalSteps,0);
});

test('brief wind backpressure retains time without skipping work or replaying a long stall',()=>{
 const runner={active:true,queued:36,flush(){this.flushes++;},flushes:0};
 const clock={reserve:0,animalSteps:0,wildlifeStride:beachDecisionSteps};
 const physics={stand:{windRunner:runner},islandClock:clock,accumulator:0,advance:StudioPhysics.prototype.advance,step(){}};
 const view={garden:{fauna:{sim:{agents:[],stimuli:{setPlayer(){}}},advance(){}}}};
 const tick=wall=>advanceIsland(physics,view,{},wall);
 assert.equal(tick(.05),0);
 runner.queued=0;
 let seconds=0;
 for(let i=0;i<4;i++)seconds+=tick(.05);
 assert.ok(Math.abs(seconds-.25)<1e-10);
 assert.ok(clock.reserve<1e-10);
 runner.queued=36;assert.equal(tick(25),0);assert.equal(clock.reserve,.125);
 runner.queued=0;assert.ok(tick(.19)<=.2);assert.equal(runner.flushes,2);
});

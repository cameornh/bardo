import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {CordBench,cordHz,cordStock} from '../src/experiments/construction/cord.js';
import {threadCord} from '../src/experiments/construction/threading.js';

const vec=(...a)=>new Vector3(...a);
const step=(b,n)=>{for(let k=0;k<n;k++)b.step();};

// A measurement of these fixture projections only. No crossing labels
// are visible to the simulation. Compare order as well as the end span.
function crossings(p){
  const events=[];
  for(let i=0;i<p.length-1;i++)for(let j=0;j<i-1;j++){
    const a=p[i],b=p[i+1].clone().sub(a),c=p[j],d=p[j+1].clone().sub(c),e=c.clone().sub(a);
    const det=b.x*d.z-b.z*d.x;
    if(!det)continue;
    const t=(e.x*d.z-e.z*d.x)/det,u=(e.x*b.z-e.z*b.x)/det;
    if(t<=0||t>=1||u<=0||u>=1)continue;
    const dy=a.y+t*b.y-c.y-u*d.y;
    events.push([j+u,Math.sign(-dy)],[i+t,Math.sign(dy)]);
  }
  return events.sort((a,b)=>a[0]-b[0]).map(v=>v[1]);
}

test('the same two pinches draw an overhand or a straight cord depending on which side the tip exits',()=>{
  for(const through of [true,false]){
    const b=new CordBench(),r=b.rod;
    let load=0,peak=0;
    for(const phase of threadCord(b,through)){
      b.step();
      if(phase==='Under load')load=b.span;
      assert.ok(b.tension<=b.force+1e-9);
      peak=Math.max(peak,r.maxStrain());
    }
    assert.equal(r.ties,undefined);
    assert.ok(r.w.every(w=>w>0));
    assert.deepEqual(b.hands,[null,null]);
    assert.ok(peak<.08);
    if(through){
      assert.ok(load<.92*b.length);
      const signs=crossings(r.p);
      assert.equal(signs.length,6);
      assert.ok(signs.every((v,i)=>i===0||v!==signs[i-1]));
      assert.ok(b.span<.9*b.length);
      step(b,cordHz);
      b.pinch(0,0);b.pinch(1,r.p.length-1);
      b.move(0,vec(-1,.07,0));b.move(1,vec(1,.07,0));
      step(b,cordHz);
      assert.ok(b.span<.93*b.length&&b.tension>2.5);
    }else{
      assert.ok(load>.99*b.length);
      assert.equal(crossings(r.p).length,0);
      assert.ok(Math.abs(b.span-b.length)<.005);
    }
  }
});

test('withdrawing a threaded tip before cinching removes the crossing without detaching anything',()=>{
  const b=new CordBench();
  let drawn=false;
  for(const phase of threadCord(b,true,true)){
    b.step();
    if(phase==='Draw the tail out')drawn=crossings(b.rod.p).length===6;
  }
  assert.ok(drawn);
  assert.deepEqual(crossings(b.rod.p),[]);
  assert.ok(Math.abs(b.span-b.length)<.005);
});

test('swept capsules cannot switch sides in a single long jump, but a free tip can miss',()=>{
  for(const offset of [0,.5]){
    const b=new CordBench({points:[[-.2,0,0],[.2,0,0],[offset,.1,-.2],[offset,.1,.2]]});
    const r=b.rod;
    r.p[2].y=r.p[3].y=-.1;
    b.contacts.project(r);
    if(!offset){
      assert.ok(b.contacts.sweeps>0);
      assert.ok(r.p[2].y-r.p[0].y>.0219);
      const sum=points=>points.reduce((m,p,i)=>m+r.mass[i]*p.y,0);
      assert.ok(Math.abs(sum(r.p)+sum(r.prev))<1e-10);
    }else assert.equal(b.contacts.count,0);
  }
});

test('a single ray pinches only the upper strand and a parked hand keeps its position',()=>{
  const b=new CordBench();
  const hit=b.pick(new Ray(vec(0,1,.065),vec(0,-1,0)),.01);
  assert.ok(hit.index<30);
  assert.ok(b.point(hit).y>.03);
  const g=b.pinch(0,hit.index,hit.t),initial=g.goal.clone();
  b.pinch(1,68);b.move(1,vec(.45,.15,.15));
  step(b,80);
  assert.deepEqual(g.target,initial);
  assert.equal(g.t,hit.t);
  assert.ok(b.hands[1].target.y>.12);
  assert.equal(b.pick(new Ray(vec(1,1,0),vec(0,-1,0))),null);
});

test('a suspended threading pose replays identically after a save and manual takeover',()=>{
  const a=new CordBench(),b=new CordBench(),replay=threadCord(a);
  for(let i=0;i<345;i++){replay.next();a.step();}
  b.restore(JSON.parse(JSON.stringify(a.save())));
  for(const bench of [a,b]){
    bench.move(1,vec(.32,.015,-.09));
    step(bench,110);
    bench.release(1);step(bench,15);
  }
  assert.deepEqual(a.save(),b.save());
});

test('friction arrests small slips and a frictionless pair slides under the same normal displacement',()=>{
  function push(friction){
    const b=new CordBench({friction,points:[[-.2,0,0],[.2,0,0],[0,.022,-.2],[0,.022,.2]]});
    const r=b.rod;
    r.p[2].y=r.p[3].y=.017;r.p[2].x=r.p[3].x=.001;
    b.contacts.project(r);
    return (r.p[2].x+r.p[3].x-r.p[1].x-r.p[0].x)/2;
  }
  assert.ok(Math.abs(push(0)-.001)<1e-8);
  assert.ok(Math.abs(push(.8))<1e-5);
  const b=new CordBench({points:cordStock(false)});
  step(b,60);
  assert.ok(Math.abs(b.span-b.length)<1e-5);
});

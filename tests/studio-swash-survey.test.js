import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';
import {OCEAN_SIZE as N,WindSea} from '../src/asset-studio/ocean.js';
import {ShoreBreak} from '../src/asset-studio/shore-break.js';
import {crestLevel,crestOverlaps} from '../src/asset-studio/breaking-wave.js';
import {Pools} from '../src/asset-studio/island-shore/pools.js';
import {CPUFilm} from '../src/asset-studio/island-shore/swash.js';
import {SwashHistory} from '../src/asset-studio/island-shore/swash-history.js';
import {HZ,key,descriptor,STRIDE} from '../src/asset-studio/island-shore/film-grid.js';

function coast(){
 return {seed:2187,coastVersion:1,barrierRevision:0,shoreDistance:(x,z)=>nx*x+nz*z,
  height(x,z){return .057*this.shoreDistance(x,z)-.17*this.barrierRevision;}};
}

test('compact wave probes wrap each lattice axis independently and preserve vertical velocity',()=>{
 const sea=new WindSea(6.8,220,.23);
 const positions=[[-.01,-.02],[0,0],[39.95,39.93],[-113.6,8.37],[812.38,-203.856]];
 const taps=sea.surveyStorage(positions.length);
 const probes=positions.map(([x,z],i)=>sea.survey(x,z,taps,i));
 for(const time of [0,.041,1.77,3.89]){
  sea.sampleTime(time);
  for(const [k,[x,z]] of positions.entries()){
   let sum=0;
   for(const band of sea.bands){
    const dx=band.metres/N,u=(band.cos*x+band.sin*z)/dx,v=(-band.sin*x+band.cos*z)/dx;
    const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j;
    const at=(h,a,b)=>h[(a%N+N)%N+N*((b%N+N)%N)];
    const [a,b]=band.frames.map(h=>
     (at(h,i,j)*(1-s)+at(h,i+1,j)*s)*(1-t)+(at(h,i,j+1)*(1-s)+at(h,i+1,j+1)*s)*t);
    const flow={y:.15},h=a+(b-a)*band.mix;
    assert.equal(band.sample(x,z,flow),h);
    assert.equal(flow.y,.15+(b-a)*band.hz);
    sum+=h;
   }
   assert.equal(sea.surveyHeight(probes[k]),sum);
  }
 }
});

test('a curved wave never contributes on a rejected patch',()=>{
 const sea=new WindSea(8,130,.4);
 for(const [x,z,dx,dz,energy] of [[-2,0,1,0,.35],[2,-1,-1,.7,2],[0,5,-.2,-1,1]]){
  sea.breakCrest(x,z,energy,dx,dz,true);
 }
 let rejected=0,live=0;
 for(const age of [.04,.23,.5,1.5]){
  sea.sampleTime(age);
  for(const c of sea.crests)for(let z=-8;z<=8;z+=2)for(let x=-8;x<=8;x+=2){
   const inside=crestOverlaps(c,x,z,1);
   if(!inside)rejected++;
   for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)if(crestLevel(c,x+i/4,z+j/4)){
    live++;assert.ok(inside);
   }
  }
 }
 assert.ok(rejected>100&&live>50);
});

test('a changed coast moves the breaking line even with the clock and tide held fixed',()=>{
 const land=coast(),sea=new WindSea(6.8,220,.23);
 sea.coastal={land,waveDecayLen:18};
 const before=sea.shoreBreak.site(0);
 land.barrierRevision++;
 const after=sea.shoreBreak.site(0);
 assert.ok(after.start>before.start+2);
 assert.equal(after.start,new ShoreBreak(sea,land).site(0).start);
 assert.equal(after,sea.shoreBreak.site(0));
});

test('a stationary water survey follows replacement and removal of fine relief',t=>{
 const land=coast(),sea=new WindSea(),film=new CPUFilm(),history=new SwashHistory(film);
 t.after(()=>film.dispose());
 const sand={version:0,driftLayer:()=>0,driftHeight:()=>0};
 sea.ripple(0,0,.1);
 for(const [tick,depth] of [.08,.15,0].entries()){
  sand.aeolian=depth?{version:1,sample:()=>depth}:null;
  sea.sampleTime(tick/HZ);
  history.advance(sea,land,sand,null);
  const index=film.pages.findIndex(p=>p.x===0&&p.z===0);
  assert.ok(index>=0);
  assert.equal(film.forcing.image.data[descriptor(index)+4*STRIDE],Math.fround(depth));
 }
});

test('batched film agrees with point queries across shared edges, moving crests, disconnected water and dry patches',t=>{
 const land=coast(),sea=new WindSea(6.8,220,.23);
 sea.coastal={land,waveDecayLen:18};
 const direct=Object.create(sea);
 direct.surveyHeight=undefined;
 const histories=[sea,direct].map(()=>{
  const h=new SwashHistory(new CPUFilm());
  h.ambientRange=11;
  t.after(()=>h.film.dispose());
  return h;
 });
 const camera=new PerspectiveCamera(55,1.5,.05,200);
 const sand={version:0,driftHeight:()=>0};
 const water=()=>{
  sea.pools=new Pools(sea,(x,z)=>land.height(x,z));
  sea.pools.basins={surface:(x,z,h)=>z<0&&x>0?Math.max(h,.13):h};
 };
 water();
 sea.pools.activate(-8,4,.4);
 sea.pools.activate(8,-4,.4);
 sea.ripple(-4,.1,.045);
 sea.ripple(.3,-1,0,true).volume=.02;
 sea.breakCrest(-2,-2,1.2,.3,-.8,true);
 for(let tick=0;tick<12;tick++){
  if(tick===3)sea.pools.activate(0,0,.31);
  if(tick===5)land.barrierRevision++;
  if(tick===6)sea.setWind(9,146,.5);
  if(tick===8)water();
  if(tick===10)sea.pools.activate(-4,-4,.23);
  for(const c of sea.pools.cells.values()){
   c.bias=.18*Math.cos(c.x+tick);c.blend=.5;
  }
  sea.seaLevel=.03*Math.sin(tick*.34);
  sea.sampleTime(tick/HZ);
  camera.position.set(.6*tick-3,1.7,3);camera.updateMatrixWorld();
  const [fast,slow]=histories.map((h,i)=>h.advance(i?direct:sea,land,sand,null,camera,918));
  assert.deepEqual(histories[0].film.forcing.image.data,histories[1].film.forcing.image.data);
  assert.deepEqual(fast.image.data,slow.image.data);
  const {columns}=histories[0];
  if(tick===0)assert.ok(!columns.has(key(0,0))&&columns.has(key(-3,0)));
  if(tick===3)for(const x of [-1,0])for(const z of [-1,0])assert.ok(columns.has(key(x,z)));
  if(tick===8)assert.equal(columns.size,0);
 }
});

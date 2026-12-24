import test from 'node:test';
import assert from 'node:assert/strict';
import {channel} from '../tools/asset-studio/shore-wake.js';
import {sediment,cpuTransport,ledger} from '../tools/asset-studio/wake-sediment.js';

function measure(options){
 const sample=channel({seconds:60,...options});
 assert.ok(Math.abs(sample.stats.residual)<1e-10);
 return sample;
}
test('steady beach flume reverses the lee, retains paired foam and passes two mineral sizes',()=>{
 const {water,stats}=measure();
 const clear=measure({shape:'clear'}).stats;
 const reverse=measure({sign:-1}).stats;
 const viscous=measure({nu:.012}).stats;
 assert.ok(clear.back>.2&&viscous.back>0&&reverse.speed<0);
 assert.ok(Math.abs(clear.residence[0]-clear.residence[1])<.01);
 for(const s of [stats,reverse]){
  assert.ok(s.back<-.01&&s.pairs===60);
  assert.ok(s.residence[0]>2*s.residence[1]&&s.concentration[0]>2*s.concentration[1]);
 }
 for(const s of [clear,viscous])assert.ok(s.peak<.0002);
 const [fine,coarse]=[50,550].map(size=>{
  const test=sediment(water,size*1e-6),result=cpuTransport(test);
  assert.ok(result.every(x=>x>=0));
  const b=ledger(test,result);
  assert.ok(Math.abs(b.residual)<1e-7&&b.deposited>0&&b.upper>0&&b.lower>0);
  return b;
 });
 assert.ok(fine.exported>coarse.exported&&coarse.deposited>fine.deposited);
 const still=sediment(new Float32Array(water.map((v,i)=>i%4?0:v)),50e-6);
 assert.deepEqual(cpuTransport(still),still.initial);
});
test('centering transport on each face recovers reflection symmetry without driving a periodic signal',()=>{
 const a=measure({centered:true}),b=measure({centered:true,sign:-1});
 assert.ok(a.stats.back<0&&Math.abs(a.stats.back-b.stats.back)<1e-8);
 assert.ok(a.cross.every((v,i)=>Math.abs(v-b.cross[i])<1e-8));
 assert.ok(a.stats.residence[0]>a.stats.residence[1]);
});
test('a tracer turns back through a sheltered basin and energy falls with the head removed',()=>{
 const {track,stats:s}=measure({shape:'basin'});
 assert.ok(s.mouth>0&&s.returnFlow<0&&s.remainingFraction<.3);
 assert.ok(s.minX<0&&track.at(-1)[0]>s.minX+.05&&s.maxZ-s.minZ>.35);
});

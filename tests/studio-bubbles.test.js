import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {bubbleEmitter,entrain,MAX_BUBBLES} from '../src/asset-studio/coastal-bubbles.js';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';

function beach(){
 const sea=new WindSea(10,65);
 sea.coastal={land:new Wetland(2187)};
 return sea;
}
function sample(sea,t,x=0){
 const rows=[];
 sea.sampleTime(t);
 bubbleEmitter(sea,{x,z:0},(...p)=>rows.push(p));
 return rows;
}
test('impact air plunges, rises by size, flattens under the film and clears',()=>{
 const sea=beach();
 sea.splash(0,0,1.7);
 const serial=sea.serial;
 const early=sample(sea,.1),deep=sample(sea,.4),rising=sample(sea,1.1);
 const mean=rows=>rows.reduce((s,row)=>s+row[1],0)/rows.length;
 assert.ok(deep.length>100&&mean(deep)>mean(early)&&mean(deep)>mean(rising));
 assert.ok(mean(rising.filter(p=>p[3]>.007))<mean(rising.filter(p=>p[3]<.003)));
 assert.ok(rising.some(p=>p[4]<.6));
 for(const row of [...deep,...rising]){
  const [,depth,,radius,aspect,opacity]=row;
  assert.ok(row.every(Number.isFinite)&&depth>0&&radius>0&&radius<.014&&aspect>.39&&opacity<=1);
 }
 assert.deepEqual(sample(sea,1.1,2),rising);
 assert.equal(sample(sea,1.1,20).length,0);
 assert.equal(sea.serial,serial);
 assert.equal(sample(sea,5).length,0);
});
test('no air for historical oceans, bounded impact history, no reset residue',()=>{
 const old=new WindSea(0,0);old.splash(0,0);
 assert.equal(sample(old,.35).length,0);
 const sea=beach();
 for(let i=0;i<200;i++)entrain(sea,i*.001,0,2);
 assert.equal(sea.impactAir.length,32);
 assert.equal(sample(sea,.3).length,MAX_BUBBLES);
 sea.reset();
 assert.equal(sample(sea,.3).length,0);
});
test('the breaker supplies air without changing spray or requiring a previous frame',()=>{
 const sea=beach(),surf=sea.shoreBreak,site=surf.section(0),e=surf.event(site,site.cycle+2);
 const eye={x:nx*e.start,z:nz*e.start};
 sea.sampleTime(e.peak+.16*e.duration+.5);
 const a=[],b=[],air=[];
 surf.particles(eye,(...p)=>a.push(p));
 surf.particles(eye,(...p)=>b.push(p),bubbleEmitter(sea,eye,(...p)=>air.push(p)));
 assert.deepEqual(a,b);
 assert.ok(air.length>0&&air.length<=MAX_BUBBLES);
});

test('returning splash droplets seed smaller secondary plumes without a sound callback',()=>{
 const sea=beach();
 sea.setWind(0,0);
 sea.splash(0,0,1.5);
 for(let i=0;i<90;i++)sea.advance(1/60);
 assert.ok(sea.dropAir?.length>0);
 assert.ok(sea.dropAir.every(p=>p.energy<=.24));
 assert.equal(sea.impactAir.length,1);
});

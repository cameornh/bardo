import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {ShoreSurf} from '../src/asset-studio/shore-surf.js';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';

const cross=(x,z)=>x*nx+z*nz;
const land={shoreDistance:cross,height:(x,z)=>.10*cross(x,z)};
function swell(amplitude=.34){
 return {time:0,seaLevel:0,height(x,z){return this.seaLevel+amplitude*Math.sin(this.time-Math.PI/2-cross(x,z)*.1);},
  flow(x,z){return {y:amplitude*Math.cos(this.time-Math.PI/2-cross(x,z)*.1)};}};
}
const earAt=d=>new Vector3(d*nx,1.5,d*nz);
test('a moving crest rolls, runs up the slope, and leaves a quieter draining sheet',()=>{
 const surf=new ShoreSurf(),sea=swell(),ear=earAt(0),rows=[];
 for(let tick=0;tick<126;tick++){
  sea.time=tick*.1;const s=surf.sample(land,land,sea,ear)[0];
  if(tick>=63)rows.push([sea.time,s.breakLevel,s.washLevel,s.returnLevel,cross(s.edge.x,s.edge.z)]);
 }
 const peak=i=>rows.reduce((a,b)=>a[i]>b[i]?a:b);
 assert.ok(peak(1)[0]<peak(2)[0]&&peak(2)[0]<peak(3)[0]);
 assert.ok(peak(3)[0]-peak(2)[0]>1);
 assert.ok(peak(3)[3]<peak(2)[2]&&peak(3)[3]>.01);
 assert.ok(peak(4)[4]-Math.min(...rows.map(r=>r[4]))>5);
});
test('distance softens the wash and the fine retreat faster than the crest',()=>{
 const surf=new ShoreSurf(),sea=swell();let ratio;
 for(let tick=0;tick<70;tick++){
  sea.time=tick*.1;
  const {breakLevel,washLevel,returnLevel,washHz}=surf.sample(land,land,sea,earAt(0))[0];
  const far=surf.sample(land,land,sea,earAt(40))[0];
  if(washLevel>.02&&returnLevel>.02)ratio=[far.breakLevel/breakLevel,far.washLevel/washLevel,far.returnLevel/returnLevel,far.washHz/washHz];
 }
 assert.ok(ratio&&ratio[0]>ratio[1]&&ratio[1]>ratio[2]&&ratio[3]<.6);
});
test('still water and wholly dry ground produce silence, and the wet line follows tide',()=>{
 const surf=new ShoreSurf(),sea=swell(0),ear=earAt(0);
 const original=surf.sample(land,land,sea,ear)[0].edge.clone();sea.seaLevel=.8;sea.time++;
 const high=surf.sample(land,land,sea,ear)[0];
 assert.ok(high.edge.distanceTo(original)>7.5);
 assert.equal(high.breakLevel+high.washLevel+high.returnLevel+high.bubbleLevel,0);
 const waves=swell();
 for(let t=0;t<12;t++){waves.time=t;const dry=surf.sample(land,{height:()=>80},waves,ear)[0];
  assert.equal(dry.breakLevel+dry.washLevel+dry.returnLevel+dry.bubbleLevel,0);}
});

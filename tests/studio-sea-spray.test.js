import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {SeaSprayField,maxSpraySources,sprayStrength} from '../src/asset-studio/sea-spray.js';

const land=new Wetland(2187);
function makeSea(speed){
 const sea=new WindSea(speed,25,.3);
 sea.coastal={land};sea.sampleTime(12.75);
 return sea;
}
function observer(cross,along=0){
 const [x,z]=worldAtShore(land,cross,along);
 return {x,y:2.8,z};
}
function sources(field,sea,eye){
 const rows=[];
 const count=field.update(sea,eye,(_,...row)=>rows.push(row));
 assert.equal(count,rows.length);
 assert.ok(count<=maxSpraySources);
 return rows;
}

test('storm spray rises steeply with wind and launches above the actual bed',()=>{
 const calm=makeSea(5),gale=makeSea(17),storm=makeSea(28),eye=observer(-8);
 const field=new SeaSprayField();
 assert.equal(sources(field,calm,eye).length,0);
 assert.equal(field.frames.size,0);
 const moderate=sources(field,gale,eye),heavy=sources(field,storm,eye);
 const weight=rows=>rows.reduce((total,row)=>total+row[6],0);
 assert.ok(moderate.length>0&&weight(heavy)>2*weight(moderate));
 assert.ok(sprayStrength(8)===0&&sprayStrength(14)<sprayStrength(24));
 for(const row of heavy){
  const [x,y,z,birth,vx]=row;
  assert.ok(row.every(Number.isFinite)&&y>land.height(x,z)&&birth<=storm.time&&vx>0);
 }
 assert.ok(sources(new SeaSprayField(),storm,observer(-180)).length>80);
 storm.bedHeight=()=>1000;
 assert.equal(sources(new SeaSprayField(),storm,eye).length,0);
});

test('visiting or revisiting a crest leaves its location, age and the live wave clock intact',()=>{
 const sea=makeSea(28),eye=observer(-18),near=observer(-18,18),field=new SeaSprayField();
 const before=sea.bands.map(b=>[b.time,b.frame,b.version,Array.from(b.frames[0]),Array.from(b.imag)]);
 const current=sources(field,sea,eye);
 assert.equal(field.update(sea,eye,()=>assert.fail('cached frame uploaded twice')),null);
 const next=sources(field,sea,near),common=new Set(next.map(row=>row.join(',')));
 assert.ok(current.filter(row=>common.has(row.join(','))).length>current.length*.7);
 assert.deepEqual(sources(field,sea,eye),current);
 assert.deepEqual(sea.bands.map(b=>[b.time,b.frame,b.version,Array.from(b.frames[0]),Array.from(b.imag)]),before);
 sea.sampleTime(12.8);
 assert.equal(field.update(sea,eye,()=>assert.fail()),null);
 sea.setWind(28,180,0);
 assert.ok(sources(field,sea,eye).every(row=>row[4]<0));
 sea.sampleTime(14400);
 assert.ok(sources(field,sea,eye).length>0&&field.frames.size===7);
 assert.equal(sources(field,sea,{...eye,y:-10}).length,0);
});

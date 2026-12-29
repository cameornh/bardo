import test from 'node:test';
import assert from 'node:assert/strict';
import {schoolPass,response} from '../tools/asset-studio/school-pass.mjs';

test('a remote pass is indistinguishable from undisturbed swimming',()=>{
 const quiet=schoolPass(733);
 assert.deepEqual(schoolPass(733,-6),quiet);
 assert.equal(Math.max(...quiet.rows.map(row=>row.alarmed)),0);
});

test('crossing a school can scatter fish, which resume schooling after the pass',()=>{
 for(const seed of [733,3191]){
  const quiet=schoolPass(seed);
  const m=response(quiet,schoolPass(seed,0));
  assert.equal(m.alarmed,m.size);
  assert.ok(m.minSpacing<.9&&m.maxSpacing>1.5);
  assert.ok(m.maxRadius>1.2&&m.finalRadius<m.maxRadius);
  assert.ok(m.groups>1);
  assert.equal(m.finalGroups,1);
  assert.equal(m.finalAlarm,0);
 }
});

test('a seaward approach moves schools into shallower water only where the bottom rises',()=>{
 for(const seed of [733,3191,842,4253]){
  const quiet=schoolPass(seed);
  const outer=response(quiet,schoolPass(seed,-.95)),inner=response(quiet,schoolPass(seed,.95));
  assert.ok(outer.shallow>.05&&outer.shallow>inner.shallow);
  assert.equal(outer.finalAlarm,0);
 }
 const flat=offset=>schoolPass(733,offset,{slope:0});
 const m=response(flat(null),flat(-.95));
 assert.equal(m.alarmed,m.size);
 assert.equal(m.shallow,0);
});

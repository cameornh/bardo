import test from 'node:test';
import assert from 'node:assert/strict';
import {Chamber,WaterSample,draft,openBands,shutters} from '../src/experiments/construction/chamber.js';
import {AIR_OXYGEN,OXYGEN_ENERGY} from '../src/asset-studio/material-air.js';

function close(actual,expected,tol=1e-8){
  assert.ok(Math.abs(actual-expected)<tol,actual+' vs '+expected);
}
function run(s,seconds){
  for(let i=0;i<8*seconds;i++)s.step();
  return s;
}

test('overlapping solids close a face exactly and disjoint holes retain their area',()=>{
  const overlap=[{x:-.1,y:0,w:.8,h:1},{x:.35,y:0,w:1,h:1}];
  assert.deepEqual(openBands(overlap),[]);
  const bands=openBands([{x:.25,y:.5,w:.5,h:.5},{x:.4,y:.5,w:.3,h:.5}]);
  assert.deepEqual(bands,[{lo:0,hi:.5,width:1},{lo:.5,hi:1,width:.5}]);
  assert.deepEqual(draft([],600,300),{flow:0,neutral:null});
  assert.equal(draft(bands,300,300).flow,0);
});

test('one tall opening supports counterflow and equal-area separated vents increase draft',()=>{
  const face=draft(openBands([]),600,300);
  close(face.neutral,.5);
  close(face.flow,.62*2/3*Math.sqrt(9.81)*.5**1.5);
  const low=draft(openBands(shutters(.04,0)),600,300);
  const both=draft(openBands(shutters(.02,.02)),600,300);
  close(low.neutral,.02);close(both.neutral,.5);
  assert.ok(both.flow>6*low.flow);
  close(both.flow,draft(openBands(shutters(.02,.02)),300,600).flow);
});

test('the same stock and ignition pulse respond to aperture layout, moisture and mid-burn closure',()=>{
  const open=run(new Chamber(),60),sealed=run(new Chamber({panels:shutters(0,0)}),60);
  const low=run(new Chamber({panels:shutters(.04,0)}),60),pair=run(new Chamber({panels:shutters(.02,.02)}),60);
  const wet=run(new Chamber({moisture:.30}),60);
  for(const s of [open,sealed,low,pair,wet]){
    const t=s.fire.totals;
    close(t.oxygenKg,s.cell.oxygenUsed+s.ventOxygen);
    close(t.releasedJ,OXYGEN_ENERGY*t.oxygenKg,1e-5);
    close(t.burnedKg+t.ventedKg,s.fuel.mass*(1-s.fuel.fuel));
    assert.ok(s.oxygen>=0&&s.oxygen<=1);
  }
  assert.equal(sealed.ventOxygen,0);
  assert.equal(wet.fire.totals.releasedJ,0);
  assert.ok(open.oxygen>pair.oxygen&&pair.oxygen>low.oxygen&&low.oxygen>sealed.oxygen);
  assert.ok(pair.fuel.flameW>low.fuel.flameW*3);
  assert.ok(pair.gasK>open.gasK&&pair.sample.steamKg>open.sample.steamKg);
  const before=pair.ventOxygen;
  pair.setPanels(shutters(0,0));
  run(pair,15);close(pair.ventOxygen,before);
  pair.setPanels([]);run(pair,10);
  assert.ok(pair.oxygen>.85);
  run(sealed,180);
  assert.ok(sealed.fire.totals.releasedJ<=OXYGEN_ENERGY*AIR_OXYGEN);
});

test('latent heat, partial freezing, reheating and a finite water inventory at one atmosphere',()=>{
  const sample=new WaterSample(1);
  sample.apply(-20*4184-167000,.125);
  close(sample.state.t,273.15);close(sample.iceKg,.5);
  sample.apply(-167000,.125);
  close(sample.iceKg,1);close(sample.inputJ,-417680);
  sample.apply(417680,.125);
  close(sample.state.t,293.15);close(sample.iceKg,0);
  sample.apply(80*4184+226000,.125);
  close(sample.steamKg,.1);close(sample.state.mass,.9);close(sample.state.t,373.15);
  sample.apply(3e6,.125);close(sample.inputJ,2594720);
  close(sample.steamKg,1);close(sample.state.mass,0);
  assert.equal(sample.apply(25,.125),0);
});

test('a carried sample survives a change of outside climate and thaws as heat enters',()=>{
  const c=run(new Chamber({ambient:258.15,ignitionJ:0}),750);
  assert.ok(c.sample.iceKg>0&&c.sample.iceKg<.25);
  close(c.sample.state.t,273.15);
  const air=c.gasK,ice=c.sample.iceKg;
  c.setAmbient(293.15);
  close(c.gasK,air);close(c.sample.iceKg,ice);
  run(c,1200);
  close(c.sample.iceKg,0);assert.ok(c.sample.state.t>280);
  close(c.fire.totals.releasedJ,0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {OXYGEN_ENERGY} from '../src/asset-studio/material-air.js';
import {FireBox,stepTime,sum} from '../src/fire-flow/model.js';
import {sootYield} from '../src/fire-flow/reaction.js';
import {PlumeSamples} from '../src/fire-flow/quadrature.js';

function near(a,b,tolerance=1e-11){
 assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
}
function balance(box){
 const {grid:g,budget:b}=box;
 const [fuel,oxygen,heat,soot,products]=b.net;
 near(sum(g,box.oxygen)+b.oxygen,g.cells.length*box.initialOxygen+oxygen);
 near(sum(g,box.fuel)+b.reacted,b.supplied+fuel);
 near(sum(g,box.smoke),b.reacted*sootYield+soot);
 near(sum(g,box.products),b.oxygen+b.reacted*(1-sootYield)+products);
 near(sum(g,box.energy)+b.lostJ,b.igniter+OXYGEN_ENERGY*b.oxygen+heat,1e-7);
 for(const q of box.transport.fields)for(const k of g.cells)assert.ok(q[k]>=-1e-14);
}
function run(options,steps){
 const box=new FireBox(options);
 for(let i=0;i<steps;i++)box.step();
 balance(box);
 return box;
}

test('the same gas carries smoke around the shelf and through an unobstructed column',()=>{
 const shelf=run({wind:0},64),open=run({wind:0,obstacle:'empty'},64);
 const above=b=>{
  const {grid:g}=b;
  let top=0;
  for(const k of g.cells)if(Math.floor(k/g.stride[1])%(g.shape[1]+2)>12)top+=b.smoke[k];
  return top/sum(g,b.smoke);
 };
 assert.ok(above(shelf)>0&&above(shelf)<.05);
 assert.ok(above(open)>.4);
 assert.ok(open.stats().heatHeight>shelf.stats().heatHeight+.15);
 for(let k=0;k<shelf.grid.solid.length;k++)if(shelf.grid.solid[k]){
  for(const q of shelf.transport.fields)assert.equal(q[k],0);
 }
});

test('wind reverses smoke drift, but cannot blow through a closed boundary',()=>{
 for(const sign of [-1,1]){
  const b=run({wind:.75*sign},32),g=b.grid;
  const centre=g.cells.reduce((x,k)=>x+b.smoke[k]*(k%g.stride[1]-.5-g.shape[0]/2),0)/sum(g,b.smoke);
  assert.ok(sign*centre>2);
 }
 const box=run({wind:1.5,vent:0,lit:false},5);
 box.setAir(-1,0);box.step();
 assert.equal(box.stats().fast,0);assert.equal(box.powerW,0);
 box.ignite();
 for(let i=0;i<32;i++)box.step();
 assert.ok(box.powerW>1000&&box.stats().oxygen<1);
 for(const net of box.budget.net)assert.equal(net,0);
 box.setAir(-1,1);box.step();balance(box);
 assert.notEqual(box.budget.net[1],0);
});

test('oxidation requires fuel, hot gas and oxygen, smoke survives fuel exhaustion',()=>{
 const b=new FireBox({vent:0});
 b.oxygen.fill(0);b.step();assert.equal(b.powerW,0);assert.equal(b.stats().smoke,0);
 const empty=run({feed:0,vent:0},6);
 assert.equal(empty.powerW,0);
 const sealed=new FireBox({vent:0});
 sealed.stock=.0001;
 for(let i=0;i<96;i++)sealed.step();
 assert.equal(sealed.stock,0);assert.equal(sealed.budget.supplied,.0001);
 assert.ok(sealed.powerW<1&&sealed.stats().smoke>0);
 balance(sealed);
});

test('failed GPU readback completes the same CPU tick once, display sampling cannot change the physics',async()=>{
 const box=new FireBox(),expected=new FireBox();
 const samples=new PlumeSamples(box.grid);
 await assert.rejects(box.step(stepTime,{solve:async()=>{throw Error('lost');}}),/lost/);
 expected.step();
 for(let i=0;i<18;i++){
  samples.step(box,stepTime);box.step();expected.step();
 }
 assert.ok(samples.markers.length);
 assert.deepEqual(box.budget,expected.budget);assert.equal(box.time,expected.time);
 assert.deepEqual(box.grid.v,expected.grid.v);
});

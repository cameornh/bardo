import test from 'node:test';
import assert from 'node:assert/strict';
import {wrackFronds,FROND_RANGE} from '../src/asset-studio/strandline-fronds.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {seasonalRegime} from '../src/asset-studio/coastal-climate.js';

function lobe(){
 return {cx:3,cy:.03,cz:-5,ax:.46,ay:0,az:0,bx:0,by:0,bz:.23,nx:0,ny:.066,nz:0,
  r:.12,g:.067,b:.019,anchor:{wrackBank:true},movingPart:{load:{parts:[]}}};
}

test('wrack branches are deterministic, bounded, fine and share a single wash load',()=>{
 const e=lobe(),parts=wrackFronds(e);
 assert.equal(wrackFronds(e),parts);
 assert.deepEqual(wrackFronds(lobe()),parts);
 assert.ok(parts.length>100&&parts.length<=22*4*4);
 assert.equal(e.movingPart.load.parts.length,0);
 const ranges=new Set();
 for(const {source:s,load} of parts){
  assert.equal(load,e.movingPart.load);
  assert.equal(s.anchor,e.anchor);
  assert.ok(s.maxRange<=FROND_RANGE&&s.maxRange>=5);
  ranges.add(s.maxRange);
  assert.ok(Math.hypot(s.bx,s.by,s.bz)<.012);
  assert.ok(Math.abs(s.g/s.r-e.g/e.r)<1e-10);
  assert.deepEqual(s.benthic,[s.cx-e.cx,s.cy-e.cy+e.ny*.45,s.cz-e.cz,0]);
  assert.ok(Math.abs(s.ax*s.bx+s.ay*s.by+s.az*s.bz)<1e-10);
 }
 assert.ok(ranges.size>=16);
 e.cx+=1;
 const moved=wrackFronds(e);
 assert.ok(moved.every(({source:s},i)=>Math.abs(s.cx-parts[i].source.cx-1)<1e-10));
 assert.deepEqual(wrackFronds({...e,bz:.012}),[]);
});

test('seasonal wrack supply reaches the renderer separately from standing biomass',()=>{
 const sim=new CoastalEcologySim();
 sim.season=seasonalRegime(185,28);
 const summer=sim.renderUniforms();
 sim.season=seasonalRegime(3,14);
 const winter=sim.renderUniforms();
 assert.ok(summer.wrackSupply>2*winter.wrackSupply);
 assert.equal(summer.wrackScale,winter.wrackScale);
});

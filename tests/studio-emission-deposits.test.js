import test from 'node:test';
import assert from 'node:assert/strict';
import {Color,Vector3,Vector4} from 'three';
import {seedLibrary,validateLibrary} from '../src/asset-studio/model.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {surfaceState,heat,react} from '../src/asset-studio/material-reactions.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {sootRGB,flameSpectrum,emitters} from '../src/asset-studio/fire-spectrum.js';
import {fireLamps} from '../src/asset-studio/fire-light.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const wood=seedLibrary().materials.find(m=>m.id==='wood');
const crown={t:760,material:wood,area:.08,flameW:21000};
test('flame gas responds to oxygen, water, heat flux and air, separately from surface heat',()=>{
 const f=flameSpectrum(crown,1,1,0);
 assert.ok(f.kelvin>crown.t&&f.kelvin<2600);
 assert.ok(f.kelvin>flameSpectrum(crown,1,.5,0).kelvin);
 assert.ok(f.kelvin>flameSpectrum(crown,1,1,.18).kelvin);
 assert.ok(f.kelvin>flameSpectrum({...crown,flameW:1100},1,1,0).kelvin);
 assert.ok(f.kelvin<flameSpectrum(crown,1,1,0,510).kelvin);
 assert.ok(sootRGB(1200)[1]<sootRGB(2000)[1]);
 assert.ok(f.hot[0]>f.hot[1]&&f.hot[1]>f.hot[2]&&f.cool[0]<f.mid[0]);
 const gas=flameSpectrum({...crown,material:{...wood,smokeYield:0}},1,1,0);
 assert.ok(gas.hot[2]>gas.hot[1]&&gas.hot[1]>gas.hot[0]);
});

test('marine exposure survives drying and authored emission overrides inferred traces',()=>{
 const profile=(m={},exposure=0)=>flameSpectrum({...crown,material:{...wood,...m},saltExposure:exposure},1,1,0);
 const natural=profile(),salted=profile({},.8);
 assert.ok(salted.hot[2]<natural.hot[2]);
 assert.ok(profile({id:'sargassum-wrack'}).hot[2]<salted.hot[2]);
 const none=profile({flameEmitter:'none'},1);
 assert.deepEqual(profile({flameEmitter:'copper',flameStrength:0},1).hot,none.hot);
 const profiles=Object.keys(emitters).map(flameEmitter=>profile({flameEmitter}));
 assert.equal(new Set(profiles.map(p=>p.hot.join())).size,profiles.length);
 for(const s of profiles){
  assert.equal(s.kelvin,natural.kelvin);
  for(const rgb of [s.cool,s.mid,s.hot])assert.ok(rgb.every(x=>Number.isFinite(x)&&x>=0));
 }
 const copper=profile({flameEmitter:'copper'});
 assert.ok(copper.hot[1]>copper.hot[2]&&copper.hot[2]>copper.hot[0]);
 assert.ok(profile({flameEmitter:'sodium'}).hot[1]>profile({flameEmitter:'lithium'}).hot[1]);
 assert.deepEqual(profile({id:'constructor'}),natural);
});

test('old libraries and new optical properties round-trip with range checks',()=>{
 const lib=validateLibrary(seedLibrary()),m=lib.materials.find(m=>m.id==='wood');
 m.flameEmitter='lithium';m.flameStrength=.43;
 const saved=validateLibrary(JSON.parse(JSON.stringify(lib))).materials.find(m=>m.id==='wood');
 assert.equal(saved.flameEmitter,m.flameEmitter);assert.equal(saved.flameStrength,.43);
 for(const invalid of [-.1,1.1,'0.5',NaN]){
  m.flameStrength=invalid;assert.throws(()=>validateLibrary(lib),/flame strength/);
 }
 m.flameStrength=.5;m.flameEmitter='constructor';
 assert.throws(()=>validateLibrary(lib),/flame emitter/);
});

function burn(flameSample){
 const w=new MaterialWorld([wood]);
 w.ground=()=>null;
 const sim={materialWorld:w,matter:{groundHeight:()=>0},wind:{speed:1,heading:0}};
 const fire=w.fire=new FireDynamics(w);
 const s=surfaceState(wood,'fuel',new Vector3(.25,.2,.25),.08);
 s.radius=Math.sqrt(s.area/Math.PI);s.flameSample=flameSample;
 heat(s,(760-s.t)*s.mass*wood.heatCapacity);
 const step=()=>{
  fire.prepare(sim);
  react(s,w.air,w.air.at(s.position),.125,1,fire);
  fire.transfer(sim,[s],.125);
  w.air.advance(.125,sim.wind);
  w.plume.setSources([s]);w.plume.step(.125,sim.wind,sim);
 };
 step();
 const pair=C=>({value:[new C(),new C()]});
 const uniforms={studioLampPosition:pair(Vector4),studioLampAim:pair(Vector4),studioLampColor:pair(Color)};
 const lamps=fireLamps({camera:{position:new Vector3()},shadowUniforms:uniforms,activeLamps:[]},w,0);
 assert.ok(lamps>0);
 return {w,s,step,lamp:uniforms.studioLampColor.value[0]};
}
test('changing a sample recolors new parcels and scene light, preserving heat, fuel and older parcels',()=>{
 const a=burn('copper'),b=burn('lithium');
 assert.ok(a.lamp.g>a.lamp.r&&b.lamp.r>b.lamp.g);
 assert.deepEqual(a.w.fire.totals,b.w.fire.totals);
 assert.ok(a.w.fire.totals.releasedJ>0);
 assert.equal(a.s.fuel,b.s.fuel);
 const p=a.w.plume.particles.find(p=>!p.kind);
 assert.equal(p.spectrum,a.s.spectrum);
 a.s.flameSample='sodium';a.step();
 assert.equal(p.spectrum.emitter,'copper');assert.equal(a.s.spectrum.emitter,'sodium');
 a.s.submerged=true;a.step();
 assert.equal(a.s.spectrum,null);assert.equal(a.w.plume.sources.length,0);
});

test('whole deposits taper, follow the ground and peel without kicking neighbouring sections apart',()=>{
 const land=new Wetland(2187),found=new Set();
 const types={'shell-glue':5,'wrack-gel':7,'slick-film':6};
 const sea={seaLevel:-5,height:()=>-5,flow:()=>({x:0,z:0})};
 for(let i=-5;i<=5&&found.size<3;i++)for(let j=-4;j<=4;j++){
  const tile=coastalPropsForTile(land,i,j,undefined,true,true);
  for(const g of tile.groups){
   const id=g.grain?.gel;
   if(!id||found.has(id))continue;
   const mat=tile.groups.filter(p=>p.grain?.matKey===g.grain.matKey);
   assert.equal(mat.length,types[id]);
   assert.equal(mat.filter(p=>p.matCenter).length,1);
   const center=mat.find(p=>p.matCenter);
   assert.ok(center.grain.thickness>g.grain.thickness);
   const stones=new RollingStones(sea,(x,z)=>land.height(x,z),g.x,g.z);
   const bodies=mat.map((p,k)=>{
    assert.equal(p.indices.length,4);
    assert.ok(Math.abs(p.baseH-land.height(p.x,p.z))<1e-6);
    if(k){
     const prev=mat[k-1],d=Math.hypot(p.x-prev.x,p.z-prev.z);
     assert.ok(d>0&&d<p.r+prev.r);
    }
    return stones.track(p);
   });
   for(let k=0;k<24;k++)stones.advance(1/24);
   for(const b of bodies)assert.ok(!b.peeled);
   for(const b of bodies.slice(1,3)){b.peeled=true;b.lift=.12;}
   for(let k=0;k<36;k++)stones.advance(1/24);
   for(const b of bodies)assert.ok(Math.hypot(b.px-b.birthX,b.pz-b.birthZ)<.003);
   assert.ok(!bodies.at(-1).peeled);
   found.add(id);
  }
 }
 assert.equal(found.size,3);
});

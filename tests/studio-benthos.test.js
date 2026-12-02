import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector4} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile,CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {WindSea,OCEAN_SIZE} from '../src/asset-studio/ocean.js';
import {meadow,seaWhip,reefSponge,macroalga,benthicHabitat,benthicWave} from '../src/asset-studio/coastal-benthos.js';

const land={height:(x,z)=>-1+.02*x+.03*z};
const section=(stroke,index)=>Math.hypot(...stroke[3].slice(index,index+3));
const tip=(stroke,sign)=>stroke.slice(0,3).map((c,i)=>c+sign*stroke[3][i]/1.16);
const key=p=>p.map(v=>v.toFixed(6)).join(',');
test('clones place neighboring live shoots on the seabed with distinct blade sections',()=>{
 const roots=new Set(),ratios=[],flowers=new Set();
 for(const species of ['turtle','shoal','manatee']){
  for(let seed=1;seed<=50;seed++){
   const strokes=[],habitat={cover:.91,turtle:0,shoal:0,manatee:0,[species]:1};
   const item=meadow(land,1,1,0,habitat,randomSequence(seed),(...s)=>strokes.push(s));
   assert.equal(item.materialId,{turtle:'seagrass-bed',shoal:'shoal-grass',manatee:'manatee-grass'}[species]);
   for(const s of strokes){
    const root=s[7],type=Math.floor(s[8]);
    assert.equal(root[1],land.height(root[0],root[2]));
    roots.add(key(root));
    if(type>1){assert.equal(species,'turtle');flowers.add(type);continue;}
    assert.ok(tip(s,1)[1]<0);
   }
   if(seed===1)ratios.push(section(strokes[0],3)/section(strokes[0],6));
  }
 }
 assert.deepEqual([...flowers].sort(),[5,6]);
 assert.ok(roots.size>250);
 assert.ok(ratios[0]>ratios[1]*1.7 && ratios[1]>ratios[2]*1.7);
});

test('sea whip branches share nodes back to one holdfast, with exposed-root sponges and two macroalgal forms',()=>{
 const root=[3,-.55,-4],sizes={recruit:[],established:[]},palette=new Set();
 for(let seed=0;seed<120;seed++){
  const strokes=[],item=seaWhip(root,.4,.5,randomSequence(seed*64271),(...s)=>strokes.push(s));
  const connected=new Set([key(root)]);
  for(const s of strokes){
   assert.ok(connected.has(key(tip(s,-1))),'each axis or lateral starts at an existing node');
   connected.add(key(tip(s,1)));palette.add(s[4].join(','));
   assert.ok(tip(s,1)[1]<root[1]+.4);
  }
  sizes[item.stage].push(item.r);
 }
 assert.equal(palette.size,4);
 assert.ok(Math.max(...sizes.established)>3*Math.max(...sizes.recruit));
 const sponge=[];reefSponge(root,.5,randomSequence(91),(...s)=>sponge.push(s));
 assert.ok(sponge.length>=5);
 for(const s of sponge){
  const mouth=tip(s,1);
  assert.ok(Math.hypot(mouth[0]-root[0],mouth[2]-root[2])>section(s,6));
 }
 const form=drift=>{const s=[];macroalga(root,.5,drift,randomSequence(9),(...v)=>s.push(v));return s;};
 const [loose,attached]=[form(true),form(false)];
 assert.equal(section(loose[0],3),section(loose[0],6));
 assert.ok(section(attached[0],3)>4*section(attached[0],6));
 assert.ok(Math.max(...loose.map(s=>s[1]))<Math.max(...attached.map(s=>s[1])));
});

test('depth, light, surf exposure and habitat patch affect settlement; transects visit real stable sites',()=>{
 const bay=benthicHabitat(.9,240,.02,.8),surf=benthicHabitat(.9,-7,.02,.8);
 assert.ok(bay.turtle/bay.shoal>surf.turtle/surf.shoal);
 for(const [d,s,p] of [[.2,.01,.7],[4,.01,.7],[1,.4,.7],[1,.01,.12]])assert.equal(benthicHabitat(d,240,s,p).cover,0);
 for(const seed of [2187,53,116]){
  const coast=new Wetland(seed),origin=coast.transectViewpoints().nearshore.target;
  const props={tiles:new Map()};
  for(const site of ['meadow','ledge']){
   const view=CoastalPropsView.prototype.habitatView.call(props,coast,origin,site);
   assert.ok(view && view.position[1]<-.1 && view.position[1]>coast.height(view.position[0],view.position[2]));
   const [x,,z]=view.target;
   const tile=coastalPropsForTile(coast,Math.floor(x/REED_TILE),Math.floor(z/REED_TILE));
   const id=site==='meadow'?'seagrass-bed':'sea-whip';
   assert.ok(tile.items.some(i=>i.materialId===id && Math.hypot(i.x-x,i.z-z)<.00001));
   const marks=tile.ellipsoids.filter(e=>e.benthic);
   assert.ok(marks.length>0 && tile.ellipsoids.length<=340);
   const seasonal=new Wetland(seed,{...coast.climate,seaLevelOffset:.45,dayOfYear:345});
   assert.deepEqual(coastalPropsForTile(seasonal,Math.floor(x/REED_TILE),Math.floor(z/REED_TILE)).ellipsoids.filter(e=>e.benthic),marks);
  }
 }
});

test('wave phases uploaded to the benthos reproduce the corresponding isolated ocean FFT mode',()=>{
 const sea=new WindSea(10,112),v=new Vector4();
 for(const band of sea.bands.slice(0,2)){
  const dominant=band.modes.reduce((a,b)=>a.a>b.a?a:b);
  band.modes=[dominant];band.frame=-Infinity;
  for(const t of [0,1.5,3]){
   band.sampleTime(t);benthicWave(band,t,v);
   for(const [i,j] of [[2,3],[16,9],[-4,5]]){
    const x=band.metres/OCEAN_SIZE*(band.cos*i-band.sin*j),z=band.metres/OCEAN_SIZE*(band.sin*i+band.cos*j);
    const expected=band.sample(x,z)*band.orbitalGain;
    assert.ok(Math.abs(Math.cos(x*v.x+z*v.y+v.z)*v.w-expected)<2e-6);
   }
  }
 }
 sea.setWind(0,0);assert.equal(benthicWave(sea.bands[0],4,v).w,0);
});

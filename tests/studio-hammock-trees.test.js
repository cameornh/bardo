import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomSequence} from '../src/asset-studio/family.js';
import {liveOak,magnolia,hammockTrees,hammockRates,recruitWoodland,redBay,yaupon,
 woodlandLight,windfallSource,exposeFruit} from '../src/asset-studio/woodland-edge.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {shedLitter} from '../src/asset-studio/coastal-detritus.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';

const seed=2187,slots=[0,null,2];
const scene=exampleWorlds.find(w=>w.id==='wetland');
const lib=scene.create(null,seed,{live:true}),assets=reedFamily(lib,true);
const soil={elevation:1.3,depthToWater:1.2,shoreDistance:102,moisture:.07,saltSpray:.052,salinity:.036,
 organicMatter:.65,sandMobility:.052,slope:.04,windDirX:1,windDirZ:0,windExposure:.3,rosemaryInhibition:0,duneCover:1};
const land={seed,environment:()=>soil,shoreDistance:()=>soil.shoreDistance,height:()=>soil.elevation,climate:{dayOfYear:315}};
const near=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const copy=x=>JSON.parse(JSON.stringify(x));

test('woodland occupancy, ages and maturity match 1,200 years of arrivals and losses at two exposures',t=>{
 const rng=randomSequence(8519),n=10000;
 for(const tree of hammockTrees){
  for(const e of [{salinity:.44},{saltSpray:.53},{moisture:.85},{depthToWater:.09},{organicMatter:.14},
   {sandMobility:.36},{rosemaryInhibition:1},{duneCover:0}])near(hammockRates({...soil,...e},tree).arrival,0);
  near(hammockRates(soil,tree,0).arrival,0);
  const mature=tree===liveOak?16:10;
  for(const light of [1,.62]){
   const {arrival,loss}=hammockRates(soil,tree,light);
   const old=[],stand=[];
   recruitWoodland(land,0,0,(tree===liveOak?14:12)*100,stand,slots,tree,()=>light);
   for(let i=0;i<n;i++){
    let time=0;
    while((time-=Math.log1p(-rng())/arrival)<1200){
     const birth=time;
     if((time-=Math.log1p(-rng())/loss)>1200)old.push(1200-birth);
    }
   }
   const survey=ages=>{
    const mean=ages.reduce((a,b)=>a+b,0)/ages.length;
    return [ages.length/n,mean,Math.sqrt(ages.reduce((a,b)=>a+(b-mean)**2,0)/ages.length),
     ages.filter(age=>age>=mature).length/ages.length];
   };
   const fresh=survey(stand.map(p=>p.age)),control=survey(old);
   t.diagnostic(JSON.stringify({tree:tree.name,light,fresh,control}));
   fresh.forEach((v,i)=>near(v,control[i],[.022,.08/loss,.1/loss,.035][i]));
   assert.ok(stand.every(p=>p.variant===(p.age>=mature?0:2)&&!windfallSource(p,seed)));
   const meanSize=adult=>stand.filter(p=>p.adult===adult).reduce((a,p,_,all)=>a+p.size/all.length,0);
   assert.ok(meanSize(true)>1.6*meanSize(false));
  }
 }
 assert.ok(hammockRates(soil,magnolia,.62).arrival>hammockRates(soil,magnolia).arrival);
 near(hammockRates({...soil,moisture:.24},magnolia,.62).arrival,hammockRates({...soil,moisture:.24},magnolia).arrival);
 assert.ok(hammockRates({...soil,saltSpray:.27},liveOak).arrival>0);
 near(hammockRates({...soil,saltSpray:.27},magnolia).arrival,0);
});

test('nested evergreen cover, age and shade contributors agree across streaming boundaries',()=>{
 function survey(n){
  const result=[];
  for(let i=n-1;i>=0;i--)for(let j=0;j<n;j++){
   let light;
   const tile=[];
   for(const tree of [yaupon,redBay,...hammockTrees])
    light=recruitWoodland(land,i,j,144/n,tile,slots,tree,light);
   result.push(...tile);
  }
  return result.sort((a,b)=>a.id.localeCompare(b.id));
 }
 const full=survey(1);
 assert.deepEqual(survey(8),full);
 const crossing=full.some(p=>p.shade?.some(q=>{
  const tree=full.find(s=>s.id===q.id);
  return tree&&Math.floor(p.x/REED_TILE)!==Math.floor(tree.x/REED_TILE);
 }));
 assert.ok(crossing&&full.some(p=>p.shade?.length>1));
});

test('a broken limb opens part of the canopy without replacing picked berries',()=>{
 for(const tree of hammockTrees){
  const canopy=[];
  recruitWoodland(land,0,0,168,canopy,slots,tree);
  const q=canopy.find(p=>p.size>1);
  assert.ok(q);
  const shrub={speciesId:yaupon.id,id:'shrub',size:.65,x:q.x+.8,z:q.z,pollen:1};
  const sky=recruitWoodland(land,0,0,168,[shrub],slots,tree);
  const shade=shrub.shade.find(term=>term.id===q.id);
  near(sky(shrub),shrub.light);
  near(sky({...shrub,size:12}),1);
  const plot=windfallSource(shrub,30);
  const active={active:new Map([[q.id,{records:[{part:{id:'limb-0'},jointBroken:true}]}]])};
  const parked=id=>({parked:new Map([[q.id,{saved:new Map([[id,{jointBroken:true}]])}]])});
  const open=parked('trunk');
  near(woodlandLight(plot,active),plot.light*Math.exp(shade.depth/tree.limbs));
  near(woodlandLight(plot,parked('limb-0')),woodlandLight(plot,active));
  near(woodlandLight(plot,open),plot.light*Math.exp(shade.depth));
  near(woodlandLight(plot,parked('other')),plot.light);
  function crop(marshStand){
   const site=copy(plot);
   const gapTime=124.19,clock=site.offset+gapTime/site.interval;
   exposeFruit(site,{land,bioHours:gapTime,seaLevel:0,marshStand});
   assert.equal(site.cycle,Math.floor(clock));
   near(site.offset+(gapTime-(site.anchor??0))/site.interval,clock);
   let count=0;
   for(let i=1;i<5000;i++){
    const ctx={land,bioHours:gapTime+i*.25,seaLevel:0,marshStand};
    const fruit=exposeFruit(site,ctx);
    if(!fruit)continue;
    count++;
    assert.deepEqual(exposeFruit(copy(site),ctx),fruit);
    fruit.eaten=true;
    assert.equal(exposeFruit(copy(site),{...ctx,marshStand:open}),undefined);
   }
   return count;
  }
  const dim=crop(null),lit=crop(open);
  assert.ok(dim>0&&lit>2*dim);
  assert.equal(crop(active),crop(parked('limb-0')));
 }
});

test('retained leaves scale with lit canopy area and carry the source material to the bed',()=>{
 for(const tree of hammockTrees){
  function shed(size,light=1,sea=0){
   const rng=randomSequence(17),leaves=[];
   const site={speciesId:tree.id,size,x:0,z:0,y:1.3,light};
   const sink={remaining:()=>100,height:land.height,begin(){},ribbon(){},
    end(x,z,r,material,label,source){
     assert.equal(material,tree.leafMaterial);
     assert.equal(source,tree.id);
     assert.ok(Math.hypot(x,z)<=1.03*size*tree.radius);
     assert.ok(r/.66>=.66*tree.leafLength&&r/.66<=1.41*tree.leafLength);
     leaves.push({x,z,r});
    }};
   for(let i=0;i<200;i++)shedLitter(land,[site],[],rng,sea,sink,true);
   return leaves;
  }
  const full=shed(1);
  assert.deepEqual(full,shed(1));
  assert.ok(full.length>500);
  near(shed(.5).length/full.length,.25,.03);
  near(shed(1,.5).length/full.length,.5,.03);
  assert.equal(shed(1,0).length+shed(1,1,2).length,0);
 }
});

test('wild trees survive resurvey and use supported seasonal sprays at all detail levels',()=>{
 const palette=new Map(lib.materials.map(m=>[m.id,m]));
 validateLibrary(copy(lib));
 const historical=reedFamily(scene.create(null,seed),true);
 assert.ok(assets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const island=new Wetland(seed,undefined,null,1,initialRunup);
 island.regionalPalms=island.varyPlantTraits=true;
 const planting=habitatPlanting({fauna:{sim:{marshAssets:assets}},props:{},land:island});
 for(const tree of hammockTrees){
  const id=tree.id;
  assert.ok(!historical.some(a=>a.speciesId===id));
  const forms=assets.filter(a=>a.speciesId===id);
  assert.equal(forms.length,2);
  for(const a of forms){
   assert.ok(instancedReed(a));
   assert.equal(a.parts.filter(p=>p.joint.parentId==='trunk').length,tree.limbs);
   const sprays=a.parts.flatMap(p=>{
    const marks=seasonalMarks(id,p);
    assert.ok(marks.length<126&&marks.every(m=>palette.has(m.materialId)&&supportedMark(p,m,palette)));
    return marks;
   });
   for(const kind of ['bloom-','fruit-green-','fruit-ripe-'])
    assert.equal(sprays.some(m=>m.id.startsWith(kind)),!a.id.endsWith('-young'));
   const before=JSON.stringify(a);
   let n=Infinity;
   for(const lod of [0,1,2]){
    const g=crownGeometry(a,lib.materials,lod,null,false,true);
    assert.ok(g.attributes.position.count>0&&g.attributes.position.count<n);
    assert.ok(Object.values(g.attributes).every(attr=>attr.array.every(Number.isFinite)));
    n=g.attributes.position.count;
    g.dispose();
   }
   assert.equal(JSON.stringify(a),before);
  }
  const phases=m=>[25,tree===liveOak?85:136,213,299].map(day=>growthOnDay(plantWindow(id,m),day));
  assert.deepEqual(phases('leaf-0'),[1,1,1,1]);
  assert.deepEqual(phases('bloom-0'),[0,1,0,0]);
  assert.deepEqual(phases('fruit-green-0'),[0,0,1,0]);
  assert.deepEqual(phases('fruit-ripe-0'),[0,0,0,1]);
  const [x,,z]=island.crownView(assets,island.transectViewpoints().scrub.target,id).target;
  const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE);
  const select=roster=>island.crowns(i,j,roster).filter(p=>p.speciesId===id);
  const roots=select(assets);
  assert.ok(roots.length&&roots.every(p=>assets[p.variant]===forms[p.adult?0:1]));
  assert.deepEqual(select(planting.assets),roots);
  assert.deepEqual(select(assets),roots);
 }
});

test('wild trees contribute loose leaves even in crowded survey tiles',()=>{
 const island=new Wetland(seed,undefined,null,1,initialRunup);
 island.regionalPalms=island.varyPlantTraits=true;
 const [x,,z]=island.transectViewpoints().scrub.target;
 const tx=Math.floor(x/REED_TILE),tz=Math.floor(z/REED_TILE);
 const sources=new Set();
 for(let i=tx-2;i<=tx+2;i++)for(let j=tz-2;j<=tz+2;j++){
  const roots=island.crowns(i,j,assets);
  if(!roots.some(p=>hammockTrees.some(tree=>tree.id===p.speciesId)))continue;
  const {items,groups}=coastalPropsForTile(island,i,j,()=>roots,true,true,true);
  for(const group of groups){
   const item=items[group.itemIndices[0]];
   const tree=hammockTrees.find(spec=>spec.id===item?.source);
   if(!tree)continue;
   assert.equal(item.materialId,tree.leafMaterial);
   assert.equal(group.litter.length,2);
   assert.ok(roots.some(p=>p.speciesId===tree.id&&Math.hypot(p.x-item.x,p.z-item.z)<=1.03*p.size*tree.radius));
   sources.add(tree.id);
  }
 }
 assert.deepEqual(sources,new Set(hammockTrees.map(tree=>tree.id)));
});

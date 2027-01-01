import assert from 'node:assert/strict';
import test from 'node:test';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {adamsNeedle,honeycombhead,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {redBay,recruitWoodland} from '../src/asset-studio/woodland-edge.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {initialSuccession} from '../src/asset-studio/coastal-succession.js';
import {flowerPoint,plantScreen} from '../src/asset-studio/plant-sight.js';
import {flowering,scrubFlowering,waspVisit,nectarMass} from '../src/asset-studio/coastal-dunes.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {localStock,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {seedSweatBees,stepSweatBees} from '../src/asset-studio/sweat-bee.js';

const seed=2187,plants=[adamsNeedle,honeycombhead],key='gulf:0';
const scene=exampleWorlds.find(w=>w.id==='wetland');
const lib=scene.create(null,seed,{live:true}),assets=reedFamily(lib,true);
const sand={elevation:1.36,waterTable:-.2,slope:.05,organicMatter:.12,rosemaryInhibition:0,
 burial:0,sandMobility:.08,saltSpray:.08,salinity:.08,duneCover:1,moisture:.24};
const plot={seed,shoreDistance:()=>98,climate:{},environment:()=>sand,height:()=>sand.elevation};
const close=(x,y=0,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const save=x=>JSON.parse(JSON.stringify(x));

test('establishment, ages and clonal spread in open and partly shaded sand',t=>{
 const rng=randomSequence(7268),n=12000;
 for(const spec of plants){
  for(const change of [{waterTable:1.25},{moisture:.6},{salinity:.44},{saltSpray:.64},
   {rosemaryInhibition:1},{burial:.15},{sandMobility:.8},{duneCover:0}])
   close(spec.rates({...sand,...change},0).arrival);
  close(spec.rates(sand,0,0).arrival);
  const yucca=spec===adamsNeedle;
  for(const light of [1,.72]){
   const {arrival,loss}=spec.rates(sand,0,light),roots=[],old=[];
   let offsets=0;
   for(let i=0;i<n/20;i++){
    const stand=[];
    recruitStolons(plot,i,0,1000,stand,yucca?[1,2]:3,rng,spec,()=>light);
    for(const p of stand){
     if(yucca)assert.equal(p.variant,p.years<spec.maturity?2:1);
     if(!p.parent){roots.push(p);continue;}
     const parent=stand.find(q=>q.id===p.parent);
     const d=Math.hypot(p.x-parent.x,p.z-parent.z);
     assert.ok(yucca&&p.origin==='rhizome'&&d>=spec.gap&&d<.84);
     close(parent.years-p.years,spec.budAge+d/(spec.runnerSpeed*(.42+.86*parent.vitality)),1e-8);
     offsets++;
    }
   }
   assert.equal(offsets>0,yucca);
   // Start independent sites bare and alternate arrival with loss.
   const horizon=yucca?250:40;
   for(let i=0;i<n;i++){
    let time=0;
    while((time-=Math.log1p(-rng())/arrival)<horizon){
     const born=time;
     if((time-=Math.log1p(-rng())/loss)>horizon)old.push(horizon-born);
    }
   }
   const moments=ages=>{
    const mean=ages.reduce((a,b)=>a+b,0)/ages.length;
    return [ages.length/n,mean,Math.sqrt(ages.reduce((a,b)=>a+(b-mean)**2,0)/ages.length)];
   };
   const fresh=moments(roots.map(p=>p.years)),mature=moments(old);
   t.diagnostic(JSON.stringify({plant:spec.name,light,fresh,mature,offsets}));
   fresh.forEach((v,i)=>close(v,mature[i],[.025,.10/loss,.14/loss][i]));
   roots.sort((a,b)=>a.years-b.years);
   assert.ok(roots[0].size<roots.at(-1).size*.5&&roots.every((r,i)=>!i||r.size>=roots[i-1].size));
  }
 }
 const understorey=spec=>spec.rates(sand,0,.39).arrival;
 assert.ok(understorey(adamsNeedle)>0);
 close(understorey(honeycombhead));
 close(honeycombhead.rates({...sand,burial:.08},0).arrival);
 assert.ok(adamsNeedle.rates({...sand,burial:.08},0).arrival>0);
});

test('neighbouring tiles agree on red bay shade at the clearing edge',()=>{
 const woodland={...sand,depthToWater:1.2,shoreDistance:96,organicMatter:.54,windDirX:1,windDirZ:0,windExposure:.18};
 const grove={...plot,environment:()=>woodland};
 const trees=[],light=i=>recruitWoodland(grove,i,0,REED_TILE,trees,[1,1,2],redBay);
 // The first tree over this boundary grows on the right.
 const left=light(2),right=light(3),edge=3*REED_TILE;
 const bay=trees.find(p=>p.x>edge&&p.x<edge+1&&p.size>.7);
 assert.ok(bay);
 let shade=0;
 for(let z=0;z<REED_TILE;z+=.25){
  const p={x:edge-.01,z,size:.3};
  close(left(p),right(p));
  shade=Math.max(shade,1-left(p));
 }
 assert.ok(shade>.35);
 const tall={x:edge-.01,z:bay.z,size:3};
 close(left(tall),1);
});

test('both species grow wild and retain stable mounts and seasons through streaming',()=>{
 const ids=plants.map(p=>p.id),palette=new Map(lib.materials.map(m=>[m.id,m]));
 validateLibrary(save(lib));
 assert.ok(!reedFamily(scene.create(null,seed),true).some(a=>ids.includes(a.speciesId)));
 assert.ok(assets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const without=assets.map(a=>ids.includes(a.speciesId)?null:a);
 for(const id of ids){
  const forms=assets.filter(a=>a.speciesId===id),yucca=id===adamsNeedle.id;
  assert.equal(forms.length,yucca?2:1);
  for(const asset of forms){
   assert.ok(instancedReed(asset));
   for(const part of asset.parts){
    const marks=seasonalMarks(id,part);
    assert.ok(marks.every(m=>supportedMark(part,m,palette)));
    if(yucca)assert.ok(!marks.some(m=>m.id.startsWith('fruit-')));
    else assert.deepEqual(marks.find(m=>m.id==='fruit-base-0').root,marks.find(m=>m.id==='bloom-floret-0').root);
   }
  }
  const phases=name=>[33,153,263,305,349].map(d=>growthOnDay(plantWindow(id,name),d));
  if(yucca){
   assert.ok(forms[0].parts.some(p=>p.marks.some(m=>m.id.startsWith('bloom-'))));
   assert.ok(forms[1].parts.every(p=>p.marks.every(m=>m.id.startsWith('leaf-'))));
   assert.deepEqual(phases('leaf-0'),[1,1,1,1,1]);
   assert.deepEqual(phases('bloom-tepal-0-0'),[0,1,0,0,0]);
  }else{
   assert.deepEqual(phases('leaf-0'),[0,1,1,1,0]);
   assert.deepEqual(phases('ray-0'),[0,0,1,0,0]);
   assert.deepEqual(phases('bloom-disc'),[0,0,1,1,0]);
   assert.deepEqual(phases('fruit-base-0'),[0,0,0,0,1]);
  }
  const [x,,z]=land.crownView(assets,land.transectViewpoints().scrub.target,id).target;
  const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE),roots=land.crowns(i,j,assets);
  assert.deepEqual(roots.filter(p=>!ids.includes(p.speciesId)),land.crowns(i,j,without));
  assert.deepEqual(roots,land.crowns(i,j,assets));
  const p=roots.find(p=>p.speciesId===id);
  assert.equal(assets[p.variant].speciesId,id);
  const ctx={land,plantAssets:assets,seaLevel:0};
  assert.equal(flowerPoint(ctx,p,153),null);
  if(yucca)continue;
  const point=flowerPoint(ctx,p,263);
  assert.ok(point.y>p.y&&point.r>0);
  const screen=save(plantScreen(assets[p.variant]));
  assert.deepEqual(flowerPoint({...ctx,plantAssets:[{screen}]},{...p,variant:0},263),point);
  ctx.marshStand={parked:new Map([[p.id,{saved:new Map([['root',{sawn:true}]])}]])};
  assert.equal(flowerPoint(ctx,p,263),null);
 }
});

test('live viewpoints frame the current flowering stand without rescaling the root',()=>{
 const succession=initialSuccession(),origin=[1,0,1];
 for(const {id} of plants){
  const variant=assets.findIndex(a=>a.speciesId===id);
  const p={id:'founder',variant,x:1,y:1,z:1,size:.39,speciesId:id};
  const land={height:()=>1,crowns:(i,j)=>!i&&!j?[p]:[]};
  const view=()=>Wetland.prototype.crownView.call(land,assets,origin,id,[],succession);
  succession.background.scrub=.2;
  const full=view();
  succession.background.scrub=.002;
  const sparse=view();
  close(sparse.target[1]-1,.1*(full.target[1]-1));
  assert.ok(sparse.position[1]<full.position[1]&&sparse.position[1]>sparse.target[1]);
  succession.background.scrub=0;
  assert.equal(view(),null);
  assert.equal(p.size,.39);
 }
});

test('all three forms simplify at a distance without changing the physical plant',()=>{
 for(const asset of assets.filter(a=>plants.some(p=>a.speciesId===p.id))){
  const before=JSON.stringify(asset);
  let vertices=Infinity;
  for(const lod of [0,1,2]){
   const g=crownGeometry(asset,lib.materials,lod,null,false,true);
   assert.ok(g.attributes.position.count>0&&g.attributes.position.count<vertices);
   assert.ok(Object.values(g.attributes).every(a=>a.array.every(Number.isFinite)));
   vertices=g.attributes.position.count;
   g.dispose();
  }
  assert.equal(JSON.stringify(asset),before);
 }
});

test('late summer nectar needs fresh drained sand and pays for visits only once',()=>{
 const day=221,p={pioneer:0,foredune:0,scrub:.22,seedSalt:.06,seedMoisture:.36,burial:0};
 const open=flowering(day,true);
 assert.ok(scrubFlowering(open,p)>0);
 for(const change of [{seedSalt:.5},{seedMoisture:0},{seedMoisture:1},{burial:.55},{scrub:0},{foredune:.8}])
  close(scrubFlowering(open,{...p,...change}));
 close(scrubFlowering(flowering(day,false),p));
 close(scrubFlowering(flowering(195,true),p));
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed,{dayOfYear:day,solarHour:12,airTemperature:26});
 e.succession.patches[key]={...e.succession.background,...p};
 const stock=()=>localStock(e,'dune.nectar',key),before=stock();
 const predicted=waspVisit(e,key,day,1,true);
 close(stock(),before);
 assert.ok(predicted>0);
 close(waspVisit(e,key,day,1),predicted);
 close((before-stock())*nectarMass/PATCH_COUNT,predicted);
 const after=stock(),snapshot=save(e.snapshot());
 e.restore(snapshot);
 close(stock(),after);
});

test('a sweat bee can reach honeycombhead, ignores yucca and loses a severed flower',()=>{
 const climate={dayOfYear:263,solarHour:12,airTemperature:26};
 const land={...plot,climate},ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 const roots=plants.map(({id},i)=>({x:.8+i*.1,y:sand.elevation,z:1,yaw:0,id:'root-'+i,
  speciesId:id,size:i?.22:.39,variant:assets.findIndex(a=>a.speciesId===id)}));
 const bees=seedSweatBees(land,()=>[1,1],0,randomSequence(722),()=>roots);
 assert.deepEqual(bees[0].flowers.map(p=>p.id),[roots[1].id]);
 const ctx={land,plantAssets:assets,seaLevel:0,time:0,ecology,foodSector:key};
 bees[0].rank=0;
 stepSweatBees(bees,0,ctx,true);
 assert.equal(bees[0].blossom.id,roots[1].id);
 const before=localStock(ecology,'dune.nectar',key);
 function advance(n){
  for(let i=0;i<n;i++){
   ctx.time+=1/60;
   stepSweatBees(bees,1/60,ctx);
  }
 }
 advance(360);
 assert.ok(bees[0].visits>0&&localStock(ecology,'dune.nectar',key)<before);
 const visits=bees[0].visits;
 ctx.marshStand={active:new Map([[roots[1].id,{records:[{part:{id:'root'},jointBroken:true}]}]])};
 advance(120);
 assert.equal(bees[0].visits,visits);
 assert.ok(!bees[0].blossom);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3,Color} from 'three';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE as climate,ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {relocateWrack,wrackSupply,PATCH_COUNT,reserve} from '../src/asset-studio/coastal-food.js';
import {openWrackBudget,settleWrack,wrackError} from '../src/asset-studio/wrack-stock.js';
import {installOrganismMaterials} from '../src/asset-studio/organism-materials.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {WrackSurfaces} from '../src/asset-studio/wrack-materials.js';
import {coastalPropsForTile,CoastalPropsView,wrackSize} from '../src/asset-studio/coastal-props.js';
import {wrackFronds} from '../src/asset-studio/strandline-fronds.js';
import {bindBedload} from '../src/asset-studio/shore-bedload.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {heat,react} from '../src/asset-studio/material-reactions.js';
import {finishFibres} from '../src/asset-studio/island-shore/fibre-heat.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const weed='sargassum-wrack',grass='seagrass-wrack',a='gulf:0',b='gulf:1';
const beach=()=>new CoastalEcologySim({naturalOrigins:true});
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const drain=(e,key)=>e.transfer('wrack',null,10,0,undefined,key);
function balanced(e){
 const r=e.origins.rafts,f=e.foodPatches.wrack;
 const total=e.resources.wrack-reserve('wrack');
 const error=wrackError(r);
 close(error,0);
 close(e.shoreBalance().wrackError-error,0);
 assert.ok(r.stranded>=0&&r.stranded<=total+1e-12);
 if(!f)return;
 // Count the pooled remainder exactly once, including after eviction.
 for(const id of [weed,grass]){
  let sum=(PATCH_COUNT-f.keys.length)*wrackSupply(e,'untracked:0',id);
  for(const k of f.keys){
   const amount=wrackSupply(e,k,id);
   assert.ok(amount>=-1e-12&&amount<=wrackSupply(e,k)+1e-12);
   sum+=amount;
  }
  close(sum/PATCH_COUNT,id===weed?r.stranded:total-r.stranded);
 }
}

test('a bare strand takes offshore drift and storm shear independently',()=>{
 for(const [speed,drift] of [[0,true],[22,true],[22,false],[0,false]]){
  const e=beach(),r=e.origins.rafts;
  drain(e);
  assert.equal(r.stranded,0);
  assert.equal(wrackSupply(e,a),0);
  if(!drift)r.offshore=r.approach=r.opening=0;
  e.step(.25,climate,{speed,heading:65});
  const shore=e.shoreBudget;
  assert.equal(shore.seagrass>0,speed>0);
  assert.equal(shore.offshore>0,drift);
  close(r.wrackBudget.landed,shore.offshore);
  const amount=shore.offshore+shore.seagrass;
  if(amount)close(wrackSupply(e,a,weed)/wrackSupply(e,a),shore.offshore/amount);
  for(const id of [weed,grass]){
   const slot={origin:id,originRank:0,wrackSector:a,wrackRank:0};
   assert.equal(wrackSize(slot,e)>0,id===weed?drift:speed>0);
  }
  balanced(e);
 }
});

test('observed meals remove the local mixture, while a carried blade cannot spend algae',()=>{
 const e=beach(),r=e.origins.rafts;
 drain(e,a);drain(e,b);
 e.depositFood('wrack',a,.005,grass);
 e.depositFood('wrack',b,.010,weed);
 const current=r.stranded;
 const seaweed=wrackSupply(e,b,weed),blades=wrackSupply(e,a,grass);
 assert.ok(e.feedLocal('beachHoppers','wrack',a,.001)>0);
 close(r.stranded,current);
 close(wrackSupply(e,b,weed),seaweed);
 assert.equal(relocateWrack(e,a,b,10,weed),0);
 const moved=relocateWrack(e,a,b,10,grass);
 assert.ok(moved>0&&moved<blades);
 close(wrackSupply(e,a),0);
 close(wrackSupply(e,b,grass),moved);
 close(wrackSupply(e,b,weed),seaweed);
 close(r.stranded,current);
 const bite=.001;
 e.transfer('wrack',null,bite,0,undefined,b);
 close(current-r.stranded,bite*seaweed/(seaweed+moved));
 const share=r.stranded/(e.resources.wrack-.02);
 e.transfer('wrack',null,bite,0);
 close(r.stranded,share*(e.resources.wrack-.02));
 balanced(e);
});

test('two sources stay balanced through full caches, prepaid feeding, storms and restore',()=>{
 const e=beach();
 for(let i=0;i<91;i++)e.depositFood('wrack','gulf:'+i,.0003*(i%7+1),i%2?weed:grass);
 assert.equal(e.foodPatches.wrack.keys.length,64);
 const key=e.foodPatches.wrack.keys.at(-1);
 assert.ok(e.feedLocal('beachHoppers','wrack',key,.002)>0);
 assert.ok(relocateWrack(e,key,'bay:2',.2,weed)>0);
 balanced(e);
 const saved=JSON.parse(JSON.stringify(e.snapshot()));
 const copy=beach();
 copy.restore(saved);
 for(const sim of [e,copy]){
  for(const speed of [3,24,4,0]){
   sim.step(6,climate,{speed,heading:65});
   balanced(sim);
  }
 }
 assert.deepEqual(copy.foodPatches.wrack,e.foodPatches.wrack);
 assert.deepEqual(copy.origins.rafts.wrackBudget,e.origins.rafts.wrackBudget);
 for(const k of ['landed','grazed','fragmented','remobilized','meals','deposits'])
  assert.ok(e.origins.rafts.wrackBudget[k]>0,k);
 const legacy=e.snapshot();
 delete legacy.origins.rafts.wrackBudget;
 for(const cell of Object.values(legacy.foodPatches.wrack.cells)){
  delete cell.weedShare;delete cell.nextWeed;
 }
 const prior=legacy.origins.rafts.stranded;
 copy.restore(legacy);
 assert.equal(copy.origins.rafts.wrackBudget.opening,prior);
 assert.equal(copy.origins.rafts.stranded,prior);
 copy.step(.25);balanced(copy);
});

test('overflow exports the mixed stock, including fresh arrivals',()=>{
 const r={stranded:1};
 openWrackBudget(r,2);
 const {influx}=settleWrack(r,2,.5,1,{offshore:2,wrackStranding:3,wrackGrazed:.5,fragmentation:.3,remobilized:.2},.8);
 close(influx,3/4);
 close(r.stranded,2);
 close(r.wrackBudget.overflow,.5);
 close(wrackError(r),0);
});

test('a live strandline bank moves once on release and grass alone cannot keep it visible',t=>{
 const land=new Wetland(2187,undefined,null,1),eco=beach();
 const tile=coastalPropsForTile(land,-2,-4,null,true,true,true);
 const bank=tile.groups.find(g=>g.wrackBank&&g.wrackSector===a);
 const blade=tile.groups.find(g=>g.origin===grass&&g.wrackSector===a);
 assert.ok(bank&&blade);
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{}},'');
 t.after(()=>props.dispose());
 props.land=land;props.ecology=eco;props.tiles.set('-2,-4',tile);
 const lobe=tile.ellipsoids[bank.indices[0]];
 const start=new Vector3(lobe.cx,lobe.cy,lobe.cz);
 const end=start.clone().add(new Vector3(ALONG_DIR_X*48,1,ALONG_DIR_Z*48));
 drain(eco,b);
 const initial=wrackSupply(eco,a,weed),grassStock=wrackSupply(eco,a,grass);
 assert.equal(props.beginGrab(start,.001,bank),1);
 props.moveGrab(end);
 close(wrackSupply(eco,a,weed),initial);
 props.endGrab();props.endGrab();
 const amount=eco.shoreBudget.relocated*PATCH_COUNT;
 assert.ok(amount>0);
 close(wrackSupply(eco,a,weed),initial-amount);
 close(wrackSupply(eco,a,grass),grassStock);
 close(wrackSupply(eco,b,weed),amount);
 assert.ok(wrackSize(bank,eco)>0);
 drain(eco,b);eco.depositFood('wrack',b,.02,grass);
 assert.equal(wrackSize(bank,eco),0);
 assert.ok(wrackSize(blade,eco)>0);
 balanced(eco);
});

test('heat debits only the solid mass lost at the current site, once, and immersion stops the loss',t=>{
 const library={materials:[]};
 installCoastalMaterials(library,true);
 const land=new Wetland(2187,undefined,null,1),key='-2,-4';
 for(const id of [weed,grass]){
  const tile=coastalPropsForTile(land,-2,-4,null,true,true,true);
  const eco=beach(),props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{}},'');
  t.after(()=>props.dispose());
  props.ecology=eco;props.land=land;props.tiles.set(key,tile);
  const g=tile.groups.find(g=>g.origin===id&&g.wrackSector===a);
  const st=props._activateGroup(key,tile,g);
  st.dx=48*ALONG_DIR_X;st.dz=48*ALONG_DIR_Z;
  props._placeWrack(st,land,1);
  const w=new MaterialWorld(library.materials);
  w.lightning=new LightningHeat({fuelWetness:0,rainRateMmHr:0});
  w.fire=new FireDynamics(w);
  const sim={shore:{props,land},materialWorld:w};
  const wrack={key,index:g.itemIndices[0],mass:g.mass,exposure:1};
  const site=w.fire.admit({key:'litter/'+key+'/'+wrack.index,position:new Vector3(0,1,0),
   material:w.palette.get(id),wrack,r:g.r,offset:.1});
  const other=id===weed?grass:weed,untouched=wrackSupply(eco,b,other),source=wrackSupply(eco,a,id);
  const initial=wrackSupply(eco,b,id);
  const step=()=>{
   react(site,w.air,w.air.at(site.position),.125,1,w.fire);
   finishFibres(sim,site);
  };
  site.water=site.bulkWater=0;
  heat(site,600*site.mass*site.material.heatCapacity);
  step();
  const kg=w.fire.totals.burnedKg+w.fire.totals.ventedKg;
  assert.ok(kg>0&&g.mass<wrack.mass);
  close(wrack.mass-g.mass,kg);
  close(initial-wrackSupply(eco,b,id),kg*(1-.02)/19);
  close(wrackSupply(eco,b,other),untouched);
  close(wrackSupply(eco,a,id),source);
  close(wrackSize(g,eco),1);
  const debited=eco.shoreBudget.wrackBurned;
  close(debited*PATCH_COUNT,initial-wrackSupply(eco,b,id));
  close(eco.origins.rafts.wrackBudget.burned,id===weed?debited:0);
  finishFibres(sim,site);
  site.submerged=true;step();
  assert.equal(eco.shoreBudget.wrackBurned,debited);
  balanced(eco);
 }
});

test('tissue pigment reaches the dry bank and its fine branches with independent dry finishes',()=>{
 const library=installOrganismMaterials({materials:[]});
 installCoastalMaterials(library,true);
 const uniforms={},surfaces=new WrackSurfaces(uniforms);
 const get=id=>library.materials.find(m=>m.id===id);
 const tissue=get('sargassum-tissue'),dry=get(weed),original=new Color(tissue.color);
 const land=new Wetland(2187,undefined,null,1);
 const tile=coastalPropsForTile(land,-2,-4,null,true,true,true);
 for(const g of tile.groups)if(g.wrackBank)bindBedload(tile,g);
 const lobe=tile.ellipsoids.find(e=>e.anchor?.wrackBank&&e.movingPart&&wrackFronds(e).length);
 assert.ok(lobe);
 const fine=wrackFronds(lobe);
 assert.ok(fine.every(p=>p.source.anchor.wrackSurface===1));
 assert.ok(tile.groups.some(g=>g.wrackSurface===2&&g.origin===grass));
 surfaces.update(library.materials);
 const neutral=[1,1,1,0];
 assert.deepEqual(surfaces.tint[0].toArray(),neutral);
 tissue.color='#507dec';
 Object.assign(dry,{roughness:.1,metallic:.72});
 installCoastalMaterials(library,true);
 surfaces.update(library.materials);
 close(surfaces.tint[0].z,new Color(tissue.color).b/original.b);
 close(surfaces.tint[0].w,-.58);close(surfaces.metal.x,.72);
 assert.deepEqual(surfaces.tint[1].toArray(),neutral);
 assert.equal(wrackFronds(lobe),fine);
 surfaces.update([]);
 assert.deepEqual(surfaces.tint[0].toArray(),neutral);
 assert.equal(surfaces.metal.x,0);
});

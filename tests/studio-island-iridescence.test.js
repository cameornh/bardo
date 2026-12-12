import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {installEquipment} from '../src/asset-studio/studio-equipment.js';
import {installIslandFinishes,installSpectralPresets} from '../src/asset-studio/spectral-presets.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {finishes} from '../src/asset-studio/spectral-optics.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceMigration} from '../src/asset-studio/coastal-migration.js';
import {baitTransferError} from '../src/asset-studio/coastal-baitfish.js';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {seedBriefSquid,stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

test('the beetle close-up aims at its rendered height while leaving the animal at its physical position',()=>{
 const land={height:()=>.64};
 const beetle={speciesId:'tiger-beetle',lifeStage:'adult',len:.014,x:0,y:.66,z:0,yaw:0};
 const sim={agents:[beetle],land};
 const display={land,height:()=>.52,update(){}};
 const {position,target}=smallWildlifeView(sim,land,'beetle',{x:0,z:0},display);
 assert.ok(target[1]>.52 && target[1]<.56);
 assert.ok(position[1]>target[1] && Math.hypot(...position.map((n,i)=>n-target[i]))<.1);
 assert.equal(beetle.y,.66);
});

test('the full live beach library keeps every finish, existing placements and editable optical specimens',()=>{
 const l=installEquipment(exampleWorlds.find(t=>t.id==='wetland').create(null,2187,{live:true}));
 const placements=structuredClone(l.world.instances);
 installIslandFinishes(installSpectralPresets(l));
 const saved=structuredClone(l);
 assert.deepEqual(installIslandFinishes(installSpectralPresets(l)),saved);
 validateLibrary(l);
 assert.deepEqual(l.world.instances,placements);
 for(const {id} of finishes.slice(1))assert.ok(l.materials.some(m=>m.structuralFinish===id),id);
 assert.ok(l.assets.find(a=>a.id==='specimen-gasoline').parts.length===2);
 const beetle=l.assets.find(a=>a.id==='fauna-tiger-beetle').parts[0];
 assert.equal(beetle.stamps.filter(s=>s.materialId==='beach-beetle-cuticle').length,2);
});

test('nacre is confined to the lining and occasional blisters on movable valves beside pen beds',()=>{
 const land=new Wetland(2187),[x,,z]=land.transectViewpoints().nearshore.target;
 let shells=0,pearls=0;
 for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
  const tx=Math.floor(x/REED_TILE)+i,tz=Math.floor(z/REED_TILE)+j;
  const tile=coastalPropsForTile(land,tx,tz,undefined,true);
  for(const item of tile.items.filter(it=>it.materialId==='pen-nacre')){
   assert.ok(tile.items.some(p=>p.materialId==='pen-shell' && Math.hypot(p.x-item.x,p.z-item.z)<.21));
   const strokes=item.anchor.indices.map(i=>tile.ellipsoids[i]);
   assert.equal(strokes[0].nacre,undefined);assert.ok(strokes[1].nacre);
   assert.equal(item.anchor.fixed,false);
   assert.ok(Math.abs(item.y-land.height(item.x,item.z))<.02);
   if(strokes[2]){pearls++;assert.ok(strokes[2].nacre);}
   shells++;
  }
 }
 assert.ok(shells>0 && pearls<shells);
});

test('brief squid hunt small fish, respond to an approaching observer and can be eaten only once per visit',()=>{
 const ecology=new CoastalEcologySim({briefSquid:true}),land={height:()=>-2};
 const [squid]=seedBriefSquid(land,()=>[0,0],0,()=>.1);
 const smallFish={x:0,y:squid.y,z:0,guild:'baitfish',len:.032,alive:true,visibility:1,foodSector:'gulf:0'};
 const ctx={ecology,land,seaLevel:0,time:101,fishNeighborhood:{closestBait:()=>smallFish}};
 squid.presence=1;
 const before=ecology.guilds.baitfish;
 stepGulfHunters([squid],.04,ctx);
 assert.equal(smallFish.alive,false);assert.ok(ecology.guilds.baitfish<before);
 assert.ok(baitTransferError(ecology)<1e-9);
 assert.ok(collectFaunaEllipsoids({agents:[],land,sectorRecords:new Map([[0,{squid:[squid]}]])},squid)
  .filter(row=>row.squidIridophore).length===2);
 ctx.stimuli={senseThreat:()=>({threat:.8,threatX:squid.x-.2,threatZ:squid.z})};
 stepGulfHunters([squid],.05,ctx);
 assert.equal(squid.state,'jetting away');assert.ok(squid.y>squid.bed && squid.y<squid.surface);
 ctx.stimuli=null;ctx.fishNeighborhood=null;
 const mackerel={...squid,escapeTime:0,guild:'spanish-mackerel',speciesId:'spanish-mackerel',visit:0,size:.3};
 const captures=ecology.energyFlow.captures;
 stepGulfHunters([mackerel],.03,ctx,[squid]);
 assert.equal(squid.consumedVisit,squid.visit);
 assert.equal(ecology.energyFlow.captures,captures+1);
 assert.ok(mackerel.satiation>.4 && mackerel.energy>.65);
 const cohort=ecology.migration['spanish-mackerel'];
 const meal=cohort.squidMeals;assert.ok(meal>0);
 stepGulfHunters([squid,mackerel],.03,ctx,[squid]);
 assert.equal(squid.presence,0);assert.equal(cohort.squidMeals,meal);
 const copy=new CoastalEcologySim({briefSquid:true});copy.restore(ecology.snapshot());
 for(let i=0;i<100;i++)advanceMigration(copy,.25,{season:{day:155},waterTempC:26});
 for(const c of Object.values(copy.migration))assert.ok(Math.abs(c.imports+c.meals+(c.squidMeals??0)-c.mass-c.exports-c.waste-(c.predation??0))<1e-9);
 assert.ok(baitTransferError(copy)<1e-9);
 const legacy=new CoastalEcologySim();copy.restore(legacy.snapshot());
 assert.equal(copy.migration['brief-squid'].imports,0);
 advanceMigration(copy,.25,{season:{day:12},waterTempC:12});
 assert.equal(copy.migration['brief-squid'].mass,0);
});

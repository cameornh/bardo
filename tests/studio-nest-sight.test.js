import test from 'node:test';
import assert from 'node:assert/strict';
import {broodTarget,raidBrood} from '../src/asset-studio/coastal-reproduction.js';
import {registerNursery} from '../src/asset-studio/coastal-nurseries.js';
import {plantBlocks,plantScreen} from '../src/asset-studio/plant-sight.js';
import {SPECIES_BY_ID} from '../src/asset-studio/coastal-flora.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {REED_TILE} from '../src/asset-studio/wetland.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';

const stem={id:'base-0',transform:{position:[0,0,0],rotation:[0,0,0]},
 stamps:[{shape:'capsule',size:[.038,.25,.038]}]};
function survey(){
 const land={height:()=>.2,climate:{dayOfYear:150,seaLevelOffset:0}};
 const parent={x:12,z:12,nestX:8,nestZ:8,hasNest:true,speciesId:'royal-tern',guild:'royalTerns',phase:0,rank:0};
 registerNursery({speciesCare:true},parent,land);
 const nest=parent.brood;
 Object.assign(nest,{phase:'eggs',remaining:1,care:{}});
 const crab={x:6,y:.24,z:8,len:.08,height:.04,yaw:0,speciesId:'ghost-crab',guild:'ghostCrabs',hunger:1};
 const gull={...crab,len:.4,height:.16,y:.34,speciesId:'laughing-gull',guild:'laughingGulls'};
 const plant={id:'root',variant:0,x:7,y:.2,z:8,yaw:0,size:1};
 const ctx={land,seaLevel:0,time:0,nestCare:true,nests:[nest],plantAssets:[{parts:[stem]}],
  plantSites:(tx,tz)=>tx===0&&tz===0?[plant]:[]};
 return {crab,gull,nest,ctx,plant};
}

test('cover depends on approach, height and the surviving stem, including dormant stands',()=>{
 const {ctx,crab,gull,nest,plant}=survey();
 const target=a=>broodTarget(a,ctx,Infinity);
 for(const a of [crab,gull])assert.equal(target(a),undefined);
 plant.z+=.1;
 for(const a of [crab,gull])assert.equal(target(a),nest);
 plant.z=8;
 // Shorten only the stem, keeping the projected width unchanged.
 const tall=ctx.plantAssets;
 ctx.plantAssets=[{parts:[{...stem,stamps:[{shape:'capsule',size:[.038,.033,.038]}]}]}];
 assert.equal(target(crab),undefined);
 assert.equal(target(gull),nest);
 ctx.plantAssets=tall;
 ctx.marshStand={parked:new Map([[plant.id,{saved:new Map([['base-0',{jointBroken:true}]])}]])};
 assert.equal(target(crab),nest);
 ctx.marshStand={active:new Map([[plant.id,{records:[{part:stem,sawn:true}]}]])};
 assert.equal(target(crab),nest);
});

test('terrain, a solid partition, limited contrast and parental attendance each constrain discovery',()=>{
 const {crab,ctx,nest,plant}=survey();
 plant.x=8.3;
 const target=()=>broodTarget(crab,ctx,Infinity);
 assert.equal(target(),nest);
 ctx.land.height=x=>Math.abs(x-7)<.1?.45:.2;
 assert.equal(target(),undefined);
 ctx.land.height=()=>.2;
 setBarriers(ctx.land,{version:1,parts:[{x:7,y:.23,z:8,hx:.14,hy:.14,hz:.14,g:{radius:.14}}]});
 assert.equal(target(),undefined);
 setBarriers(ctx.land,{version:2,parts:[]});
 crab.x=2.2;
 ctx.weather={visibilityM:15000};
 assert.equal(target(),nest);
 ctx.weather.visibilityM=65;
 assert.equal(target(),undefined);
 crab.x=6;
 assert.equal(target(),nest);
 Object.assign(nest.parent,{x:8,z:8});
 assert.equal(target(),undefined);
});

test('recheck the final reach and protect chicks behind the same barrier',()=>{
 const {crab,ctx,nest,plant}=survey();
 crab.x=7.8;plant.x=7.9;
 assert.equal(raidBrood(crab,nest,ctx),false);
 assert.equal(nest.remaining,1);
 const chick={x:8,y:.23,z:8,width:.03,len:.06,downy:true,growth:.1,natalSite:nest};
 nest.phase='young';nest.children=[chick];
 assert.equal(broodTarget(crab,ctx,Infinity),undefined);
 plant.z+=.3;
 assert.equal(broodTarget(crab,ctx,Infinity),chick);
});

test('the wildlife worker sees the same rotated sea oats across a tile seam',()=>{
 const asset=SPECIES_BY_ID.get('sea-oats').grow('example-sea-oats','Sea oats',2187);
 const screen=plantScreen(asset);
 assert.ok(screen.parts.some(p=>p.segments.length>1));
 const {assets}=structuredClone(habitatPlanting({props:{},fauna:{sim:{marshAssets:[asset],nestCare:true}}}));
 const stem=screen.parts[0].segments[0];
 const root={id:'s',variant:0,x:REED_TILE+.01,y:0,z:1,yaw:Math.PI/2,size:1};
 const ctx={land:{height:()=>0},plantSites:(x,z)=>x===1&&z===0?[root]:[]};
 const y=(stem.a.y+stem.b.y)/2,z=root.z-(stem.a.x+stem.b.x)/2;
 for(const plantAssets of [[asset],assets]){
  ctx.plantAssets=plantAssets;
  const eye={x:REED_TILE-1,y,z};
  assert.equal(plantBlocks(ctx,eye,{x:REED_TILE+.6,y,z}),true);
  assert.equal(plantBlocks(ctx,eye,{x:REED_TILE-.8,y,z}),false);
 }
});

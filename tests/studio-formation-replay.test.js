import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareAeolianBed,surveyedDunes,missingDunes} from '../src/asset-studio/island-shore/aeolian.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {standingStock} from '../src/asset-studio/coastal-props.js';
import {createHabitat} from '../src/asset-studio/wildlife-habitat.js';

const material=seedLibrary().materials.find(m=>m.id==='sand');
function dune({source,survey,seed=2187,runup=.6,stock=standingStock,x=-8}={}){
 const land=new Wetland(seed,undefined,material,1,runup),sand=new WindSand(land);
 prepareAeolianBed(sand,land,{assets:[{speciesId:'sea-oats'}],placed:[{x,z:-15,variant:0,size:1.5}],
  stock,source,survey});
 return sand.aeolian;
}

test('first local handoff can read the beach formation while replaying a different wind and damage history',()=>{
 const live=dune(),cold=dune(),survey={};
 const initial=live.page(-1,-1);
 live.advance(3,1,0,9);
 const before=live.page(-1,-1),samples=structuredClone(before);
 const counts=()=>[live.pages.size,live.responses.size,live.profiles.size,live.sources.size];
 const sizes=counts();
 const replay=dune({source:live,survey});
 assert.equal(replay.initialRipples,live.initialRipples);
 assert.notEqual(replay.ripples,live.ripples);
 assert.equal(replay.page(-1,-1,true),initial);
 assert.equal(replay.response(-1,-1,0),live.response(-1,-1,0));
 assert.equal(replay.profile(-1,-1),live.profile(-1,-1));
 assert.equal(replay.roots(-1,-1),live.roots(-1,-1));
 for(const bed of [cold,replay]){
  bed.history.shelter({x:-8,z:-15},0);
  bed.advance(3,0,1,9);
 }
 assert.equal(replay.version,live.version);
 assert.deepEqual(replay.page(-1,-1),cold.page(-1,-1));
 assert.notDeepEqual(replay.page(-1,-1).relief,before.relief);
 assert.deepEqual(replay.page(1,-2),cold.page(1,-2));
 assert.deepEqual(counts(),sizes);
 assert.deepEqual(live.page(-1,-1),samples);
 assert.equal(live.history.state.losses.length,0);
 // First visit to a new tile after the previous handoff.
 const far=live.page(3,-1,true),next=dune({source:live,survey});
 assert.equal(next.page(3,-1),far);
 assert.equal(next.page(-1,-1),initial);
 assert.equal(next.version,0);
});

test('a different coast, storm boundary, crown or source function invalidates reuse',()=>{
 const source=dune(),initial=source.page(-1,-1);
 for(const change of [{seed:842},{runup:2},{x:-13},{stock:()=>[]}]){
  const other=dune({...change,source});
  assert.notEqual(other.page(-1,-1),initial);
  assert.deepEqual(other.page(-1,-1),dune(change).page(-1,-1));
 }
});

test('preview hands off only missing formation fields, within budget and without opening history',()=>{
 const source=dune(),survey={},warm=dune({survey});
 source.page(0,0);
 warm.page(0,0);
 const initial=warm.page(-1,-1);
 const bytes=initial.relief.byteLength+initial.mobile.byteLength;
 warm.advance(2,1,0,8);
 warm.history.shelter({x:-8,z:-15},0);
 warm.advance(2,0,1,8);
 warm.page(-1,-1);
 const known=structuredClone(surveyedDunes(source));
 assert.equal(missingDunes(survey,known,bytes-1),undefined);
 assert.equal(missingDunes(survey,surveyedDunes(dune({x:-7}))),undefined);
 const packet=structuredClone(missingDunes(survey,known,bytes));
 assert.equal(packet.bytes,bytes);
 assert.equal(packet.pages.size,1);
 assert.equal(packet.responses.size,0);
 const extra=missingDunes(survey,known);
 assert.ok(extra.responses.size>0);
 assert.ok([...survey.responses.keys()].some(k=>typeof k==='string'));
 assert.ok([...extra.responses.keys()].every(k=>typeof k==='number'));
 const replay=dune({source,survey:{...packet,stock:standingStock}});
 assert.equal(replay.page(0,0),source.page(0,0));
 assert.deepEqual(replay.page(-1,-1),initial);
 assert.equal(replay.page(-1,-1),[...packet.pages.values()][0].initial);
 assert.equal(replay.version,0);
 assert.equal(replay.history.state.losses.length,0);
 assert.equal(replay.ripples,source.initialRipples);
});

test('a queued wildlife input still owns the ripple field and wind dose at its original time',()=>{
 const live=dune(),{land,formation}=live;
 const initial=live.page(-1,-1);
 live.advance(3,1,0,9);
 const wind=new WindSand(land),input=structuredClone({
  sand:{bed:wind.bed,tiles:new Map(),version:0,driftVersion:0},climate:land.climate,
  windBed:live.history.state,impacts:live.ripples,perches:[],bodies:[],broken:[],edits:[]
 });
 const prior=structuredClone(live.page(-1,-1));
 live.advance(3,0,1,12);
 const now=live.page(-1,-1);
 assert.notDeepEqual(now.relief,prior.relief);
 const replay=createHabitat(land.seed,land.climate,material,{formation},1,land.barrierRunup);
 replay.formationSource=live;
 const {physics}=replay.apply(input,{agents:[]});
 const field=physics.sandTerrain.base.aeolian;
 assert.equal(field.page(-1,-1,true),initial);
 assert.deepEqual(field.page(-1,-1),prior);
 assert.deepEqual(field.ripples,input.impacts);
 assert.notDeepEqual(field.ripples,live.ripples);
});

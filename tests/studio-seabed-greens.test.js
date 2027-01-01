import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Scene,Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {advancePatch,colonists,observeSettlement,trackMinerals} from '../src/asset-studio/island-shore/succession.js';
import {pickLeaves,missingLeaf} from '../src/asset-studio/island-shore/rhizomes.js';
import {settleBlades} from '../src/asset-studio/island-shore/fronds.js';
import {advanceShoots} from '../src/asset-studio/island-shore/leaf-renewal.js';

const land=new Wetland(2187,undefined,null,1,initialRunup);
const level=coastalDatum(gulfTideState(land.climate));
const grapes='green-sea-grapes',cups='mermaids-wineglass';
const copy=x=>JSON.parse(JSON.stringify(x));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);

test('salinity, support area and surge partition the existing illuminated bed',()=>{
 function sample(soft,speed=0,salt=.94,span=.16,depth=1){
  const counts={[cups]:0,[grapes]:0};
  for(let i=0;i<1024;i++){
   const p={soft,salt,span,ny:1,film:0,seed:Math.imul(i,47833)};
   const rates=colonists(p,depth,0,speed);
   const control=colonists({...p,salt:0},depth,0,speed);
   const total=r=>r.reduce((s,[,v])=>s+v,0);
   close(total(rates),total(control));
   advancePatch(p,48,depth,speed,0);
   if(p.species)counts[p.species]++;
  }
  return [counts[cups],counts[grapes]];
 }
 const rock=sample(false),sand=sample(true),wave=sample(false,1.5);
 console.log({rock,sand,wave});
 assert.ok(rock.every(n=>n>15));
 assert.ok(sand[1]>rock[1]&&sand[0]===0);
 assert.ok(wave[0]<.3*rock[0]&&wave[1]<.5*rock[1]);
 for(const soft of [true,false]){
  assert.deepEqual(sample(soft,0,.23),[0,0]);
  assert.deepEqual(sample(soft,0,.94,.008),[0,0]);
  assert.deepEqual(sample(soft,0,.94,.16,.08),[0,0]);
 }
});

function coast(){
 const sand={height:(x,z)=>land.height(x,z),version:0,offset:()=>0};
 const sea={height:()=>level,seaLevel:level,time:0,flow:()=>new Vector3()};
 const sim={sandTerrain:sand,pondSea:sea,world:{gravity:new Vector3(0,-9.81,0)},matter:{groundHeight:(_,x,z)=>sand.height(x,z)}};
 const ecology={sketchWildlife:true,ecoHours:88,resources:{plankton:.7},marineBudget:{frondRenewal:0}};
 const props={ecology,dynamicGroups:new Map(),settledEdits:new Map(),setRecruit(){}};
 return sim.shore={land,sea,sim,props,trackShore(){}};
}

test('wild opening patches match the same exposure in quarter-hour steps and retain the live handoff',()=>{
 const shore=coast(),{ecology}=shore.props;
 const tiles=[];
 for(let i=-5;i<=0;i++)for(let j=-8;j<=-4;j++){
  const tile=coastalPropsForTile(land,i,j,null,true,true,true),key=i+','+j;
  tiles.push([key,tile]);trackMinerals(shore,key,tile);
 }
 observeSettlement(shore,1);
 const initial=copy(ecology.stableRoots);
 const control=[],wild=[];
 for(const p of Object.values(initial)){
  const {x,y,z,seed,span,ny,salt,narrow,soft,offshore}=p;
  const q={x,y,z,seed,span,ny,salt,narrow,soft,offshore,film:0};
  for(let h=ecology.ecoHours-p.birth;h>0;h-=.25)
   advancePatch(q,Math.min(.25,h),level-y,0,.7,-y);
  const measure=a=>[x,z,soft,a.kind,a.form,a.species,Math.round(1e6*(a.growth??0))];
  if(q.species)control.push(measure(q));
  if(p.species)wild.push(measure(p));
  close(p.film,q.film);
  close(p.dose??0,q.dose??0);
 }
 assert.deepEqual(wild,control);
 const attached=wild.filter(r=>r[5]===cups),runners=wild.filter(r=>r[5]===grapes);
 assert.ok(attached.length&&attached.every(r=>!r[2]));
 assert.ok(runners.some(r=>r[2])&&runners.some(r=>!r[2]));
 console.log({cups:attached.length,grapes:runners.length,sediment:runners.filter(r=>r[2]).length});
 for(const [key,tile] of tiles)trackMinerals(shore,key,tile);
 observeSettlement(shore,1);
 assert.deepEqual(copy(ecology.stableRoots),initial);
 // A restored observer starts back at the waterline. The previous
 // offshore survey is outside its first ring of loaded tiles.
 const restored=coast(),other=restored.props.ecology;
 other.stableRoots=copy(initial);
 observeSettlement(restored,1);
 assert.equal(Object.keys(other.stableRoots).length,Object.keys(initial).length);
 assert.deepEqual(copy(other.stableRoots),initial);
 other.ecoHours+=.25;
 observeSettlement(restored,1);
 ecology.ecoHours+=.25;
 observeSettlement(shore,1);
 assert.deepEqual(copy(other.stableRoots),copy(ecology.stableRoots));
 // Moving a support before revisiting its tile invalidates the archive.
 const shifted=coast(),solid=Object.values(initial).find(p=>p.species===cups);
 shifted.props.ecology.stableRoots=copy(initial);
 shifted.props.dynamicGroups.set(solid.owner,{...shore.mineralBeds.get(solid.owner),held:true});
 observeSettlement(shifted,1);
 assert.ok(!shifted.props.ecology.stableRoots[solid.id]);
 assert.ok(Object.values(shifted.props.ecology.stableRoots).some(p=>p.species===grapes&&p.soft));
 for(const [key,tile] of tiles)trackMinerals(restored,key,tile);
 observeSettlement(restored,1);
 assert.deepEqual(copy(other.stableRoots),copy(ecology.stableRoots));
 for(const p of Object.values(initial))if(p.species){
  advancePatch(p,.25,level-p.y,0,.7,-p.y);
  assert.deepEqual(copy(ecology.stableRoots[p.id]),p);
 }
});

function plants(t){
 const shore=coast(),{sea,sim}=shore;
 const props=new CoastalPropsView({scene:new Scene(),sea,uniforms:{},liveStudio:true,
  sketchWildlife:true,spectralOptics:true,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.sketchWildlife=true;
 ecology.reset(land.seed,land.climate);
 Object.assign(props,{land,ecology});
 shore.props=props;
 const key='-5,-4',tile=props._loadTile(key,land,sim.sandTerrain);
 trackMinerals(shore,key,tile);
 observeSettlement(shore,1);
 const plant=id=>tile.items.find(it=>it.materialId===id&&it.anchor.recruit.root.ny>.9)?.anchor;
 return {key,shore,props,tile,plant};
}
const tipOf=e=>new Vector3(e.cx+e.ax,e.cy+e.ay,e.cz+e.az);
const startOf=e=>new Vector3(e.cx-e.ax,e.cy-e.ay,e.cz-e.az);
for(const id of [cups,grapes])test(id+' has independent shoots with connected branches through picking, drift and restore',t=>{
 const {key,shore,props,tile,plant}=plants(t);
 const g=plant(id);
 assert.ok(g?.fixed);
 const ray=new Ray(new Vector3(g.x,g.baseH+.3,g.z),new Vector3(0,-1,0));
 const shoots=new Map();
 for(const [slot,e] of pickLeaves(props,tile,g,ray)){
  const src=tile.ellipsoids[slot],trait=src.benthic[3];
  if(!shoots.has(trait))shoots.set(trait,[]);
  const axes=shoots.get(trait);
  const root=e.junction?tipOf(axes[e.junction-1].e):new Vector3(...src.grassRoot);
  close(startOf(e).distanceTo(root),0);
  axes.push({slot,e});
 }
 assert.ok(shoots.size>=3);
 const chosen=[...shoots.values()][0],{slot,e}=chosen.at(-1);
 assert.ok(chosen.length>10);
 const point=tipOf(e);
 assert.equal(props.beginGrab(point,.002,g,slot),1);
 const st=props.hand[0].st;
 assert.equal(st.g.rows.length,chosen.length);
 assert.equal(st.g.materialId,id);
 for(let i=1;i<=24;i++)props.moveGrab(point.clone().add(new Vector3(0,.009*i,0)));
 assert.ok(st.torn);
 props.endGrab();
 const state=[...props.dynamicGroups.values()].find(st=>st.g.fringe);
 assert.ok(state.falling);
 assert.equal(state.g.mass,st.g.mass);
 const flight=state.g.fringe.flight;
 const origin=flight.nodes[0].slice(0,3);
 for(const [i,{e,part}] of state.drape.pieces.entries()){
  if(i)assert.equal(part[0],state.drape.pieces[e.junction-1].part[4]);
 }
 const cut=()=>g.indices.filter(i=>missingLeaf(tile,tile.ellipsoids[i]));
 assert.equal(cut().length,chosen.length);
 assert.ok(g.fixed);
 const {sim,sea}=shore;
 sea.flow=()=>new Vector3(.25,0,0);
 for(let i=0;i<12;i++)settleBlades(props,[state],1/90);
 assert.ok(flight.nodes.every(row=>row.every(Number.isFinite)));
 assert.ok(flight.nodes[0][0]>origin[0]+.004);
 assert.ok(flight.nodes[0][1]>g.baseH+.04);
 const saved=copy(flight);
 props.tiles.delete(key);props.dynamicGroups.clear();
 props.cuts.set(key,copy(props.cuts.get(key)));
 const replay=props._loadTile(key,land,sim.sandTerrain);
 assert.ok(missingLeaf(replay,replay.ellipsoids[slot]));
 const loose=[...props.dynamicGroups.values()].find(st=>st.g.fringe);
 assert.ok(loose.falling);
 assert.deepEqual(copy(loose.g.fringe.flight),saved);
 const w=loose.g.fringe.wound;
 advanceShoots(props,land,sim.sandTerrain);
 assert.equal(w.length,0);
 props.ecology.step(1,{solarHour:12},{speed:4,heading:65});
 advanceShoots(props,land,sim.sandTerrain);
 assert.ok(w.length>0&&w.length<.35);
 assert.ok(!missingLeaf(replay,replay.ellipsoids[slot]));
});


test('erosion takes the remaining tissue, stops renewal and leaves a bare footprint on return',t=>{
 const {props,tile,key,shore,plant}=plants(t);
 const g=plant(grapes),{sim,sea}=shore,bed=sim.sandTerrain;
 const p=g.recruit.root;
 assert.ok(p.soft);
 const e=tile.ellipsoids[g.indices[0]],trait=e.benthic[3];
 const picked=g.indices.filter(i=>tile.ellipsoids[i].benthic?.[3]===trait);
 const ray=new Ray(new Vector3(g.x,g.baseH+.2,g.z),new Vector3(0,-1,0));
 const point=tipOf(pickLeaves(props,tile,g,ray).get(picked.at(-1)));
 assert.equal(props.beginGrab(point,.002,g,picked.at(-1)),1);
 for(let i=1;i<=14;i++)props.moveGrab(point.clone().add(new Vector3(0,.009*i,0)));
 props.endGrab();
 const wound=props.cuts.get(key).at(-1).fringe.wound;
 assert.ok(!wound.replaced);
 const height=bed.height;
 bed.height=(x,z)=>height(x,z)-(Math.hypot(x-p.x,z-p.z)<.1?.15:0);
 props.ecology.ecoHours++;
 observeSettlement(shore,1);
 assert.ok(!g.fixed&&g.recruit.detached&&g.manual&&!g.manual.sleeping);
 assert.ok(wound.replaced);
 assert.equal(props.ecology.stableRoots[p.id].film,0);
 const remaining=g.indices.map(i=>tile.ellipsoids[i]);
 assert.ok(remaining.every(e=>!e.grassRoot&&!e.benthic));
 assert.equal(remaining.filter(e=>e.severed).length,picked.length);
 const mass=remaining.filter(e=>!e.severed).reduce((m,e)=>m+2*Math.PI*940*
  Math.hypot(e.ax,e.ay,e.az)*Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz),0);
 close(mass,g.mass);
 assert.ok(mass>0);
 const library=seedLibrary();
 installCoastalMaterials(library,true);
 for(const species of [grapes,cups])assert.equal(library.materials.find(m=>m.id===species).density,940);
 props.view.library=library;
 sea.flow=()=>new Vector3(.14,0,0);
 props.stepDynamic(1/90,land,bed);
 assert.ok(g.manual.vx>0&&g.manual.vy>0);
 bed.height=height;
 props.ecology.ecoHours++;
 observeSettlement(shore,1);
 assert.equal(props.ecology.stableRoots[p.id].film,0);
 props.tiles.clear();props.dynamicGroups.clear();
 props.cuts.set(key,copy(props.cuts.get(key)));
 const replay=props._loadTile(key,land,bed);
 const loose=replay.groups[g.id];
 assert.ok(loose.recruit.detached&&!loose.fixed);
 close(loose.mass,mass);
 assert.equal(loose.indices.filter(i=>replay.ellipsoids[i].severed).length,picked.length);
});

test('drawing and picking use the visible bed while the physical stem keeps its surveyed location',t=>{
 const {props,tile,plant,shore}=plants(t),g=plant(grapes);
 const mesh=props.mesh.geometry,slot=g.indices[0],src=tile.ellipsoids[slot];
 const before=src.grassRoot.slice(),bed=shore.sim.sandTerrain;
 const ray=new Ray(new Vector3(g.x,g.baseH+.2,g.z),new Vector3(0,-1,0));
 const original=pickLeaves(props,tile,g,ray).get(slot);
 mesh.userData.rows=g.indices.map(i=>tile.ellipsoids[i]).filter(e=>e.benthic?.[3]===src.benthic[3]);
 const eye=new Vector3(g.x,0,g.z);
 for(const shift of [.012,-.021]){
  props.contact={update:()=>true,height:()=>g.baseH+shift};
  props.updateContact(land,eye,bed,true);
  close(mesh.attributes.bedShift.getX(0),Math.fround(shift));
  const picked=pickLeaves(props,tile,g,ray).get(slot);
  close(picked.cy-original.cy,shift);
  assert.deepEqual(src.grassRoot.slice(),before);
  const point=tipOf(picked);
  assert.equal(props.beginGrab(point,.002,g,slot),1);
  const stem=props.hand[0].st.g.rows[0];
  close(stem.cy,original.cy);
  props.endGrab();
  assert.equal(missingLeaf(tile,src),false);
 }
});

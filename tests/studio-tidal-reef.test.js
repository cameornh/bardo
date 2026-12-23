import test from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import {Vector3} from 'three';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {SettledEdits} from '../src/asset-studio/settled-edits.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {shelfCuts} from '../src/asset-studio/intertidal-settlement.js';
import {rigidSurfaces} from '../src/asset-studio/island-shore/mixed-contact.js';
import {checkFootings} from '../src/asset-studio/island-shore/rock-fracture.js';
import {CELL} from '../src/asset-studio/ground-tools.js';
import {bindReef,feedingMouths} from '../src/asset-studio/island-shore/reef-feeding.js';
import {advancePatch,observeSettlement} from '../src/asset-studio/island-shore/succession.js';
import {antlerGrowth} from '../src/asset-studio/island-shore/tidal-antlers.js';
import {rockTop} from '../src/asset-studio/island-shore/rock-shape.js';
import {Wetland,REED_TILE as size} from '../src/asset-studio/wetland.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {court} from '../src/asset-studio/island-shore/offshore-stelae.js';
import {antlerBed} from '../src/asset-studio/island-shore/tidal-antlers.js';
import {seedLibrary} from '../src/asset-studio/model.js';
const material=seedLibrary().materials.find(m=>m.id==='sand');
const land=new Wetland(2187,undefined,material,1,1.65);
const origin=land.transectViewpoints().nearshore.target;

function beach(){
 const eco=new CoastalEcologySim();
 eco.sketchWildlife=true;eco.reset(land.seed,land.climate);
 const sim={time:0,matter:{groundHeight:(_,x,z)=>land.height(x,z)},world:{gravity:new Vector3(0,-9.81,0)},wind:{speed:1,heading:0}};
 const sea={seaLevel:0,height:()=>0,time:0};
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{
  tiles:new Map(),cuts:new Map(),land,ecology:eco,visibleItems:[],dynamicGroups:new Map(),settledEdits:new SettledEdits(),
  view:{islandShore:true,spectralOptics:true,sketchWildlife:true,activePhysics:sim,sea}});
 return sim.shore={land,sim,sea,props};
}
function viewTile(props,stone){
 const {target:[x,,z]}=props.offshoreView(land,origin,stone);
 const i=Math.floor(x/size),j=Math.floor(z/size),key=i+','+j;
 return {tile:props._loadTile(key,land),i,j,key};
}

test('the tide crosses most natural crowns, but only a minority of the distant shafts',()=>{
 let reefs=0,clear=0,stones=0,breaches=0,groups=0;
 for(let i=-95;i<=95;i++)for(let j=-95;j<=95;j++){
  const sites=court(land,i,j,size);
  if(sites){
   groups++;assert.ok(sites.length>=2&&sites.length<=5);
   for(const s of sites){
    assert.ok(s.h>5.6&&land.shoreDistance(s.x,s.z)<-100);
    stones++;if(s.y+s.h>0)breaches++;
   }
  }
  const bed=antlerBed(land,i,j,size);
  if(!bed)continue;
  const {site,rand}=bed;
  assert.ok(site.y<-.55&&land.shoreDistance(site.x,site.z)>-116);
  const tree=antlerGrowth(site,rand);
  const above=n=>n.children.length?n.children.some(above):site.y+n.end.y*site.h>0;
  if(above(tree))clear++;
  reefs++;
 }
 assert.ok(reefs>50&&clear>reefs*.65);
 assert.ok(groups>2&&groups<reefs*.25&&breaches<stones*.2);
});

test('every stone course has a round contact section, including at diagonal bearings',()=>{
 const {props}=beach(),{tile,i,j}=viewTile(props,true);
 const columns=tile.groups.filter(g=>g.stela);
 assert.equal(columns.length,court(land,i,j,size).length);
 for(const g of columns){
  assert.ok(g.fixed&&g.mass>10000);
  for(const idx of g.indices){
   const e=tile.ellipsoids[idx],top=rockTop(e),r=e.bedding[0];
   assert.ok(e.bedding[2]<0);
   for(let k=0;k<49;k++){
    const a=2*Math.PI*k/49;
    const height=f=>top.height(e.cx+f*r*Math.cos(a),e.cz+f*r*Math.sin(a));
    assert.ok(Number.isFinite(height(.99)));
    assert.equal(height(1.001),-Infinity);
   }
  }
 }
 assert.ok(!coastalPropsForTile(land,i,j,null,true,false,false).groups.some(g=>g.stela));
});

test('a white crown has a rooted spine, feeding polyps and a breakable tip that can be carried',()=>{
 const {props,sim}=beach(),{tile}=viewTile(props,false);
 const g=tile.groups.find(g=>g.coral?.colony.speciesId==='white-coral');
 assert.ok(g.fixed&&g.baseH<0);
 const mouths=g.sections.filter(k=>k.mouth);
 assert.equal(mouths.length,g.coral.colony.mouths);
 assert.ok(mouths.some(k=>tile.items[k.index].y<0)&&mouths.some(k=>tile.items[k.index].y>0));
 const e=tile.ellipsoids[g.indices.at(-1)],p=new Vector3(e.cx,e.cy,e.cz);
 const lib=seedLibrary();installCoastalMaterials(lib,true);
 sim.materialWorld=new MaterialWorld(lib.materials);
 const grip=sim.sphereGrip={bounded:true,forceLimit:825,target:p.clone(),mass:g.mass};
 const carrier=grip.carrier={position:p.clone(),velocity:new Vector3()};
 assert.equal(props.beginGrab(p,.027,g),1);
 const mass=g.mass;
 grip.target.y+=1.2;
 grip.strandForce(new Vector3(),carrier,1/120);
 assert.equal(props.hand[0].st.g,g);
 for(let i=0;i<120&&props.hand[0].st.g===g;i++)grip.strandForce(new Vector3(),carrier,1/120);
 const part=props.hand[0].st.g;
 assert.ok(part!==g&&g.coral.attached&&!part.coral.attached);
 assert.ok(Math.abs(g.mass+part.mass-mass)<1e-6);
 carrier.position.x+=2;props.moveGrab(carrier.position);
 props.endGrab();
 assert.ok(!part.manual?.held);
});

test('food, light, substrate and disturbance constrain competition for a stable surface',()=>{
 const options=new Set();
 for(let i=0;i<180;i++){
  const sample=(soft,depth,food=1,flow=0)=>{
   const p={film:0,span:.6,ny:1,seed:Math.imul(i,0x4567ed1),soft};
   advancePatch(p,90,depth,flow,food);return p.kind;
  };
  options.add(sample(false,1));
  assert.equal(sample(true,1),'grass');
  assert.equal(sample(false,1,0),'alga');
  assert.notEqual(sample(false,14),'antler');
  assert.equal(sample(false,-.1),undefined);
  assert.equal(sample(false,.6,1,12),undefined);
 }
 assert.deepEqual(options,new Set(['antler','alga','sponge','whip']));
});

test('growth follows a wall normal, conserves density, replays from the journal and detaches',()=>{
 const {props}=beach(),{i,j,key}=viewTile(props,false);
 bindReef(props.ecology,land);
 const p={x:(i+.4)*size,y:-1.4,z:(j+.5)*size,nx:1,ny:0,nz:0,kind:'antler',id:'wall',seed:55};
 props.setRecruit(land,null,p,.4);
 const g=props.tiles.get(key).groups.at(-1),small=g.mass;
 props.setRecruit(land,null,p,.8);
 assert.ok(Math.abs(g.mass-8*small)<1e-7);
 const first=props.tiles.get(key).ellipsoids[g.indices[0]];
 assert.ok(first.cx>p.x&&Math.abs(first.ax)>Math.abs(first.ay));
 props.tiles.delete(key);
 const tile=props._loadTile(key,land);
 const again=tile.groups[g.id];
 assert.ok(Math.abs(g.mass-again.mass)<1e-7);
 assert.equal(again.indices.length,g.indices.length);
 const edit=Object.values(props.ecology.reefEdits)[0];
 const whileAttached=feedingMouths(props.ecology,edit.key);
 props.setRecruit(land,null,p,0);
 assert.ok(whileAttached>feedingMouths(props.ecology,edit.key));
 assert.ok(!again.fixed&&!again.coral.attached&&!again.manual.sleeping);
});

test('a real submerged rigid surface recruits. Moving it breaks cement and resets the exposure clock',async t=>{
 await R.init();
 const shore=beach(),{props,sim}=shore;
 const eco=props.ecology,rec={encrusters:[],bases:[]};
 const {target:[x,,z]}=props.offshoreView(land,origin,false);
 const world=new R.World({x:0,y:0,z:0});
 t.after(()=>world.free());
 const body=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,-.9,z));
 world.createCollider(R.ColliderDesc.cuboid(.62,.42,.09),body);
 sim.world=world;sim.R=R;sim.bodies=new Map([['panel',{body}]]);
 const sample=h=>{
  world.step();shore.rigidSurfaces=rigidSurfaces(props,.05);
  eco.ecoHours+=h;
  observeSettlement(shore,.4);
 };
 sample(0);sample(.6);
 assert.equal(Object.keys(props.settlementBases).length,0);
 sample(.6);
 const key=Object.keys(props.settlementBases)[0];
 const bases=props.settlementBases[key];
 assert.ok(bases.length>0&&bases.length<=5);
 assert.ok(bases.every(b=>Math.abs(Math.abs(b.z-z)-.09)<.001||
  Math.abs(Math.abs(b.x-x)-.62)<.001||Math.abs(b.y+.48)<.001));
 assert.ok(Object.values(eco.stableRoots).some(b=>b.nz>.99&&Math.abs(b.z-z-.09)<.001));
 const ctx={land,seaLevel:0,ecology:eco,elapsedHours:1};
 stepEncrusters(rec,key,1,ctx,shelfCuts(props));
 assert.ok(rec.encrusters.length>0&&rec.encrusters.every(a=>a.cement));
 sample(45);
 assert.ok(props.colonies.size>0);
 const saved=eco.snapshot();eco.restore(saved);
 assert.deepEqual(eco.stableRoots,saved.stableRoots);
 body.setTranslation({x,y:-.6,z},true);sample(1);
 assert.equal(props.colonies.size,0);
 assert.equal(Object.keys(props.settlementBases).length,0);
 ctx.elapsedHours=.001;
 stepEncrusters(rec,key,.01,ctx,shelfCuts(props));
 assert.ok(rec.encrusters.length&&rec.encrusters.every(a=>!a.cement));
 body.setTranslation({x,y:1,z},true);sample(1);sample(35);
 assert.equal(Object.keys(eco.stableRoots).length,0);
 body.setTranslation({x,y:land.height(x,z)-1,z},true);sample(1);sample(35);
 assert.equal(Object.keys(eco.stableRoots).length,0);
});

test('a cut on another face leaves the colony attached, cutting through the footing releases it',()=>{
 const {props}=beach(),{tile,key}=viewTile(props,true);
 const parent=tile.groups.find(g=>g.stela),index=parent.indices[2],e=tile.ellipsoids[index];
 const p={id:'face',kind:'antler',x:e.cx+e.ax*.99,y:e.cy,z:e.cz+e.az*.99,nx:1,ny:0,nz:0,seed:982};
 props.setRecruit(land,null,p,.5);
 const g=tile.groups.at(-1);
 g.footing={group:parent.id,index};
 e.planes.push([-1,0,0,.8]);
 checkFootings(props,key,tile,parent,index);
 assert.ok(g.fixed);
 e.planes.push([1,0,0,.78]);
 checkFootings(props,key,tile,parent,index);
 assert.ok(!g.fixed&&!g.coral.attached&&!g.manual.sleeping);
});

test('a consolidated sand bed accepts a rhizome and releases it on erosion',()=>{
 const shore=beach(),{props,sim}=shore;
 const {target:[x,,z]}=props.offshoreView(land,origin,false);
 const mobile=new Map([[0,[Math.round(x/CELL),Math.round(z/CELL)]]]);
 sim.sandTerrain={mobile,node:()=>.13,offset:()=>.13,height:(u,v)=>land.height(u,v)+.13};
 observeSettlement(shore,.4);
 props.ecology.ecoHours+=90;
 observeSettlement(shore,.4);
 const desc=[...props.colonies.values()][0];
 assert.equal(desc.root.kind,'grass');
 assert.equal(desc.detached,undefined);
 mobile.clear();props.ecology.ecoHours++;
 observeSettlement(shore,.4);
 assert.ok(desc.detached);
});

test('growth stays on the same resting wood through eviction of its draw tile',()=>{
 const shore=beach(),{props}=shore;
 const {tile,key}=viewTile(props,false);
 const {target:[x,,z]}=props.offshoreView(land,origin,false);
 const owner=key+':test';
 const e={cx:x,cy:-1,cz:z,ax:.31,ay:0,az:0,bx:0,by:.16,bz:0,nx:0,ny:0,nz:.16,boundR:.63};
 const state={wood:true,sleeping:true,tile,g:{indices:[tile.ellipsoids.push(e)-1]}};
 props.dynamicGroups.set(owner,state);
 props.settledEdits.set(owner,{x,z});
 observeSettlement(shore,.4);
 props.ecology.ecoHours+=55;
 observeSettlement(shore,.4);
 const before=props.colonies.size;
 assert.ok(before>0);
 props.dynamicGroups.delete(owner);props.tiles.delete(key);
 props.ecology.ecoHours++;
 observeSettlement(shore,.4);
 assert.equal(props.colonies.size,before);
 props.dynamicGroups.set(owner,state);state.held=true;
 observeSettlement(shore,.4);
 assert.equal(props.colonies.size,0);
});

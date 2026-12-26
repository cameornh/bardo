import test from 'node:test';
import {rippleStep} from '../src/asset-studio/island-shore/wind-history.js';
import {ShoreBreak,foamTravel} from '../src/asset-studio/shore-break.js';
import assert from 'node:assert/strict';
import {leafCohort,leafHabitat} from '../src/asset-studio/coastal-leaf-life.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {weatheredTree,seatTree} from '../src/asset-studio/island-shore/weathered-tree.js';
import {obstructed,updateSupports} from '../src/asset-studio/island-shore/submerged-branches.js';
import {bedLoad,moveBed} from '../src/asset-studio/island-shore/bed-drift.js';
import {sedimentLaw} from '../src/asset-studio/island-shore/pore-stress.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {Pools,AREA,key} from '../src/asset-studio/island-shore/pools.js';
import {section,mergeSections} from '../src/asset-studio/island-shore/submerged-branches.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {Wetland,REED_TILE as T} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
const library=exampleWorlds.find(t=>t.id==='wetland').create(null,2187,{live:true}),assets=reedFamily(library,true);
const land=new Wetland(2187,undefined,null,1,1.65);land.regionalPalms=true;land.varyPlantTraits=true;

test('older palm fans and distal tissue are more vulnerable to salt and drought',()=>{
 const palm=assets.find(a=>a.speciesId==='cabbage-palm');
 const leaves=palm.parts.filter(p=>p.id.startsWith('petiole-'));
 const first=leafCohort(palm,leaves[0]),last=leafCohort(palm,leaves.at(-1));
 assert.ok(first(null,.9)>first(null,.1)&&first(null,.1)>last(null,.9));
 const site={depthToWater:.2,moisture:.8,salinity:0,saltSpray:0,organicMatter:1,sandMobility:.05};
 const stress=overrides=>leafHabitat(palm.speciesId,{...site,...overrides})[0];
 assert.ok(stress({moisture:.1,depthToWater:3})>stress({})+.5);
 assert.ok(stress({salinity:.8})>stress({})+.35);
 assert.ok(stress({organicMatter:0})>stress({}));
 const oat=assets.find(a=>a.speciesId==='sea-oats');
 const rank=leafCohort(oat,oat.parts[0]);
 assert.ok(rank({id:'leaf-3',root:[0,.1]},.8)>rank({id:'leaf-5',root:[0,.4]},.8));
 assert.equal(rank({id:'panicle-0'},1),0);
});

test('recruits fill existing marsh stands, keep creek beds open and preserve parent identities',()=>{
 const sites=land.crowns(10,5,assets),byId=new Map(sites.map(p=>[p.id,p]));
 const young=sites.filter(p=>p.parent&&['smooth-cordgrass','needlerush'].includes(p.speciesId));
 assert.ok(young.length>60);
 assert.equal(sites.length,byId.size);
 for(const p of young){
  const parent=byId.get(p.parent);
  assert.equal(parent.speciesId,p.speciesId);
  assert.ok(p.leafSite.every(Number.isFinite)&&!parent.parent);
  assert.ok(p.y>-.26&&p.y<.52);
  assert.equal(Math.floor(p.x/T),10);assert.equal(Math.floor(p.z/T),5);
 }
 assert.deepEqual(land.crowns(10,5,assets),sites);
});

test('root fans and forks retain shape and dry mass on sloped sand',()=>{
 const shape={length:6,radius:.24,tilt:1.56,heading:1.1};
 const runs=weatheredTree(randomSequence(38),shape);
 const branch=weatheredTree(randomSequence(38),{...shape,rooted:false});
 assert.ok(runs.length>branch.length&&branch.length>10);
 const original=runs.map(r=>r.a.distanceTo(r.b));
 const group={x:0,z:0,baseH:0},item={},calls=[];
 seatTree({height:(x,z)=>.18*x-.1*z},group,item,runs,false,(...args)=>calls.push(args));
 assert.ok(Math.abs(group.mass-480*runs.reduce((s,r)=>s+r.volume,0))<1e-8);
 assert.equal(calls.length,runs.length);
 assert.ok(runs.every((s,i)=>Math.abs(original[i]-s.a.distanceTo(s.b))<1e-9));
 assert.ok(Math.abs(Math.min(...calls.flatMap(([x,y,z,u,v,w,r])=>[y-.18*x+.1*z-.66*r,v-.18*u+.1*w-.66*r])))<1e-8);
});

test('whole wood occurs in the wet strand and as standing snags near tree stands',()=>{
 for(const [i,j,label] of [[4,-7,'Uprooted tree'],[-9,2,'Standing dead tree']]){
  const tile=coastalPropsForTile(land,i,j,(a,b)=>land.crowns(a,b,assets),true,true,true);
  const item=tile.items.find(q=>q.label===label),g=item.anchor;
  assert.ok(g.timber&&g.mass>10&&g.indices.length>20&&g.woodSupport);
  assert.ok(g.indices.every(k=>tile.ellipsoids[k].anchor===g));
  if(item.source)assert.ok(Math.max(...g.indices.map(k=>tile.ellipsoids[k].cy))>item.y+2);
  else assert.ok(g.baseH+g.toe<.3);
 }
});

const log=y=>({ax:0,ay:0,az:.33,bx:.083,by:0,bz:0,nx:0,ny:.11,nz:0,cx:0,cy:y,cz:0});
function flume(y,slope=.12){
 const pools=new Pools({openHeight:x=>.1-Math.min(.08,Math.max(-.08,x*slope))},()=>0);
 const m=new Map();section(m,log(y),.6);
 pools.screens(mergeSections(m));
 for(let i=0;i<65;i++)pools.advance(1/24);
 const volume=[...pools.cells.values()].reduce((sum,c)=>sum+c.d*AREA,0);
 assert.ok(Math.abs(volume-pools.initial-pools.exchange+pools.infiltration)<1e-9);
 return pools;
}

test('partly flooded forks preserve gaps and split incident flow, raised limbs and still water do not',()=>{
 assert.equal(obstructed([[0,.125],[.375,.5]],[[.0625,.125]],0,.5),.5);
 const low=flume(.025),high=flume(.42),flat=flume(.025,0);
 assert.equal(low.cells.get(0).vx,0);
 assert.ok(high.cells.get(0).vx>.2);
 assert.ok(low.cells.get(key(-1,2)).vz>.1&&low.cells.get(key(-1,-2)).vz<-.1);
 assert.ok(low.bedImpulse.x>0);
 assert.equal(high.bedImpulse.x,0);
 assert.equal(flat.bedImpulse.x,0);
 assert.ok([...flat.cells.values()].every(c=>!c.vx&&!c.vz));
});

test('lifting wood frees the same columns without draining or refilling them',()=>{
 const pools=new Pools({openHeight:()=>.14},()=>0);
 const st={wood:true,sleeping:true,g:{indices:[0]},tile:{ellipsoids:[log(.06)]}};
 const shore={props:{dynamicGroups:new Map([['log',st]])},sea:{seaLevel:.14},pools};
 updateSupports(shore);
 const c=pools.cells.get(0);
 assert.ok(c.finite&&c.spans);
 c.d=.08;st.held=true;updateSupports(shore);
 assert.equal(c.finite,0);assert.equal(c.d,.08);assert.equal(c.spans,undefined);
});

test('excess stress moves bed sand from fast water into shelter with zero net addition',()=>{
 const material={porosity:.4,permeability:2e-10,density:1600,friction:.64};
 const law=sedimentLaw(material);
 assert.ok(bedLoad(law,.72,.1)>0);
 assert.equal(bedLoad(law,.02,.1),0);
 for(const slope of [0,.12,-.12]){
  const pools=flume(.025,slope),bed=new SandTerrain({height:()=>0},material);
  const shore={pools,soil:{law},sim:{sandTerrain:bed}};
  for(let n=0;n<20;n++)moveBed(shore,1/24);
  const values=[...bed.tiles.values()].flatMap(t=>Array.from(t.heights));
  if(!slope)assert.equal(bed.version,0);
  else assert.ok(Math.max(...values)>0&&Math.min(...values)<0);
  assert.ok(Math.abs(values.reduce((sum,h)=>sum+h,0))<1e-12);
 }
});

test('the low shore view looks across open water to another dry bank',()=>{
 const {position:p,target:q}=land.regionalView('cove'),water=land.climate.seaLevelOffset;
 const height=u=>land.height(p[0]+(q[0]-p[0])*u,p[2]+(q[2]-p[2])*u);
 assert.ok(height(0)>water&&height(1)>water&&height(.5)<water-1);
 assert.ok(Math.abs(p[1]-height(0)-1.64)<1e-6);
});

test('the same collapsed breaker spreads wider and flatter on a gentle bank',()=>{
 const surf=new ShoreBreak({},land);
 const event=bedSlope=>surf.event({omega:1.5,phase:0,amp:.3,start:0,group:[],breakingFraction:1,bedSlope},0);
 const gentle=event(.04),steep=event(.55),t=gentle.duration*.28;
 assert.deepEqual(surf.at(gentle,0),surf.at(steep,0));
 const a=surf.at(gentle,t),b=surf.at(steep,t);
 assert.ok(a[1]>b[1]&&a[1]*a[3]<b[1]*b[3]);
 assert.ok(Math.abs(a[1]**2*a[3]-b[1]**2*b[3])<1e-9);
 assert.ok(foamTravel(gentle.speed,gentle.fan,1)>foamTravel(steep.speed,steep.fan,1));
});

test('oblique wind redistributes hops on curved ground without adding sand',()=>{
 const n=16,flat=new Float64Array(n*n),h=flat.map((_,i)=>.002*Math.sin(2*Math.PI*(i%n)/n));
 const advance=(bed,relief)=>rippleStep(bed,n,.03125,.8,-.6,relief);
 assert.deepEqual(advance(flat,true),flat);
 const next=advance(h,true);
 assert.notDeepEqual(next,advance(h,false));
 assert.ok(Math.abs(next.reduce((sum,y,i)=>sum+y-h[i],0))<1e-12);
});

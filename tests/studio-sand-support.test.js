import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {sandGrip,sandSupport} from '../src/asset-studio/sand-support.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {capillaryStrength} from '../src/asset-studio/capillary-sand.js';

function mound(x=0,y=.5,z=0){
 const material={id:'sand',adhesion:0};
 const p={position:new T.Vector3(x,y,z),radius:.5,group:{wet:1,material},adhesion:capillaryStrength(1,1).adhesion};
 return {material,packets:[p]};
}
const land={height:()=>0};
test('contacts sample the merged crown, respect air gaps and ignore held sand',()=>{
 const pile=mound(),p=pile.packets[0];
 const at=(x,ceiling=3)=>sandSupport([pile],x,0,0,land.height,ceiling,'sand');
 const h=at(0).height;
 assert.ok(h>1.08&&h<1.11);
 assert.equal(at(0,.2),null);
 assert.equal(at(2),null);
 p.held=true;assert.equal(at(0),null);p.held=false;
 p.position.x=-.25;pile.packets.push({...p,position:new T.Vector3(.25,.5,0)});
 assert.ok(at(0).height>h);
 assert.ok(Math.abs(at(0).hx)<.001);
 assert.ok(at(.35).hx<0);
});
test('grip scales with surface moisture, adhesion, roughness and weight',()=>{
 const c={wet:.6,adhesion:.6,bond:0,radius:.2};
 const grip=sandGrip(c,.04,.1,.5);
 assert.ok(grip>sandGrip(c,.04,.1,.1));
 assert.ok(grip>sandGrip(c,.04,.4,.5));
 assert.ok(grip<sandGrip({...c,bond:300},.04,.1,.5));
 assert.equal(sandGrip({...c,wet:0},.04,.1,.5),0);
});
function drop(mass,roughness,x=.34){
 const pile=mound(),islands=[pile];
 const props=new CoastalPropsView({scene:new T.Scene(),uniforms:{},library:{materials:[{id:'piece',roughness}]},
  activePhysics:{groundMaterial:pile.material,matter:{capillary:{islands}}}},'');
 const g={x,z:0,baseH:0,mass,r:.04,id:1,indices:[],itemIndices:[0]};
 const st=props._activateGroup('0,0',{items:[{x,y:0,z:0,materialId:'piece'}]},g);
 st.dy=1.6;
 const advance=()=>{for(let i=0;i<240;i++)props.stepDynamic(1/60,land);};
 advance();
 return {st,pile,islands,advance,props};
}
test('rough light litter sticks on a steep face, slips as it dries and falls if excavated',()=>{
 const a=drop(.08,.85),b=drop(2,.1),c=drop(.08,.85,0);
 assert.ok(a.st.onSand&&a.st.sleeping&&a.st.dy>.7);
 assert.ok(b.st.dx>.1);
 assert.equal(a.props.stepDynamic(1/60,land),false);
 a.pile.packets[0].group.surfaceMoisture=0;a.advance();
 assert.ok(a.st.dx>.1);
 c.st.sleeping=false;
 for(let i=0;i<16;i++)c.props.stepDynamic(.25,land);
 assert.ok(c.st.sleeping&&c.st.onSand);
 c.islands.length=0;c.advance();
 assert.ok(!c.st.onSand&&c.st.sleeping&&c.st.dy===0);
 for(const entry of [a,b,c])entry.props.dispose();
});
test('generated beach pieces remain on a pile in drawn geometry, through waves and pickup',()=>{
 const beach=new Wetland(2187),sea=new WindSea(8,65);sea.coastal={land:beach};
 const islands=[],props=new CoastalPropsView({scene:new T.Scene(),uniforms:{},sea,
  activePhysics:{groundMaterial:{id:'sand'},matter:{capillary:{islands}}}},'');
 const sand={version:0,offset:()=>0,height:(x,z)=>beach.height(x,z)};
 const camera=new T.PerspectiveCamera(65,1.5,.01,150);
 props.lastSeed=beach.seed;
 let g,tile,key;
 for(let z=-4;z<=4&&!g;z++)for(let x=-4;x<=4&&!g;x++){
  tile=coastalPropsForTile(beach,x,z);key=x+','+z;
  g=tile.groups?.find(p=>p.grain&&p.indices.length===2&&p.itemIndices.length&&p.baseH>=0&&p.baseH<.18);
 }
 assert.ok(g);
 props.tiles.set(key,tile);
 camera.position.set(g.x+1.5,g.baseH+1.9,g.z+1.5);camera.lookAt(g.x,g.baseH+.5,g.z);
 sea.sampleTime(1);props.update(beach,camera,0,sand);
 const hand=new T.Vector3(g.x+g.load.pose.dx,g.baseH+g.load.pose.dy,g.z+g.load.pose.dz);
 props.beginGrab(hand,.015);props.moveGrab(new T.Vector3(g.x,g.baseH+1.6,g.z));props.endGrab();
 islands.push(mound(g.x,g.baseH+.5,g.z));
 for(let i=0;i<160;i++)props.stepDynamic(1/60,beach,sand);
 sea.sampleTime(6);props.update(beach,camera,0,sand);
 assert.ok(g.manual.onSand&&g.manual.sleeping);
 assert.equal(g.load.pose.travel,0);
 assert.equal(g.shift,0);
 const mesh=props.mesh.geometry,row=props.movingRows.indexOf(g.load.parts[0]);
 assert.ok(row>=0);
 assert.ok(mesh.attributes.propCenter.getY(mesh.instanceCount-props.movingRows.length+row)>g.baseH+.9);
 props.beginGrab(new T.Vector3(g.x,g.baseH+g.manual.dy,g.z),.015);
 assert.ok(g.manual.held&&!g.manual.onSand);
 props.dispose();
});

test('a scoop placed with the studio ground tool supports loose props above the original bed',async()=>{
 const {seedLibrary}=await import('../src/asset-studio/model.js');
 const {StudioPhysics}=await import('../src/asset-studio/physics.js');
 const {liftGround,moveChunk,releaseChunk}=await import('../src/asset-studio/ground-interaction.js');
 const lib=seedLibrary();lib.world.instances=[];lib.world.groundMaterialId='sand';lib.world.wind={speed:0,heading:0};
 lib.materials.find(m=>m.id==='sand').moisture=1;
 const sim=await StudioPhysics.create(lib,'world','arch');
 const props=new CoastalPropsView({scene:new T.Scene(),uniforms:{},library:lib,activePhysics:sim},'');
 try{
  const bed=sim.sandTerrain;
  assert.ok(liftGround(sim,new T.Vector3(2,bed.height(2,2),2),.55));
  moveChunk(sim,new T.Vector3(0,1.2,0));
  for(let i=0;i<100;i++)sim.step();
  releaseChunk(sim);
  for(let i=0;i<220;i++)sim.step();
  const g={x:0,z:0,baseH:bed.height(0,0),mass:.08,r:.04,id:1,indices:[],itemIndices:[0]};
  const st=props._activateGroup('0,0',{items:[{x:0,y:0,z:0,materialId:'stone'}]},g);
  st.dy=1.6;
  for(let i=0;i<160;i++){sim.step();props.stepDynamic(1/60,land,bed);}
  assert.ok(st.onSand&&st.sleeping&&st.dy>.15);
  const hit=sandSupport(sim.matter.capillary.islands,st.dx,st.dz,bed.height(st.dx,st.dz),(x,z)=>bed.height(x,z),3,'sand');
  assert.ok(Math.abs(hit.height-g.baseH-st.dy)<.002);
 }finally{props.dispose();sim.dispose();}
});

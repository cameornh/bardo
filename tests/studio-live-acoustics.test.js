import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3,Group,Quaternion} from 'three';
import {seedLibrary,stamp} from '../src/asset-studio/model.js';
import {AcousticScene,authoredProxy} from '../src/asset-studio/sound-paths.js';
import {localResponse,makeRoomImpulse} from '../src/asset-studio/room-reverb.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {studioTests} from '../src/asset-studio/workbenches.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile,propRadiusSquared} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';

const library=seedLibrary(),palette=new Map(library.materials.map(m=>[m.id,m]));
const point=(x,y,z=0)=>new Vector3(x,y,z),ear=point(-3,1),source=point(3,1);
const box=(p,s,mat='stone',mode='add')=>stamp('box',mode,p,s,mat,0);
const proxy=(stamps,matrix=new Matrix4())=>authoredProxy(stamps,matrix,palette);
const close=(x,y,eps=1e-7)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
function room(at=ear,extra={}){
 const scene=new AcousticScene(true);
 scene.sync({groundSurface:palette.get('stone'),library,camera:{position:at},groups:new Map(),...extra});
 return scene;
}
function reciprocal(scene,a=ear,b=source){
 const v=scene.transport(a,b),r=scene.transport(b,a);
 for(const key of ['seconds','transmission','cutoff'])close(v[key],r[key]);
 if(v.bend){
  for(const key of ['length','seconds','gain','cutoff'])close(v.bend[key],r.bend[key]);
  assert.ok(v.bend.length>=a.distanceTo(b)&&v.bend.gain>0);
  assert.ok(v.bend.gain**2+v.transmission**2<=1);
  assert.ok(scene.continuous(a,b).transmission>v.transmission);
 }else assert.equal(r.bend,undefined);
 return v;
}

test('finite edges carry a later filtered path, carved openings and a sealed box do not',()=>{
 const scene=room(),panel=width=>box([0,1.5,.3],[.1,1.5,width]);
 const clear=reciprocal(scene);
 const [short,long,tall]=[.45,1.4,6].map(w=>{
  scene.objects=[proxy([panel(w)])];
  return reciprocal(scene);
 });
 assert.equal(clear.bend,undefined);
 assert.ok(short.bend.seconds>clear.seconds&&short.bend.seconds<long.bend.seconds);
 assert.ok(short.bend.cutoff>long.bend.cutoff&&long.bend.gain>tall.bend.gain);
 assert.ok(short.bend.direction.z<0&&tall.bend.direction.y>0);
 close(tall.bend.length,2*Math.hypot(2.9,2)+.2,.02);
 scene.objects=[proxy([box([0,1.5,0],[.1,1.5,.6])])];
 const front=reciprocal(scene),back=scene.transport(source,ear);
 close(front.bend.direction.z,back.bend.direction.z);
 scene.objects=[proxy([panel(3),box([0,1,0],[.5,.6,.6],'stone','subtract')])];
 assert.deepEqual(reciprocal(scene),clear);
 scene.objects=[proxy([box([-3,1,0],[1,1,1]),box([-3,1,0],[.92,.92,.92],'stone','subtract')])];
 assert.equal(reciprocal(scene).bend,undefined);
 const old=new AcousticScene();
 old.objects=[proxy([panel(.45)])];
 assert.equal(old.paths(ear,source).bend,undefined);
 assert.equal(old.paths(ear,source).transmission,short.transmission);
});

test('an edited narrow crest between old samples is audible and a waterline cannot be bypassed',()=>{
 let height=2.1;
 const scene=room(ear,{groundSurface:palette.get('sand'),sand:{height:x=>Math.max(0,height-3*Math.abs(x))}});
 const dune=reciprocal(scene);
 assert.ok(dune.bend.direction.y>0&&dune.transmission<.5);
 const old=new AcousticScene();old.layers=scene.layers;
 assert.equal(old.transport(ear,source).transmission,1);
 height=.7;
 assert.equal(reciprocal(scene).transmission,1);
 height=2.1;
 scene.layers.push({height:()=>3,variable:true,material:palette.get('water')});
 const wet=reciprocal(scene);
 close(wet.bend.seconds,wet.bend.length/1480);
 assert.equal(reciprocal(scene,ear,point(3,3.2)).bend,undefined);
 assert.equal(reciprocal(scene,ear,point(0,1)).bend,undefined);
});

test('an oblique log keeps its acoustic thickness off screen, moves once, and can be removed',()=>{
 const wood={...palette.get('wood'),id:'driftwood'};
 const e={cx:0,cy:1,cz:0,ax:.6,ay:0,az:.8,bx:0,by:.17,bz:0,nx:-.12,ny:0,nz:.09};
 const key='4,3',id='4,3:1',g={id:1,timber:true,indices:[0],itemIndices:[0]};
 const tile={groups:[g],ellipsoids:[{...e}],items:[{materialId:wood.id}]};
 const props={tiles:new Map([[key,tile]]),dynamicGroups:new Map(),timberWeather:{logs:new Map([[id,[e]]])}};
 const view={library:{...library,materials:[...library.materials,wood]},garden:{props}};
 const scene=room(ear,view),hit=reciprocal(scene);
 assert.equal(scene.shore.flatMap(c=>c.rows).length,1);
 const [s]=scene.spans(ear,source);
 close(s.b-s.a,2*Math.sqrt(propRadiusSquared/(.6**2+(.8/.15)**2)));
 const first=scene.hit(ear,point(1,0),6);
 assert.equal(first.material,wood);close(first.t,s.a);
 assert.ok(first.n.x<0&&first.n.z>0);
 props.tiles.clear();
 assert.deepEqual(reciprocal(room(ear,view)),hit);
 props.dynamicGroups.set(id,{tile,g});
 tile.ellipsoids[0].cy+=1;
 assert.equal(reciprocal(room(ear,view)).transmission,1);
 g.spent=true;
 assert.equal(room(ear,view).shore.length,0);
});

test('a cut block uses its surviving planes, pose and editable finish',()=>{
 const stone=palette.get('stone'),g={outcrop:true,id:7,indices:[0],itemIndices:[0]};
 const planes=[[1,0,0,.25],[-1,0,0,1],[0,1,0,1],[0,-1,0,1],[0,0,1,1],[0,0,-1,1]];
 const tile={groups:[g],items:[{materialId:'stone'}],ellipsoids:[
  {cx:0,cy:1,cz:0,ax:.4,ay:0,az:0,bx:0,by:.5,bz:0,nx:0,ny:0,nz:.7,planes}]};
 const opts={garden:{props:{tiles:new Map([['2,-3',tile]])}}};
 const scene=room(ear,opts),[span]=scene.spans(ear,source);
 close(span.a,2.6);close(span.b,3.1);
 const original=reciprocal(scene);
 opts.library={materials:[{...stone,density:330,youngModulus:1e5}]};
 assert.ok(reciprocal(room(ear,opts)).transmission>original.transmission);
 assert.equal(reciprocal(scene,point(.2,1,-2),point(.2,1,2)).transmission,1);
 g.shift=1;
 assert.equal(reciprocal(room(ear,opts)).bend,undefined);
});

test('a rolling stone changes acoustic thickness and position without posing the physics survey',()=>{
 const stones=new RollingStones({},()=>0,0,0);
 const g=Object.freeze({id:9,x:0,z:0,baseH:0,grain:{stone:'stone',length:1,thickness:.24,
  relativeDensity:2.6,slopeX:0,slopeZ:0,ux:1,uz:0},indices:[0],itemIndices:[]});
 const lobe=Object.freeze({cx:0,cy:1,cz:0,ax:.5,ay:0,az:0,bx:0,by:.2,bz:0,nx:0,ny:0,nz:.12});
 const body={travel:0,dx:0,dz:0,rotation:new Quaternion(),floor:0};
 stones.local.set('0,0',body);
 const sea={stones},shore={stones,sea,mineralBeds:new Map([['rock',{g,tile:{ellipsoids:[lobe]}}]])};
 const s=new AcousticScene(true);
 const sample=()=>{
  s.sync({camera:{position:ear},garden:{props:{}},groups:new Map(),library,groundSurface:palette.get('sand')},{shore});
  const [span]=s.spans(ear,source);
  return span?span.b-span.a:0;
 };
 close(sample(),Math.sqrt(propRadiusSquared));
 body.rotation.setFromAxisAngle(point(0,1),Math.PI/2);
 close(sample(),.24*Math.sqrt(propRadiusSquared));
 body.dz=2;
 assert.equal(sample(),0);
 body.dz=0;
 close(sample(),.24*Math.sqrt(propRadiusSquared));
 assert.equal(g.stoneId,undefined);
 assert.equal(lobe.movingPart,undefined);
});

test('the loaded seed 2187 beach supplies real physical sections without touching tiles',()=>{
 const lib=studioTests.find(t=>t.id==='wetland').create(null,2187,{live:true});
 const land=new Wetland(2187,undefined,null,1,1.65);
 land.regionalPalms=land.varyPlantTraits=true;
 let used=0;
 for(let x=-3;x<=3&&used<10;x++)for(let z=-4;z<=3;z++){
  if(Math.abs(land.shoreDistance(x*18+9,z*18+9)-4)>21)continue;
  const tile=coastalPropsForTile(land,x,z,null,true,true,true);
  const props={tiles:new Map([[x+','+z,tile]])};
  const s=room(point(x*18+9,2,z*18+9),{library:lib,garden:{props,land}});
  for(const e of s.shore.flatMap(c=>c.rows)){
   if(e.material.id!=='driftwood')continue;
   const a=e.center.clone().add(point(-1,0)),b=e.center.clone().add(point(1,0));
   assert.ok(s.spans(a,b).some(p=>p.a<1&&p.b>1&&p.material===e.material));used++;
  }
  assert.equal(props.tiles.size,1);
  if(used>=10)break;
 }
 assert.ok(used>=10);
});

test('room decay follows actual wall spacing, material, openings and listener position',()=>{
 const center=point(0,1.5),s=room(center);
 function response(scale,material,top=2.5,at=center){
  s.objects=[proxy([box([0,1.5,0],[3,1.7,3],material),
   box([0,1.5,0],[2.8,top-1,2.8],material,'subtract')],new Matrix4().makeScale(scale,scale,scale))];
  s.ground=palette.get(material);
  s.traceRoom(at);return localResponse(s,at);
 }
 const closed=response(1,'stone');
 assert.deepEqual(response(1,'stone'),closed);
 const large=response(2,'stone',2.5,center.clone().multiplyScalar(2));
 const soft=response(1,'cotton'),open=response(1,'stone',3.4);
 assert.ok(closed.capture===1&&closed.retention<1&&closed.retention>soft.retention);
 assert.ok(large.t60[1]>1.75*closed.t60[1]&&large.t60[1]<2.25*closed.t60[1]);
 assert.ok(soft.t60[1]<closed.t60[1]*.5&&open.t60[1]<closed.t60[1]*.7);
 const late=r=>makeRoomImpulse(r,24000)[0].slice(2400).reduce((sum,v)=>sum+v*v,0);
 assert.ok(late(closed)>late(soft)*5);
 assert.equal(response(1,'stone',2.5,point(16,1.5)),undefined);
 s.objects=[];s.traceRoom(center);assert.equal(localResponse(s,center),undefined);
 s.underwater=true;assert.equal(response(1,'stone'),undefined);
});

test('an authored pier and its live rigid body both bend the strike, with no self-occlusion',async()=>{
 const bench=studioTests.find(t=>t.id==='audio-paths'),library=bench.create();
 const view={library,groups:new Map(),camera:{position:ear.clone()},groundSurface:palette.get('stone')};
 for(const i of library.world.instances){
  const group=new Group();group.userData.assetId=i.assetId;
  group.position.fromArray(i.transform.position);
  group.scale.fromArray(i.transform.scale);
  for(const part of library.assets.find(a=>a.id===i.assetId).parts){
   const child=new Group();child.userData.partId=part.id;group.add(child);
  }
  group.updateMatrixWorld();view.groups.set(i.id,group);
 }
 const physics=await StudioPhysics.create(library,'world');
 try{
  physics.step();
  const changes=[];
  for(const sim of [null,physics]){
   const s=new AcousticScene(true);
   const bends=bench.auditions.slice(0,3).map(a=>{
    const seat=a.listen(view);view.camera.position.copy(seat.ear);s.sync(view,sim);
    return s.transport(seat.ear,seat.point).bend;
   });
   assert.ok(!bends[0]&&!bends[1]&&bends[2]?.gain>0);
   changes.push(bends[2].length);
   if(sim){
    const {ear,point}=bench.auditions[2].listen(view);
    const owners=[...sim.bodies.values()].map(r=>r.body.handle);
    assert.equal(s.transport(ear,point,owners).transmission,1);
   }
  }
  close(...changes,.02);
 }finally{physics.dispose();}
});

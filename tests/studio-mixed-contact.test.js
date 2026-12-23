import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Quaternion,Vector3} from 'three';
import R from '@dimforge/rapier3d-compat';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {SandBearing} from '../src/asset-studio/island-shore/sand-bearing.js';
import {solveStock} from '../src/asset-studio/island-shore/stock-contact.js';
import {closeSweeps} from '../src/asset-studio/island-shore/work-balance.js';
import {pointEndpoint} from '../src/asset-studio/island-shore/contact-point.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {TimberSwash} from '../src/asset-studio/island-shore/timber-swash.js';

await R.init();
const V=(...p)=>new Vector3(...p),step=1/24,along=new Quaternion().setFromAxisAngle(V(0,0,1),-Math.PI/2);
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);

function beach(t,gravity=-9.81){
 const land={height:()=>0,seed:1},world=new R.World(V(0,gravity,0));world.timestep=1/120;
 const sim={world,R,bodies:new Map(),chunks:new Map()},tile={groups:[],items:[],ellipsoids:[]};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},activePhysics:sim},'');
 props.land=land;props.tiles.set('0,0',tile);
 const sea={height:()=>-1,flow:()=>({x:0,z:0}),seaLevel:-1};
 const shore=sim.shore={sim,land,props,sea};
 t.after(()=>{props.dispose();world.free();});
 function add(y,z,h,r,m=1){
  const id=tile.groups.length,g={id,x:0,baseH:y,z,timber:true,mass:m,r:h+r,indices:[id],itemIndices:[id]};
  tile.groups.push(g);tile.items.push({x:0,y,z,r:h,anchor:g,materialId:'driftwood'});
  tile.ellipsoids.push({cx:0,cy:y,cz:z,ax:h,ay:0,az:0,bx:0,by:0,bz:r,nx:0,ny:r,nz:0,anchor:g,boundR:h+2*r});
  return g;
 }
 function line(y,z){
  const g=add(y,z,.02,.006,.005);
  g.timber=false;g.sections=[];g.cord={radius:.006,points:[[-.02,y,z],[.02,y,z]]};
  tile.items[g.id].materialId='cord';
  return activate(g);
 }
 function activate(g){return props._activateGroup('0,0',tile,g);}
 function solid(key,kind,y,z,{fixed=false,finish=.64,shape,offset=0,h=.35,r=.05}={}){
  const desc=fixed?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic();
  const body=world.createRigidBody(desc.setTranslation(0,y-offset,z));
  const col=shape??R.ColliderDesc.capsule(h,r).setRotation(along);
  world.createCollider(col.setTranslation(0,offset,0).setMass(1).setFriction(finish),body);
  const rec={key,body};sim[kind].set(key,rec);
  return rec;
 }
 function run(n=1,swash){
  for(let i=0;i<n;i++){
   for(let j=0;j<5;j++)world.step();
   shore.timber?.prepare(step);
   solveStock(props,step,land);
   if(swash)swash.motion.advance(swash.local,sea,()=>0,step,false);
   closeSweeps(shore);
  }
 }
 return {props,land,tile,world,activate,add,line,solid,run,sim,shore,sea};
}

test('the same finish and cylindrical face give a winding the same support and slip',t=>{
 function trial(kind,finish){
  const f=beach(t),cord=f.line(.356,.002);
  if(kind==='stock'){
   const support=f.activate(f.add(.30,0,.35,.05));
   support.locked=true;support.g.friction=finish;
  }else f.solid('bar',kind,.3,0,{fixed:true,finish,offset:.07});
  f.run(1);for(const v of cord.line.rod.vel)v.x=.45;
  f.run(4);
  return cord.line.rod.p[0];
 }
 for(const finish of [.1,.88]){
  const ref=trial('stock',finish);
  for(const kind of ['bodies','chunks']){
   const p=trial(kind,finish);
   assert.ok(p.y>.352);close(p.distanceTo(ref),0,2e-5);
  }
 }
 assert.ok(trial('bodies',.1).x>trial('chunks',.88).x+.002);
});

test('a mixed stack gives up its support on removal, even when asleep or reloaded',t=>{
 function stack(reverse,reload){
  const f=beach(t),g=f.add(.35,0,.3,.05);
  const map={};
  const actions=[()=>map.log=f.activate(g),()=>map.line=f.line(.506,0),
   ()=>map.bar=f.solid('beam','bodies',.25,0,{fixed:true}),()=>map.top=f.solid('top','chunks',.45,0,{offset:.025,h:.30})];
  for(const a of reverse?actions.reverse():actions)a();
  f.run(22);
  assert.ok(map.line.sleeping&&map.log.sleeping);
  close(map.line.line.rod.p[0].y,.506,.001);
  close(map.top.body.worldCom().y,.45,.001);
  close(map.top.body.linvel().y,0,.04);
  if(reload){
   f.props.dynamicGroups.clear();
   for(const group of f.tile.groups){group.manual=null;f.activate(group).sleeping=true;}
   map.line=f.tile.groups[1].manual;map.log=g.manual;
  }
  f.sim.bodies.delete('beam');f.world.removeRigidBody(map.bar.body);
  f.run(3);
  assert.ok(map.log.dy<-.045&&map.line.line.rod.p[0].y<.46&&map.top.body.worldCom().y<.4);
  return map.line.line.rod.p[0].y;
 }
 const y=stack(false,false);
 close(stack(true,false),y,2e-5);close(stack(true,true),y,.003);
});

test('one centred impact returns equal and opposite impulses and no overlap energy',t=>{
 for(const kind of ['chunks','bodies']){
  const f=beach(t,0),st=f.activate(f.add(.5,0,.2,.05));
  const r=f.solid('ball',kind,.5,-.12,{shape:R.ColliderDesc.ball(.05)});
  r.body.setLinvel(V(0,0,1),true);
  for(let i=0;i<5;i++)f.world.step();
  solveStock(f.props,step,f.land);
  const v=r.body.linvel().z;
  assert.ok(st.vz>.4&&v<.6);close(v+st.vz,1,.012);
  const pool=f.shore.mixedImpacts.get(r);
  assert.equal(pool.size,1);close(pool.get(st).remaining,.25,.01);
  closeSweeps(f.shore);
  assert.equal(f.shore.mixedImpacts.size,0);
  const g=beach(t,0),target=g.activate(g.add(.5,0,.2,.05));
  const inside=g.solid('overlap',kind,.5,.085,{shape:R.ColliderDesc.ball(.05)});
  g.run();
  close(inside.body.linvel().z,0);close(target.vz,0);
 }
});

test('a moved cuboid wakes a resting cord, with no contact outside the thin face',t=>{
 const f=beach(t,0),line=f.line(.4,0);
 const block=f.solid('block','chunks',.4,-.1,{fixed:true,shape:R.ColliderDesc.cuboid(.35,.02,.015)});
 f.run(12);assert.ok(line.sleeping);
 close(line.line.rod.p[0].z,0);
 block.body.setTranslation(V(0,.4,-.01),true);
 f.run(1);
 assert.ok(!line.sleeping&&line.line.rod.p[0].z>.008);
});

test('releasing either support tips the log toward it, releasing both drops the assembly',t=>{
 function release(side){
  const f=beach(t),log=f.activate(f.add(.35,0,.35,.05)),cord=f.line(.406,0);
  const bars=[-1,1].map(sign=>{
   const r=f.solid('bar'+sign,sign<0?'bodies':'chunks',.25,0,{fixed:true,h:.08});
   r.body.setTranslation(V(.22*sign,.25,0),true);
   return r.body;
  });
  f.run(14);
  assert.ok(log.sleeping&&cord.sleeping);close(log.roll,0);
  bars[side>0?1:0].setBodyType(R.RigidBodyType.Dynamic,true);
  f.run(3);
  assert.ok(log.roll*side<-.15&&cord.line.rod.p[0].y<.39);
  const angle=log.roll;
  bars[side>0?0:1].setBodyType(R.RigidBodyType.Dynamic,true);
  f.run(3);assert.ok(log.dy<-.12);
  return angle;
 }
 close(release(1),-release(-1),.002);
});

test('a wave-driven stone meets the same face once on wood, an authored part or a deposit',t=>{
 function trial(kind){
  const f=beach(t,0),stones=f.shore.stones=new RollingStones(f.sea,()=>0,0,0);
  const system=stones.motion.timber=f.shore.timber=new TimberSwash(f.shore);
  const bar=kind==='stock'?f.activate(f.add(.05,0,.35,.05)):f.solid('bar',kind,.05,0);
  // Aliases do not represent additional physical surfaces.
  if(bar.body)f.sim.chunks.set('second-key',bar);
  const s=stones.track({x:0,z:-.18,baseH:0,grain:{ux:0,uz:1,length:.17,thickness:.10,relativeDensity:2.4,stone:true}});
  s.vz=s.speed=1;
  f.sea.height=(_,z)=>z<-.13?.145:-1;f.sea.flow=()=>({x:0,z:2.6});
  f.run(1,stones);
  assert.equal(system.pairs.length,3);
  const v=bar.body?.linvel().z??bar.vz;
  assert.ok(v>.25&&s.pz<-.08);
  return [v,s.vz,s.pz];
 }
 const ref=trial('stock');
 for(const kind of ['bodies','chunks'])trial(kind).forEach((v,i)=>close(v,ref[i],1e-5));
});

test('off-centre adhesive points follow a rotating carrier and release when it is removed',t=>{
 for(const kind of ['bodies','chunks']){
  const f=beach(t,0),stones=f.shore.stones=new RollingStones(f.sea,()=>0,0,0);
  const system=stones.motion.timber=f.shore.timber=new TimberSwash(f.shore);
  const r=f.solid('carrier',kind,.05,0),s=stones.track({x:.24,z:.085,baseH:0,
   grain:{ux:0,uz:1,length:.1,thickness:.10,relativeDensity:1.1,gel:'shell-glue'}});
  f.run(1,stones);
  const bonds=stones.motion.gels;
  assert.equal(bonds.links.length,1);
  const {right}=bonds.links[0],p=right.read(),q=new Quaternion().setFromAxisAngle(V(0,1,0),.045);
  r.body.setRotation(q,true);
  const o=V().copy(r.body.translation());
  close(right.read().distanceTo(p.sub(o).applyQuaternion(q).add(o)),0);
  const before=s.vz/s.invMass+r.body.linvel().z;
  bonds.advance(step,stones.local,system);
  assert.ok(Math.abs(r.body.angvel().y)>.0001);
  close(s.vz/s.invMass+r.body.linvel().z,before);
  f.world.removeRigidBody(r.body);bonds.advance(step,stones.local,system);
  assert.equal(bonds.links.length,0);
 }
});

test('equal mass and inverse inertia give the same slip velocity and recoil off centre',t=>{
 const f=beach(t,0),st=f.activate(f.add(.35,0,.35,.05));
 // A loose, unloaded winding keeps the free cylinder in the stock solve.
 f.line(.52,.12);
 f.run();
 const inertia=1/st.bodyState.inertia;
 const owners=[st];
 for(const kind of ['bodies','chunks']){
  const r=f.solid(kind,kind,.35,0);
  r.body.collider(0).setMassProperties(1,V(),V(inertia,inertia,inertia),new Quaternion());
  r.body.recomputeMassPropertiesFromColliders();
  owners.push(r);
 }
 const p=V(.16,.4,0),n=V(0,0,1),k=1+(.16**2+.05**2)/inertia;
 for(const owner of owners){
  const end=pointEndpoint(owner,p,n);
  close(end.inverse,k,3e-6);
  end.push(.2);
  close(pointEndpoint(owner,p,n).speed,.2*k,3e-6);
  close(owner.body?.linvel().z??owner.vz,.2);
 }
});

test('a cut convex deposit supports a cord and a disabled collider releases it',t=>{
 const f=beach(t),line=f.line(.36,0),verts=[];
 for(const x of [-.3,.3])for(const z of [-.05,.05])for(const y of [-.05,.05])verts.push(x,y,z);
 const block=f.solid('hull','chunks',.30,0,{fixed:true,shape:R.ColliderDesc.convexHull(new Float32Array(verts))});
 f.run(15);
 close(line.line.rod.p[0].y,.356,.001);assert.ok(line.sleeping);
 block.body.collider(0).setEnabled(false);
 f.run(3);assert.ok(line.line.rod.p[0].y<.31);
});

test('a distant moving contact cannot prevent a separate stack sleeping',t=>{
 const f=beach(t),line=f.line(.356,0);
 f.solid('near','chunks',.30,0,{fixed:true});
 const other=f.activate(f.add(.5,10,.35,.05));
 other.held=true;
 f.solid('other','bodies',.4,10,{fixed:true});
 for(let i=0;i<15;i++){other.dx+=.005;f.run();}
 assert.ok(line.sleeping&&!other.sleeping);
});

test('a two-ended support can yield under one end of a log while the other remains firm',t=>{
 function settleLog(depth,ebb=false){
  const f=beach(t),{land,sim,shore,sea}=f;
  land.sedimentAt=x=>({d:250,sheet:depth(x),cut:0,shoal:0});
  land.aquiferHead=()=>.41;
  sim.groundMaterial={phase:'granular',density:1600,friction:.6,porosity:.4,permeability:2e-10};
  sim.sandTerrain={base:{landscape:land},height:land.height};sim.pondSea=sea;
  const soil=shore.soil=new SandBearing(sim);
  const log=f.activate(f.add(.05,0,.34,.05,1.7));
  if(ebb){
   sea.height=()=>.63;
   for(let i=0;i<24;i++){soil.advance(step);f.run();}
   assert.ok(log.sleeping);
   close(log.dy,0,.001);
   sea.height=()=>0;
  }
  for(let i=0;i<48;i++){soil.advance(step);f.run();}
  return log;
 }
 const firm=settleLog(()=>0),split=settleLog(x=>x>0?.4:0),soft=settleLog(()=>.4);
 for(const a of [firm,split,soft])assert.ok(Number.isFinite(a.dy)&&Math.abs(a.dy)<.4);
 close(firm.dy,0,.001);
 assert.ok(soft.dy<split.dy&&split.dy<-.002,JSON.stringify([firm.dy,split.dy,soft.dy]));
 assert.ok(Math.abs(split.roll)>.005&&Math.abs(soft.roll)<.004,JSON.stringify([split.roll,soft.roll]));
 close(settleLog(()=>.4,true).dy,soft.dy,.001);
});

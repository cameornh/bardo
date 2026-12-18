import test from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import {Shelters} from '../src/asset-studio/animal-shelter.js';
import {bindBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {startEscape} from '../src/asset-studio/island-shore/release-response.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

await R.init();
function resident(speciesId='beach-hopper',id=1){
 return {speciesId,id,x:-.12,z:0,y:.004,bedY:0,len:.016,height:.008,width:.006,
  sizeScale:1,alive:true,emerged:true,yaw:0,gait:0};
}
function habitat(t,agents,kind='shell'){
 const geo=new Shelters(),land={height:()=>0};
 geo.tile=()=>[];
 const marine=kind==='sponge';
 const door={kind,index:0,radius:.012,depth:.045,x:0,y:marine?.07:.04,z:0,
  dx:marine?0:1,dy:marine?-1:0,dz:0};
 const env={time:0,oxygen:.72,level:marine?.15:-.1,parts:[door]};
 const ecology={foodAt:(pool)=>pool==='marineOxygen'?env.oxygen:1};
 const world=new R.World({x:0,y:0,z:0}),physics={bodies:new Map()};
 t.after(()=>world.free());
 function put(x,y,z,w,h,d){
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z));
  physics.bodies.set(body.handle,{body,colliders:[world.createCollider(R.ColliderDesc.cuboid(w,h,d),body)]});
  return body;
 }
 function step(n,hungry=false,alarm=false){
  world.propagateModifiedBodyPositionsToColliders();
  bindBarriers(land,physics);
  for(let i=0;i<n;i++){
   env.time+=.05;
   geo.begin({agents,ecology},land,env.level,new Map([['0,0:1',env.parts]]));
   for(const a of agents)geo.step(a,.05,env.time,alarm,hungry);
  }
 }
 return {geo,door,env,put,step};
}

test('walk in at finite speed and reserve only one occupant per opening',t=>{
 const a=resident(),b=resident('beach-hopper',2);
 const {step,door}=habitat(t,[a,b]);
 b.z=.05;
 let high=0;
 for(let i=0;i<60;i++){
  const {x,y,z}=a;
  step(1);
  assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<=.00901);
  high=Math.max(high,a.y);
 }
 assert.equal(high,door.y);
 assert.equal(a.refuge?.kind,'shell');
 assert.ok(a.x>0&&a.x+a.len/2<=door.depth);
 assert.ok(!b.refuge&&!b.coverGoal);
 startEscape(a,0);
 assert.ok(!a.refuge&&a.releaseAlarm);
 step(120);
 assert.equal(b.refuge?.kind,'shell');
});
test('a tiny mouth, short chamber, or plugged route prevents occupation',t=>{
 const a=resident(),{step,door,put}=habitat(t,[a]);
 door.radius=.003;step(60);
 assert.ok(!a.refuge&&!a.coverGoal);
 door.radius=.012;door.depth=.009;step(60);
 assert.ok(!a.refuge&&!a.coverGoal);
 door.depth=.045;put(-.004,.04,0,.003,.04,.017);step(60);
 assert.ok(!a.refuge&&!a.coverGoal);
});
test('a lifted case carries its occupant until an open exit is back in reach',t=>{
 const a=resident(),{step,door}=habitat(t,[a]);
 step(60);
 const {x,y}=a;
 door.y+=.35;door.x+=.93;step(4);
 assert.ok(a.refuge&&Math.abs(a.y-y-.35)<1e-6&&Math.abs(a.x-x-.93)<1e-6);
 door.y-=.35;step(1);
 assert.equal(a.refuge.kind,'shell');
 step(3);
 assert.equal(a.state,'climbing out');
 step(30);
 assert.ok(!a.refuge&&a.x<door.x&&a.y<.01);
});
test('a bill can reach through a mouth, but not from behind, across solid material or past its reach',t=>{
 const a=resident(),{step,geo,put,env}=habitat(t,[a]);
 step(60);
 const bird={speciesId:'sanderling',x:-.025,z:0,y:.04,len:.17,width:.04,height:.05};
 const reach=(overrides={})=>geo.canReach({...bird,...overrides},a,true);
 assert.ok(reach());
 for(const pose of [{x:.065},{z:.029},{width:.28,height:.25},{len:.02}])assert.ok(!reach(pose));
 const plug=put(-.004,.04,0,.003,.016,.016);
 env.time=50;step(4,true);
 assert.ok(!reach()&&a.refuge);
 plug.setTranslation({x:0,y:.35,z:0},true);step(1,true);
 assert.ok(!a.refuge&&a.coverGoal.leaving);
});
test('retreat denies a real meal until the prey approaches the lip again',t=>{
 const a=Object.assign(resident('tiger-beetle'),{guild:'tigerBeetles',foodSector:'gulf:0',activity:1});
 const {step,geo}=habitat(t,[a]);
 const ecology=world(788,245),ctx={ecology,shelters:geo};
 const crab={speciesId:'ghost-crab',guild:'ghostCrabs',x:-.014,z:0,y:.04,len:.045,width:.06,height:.023,
  activity:1,energy:.4,foodSector:'gulf:0'};
 step(60);
 const before=ecology.foodAt(a.guild,a.foodSector);
 assert.ok(geo.canReach(crab,a,true));
 step(4,false,true);
 assert.equal(consumePrey(crab,a,.3,ctx),false);
 assert.ok(a.alive&&ecology.foodAt(a.guild,a.foodSector)===before);
 step(15);
 assert.ok(consumePrey(crab,a,.3,ctx));
 assert.ok(!a.alive&&ecology.foodAt(a.guild,a.foodSector)<before);
});
test('an underwater canal admits a submerged isopod and loses it when oxygen falls',t=>{
 const a=resident('grass-isopod'),b=resident();
 const {step,env,geo}=habitat(t,[a,b],'sponge');
 env.level=.06;step(170);
 assert.ok(!a.refuge&&!a.coverGoal);
 env.level=.15;step(260);
 assert.ok(!b.refuge&&!b.coverGoal);
 assert.equal(a.refuge?.kind,'sponge');
 assert.ok(a.y<.07&&a.y>0);
 const predator={speciesId:'blue-crab',len:.14,height:.036,width:.12,x:0,z:0,y:.086};
 assert.ok(geo.canReach(predator,a,true));
 assert.ok(!geo.canReach({...predator,y:.02},a,true));
 env.oxygen=.03;step(2);
 assert.equal(a.state,'climbing out');
 step(40);assert.ok(!a.refuge&&!a.coverGoal);
});
test('dune, intertidal and swimming residents can independently use a handmade bridge',t=>{
 for(const [id,depth] of [['mice',-.01],['grass-shrimp',.2],['killifish',.25],['hermit-crab',.03]]){
  const a=resident(id);
  if(id==='mice'){delete a.speciesId;a.kind=id;a.size=.09;a.present=true;a.y=0;}
  if(id==='killifish')a.y=.15;
  const {env,step,put}=habitat(t,[a]);
  env.level=depth;env.parts=[];
  const slab=put(.05,.08,0,.1,.012,.13);
  step(90);assert.equal(a.refuge?.kind,'built',id);
  slab.setTranslation({x:.05,y:.82,z:0},true);
  step(3);assert.equal(a.state,'scurrying away',id);
 }
});

test('a katydid descends its stem first and a climbing snail stays on its own stem',t=>{
 const a={...resident(),kind:'marsh-conehead',speciesId:undefined,bed:0,y:.19,adult:true,present:true};
 const {step,put,env}=habitat(t,[a]);
 env.parts=[];put(.05,.08,0,.1,.012,.13);
 step(2);
 assert.ok(a.y>.12&&a.y<.19&&a.x===-.12);
 step(60);
 assert.equal(a.refuge?.kind,'built');
 const snail={...resident('marsh-periwinkle'),x:-.06,stem:{x:-.06,z:0},climb:.12,y:.13};
 const ground=habitat(t,[snail]);
 ground.env.parts=[];ground.put(.05,.08,0,.1,.012,.13);
 ground.step(20);
 assert.ok(!snail.coverGoal&&!snail.refuge&&snail.y===.13);
 snail.climb=0;snail.y=.004;ground.step(260);
 assert.equal(snail.refuge?.kind,'built');
});

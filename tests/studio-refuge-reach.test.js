import test from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import {trial,tunnel} from './studio-refuge-fixture.js';
import {feedingChains} from '../src/asset-studio/feeding-anatomy.js';
import {Shelters} from '../src/asset-studio/animal-shelter.js';
import {Passage} from '../src/asset-studio/shelter-geometry.js';
import {clear,dist} from '../src/asset-studio/shelter-clearance.js';
import {bindBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';

await R.init();

function compare(options,want){
 const t=trial(options);
 for(const result of [t.rock,t.placed])assert.equal(result.caught,want,JSON.stringify(options));
 return t;
}

test('a cut crevice and a three-piece rigid tunnel give the same decisions after rotation',()=>{
 let hits=0,misses=0;
 for(const angle of [0,.21,1.7,Math.PI,1.5*Math.PI]){
  for(const width of [.004,.005,.006,.008,.014])for(const height of [.01,.012,.016,.02]){
   for(let i=2;i<24;i++){
    const options={width,height,depth:i/1000,angle};
    const {rock,placed}=trial(options);
    assert.equal(rock.caught,placed.caught,JSON.stringify(options));
    if(rock.caught)hits++;else misses++;
   }
  }
 }
 assert.ok(hits&&misses);
});

test('the wider joint must fit, even if the tip fits and the tenant has room',()=>{
 const {hunter,prey,rock}=compare({},true);
 const {natural,built}=compare({width:.005},false);
 const [chain]=feedingChains(hunter);
 assert.ok(chain.sections.at(-1)[1]<.0025&&chain.sections[0][1]>.0025);
 for(const [i,part] of rock.path.slice(2).entries()){
  assert.ok(Math.abs(dist(part.a,part.b)-chain.sections[i][0])<1e-10);
 }
 for(const geo of [natural,built]){
  const pass=new Passage(geo,{...prey,speciesId:'beach-hopper'},geo.nearby(0,0,.1));
  assert.ok(pass.fit(prey.x,prey.z,true));
  assert.ok(pass.clear({x:-.016,z:0},prey.x,prey.z));
 }
 compare({height:.01},false);
 compare({depth:.021},false);
 compare({plug:true},false);
});

test('a stranger with identical joints can bend under the lip, shortening or locking the neck stops it',()=>{
 const {hunter,prey,natural,built}=compare({},true);
 const chains=feedingChains(hunter);
 const other={...hunter,speciesId:'unlisted',feedingChains:structuredClone(chains)};
 for(const geo of [natural,built]){
  for(const lod of [.1,2]){
   assert.equal(geo.canReach({...other,lod},prey,true),true);
   assert.equal(geo.canReach({...other,lod,yaw:Math.PI},prey,true),false);
  }
  for(const change of [{stroke:.02},{bend:0},{joint:.04}]){
   const altered={...other,feedingChains:[{...chains[0],...change}]};
   assert.equal(geo.canReach(altered,prey,true),false);
  }
  const plain={...hunter,speciesId:'unknown'};
  assert.deepEqual(feedingChains(plain),feedingChains({...plain,speciesId:'unknown-crab'}));
  assert.ok(geo.canReach({...other,yaw:Math.PI},prey));
  assert.ok(geo.canReach({...other,yaw:Math.PI},{...prey,refuge:null},true));
 }
});

test('feather growth changes reach independently of body size, and a smaller bill can fit a tighter opening',()=>{
 compare({depth:.012},true);
 compare({depth:.012,juvenile:true},false);
 compare({depth:.003,juvenile:true},true);
 const small={scale:.7,juvenile:true,stand:.028,lift:.035};
 compare({depth:.002,width:.004},false);
 compare({...small,depth:.002,width:.004},true);
 compare({...small,depth:.012},false);
 const a=feedingChains(trial().hunter)[0],b=feedingChains(trial({scale:.5}).hunter)[0];
 assert.equal(b.stroke,a.stroke/2);
 assert.equal(b.sections[0][1],a.sections[0][1]/2);
});

test('pursuit permits a clear approach but cannot consume at a distance or cross a divider',t=>{
 const {natural,hunter,prey}=compare({stand:.09},false);
 assert.equal(natural.canReach(hunter,prey),true);
 const physics={bodies:new Map()},w=new R.World({x:0,y:0,z:0});
 t.after(()=>w.free());
 const bar=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-.06,.05,0));
 physics.bodies.set(bar.handle,{body:bar,colliders:[w.createCollider(R.ColliderDesc.cuboid(.0001,.06,.06),bar)]});
 function refresh(){
  w.propagateModifiedBodyPositionsToColliders();
  bindBarriers(natural.land,physics);
  natural.bind(natural.land,-.1,natural.changed);
 }
 refresh();
 assert.equal(natural.canReach(hunter,prey),false);
 bar.setTranslation({x:-.06,y:.3,z:0},true);
 refresh();
 assert.equal(natural.canReach(hunter,prey),true);
 hunter.x=-.04;
 assert.ok(natural.canReach(hunter,prey,true));
 bar.setTranslation({x:.004,y:.05,z:0},true);
 refresh();
 assert.equal(natural.canReach(hunter,prey,true),false);
});

test('a clear descent to the local bed is an approach, never an immediate meal',()=>{
 const {hunter,prey,natural,built}=trial({stand:.22,lift:.15});
 natural.land.height=x=>Math.max(0,(-x-.055)*.1/.165);
 assert.ok(natural.canReach(hunter,prey));
 assert.ok(!natural.canReach(hunter,prey,true));
 // At the same height above a flat bed a walker cannot descend in air.
 assert.ok(!built.canReach(hunter,prey));
 const flying={...hunter,airborne:true};
 assert.ok(built.canReach(flying,prey));
 assert.ok(!built.canReach(flying,prey,true));
});

test('a claw clears both walls and the palm of a fiddler limits the larger side',()=>{
 const {natural,built}=tunnel({width:.020});
 const prey={x:.006,y:.004,z:0,width:.006,height:.008,len:.016,refuge:{gap:.016}};
 const crab={speciesId:'fiddler-crab',sex:'M',clawRight:true,x:-.019,z:0,y:.018,len:.045,width:.06,height:.023,yaw:0};
 const [small,large]=feedingChains(crab);
 assert.ok(small.joint<.01&&large.joint>.01);
 for(const geo of [natural,built]){
  assert.equal(geo.canReach(crab,prey,true),true);
  assert.equal(geo.canReach({...crab,feedingChains:[large]},prey,true),false);
  assert.equal(geo.canReach({...crab,clawRight:false},prey,true),true);
  assert.equal(geo.canReach(crab,{...prey,x:.031},true),false);
 }
});

test('wood blocks the side of a sweeping joint even when the centreline misses',()=>{
 const geo=new Shelters();
 geo.tile=()=>[];
 const log={cx:0,cy:.05,cz:0,ax:.08,ay:0,az:0,bx:0,by:.01,bz:0,nx:0,ny:0,nz:.01};
 geo.bind({height:()=>0},-.1,new Map([['log',[log]]]));
 const parts=geo.nearby(0,0,.2),a={x:-.12,y:.05,z:.016},b={...a,x:.12};
 assert.equal(clear(geo,a,b,.002,parts),true);
 assert.equal(clear(geo,a,b,.004,parts),false);
 assert.equal(clear(geo,b,a,.004,parts),false);
});

test('a seabed hunter checks the last stride before settling a sheltered meal',()=>{
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true}),foodSector='gulf:0';
 ecology.reset(2187,{dayOfYear:155,airTemperature:27});
 const a={speciesId:'ribbon-worm',foodSector,guild:'ribbonWorms',len:.033,width:.0027,height:.002,
  x:0,y:.001,z:0,yaw:0,sizeScale:1,feedTimer:0,satiation:.1,phase:.3,gait:0,stateTimer:1,fear:0};
 const prey={guild:'sandAmphipods',foodSector,x:.014,z:0,y:.0015,len:.009,width:.003,height:.003,
  refuge:{gap:.008},alive:true};
 const decisions=[];
 const ctx={ecology,nearList:()=>[prey],land:{height:()=>0},seaLevel:1,time:0,
  shelters:{canReach(h,p,contact=false){decisions.push([contact,h.x]);return !contact;}}};
 const stock=()=>ecology.foodAt(prey.guild,foodSector);
 const before=stock();
 stepBedAnimal(a,.05,ctx);
 assert.deepEqual(decisions,[[false,0],[true,a.x]]);
 assert.ok(a.x>0&&prey.alive&&stock()===before);
 ctx.shelters=tunnel().natural;
 ctx.shelters.bind(ctx.land,ctx.seaLevel);
 stepBedAnimal(a,.05,ctx);
 assert.ok(!prey.alive&&stock()<before);
 assert.ok(Math.abs(ecology.marineBalance())<1e-9);
});

test('a ground-referenced resident still needs room for its body after reserving an opening',t=>{
 const geo=new Shelters(),land={height:()=>0};
 geo.tile=()=>[];
 const a={kind:'spiders',size:.027,y:0,x:-.067,z:0,bed:0,yaw:0,gait:0,present:true};
 const door={kind:'shell',index:0,x:0,y:.04,z:0,dx:1,dy:0,dz:0,depth:.05,radius:.018};
 const room=new Map([['shell',[door]]]);
 function step(i){
  geo.begin({agents:[a]},land,-.1,room);
  geo.step(a,.05,.05*i,false,false);
 }
 for(let i=0;i<10;i++)step(i);
 assert.equal(a.state,'entering shelter');
 assert.ok(a.y>.003&&a.y<.04);
 // The new obstruction misses the centre by 2 mm but touches the flank.
 const world=new R.World({x:0,y:0,z:0});
 t.after(()=>world.free());
 const bar=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(a.x,a.y+.0055,.004));
 const collider=world.createCollider(R.ColliderDesc.cuboid(.009,.001,.002),bar);
 world.propagateModifiedBodyPositionsToColliders();
 bindBarriers(land,{bodies:new Map([[bar.handle,{body:bar,colliders:[collider]}]])});
 const y=a.y;
 step(10);
 assert.equal(a.y,y);
 assert.ok(!a.refuge&&a.coverGoal.leaving);
 step(11);
 assert.ok(a.y<y&&a.y>=y-.112*.05-1e-9);
 for(let i=12;i<21;i++)step(i);
 assert.ok(!a.refuge&&!a.coverGoal);
});

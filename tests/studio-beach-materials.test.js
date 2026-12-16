import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {beachHandSizes,handSizes} from '../src/asset-studio/grab-gesture.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {mantleIslands,addMantle} from '../src/asset-studio/island-shore/sand-mantle.js';
import {gels,gripFactor} from '../src/asset-studio/island-shore/gels.js';
import {AshFall} from '../src/asset-studio/fire-front.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';

test('five beach radii preserve reach, roughly triple pinch precision and scale evenly',()=>{
 assert.equal(beachHandSizes.length,5);
 assert.equal(beachHandSizes[0],handSizes[0]);
 assert.ok(Math.abs(beachHandSizes.at(-1)*3-handSizes.at(-1))<.002);
 for(let i=1;i<5;i++)assert.ok(Math.abs(beachHandSizes[i-1]/beachHandSizes[i]-2.34)<.05);
});

function rig(level=-1){
 const sea={seaLevel:level,height:()=>level,flow:()=>({x:0,z:0})};
 const stones=new RollingStones(sea,()=>0,0,0);
 const step=(n=1)=>{for(let i=0;i<n;i++)stones.advance(1/24);};
 function add(x,gel){
  const grain={ux:1,uz:0,slopeX:0,slopeZ:0,length:.10,thickness:.076,
   relativeDensity:gels[gel]?.density??2.3,gel,stone:gel?null:'coquina-rock',generation:gel?0:1};
  return stones.track({x,z:0,id:stones.local.size,grain,baseH:0,mass:.42});
 }
 return {sea,stones,add,step};
}

test('a shard spins freely in the air then sits still on a raised stone',()=>{
 const {stones,sea,add,step}=rig(),s=add(.06);
 const rocks=stones.motion.rocks=new RockContacts({sim:{},sea,stones});
 rocks.shelf('shelf',{ellipsoids:[{cx:0,cy:0,cz:0,ax:.34,ay:0,az:0,bx:0,by:0,bz:.3,nx:0,ny:.18,nz:0}]},
  {id:1,x:0,z:0,r:.5,indices:[0]});
 s.wx=6;s.wy=-8;s.wz=11;s.lift=.29;
 step();assert.equal(s.wz,11);
 step(36);const y=s.lift;
 assert.ok(y>.2);
 assert.ok(Math.hypot(s.wx,s.wy,s.wz)<.01);
 step(60);assert.ok(Math.abs(y-s.lift)<.0001);
 assert.ok(Math.hypot(s.vx,s.vy,s.vz)<.003);
});

test('shallow mantle follows a support face without changing packet ownership',()=>{
 const position=new Vector3(0,1,0),strandFace={height:(x,z)=>x<-.8?-Infinity:.1*z};
 const p={position,radius:1,group:{wet:.4},strandSeat:0,strandFace,strandId:'log'};
 const a={packets:[p],radius:1,wet:.4},b={...a,packets:[{...p,position:new Vector3(2,1,0)}]};
 const out=mantleIslands([a,b]);
 assert.equal(a.packets.length,1);assert.equal(out.length,1);assert.equal(out[0].packets.length,2);
 const n=41,field=new Float32Array(n**3);
 addMantle({field,size:n,isolation:.23},p,new Vector3(-3,-3,-3),new Vector3(.15,.15,.15));
 const at=(x,y,z)=>field[x+20+n*(y+20+n*(z+20))];
 assert.ok(at(0,1,0)>.23&&at(0,5,0)<.23);
 assert.ok(at(9,0,0)>.23&&at(-8,0,0)===0);
 assert.ok(at(0,2,7)>at(0,2,-7));
});

test('three source deposits are deterministic and restricted to the live beach',()=>{
 const land=new Wetland(2187),found=new Set();
 for(let i=-5;i<=5;i++)for(let j=-4;j<=4;j++){
  const tile=live=>coastalPropsForTile(land,i,j,undefined,true,live);
  const here=tile(true).groups.filter(g=>g.grain?.gel);
  if(!here.length)continue;
  assert.ok(!tile(false).groups.some(g=>g.grain?.gel));
  const again=tile(true);
  for(const g of here){
   const duplicate=again.groups[g.id];
   assert.deepEqual([g.x,g.z,g.grain.gel],[duplicate.x,duplicate.z,duplicate.grain.gel]);
   assert.ok(g.gelSource&&g.mass>0);found.add(g.grain.gel);
  }
 }
 assert.deepEqual([...found].sort(),Object.keys(gels).sort());
});

test('spring gel rebounds, adhesive and slick gels absorb the impact',()=>{
 for(const id of Object.keys(gels)){
  const {add,step}=rig(),g=add(0,id);
  g.lift=.9;
  while(g.lift>0)step();
  assert.ok(g.squeeze>.1);
  let peak=0;
  for(let i=0;i<32;i++){step();peak=Math.max(peak,g.lift);}
  if(id==='wrack-gel')assert.ok(peak>.50&&peak<.9,peak);
  else assert.ok(peak<.08);
 }
});

test('slick contact increases glide distance then wears off',()=>{
 const {stones,add,step}=rig();
 const pad=add(0,'slick-film'),s=add(.088),dry=add(3);
 s.vx=-.4;s.speed=.4;step();
 assert.ok(gripFactor(s)<.1);
 stones.local.delete(pad.id);
 s.vx=s.speed=dry.vx=dry.speed=1;
 step(48);assert.ok(s.px-.088>3*(dry.px-3));
 step(140);assert.equal(gripFactor(s),1);
});

test('adhesive shares load across two pieces, tears and forgets fractured bodies',()=>{
 const {stones,add,step}=rig();
 const a=add(-.088),g=add(0,'shell-glue'),b=add(.088);
 g.wx=.5;g.lift=.0001;
 a.lift=b.lift=.0001;a.vx=a.speed=.08;b.vx=-.08;b.speed=.08;
 step();const links=stones.motion.gels;
 assert.equal(links.links.length,2);
 a.vy=2;step(3);
 assert.ok(g.lift>0&&b.lift>0,[a.lift,g.lift,b.lift].join());
 a.px-=.25;step();
 assert.equal(links.links.length,1);assert.ok(g.cooldown>0);
 stones.local.delete(b.id);step();assert.equal(links.links.length,0);
});

test('a tiny grip loads a heavy log without being flung away, then the weld peels',()=>{
 const {stones,add,step}=rig(),dab=add(0,'shell-glue'),links=stones.motion.gels;
 step();
 const log={wood:true,key:'timber',g:{x:0,baseH:0,z:0,mass:14},dx:0,dy:0,dz:0,
  vx:0,vy:0,vz:0,roll:0,pitch:0,sleeping:true};
 const timber={shore:{props:{dynamicGroups:new Map([[log.key,log]])}}};
 const grip={mass:.12,carrier:{velocity:new Vector3()}};
 dab.held=true;dab.carrier={handles:new Set([{grip}])};
 links.touch(dab,log);
 dab.floor+=.027;links.advance(1/24,stones.local,timber);
 assert.ok(!log.sleeping&&log.vy>0);
 assert.ok(grip.carrier.velocity.y<0&&grip.carrier.velocity.y>=-1.25001);
 assert.equal(links.links.length,1);
 dab.floor+=.08;links.advance(1/24,stones.local,timber);
 assert.equal(links.links.length,0);
});

test('opposed hand loads can break a bond before reaching the separation limit',()=>{
 const {stones,add,step}=rig(),dab=add(0,'shell-glue'),rock=add(.2);
 step();
 const links=stones.motion.gels;
 for(const s of [dab,rock]){
  s.held=true;s.carrier={handles:new Set()};
 }
 links.touch(dab,rock);
 dab.px+=.003;links.advance(1/24,stones.local);
 assert.equal(links.links.length,1);
 rock.vx=1.2;links.advance(1/24,stones.local);
 assert.equal(links.links.length,0);
});

test('ash is bounded, settles, follows excavation and washes away',()=>{
 const ash=new AshFall(),site={position:new Vector3(0,.12,0),radius:.2};
 let bed=0,water=-1;
 const sim={matter:{groundHeight:()=>bed},sea:{height:()=>water}};
 for(let j=0;j<50;j++)ash.shed(site,.001,{rise:1});
 assert.equal(ash.grains.length,192);
 const step=()=>{for(let i=0;i<160;i++)ash.step(.025,sim,.6,0);};
 step();assert.ok(ash.grains.every(g=>g.rest&&g.y===.004));
 bed=-.25;step();assert.ok(ash.grains.every(g=>g.y===-.246));
 water=.1;step();assert.equal(ash.grains.length,0);
});

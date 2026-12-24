import test from 'node:test';
import assert from 'node:assert/strict';
import {WaterExchange,fluidImpulse} from '../src/asset-studio/animal-water.js';
import {Pools,CELL,AREA} from '../src/asset-studio/island-shore/pools.js';
import {driveReptile} from '../src/asset-studio/ground-stride.js';
import {applyLoads} from '../src/asset-studio/animal-support.js';
import {selfPairs,projectSelf} from '../src/asset-studio/chain-contact.js';
import {interiorStep,room} from '../src/asset-studio/shelter-access.js';
import {Passage} from '../src/asset-studio/shelter-geometry.js';
import {startWorm} from '../src/asset-studio/vermiform.js';
import {stepAxial} from '../src/asset-studio/axial-motion.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';
function climb(id,friction=.74,high=.1,wet=true){
 const spec=bedById.get(id),L=spec.span;
 const a={speciesId:id,len:L,height:spec.height*L,width:spec.width*L,yaw:0,x:0,z:0,y:.5*L*spec.height,sizeScale:1};
 const land={height:()=>0,frictionAt:()=>.74};
 const ctx={land,seaLevel:wet?.35:-.5,physics:{animalLoads:[]}};
 startWorm(a,land);
 const wall={x:.62*L+.01,y:high/2,z:0,hx:.01,hy:high/2,hz:.05,id:43,friction,handle:751,axes:[1,0,0,0,1,0,0,0,1],g:{box:[.01,high/2,.05]}};
 setBarriers(land,{version:1,parts:[wall]});
 const nodes=a.spine.body.nodes;
 let tick=(heading=0,elevation,speed=spec.speed)=>stepAxial(a,1/30,ctx,{speed,heading,elevation});
 return {a,tick,n:nodes,h:nodes[0],ctx,wall};
}

const near=(a,b,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
test('submerged pads exert opposite shear on a wall and lose purchase when it moves away or is slick',()=>{
 for(const id of ['ribbon-worm','clam-worm']){
  const wet=climb(id),slick=climb(id,0),dry=climb(id,.74,.1,false);
  for(let i=0;i<204;i++)for(const b of [wet,slick,dry])b.tick(0,1);
  assert.ok(wet.a.y>.026,id);
  assert.ok(slick.a.y<.012&&dry.a.y<.012,id);
  assert.ok(wet.ctx.physics.animalLoads.reduce((s,l)=>s+l.impulse.y,0)<0);
  const height=wet.a.y;
  setBarriers(wet.ctx.land,{version:2,parts:[]});
  for(let i=0;i<50;i++)wet.tick(0,0,0);
  assert.ok(wet.a.y<height-.01);
 }
});

test('a wet canal admits a physical approach, turn over the lip and descent before occupancy',()=>{
 const {a,ctx}=climb('ribbon-worm');
 setBarriers(ctx.land,{version:2,parts:[]});
 const o={x:.09,z:0,y:.05,key:'m',outer:.064,radius:.011,depth:.042,dx:0,dy:-1,dz:0,kind:'sponge',interior:true};
 const geo=ctx.shelters={nearby:()=>[o],land:ctx.land,level:.35,loose:[o]},pass=new Passage(geo,a,[o]);
 assert.equal(room(a,pass,[a],1,false)?.upright,true);
 a.coverGoal=room(a,pass,[a],1,false);
 let peak=0;
 for(let i=0;i<310&&!a.refuge;i++){
  const drive={heading:0,speed:0,tolerance:.12*a.len},y=a.y;
  interiorStep(a,pass,i/30,1/30,false,false,()=>assert.fail('unexpected eviction'),drive);
  near(a.y,y);
  stepAxial(a,1/30,ctx,drive);
  assert.ok(Math.abs(a.y-y)<.005);
  peak=Math.max(peak,a.y);
 }
 assert.equal(a.refuge?.key,'m');
 assert.ok(peak>o.y&&a.y<o.y-.01&&Math.hypot(a.x-o.x,a.z-o.z)<o.radius);
 o.radius=.0004;
 assert.equal(room(a,pass,[],1,false),undefined);
});

test('folded segments separate between vertices without translating the centre of mass',()=>{
 const n=[[0,0,0],[1,0,0],[1.2,0,1],[.5,.025,1],[.5,.025,-1]].map(([x,y,z],i)=>({x,y,z,m:i+1,r:.08}));
 const sum=k=>n.reduce((s,p)=>s+p[k]*p.m,0);
 const before=['x','y','z'].map(sum);
 const pairs=selfPairs(n,1);
 assert.ok(pairs.some(p=>p.a===n[0]&&p.d===n[4]&&p.t>0&&p.t<1));
 for(const p of pairs)projectSelf(p);
 near((n[3].y+n[4].y-n[0].y-n[1].y)*.5,.16);
 for(const [i,k] of ['x','y','z'].entries())near(sum(k),before[i]);
 assert.equal(selfPairs(n.map((p,i)=>({...p,x:i,y:0,z:0})),1),null);
});

function pool(depth=.07){
 const sea={openHeight:()=>depth};
 sea.pools=new Pools(sea,()=>0);
 sea.flow=(x,z)=>({x:sea.pools.get(x,z)?.vx??0,z:sea.pools.get(x,z)?.vz??0});
 return sea;
}
test('finite water mass receives exactly the opposing impulse and updates the live hydraulic surface',()=>{
 const dt=1/30,sea=pool(),p=sea.pools,physics={animalLoads:[]};
 const exchange=new WaterExchange({sea,physics},dt);
 const c=exchange.at(0,0,.07,0,{x:0,z:0});
 assert.equal(exchange.at(.02,.01,.07,0,{}),c);
 const q={vx:.75,vy:0,vz:-1},mass=.2;
 const energy=()=>mass*(q.vx**2+q.vz**2)+c.mass*(c.u**2+c.w**2);
 const before=energy();
 fluidImpulse(q,mass,c,-.75,.04,1,1);
 near(c.mass*c.u+mass*q.vx,.75*mass);
 near(c.mass*c.w+mass*q.vz,-mass);
 assert.ok(energy()<before);
 exchange.finish();
 const pending=new WaterExchange({sea,physics},dt,physics.animalLoads).at(0,0,.07,0,{});
 near(pending.u,c.u);near(pending.w,c.w);
 assert.equal(p.cells.size,0);
 applyLoads(physics,physics.animalLoads,sea);
 near(sea.flow(0,0).x,c.u);
 near(sea.flow(0,0).z,c.w);
 assert.equal(p.cells.size,5);
 p.advance(dt);
 assert.ok(p.get(CELL,0).d>p.get(-CELL,0).d);
 assert.ok(p.get(0,CELL).d<p.get(0,-CELL).d);
 near(p.bedImpulse.y,-mass*q.vy);
 near(p.volume()+p.infiltration-p.initial-p.exchange,0);
});

test('a submerged worm loads actual water and pressure displaces it without adding volume',()=>{
 const {a,ctx}=climb('ribbon-worm');
 const dt=1/30;
 ctx.sea=pool(ctx.seaLevel);ctx.exchange=new WaterExchange(ctx,dt);
 stepAxial(a,dt,ctx,{heading:0,speed:.009});
 ctx.exchange.finish();
 const loads=ctx.physics.animalLoads.filter(l=>l.water);
 assert.equal(loads.length,1);
 const [load]=loads;
 assert.ok(load.jy<0&&Math.hypot(load.jx,load.jz)>0);
 applyLoads(ctx.physics,loads,ctx.sea);
 const p=ctx.sea.pools;
 near(1000*AREA*p.get(0,0).d*p.get(0,0).vx,load.jx);
 p.advance(1/60);
 assert.ok(p.get(0,0).d<ctx.seaLevel);
 p.advance(1/60);
 near(p.bedImpulse.y,load.jy);
 near(p.volume()+p.infiltration-p.initial-p.exchange,0);
});

test('a terrapin crossing the waterline exchanges strokes and tail loads with the live pool',()=>{
 const a={speciesId:'diamondback-terrapin',guild:'terrapins',len:.19,height:.068,width:.12,
  x:0,y:.036,z:0,yaw:0,phase:0,energy:1,stamina:1,bedY:0};
 const ctx={land:{height:()=>0,frictionAt:()=>.74},time:0,seaLevel:.22,sea:pool(.22)};
 const dt=1/30;
 for(let i=0;i<85;i++){
  ctx.time+=dt;ctx.exchange=new WaterExchange(ctx,dt);
  driveReptile(a,dt,ctx,{heading:0,speed:.12});
  ctx.exchange.finish();
  ctx.sea.pools.advance(dt);
 }
 assert.ok(a.stride.paddling>.8&&a.x>.02&&a.y>.07);
 assert.ok(a.stride.tail.nodes.every(n=>Number.isFinite(n.vx+n.vy+n.vz)));
 assert.ok(ctx.sea.pools.bedImpulse.y<0);
});

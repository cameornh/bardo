import assert from 'node:assert/strict';
import test from 'node:test';
import {CurrentGrid} from '../src/asset-studio/current-grid.js';
import {dryAir} from '../src/asset-studio/gas-transport.js';
import {remapAir} from '../src/asset-studio/current-remap.js';
import {AirCurrents} from '../src/asset-studio/air-current.js';
import {FireCurrent} from '../src/asset-studio/fire-current.js';
import {MaterialAir} from '../src/asset-studio/material-air.js';
import {windAt} from '../src/asset-studio/wind.js';
import {entrainment,fires,gust,wakeMove} from '../tools/asset-studio/bench-air-currents.mjs';

const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const total=(patch,field)=>patch.grid.cells.reduce((sum,k)=>sum+patch[field][k],0);
const site=(x,h=.1,y=.065,z=0)=>({position:{x,y,z},area:4*Math.PI*h*h});
const plan=(patch,sim,source)=>patch.plan(sim,[{site:source,plume:500}],.125);

test('a closed roll survives an aligned move, including a change of wind frame',()=>{
 function volume(x,h,u){
  const grid=new CurrentGrid(8,8,8,h,dryAir,{faceBounds:true});
  grid.configure(()=>false,[u,0,0]);
  return {x,y:0,z:0,grid};
 }
 const old=volume(0,.25,2),g=old.grid;
 // These four signed fluxes have exactly zero divergence.
 const loop=[[0,4,3,1],[1,5,3,1],[0,4,4,-1],[1,4,3,-1]];
 for(const [a,x,y,v] of loop)g.v[a][g.index(x,y,4)]+=v;
 const next=volume(.5,.25,-1),q=next.grid;
 remapAir(old,next);
 for(const [a,x,y,v] of loop)close(q.v[a][q.index(x-2,y,4)]-q.wind[a],v);
 const energy=({grid:g})=>g.faces.reduce((sum,faces,a)=>
  sum+faces.reduce((s,k)=>s+(g.v[a][k]-g.wind[a])**2,0),0)*g.rho*g.h**3/2;
 close(energy(next),energy(old));
 const half=volume(.125,.25,2),coarse=volume(-.25,.5,2);
 for(const v of [half,coarse]){
  remapAir(old,v);
  assert.ok(energy(v)>0&&energy(v)<energy(old));
 }
 const remote=volume(2,.25,2);
 remapAir(old,remote);close(energy(remote),0);
});

test('shifting the outdoor grid across a cylinder reduces the jump on shared faces',()=>{
 const r=wakeMove();
 assert.ok(r.shift===2&&r.count>500&&r.restart>1);
 assert.ok(r.moved<.45*r.restart);
 assert.ok(r.wakeAfter>.75*r.wakeBefore&&r.wakeAfter<=r.wakeBefore);
});

test('changing resolution keeps a second distant wake and leaves no idle duplicate',()=>{
 const flow=new AirCurrents(),air=new MaterialAir();
 for(const x of [0,20])air.cell(x,0,0,true).smoke=.001;
 flow.advance(0,air,{speed:2,heading:0});
 air.cells.delete('20,0,0');
 const second=flow.volumes[1];
 flow.advance(.125,air,{speed:6,heading:0});
 assert.equal(flow.volumes.length,2);
 assert.equal(flow.volumes[1],second);
 close(flow.sample(.5,.5,.5).x,6);
 for(let i=0;i<8;i++)flow.advance(.125,air,{speed:6,heading:0});
 assert.equal(flow.volumes.length,1);
 assert.equal(flow.volumes[0].h,.5);
});

test('a narrower slot accelerates a gust but passes less air, with no flow through walls',()=>{
 const wide=gust(1),narrow=gust(),one=gust(.5,0,1),open=gust(.5,0,0);
 assert.ok(narrow.peak>wide.peak&&wide.peak>one.peak&&one.peak>open.peak);
 assert.ok(narrow.flux<wide.flux&&narrow.flux>one.flux);
 close(open.peak,3);
 close(gust(.5,0,2,3,8).flux,narrow.flux,.01*narrow.flux);
 for(const heading of [90,180,270]){
  const rotated=gust(.5,heading);
  close(rotated.flux,(heading>=180?-1:1)*narrow.flux,.01*narrow.flux);
  close(rotated.leak,0);
 }
 for(const trial of [narrow,wide,one])close(trial.leak,0);
 close(gust(.5,0,2,0).flux,0);
});

test('changing wind over a bank remains bounded when an outlet draws air back in',()=>{
 const air=new MaterialAir(),flow=new AirCurrents();
 air.cell(0,0,0,true).smoke=.001;
 const sim={matter:{groundHeight:(_,x,z)=>.12-.29*x+.17*z}};
 let inward=false;
 for(let i=1;i<=64;i++){
  const wind=windAt({speed:6.8,heading:65,turbulence:.72},i/8-1/120);
  flow.advance(.125,air,wind,sim);
  const g=flow.volumes[0].grid;
  inward||=g.sides.some(s=>s.outlet&&g.v[s.a][s.face]*s.sign<-.01);
  assert.ok(flow.steps<40);
  for(const v of g.v)assert.ok(v.every(u=>Math.abs(u)<25));
 }
 assert.ok(inward);
});

test('refinement splits a hot cell by volume, exporting only the clipped and blocked parts',()=>{
 const air=new MaterialAir(),patch=new FireCurrent(air),sim={wind:{speed:0,heading:0}};
 const h=.125,initial=site(2.5*h,h,1.65*h,3.5*h);
 plan(patch,sim,initial);
 const k=patch.grid.index(1,1,1);
 patch.heat[k]=patch.inJ=800;patch.smoke[k]=patch.inKg=.00008;
 // New near face cuts off 1/4 of the cube. A solid takes another 1/8.
 const wall=p=>p.x<1.75*h&&p.y>h&&p.y<1.5*h&&p.z>h&&p.z<1.5*h;
 sim.world={collidersWithAabbIntersectingAabb:(_,__,visit)=>visit({
  parent:()=>({isFixed:()=>true,handle:4}),isSensor:()=>false,containsPoint:wall
 })};
 plan(patch,sim,site(2.5*h,h/2,(.5+1.65/2)*h,2.25*h));
 close(total(patch,'heat'),500);close(total(patch,'smoke'),.00005,1e-16);
 close(patch.outJ,300);close(patch.outKg,.00003,1e-16);
 const blocked=patch.grid.index(0,1,1);
 assert.ok(patch.grid.solid[blocked]);
 close(patch.heat[blocked],0);close(patch.smoke[blocked],0);
 close(patch.heat[patch.grid.index(1,1,1)],50);
 close(patch.heat[patch.grid.index(0,2,2)],100);
 plan(patch,sim,initial);
 close(total(patch,'heat'),500);
 patch.retire();
 close(air.at(initial.position).heat,800);
 close(air.at(initial.position).smoke,.00008,1e-16);
});

test('a moving fire keeps its plume and the remaining release time, then exports once on separation',()=>{
 const air=new MaterialAir(),patch=new FireCurrent(air),sim={wind:{speed:0,heading:0}};
 const source=site(0);
 plan(patch,sim,source);
 assert.ok(patch.deposit(source,500,1e-5));
 patch.step(.025,9.81);
 const old=patch.grid,J=total(patch,'heat');
 source.position.x=-.2;
 plan(patch,sim,source);
 assert.notEqual(patch.grid,old);
 assert.ok(total(patch,'heat')>.9*J);
 close(patch.sources[0].position.x,0);
 close(patch.sources[0].time,.1);
 close(patch.pendingJ,400);
 patch.step(.025,9.81);
 close(patch.pendingJ,300);
 close(total(patch,'heat')+patch.pendingJ+patch.outJ,500);
 close(total(patch,'smoke')+patch.pendingKg+patch.outKg,1e-5,1e-16);
 plan(patch,sim,site(5));
 assert.equal(patch.sources.length,0);
 close(patch.pendingJ,0);close(total(patch,'heat'),0);
 patch.retire();
 close(patch.outJ,500);close(patch.outKg,1e-5,1e-16);
 close([...air.cells.values()].reduce((s,c)=>s+c.heat,0),500);
 assert.ok([...air.cells.values()].every(c=>c.x<1));
});

test('a competing front can take over without re-emitting either source behind a new wall',()=>{
 const air=new MaterialAir(),patch=new FireCurrent(air),sim={wind:{speed:0,heading:0}};
 const a=site(0),b=site(-.2);
 const compete=power=>patch.plan(sim,[{site:a,plume:500},{site:b,plume:power}],.125);
 compete(0);
 const original=patch.grid;
 assert.ok(patch.deposit(a,500,1e-5));
 compete(600);
 assert.equal(patch.grid,original);
 compete(900);
 assert.notEqual(patch.grid,original);
 assert.ok(patch.deposit(b,900,3e-5));
 patch.step(.025,9.81);
 // Cover both source footprints before the next change of resolution.
 sim.matter={groundHeight:()=>.4};
 plan(patch,sim,site(0,.16));
 assert.equal(patch.sources.length,0);
 close(patch.pendingJ,0);close(patch.pendingKg,0);
 patch.step(.125,9.81);patch.retire();
 close(patch.outJ,1400);close(patch.outKg,4e-5,1e-16);
 close([...air.cells.values()].reduce((sum,c)=>sum+c.heat,0),1400);
 close([...air.cells.values()].reduce((sum,c)=>sum+c.smoke,0),4e-5,1e-16);
});

test('heating entrains air and dilutes tracer with height, with oxygen supplied by the surroundings',()=>{
 const hot=entrainment(3000),cold=entrainment(0),depleted=entrainment(3000,.5);
 for(const [i,row] of hot.entries()){
  assert.ok(row.up>0&&row.oxygen>0&&Math.abs(row.residual)<.001*row.inflow);
  close(depleted[i].oxygen,row.oxygen/2);
  close(depleted[i].up,row.up);
  close(cold[i].inflow,0);close(cold[i].up,0);
  if(i){
   assert.ok(row.inflow>hot[i-1].inflow&&row.up>hot[i-1].up);
   assert.ok(row.mgPerM3<hot[i-1].mgPerM3);
  }
 }
});

test('three burning surfaces beside a bank keep the local heat and soot budgets through repeated moves',()=>{
 const r=fires(6,true);
 assert.ok(r.moves>12&&r.concurrent===6);
 assert.ok(r.errorJ<1e-6&&r.errorKg<1e-13);
});

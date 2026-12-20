import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {activeMass} from '../src/asset-studio/material-reactions.js';
import {dissolved,shearCapacity} from '../src/asset-studio/surface-film.js';
import {diffuse,steep,setCoating} from '../src/asset-studio/fibre-coating.js';
import {GelLinks,gripFactor} from '../src/asset-studio/island-shore/gels.js';
import {fuelState} from '../src/asset-studio/island-shore/fibre-heat.js';
import {hideBlade} from '../src/asset-studio/island-shore/blade-cut.js';
import {sample,bath,immerse,dry,treatment,piece,bridge,gels,water,leaf} from './studio-coatings.js';

const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol,JSON.stringify({a,b}));
const amber=gels['shell-glue'];
const filmMass=f=>f.solids+f.solvent;
const system=()=>{
 const world=new MaterialWorld([water,leaf]);
 world.lightning={sites:new Map()};
 world.liquids=new LiquidHeat();
 return {materialWorld:world,world:{gravity:{y:-9.81}},wind:{speed:2,heading:0},waterMaterial:water};
};

test('thermal contact treats an attached fibre and the same cut fibre identically, without wrack flags',()=>{
 const sim=system(),liquids=sim.materialWorld.liquids;
 const a=sample({...leaf,id:'unfamiliar-weave'}),b=sample(),bathA=bath(amber),bathB=bath(amber);
 const field={sites:[a],pairs:[]};
 a.mark=22;a.record={field};
 for(const s of [a,b])s.radius=.05;
 for(const x of [bathA,bathB]){x.radius=.08;x.gelBody={thickness:.03};}
 function soak(s,x){
  for(let i=0;i<120;i++){
   const edges=[],link=(a,b,area)=>edges.push({a,b,area});
   liquids.connect(sim,[s,x],new Map(),link,.125,edges);
   setCoating(s,.125);
  }
 }
 soak(a,bathA);soak(b,bathB);
 const detached=hideBlade({owner:a.record,mark:{id:22}});
 assert.equal(field.sites.length,0);
 const c=Object.assign(sample(),fuelState(detached),{radius:.05});
 assert.notEqual(c.treatment,a.treatment);
 soak(c,bathA);soak(b,bathB);
 dry(c,1800);dry(b,1800);
 assert.ok(c.treatment.shearPa>0);
 assert.deepEqual(c.treatment,b.treatment);
 close(c.mass,b.mass);
 const d=sample({...leaf,porosity:0});
 immerse(d,bath(amber),50);assert.equal(d.treatment,undefined);
 const off=sample();off.radius=.05;off.position.y=.1;
 soak(off,bathA);assert.equal(off.treatment,undefined);
});

test('extractant can remove colour without binder, and binder can set without removing all colour',()=>{
 const clear=sample(),sticky=sample();
 immerse(clear,bath({...amber,binder:0}),50);
 immerse(sticky,bath({...amber,extractant:0}),50);
 dry(clear,1800);dry(sticky,1800);
 assert.ok(clear.treatment.white>.95);
 close(clear.treatment.shearPa,0);
 assert.equal(sticky.treatment.white,undefined);
 assert.ok(sticky.treatment.bleach>.9&&sticky.treatment.shearPa>0);
});

test('dilution limits deposition, and a finite bath cannot coat unlimited fresh surfaces',()=>{
 const thick=treatment(amber,0,1800,0,.0001),thin=treatment(amber,.7,1800,0,.0001);
 assert.ok(thick.force>thin.force&&thin.force>0);
 assert.ok(thin.film.binder<thick.film.binder*.4);
 const b=bath(amber,.01),budget=dissolved(b).binder;
 let transferred=0;
 for(let i=0;i<12;i++){
  const s=sample();s.water=.005;immerse(s,b,50);
  transferred+=s.treatment.binder;
  assert.ok(b.solutes.binder>=0);
 }
 assert.ok(transferred>.9*budget);
 close(transferred+b.solutes.binder,budget);
});

test('soluble mass crosses a liquid contact, while water, enthalpy and dry matter balance',()=>{
 const a=bath(amber),b=bath(),s=sample();
 const energy=()=>[a,b,s].reduce((v,x)=>v+activeMass(x)*x.h,0)+(s.imbibedJ??0);
 const mass=()=>activeMass(a)+activeMass(b)+activeMass(s)+s.water;
 const initial=mass(),before=energy(),binder=dissolved(a).binder;
 const waterBefore=a.bulkWater+b.bulkWater+s.water;
 diffuse(a,b,.01,40);
 assert.ok(b.solutes.binder>0);
 immerse(s,b,50);
 assert.ok(s.treatment.binder>0);
 close(a.bulkWater+b.bulkWater+s.water,waterBefore);
 close(binder,a.solutes.binder+b.solutes.binder+s.treatment.binder);
 close(mass(),initial);close(energy(),before,1e-6);
});

test('drying, a freshwater rinse, drying again and a seawater rinse retain distinct inventories',()=>{
 const s=sample(),b=bath(amber),clean=bath({},.25,295);
 immerse(s,b,50);const f=s.treatment;
 close(f.cured,0);close(f.bond,0);
 dry(s,1800);const strength=f.shearPa,initial=f.binder;
 assert.ok(strength>0&&f.cured>0);
 immerse(s,clean,45);
 close(f.bond,0);assert.ok(f.binder>0&&f.binder<initial);
 close(f.binder+clean.solutes.binder,initial);
 dry(s,1800);
 assert.ok(f.shearPa>0&&f.shearPa<strength);
 s.submerged=true;setCoating(s,10);
 close(f.binder+clean.solutes.binder+f.leached,initial);
 close(f.bond,0);
});

test('cutting or remeshing a treated skin divides all inventories exactly once',()=>{
 const sim=system(),w=sim.materialWorld;
 const s=sample();s.radius=.05;s.wrack={key:'k',index:0};
 immerse(s,bath(amber),50);dry(s,900);
 const initial={...s.treatment},parent={itemIndices:[0],r:.02},child={itemIndices:[1],r:.03};
 w.lightning.sites.set('litter/k/0',s);
 w.liquids.splitWrack(sim,'k',parent,child,.37);
 const other=w.lightning.sites.get('litter/k/1');
 assert.notEqual(parent.treatment,child.treatment);
 for(const k of ['binder','pigment','colourless','faded','solvent','cured']){
  close(child.treatment[k],initial[k]*.37);
  close(parent.treatment[k],initial[k]*.63);
 }
 const pieces=[s,other].map((x,i)=>Object.assign(sample(),{local:new Vector3(i,0,0),area:x.area}));
 s.local=pieces[0].local;other.local=pieces[1].local;
 w.inherit({sites:[s,other]},[{field:{sites:pieces}}]);
 for(const x of pieces)setCoating(x,0);
 close(pieces.reduce((n,x)=>n+x.treatment.binder,0),initial.binder);
 close(pieces.reduce((n,x)=>n+shearCapacity(x.area,x.treatment.shearPa),0),.006*initial.shearPa);
});

test('equal area, equal load under shear, regardless of the number of facets',()=>{
 const one=bridge(.001,1),many=bridge(.001,24),small=bridge(.0005,1);
 close(one.capacity,many.capacity);close(small.capacity*2,one.capacity);
 close(one.a.invMass,many.a.invMass);close(one.b.invMass,many.b.invMass);
 for(const rig of [one,many,small]){
  rig.b.vz=.5;rig.step();
  assert.equal(rig.links.links.length,1);
  rig.force=rig.links.links[0].impulse.z*24;
 }
 close(one.force,many.force);close(small.force*2,one.force);
 for(const rig of [one,many,small]){
  rig.a.vz=0;rig.b.vz=1.2;rig.step();
  assert.equal(rig.links.links.length,0);
 }
});

test('the simultaneous load budget follows the available footprint, with no link count cutoff',()=>{
 const a=piece(0,0,'shell-glue'),links=new GelLinks(),local=new Map([[0,a]]);
 for(let i=1;i<=12;i++){
  const b=piece(i,.1);local.set(i,b);
  links.touch(a,b,null,null,.002);
 }
 links.advance(1/24,local);
 assert.equal(links.links.length,12);
 close(links.links.reduce((n,l)=>n+l.area,0),Math.PI*a.radius**2);
 close(links.links.reduce((n,l)=>n+l.capacity,0),amber.wetShear*Math.PI*a.radius**2);
});

test('rinse weakens a bridge, and a new material can transfer lubricant without a special identifier',t=>{
 const rig=bridge(.001,1);
 rig.b.wet=1;rig.step(.6);
 assert.ok(rig.links.links[0].capacity<rig.capacity*.6);
 gels.experimental={...gels['slick-film']};
 t.after(()=>delete gels.experimental);
 const {a,b,step,links}=bridge(.001,1,'experimental');
 const f=b.film,split=bridge(.001,24,'experimental');
 close(filmMass(f),filmMass(split.b.film));
 close(gripFactor(b),gripFactor(split.b));
 assert.ok(gripFactor(b)<.1);assert.equal(links.links.length,0);
 const balance=()=>1/a.invMass+1/b.invMass+links.out.vapour+links.out.water+links.out.solids;
 close(balance(),.2);
 const dry=f.solids;step(9);
 close(f.solvent,0);close(gripFactor(b),1);
 close(f.solids,dry);close(balance(),.2);
});

test('a heated donor and its moving coating share one mass and enthalpy balance',()=>{
 const sim=system(),a=piece(0,0,'shell-glue'),b=piece(1,.1);
 b.held=false;a.vx=1.2;b.vx=-.5;
 const site=sim.materialWorld.liquids.gel(sim,a),mass=activeMass(site),energy=mass*site.h;
 const momentum=()=>a.vx/a.invMass+b.vx/b.invMass;
 const p=momentum(),binder=site.solutes.binder;
 const links=new GelLinks();links.touch(a,b);
 close(activeMass(site),1/a.invMass);
 close(filmMass(b.film)+activeMass(site),mass);
 close(b.film.energy+activeMass(site)*site.h,energy,1e-8);
 close(b.film.binder+site.solutes.binder,binder);
 close(momentum(),p);
});

test('residual lubricant rehydrates, then flowing water exports the finite coating',()=>{
 const {b,a,step,links}=bridge(.001,1,'slick-film');
 step(9);close(gripFactor(b),1);
 b.wet=1;step(.12);
 assert.ok(gripFactor(b)<.45);
 for(let i=0;i<150;i++)step(.1);
 assert.ok(gripFactor(b)>.999);
 assert.ok(links.out.lubricant>0&&links.out.intake>0);
 close(1/a.invMass+1/b.invMass+links.out.vapour+links.out.water+links.out.solids-links.out.intake,.2);
});

test('saturation suppresses evaporation and wind raises solvent loss at the same humidity',()=>{
 function run(humidity,speed){
  const {links,local,b}=bridge(.001,1,'slick-film');
  const initial=b.film.solvent;
  links.advance(1,local,{shore:{sim:{materialWorld:{air:{humidity}},wind:{speed}}}});
  return initial-b.film.solvent;
 }
 close(run(1,8),0);
 assert.ok(run(.45,9)>run(.45,0));
 assert.ok(run(.45,0)>run(.8,0));
});

test('a stock split leaves independent film loads at equal coverage on both pieces',async()=>{
 const {applyCut}=await import('../src/asset-studio/island-shore/strand-pull.js');
 const {b}=bridge(.001,1,'slick-film');
 const g={id:0,mass:1,indices:[0],itemIndices:[0],film:b.film};
 const e={cx:0,cy:0,cz:0,ax:.1,ay:0,az:0,bx:0,by:.01,bz:0,nx:0,ny:0,nz:.01};
 const tile={groups:[g],items:[{}],ellipsoids:[e]};
 const child=applyCut(tile,{id:0,sides:[[e],[{...e,cx:.2}]],share:.33});
 assert.notEqual(g.film,child.film);
 for(const k of ['area','solids','solvent','binder','lubricant','cured','energy']){
  close(g.film[k]+child.film[k],b.film[k]);
  close(child.film[k],.33*b.film[k]);
 }
 close(gripFactor(g),gripFactor(child));
});

test('wet shear follows the deposited polymer on a new material, and repeat visits to a facet cannot inflate area',t=>{
 gels.dilute={...amber,waterContent:.87};
 t.after(()=>delete gels.dilute);
 const ref=bridge(.001,1),thin=bridge(.001,1,'dilute');
 assert.ok(thin.capacity>0&&thin.capacity<.55*ref.capacity);
 for(let i=0;i<20;i++)thin.links.touch(thin.a,thin.b,null,null,.001,null,0);
 thin.step();
 close(thin.links.links[0].area,.001);
 assert.ok(thin.links.links[0].capacity<.55*ref.capacity);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {AIR_OXYGEN,OXYGEN_ENERGY} from '../src/asset-studio/material-air.js';
import {react,surfaceState} from '../src/asset-studio/material-reactions.js';
import {contactSkin,depositHeat,mineralContact,patchLoads} from '../src/asset-studio/particle-heat.js';
import {MineralSparks} from '../src/asset-studio/island-shore/rock-sparks.js';
import {flashFraction} from '../src/asset-studio/island-shore/rock-contact.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {finishStock,wear,stockFuel} from '../src/asset-studio/island-shore/stock-heat.js';
import {soundFraction,assess,ellipse,composite} from '../src/asset-studio/island-shore/residual-section.js';
import {trials,sample,fibre,wood,defaults} from './studio-particle-heat.js';

const V=(...a)=>new Vector3(...a),near=(a,b,eps=1e-10)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);
function scene(material=fibre){
 const w=new MaterialWorld([material]);
 w.lightning=new LightningHeat({});
 w.fire=new FireDynamics(w);
 const sim={materialWorld:w,matter:{groundHeight:()=>0},wind:{speed:1,heading:0}};
 const mass=.005,area=mass/(material.density*defaults.thin);
 const site=w.fire.admit({key:'litter/a/0',material,position:V(0,.09,0),r:.15,area,mass});
 site.water=mass*defaults.moisture;
 return {sim,w,site,c:w.air.at(site.position)};
}

test('the same heat pulse sees more wood in the twig, wet shavings can dry, and a renamed fibre reacts identically',()=>{
 const [twig,thin,wet,other,noAir]=trials().map(([,r])=>r);
 assert.ok(twig.skin.kg>thin.skin.kg*3);
 near(twig.site.mass,thin.site.mass);
 assert.ok(thin.peakW>0&&thin.totals.burnedKg>0);
 assert.equal(twig.totals.releasedJ,0);
 assert.equal(wet.totals.releasedJ,0);
 assert.deepEqual(thin.totals,other.totals);
 assert.equal(noAir.totals.releasedJ,0);
 assert.ok(noAir.totals.ventedKg>0&&noAir.site.charFuel>0);
 // Neither thickness nor moisture is a binary exclusion.
 assert.ok(sample({depth:.003,energy:.018}).firstW>0);
 assert.ok(sample({water:.38,energy:.025}).firstW>0);
});

test('diffusion, not incident energy, sets the heated mass before reaction',()=>{
 const s=sample({depth:.006,steps:0}).site;
 const skin=t=>contactSkin(s,defaults.footprint,t);
 near(skin(.08).through,2*skin(.02).through);
 s.material={...wood,thermalConductivity:wood.thermalConductivity*4};
 near(skin(.02).through,Math.sqrt(4*wood.thermalConductivity*.08/(wood.density*wood.heatCapacity)));
 assert.equal(sample({seconds:.35}).peakW,0);
 assert.equal(sample({footprint:3e-7}).peakW,0);
 assert.deepEqual(sample({energy:.002}).skin,sample({energy:.01}).skin);
 const tiny=sample({mass:.00001,steps:0}).site;
 near(tiny.mass,.00001);
 assert.ok(contactSkin(tiny,1,10).kg<=tiny.mass);
});

test('mineral contact depends on strength, heat capacity and speed, including for unfamiliar grains',()=>{
 const mineral={...fibre,porosity:.01,yieldStress:4e7,density:2900};
 assert.ok(flashFraction(mineral,5)>0);
 assert.equal(flashFraction(mineral,.2),0);
 assert.equal(flashFraction({...mineral,yieldStress:1e7},5),0);
 assert.equal(flashFraction({...mineral,heatCapacity:6400},5),0);
});

test('a falling spark reaches the upper body once. Step size, flight losses, rebound, misses and water close the work budget',()=>{
 function run(dt){
  const {sim,w,site}=scene();
  const lower={...site,position:V(0,.025,0),key:'lower'};
  w.lightning.sites.set(lower.key,lower);
  const sparks=new MineralSparks(),sea={height:x=>x>1?.18:-1};
  for(const x of [-2,0,2])sparks.eject(V(x,.28,0),V(.06,.1,0),.023);
  const balance=()=>near(sparks.emittedJ,sparks.airborneJ+sparks.flightLossJ+sparks.reboundJ+
    sparks.quenchedJ+sparks.escapedJ+sparks.landedJ);
  for(let t=0;t<1;t+=dt){sparks.advance(dt,sim,sea);balance();}
  assert.equal(sparks.airborne.length,0);
  assert.ok(sparks.flightLossJ>0&&sparks.reboundJ>0&&sparks.landedJ>0);
  near(sparks.quenchedJ,.023);near(sparks.escapedJ,.023);
  assert.ok(!lower.sparkJ);
  near(site.sparkJ,sparks.landedJ);
  const initial={sparkJ:site.sparkJ,hotArea:site.hotArea};
  react(site,w.air,w.air.at(site.position),.125,1,w.fire);
  assert.ok(site.flameW>0);
  return initial;
 }
 const a=run(1/120),b=run(.25);
 near(a.sparkJ,b.sparkJ);near(a.hotArea,b.hotArea);
});

test('a finite fragment cannot overheat a sliver and a resting ember heats the same spot',()=>{
 const {site:s}=scene();
 s.skinDepth=.000003;s.water=0;
 const {incident,transferred,seconds,footprint}=mineralContact(s,.14,0,1);
 const contact=contactSkin(s,footprint,seconds);
 const rise=transferred/(s.material.heatCapacity*contact.kg);
 assert.ok(rise>0&&rise<=1400*(1-transferred/incident)+1e-8);
 depositHeat(s,.001,footprint,seconds,0,true);
 near(s.sparkJ,transferred+.001);near(s.hotArea,contact.area);
});

test('contact energy, substrate, water and oxygen balance through flaming, cooling and starvation',()=>{
 for(const wet of [.04,.38])for(const oxygen of [0,1]){
  const {site:s,w,sim,c}=scene(),fire=w.fire;
  s.water=wet*s.mass;
  c.oxygenUsed=(1-oxygen)*AIR_OXYGEN;
  const before=s.h,water=s.water;
  depositHeat(s,defaults.energy,defaults.footprint,defaults.seconds);
  for(let i=0;i<20;i++){
   fire.prepare(sim);
   react(s,w.air,c,.125,1,fire);
   fire.transfer(sim,[s],.125);
   const t=fire.totals;
   near(t.releasedJ,t.oxygenKg*OXYGEN_ENERGY);
   near(water,s.water+c.water);
   near(s.mass*(1-s.fuel),t.burnedKg+t.ventedKg,1e-14);
   near(defaults.energy+t.releasedJ,(s.h-before)*s.mass+s.sparkJ+c.heat+
    c.water*2.26e6+t.pyrolysisJ+t.escapedJ,1e-8);
  }
 }
});

test('subdivision preserves the excess energy, heated area, age and accessible mass of a partly dried contact',()=>{
 const {w,site:s,sim,c}=scene();
 s.wrack={key:'a',index:0};
 depositHeat(s,defaults.energy,defaults.footprint,defaults.seconds);
 react(s,w.air,c,.125,1,w.fire);
 assert.ok(s.sparkJ>0&&s.dryKg>0);
 const before={...s};
 new LiquidHeat().splitWrack(sim,'a',{itemIndices:[0]},{itemIndices:[1]},.35);
 const cut=w.lightning.sites.get('litter/a/1');
 for(const f of patchLoads)near((s[f]??0)+(cut[f]??0),before[f]??0,1e-14);
 near(cut.areaTime/cut.hotArea,before.areaTime/before.hotArea);
 near(cut.sparkJ/before.sparkJ,.35);
});

test('hydrated tissue loses load capacity as it dries, a stiff frame carries more and char cannot be rehydrated',()=>{
 const m={...fibre,youngModulus:4e7,moisture:.6,density:800};
 const s=surfaceState(m,'tip',V(),.02,.02);
 const section=ellipse(V(),V(.01,0,0),V(0,.01,0),m,1,()=>soundFraction(m,s));
 const ratio=()=>assess(composite([section],V(0,0,1)),V(0,0,3000),V()).ratio;
 const full=ratio();
 s.water*=.5;const half=ratio();
 s.water=0;const dry=ratio();
 assert.ok(full<half&&half<dry&&full<1&&dry>1);
 assert.ok(soundFraction({...m,youngModulus:6e9},s)>soundFraction(m,s));
 s.water=s.mass*m.moisture;near(ratio(),full);
 s.fuel=.8;s.charFuel=.3;
 near(ratio(),2*full);
 near(soundFraction(m,s,.8),.5/.8);
});

test('only the attachment on the dried section separates, stays separated on rewetting and survives replay',()=>{
 const {sim,w,site:s}=scene({...wood,youngModulus:8.4e7,tensileStrength:4.5e6,density:840,moisture:.24});
 const make=()=>{
  const sections=[0,1].map(id=>({id,index:id,mouth:true,mass:s.mass}));
  const g={id:0,indices:[0,1],sections,mass:2*s.mass,manual:{},coral:{sections}};
  return {ellipsoids:sections.map(k=>({section:k.id,polyp:.44})),items:sections.map(()=>({anchor:g})),g};
 };
 const tile=make(),edit={};
 tile.g.coral.attached=true;
 sim.shore={props:{tiles:new Map([['a',tile]]),settledEdits:new Map(),
  _savePose(){this.settledEdits.set('a:0',edit);}}};
 s.stock={key:'a',index:0};
 s.water=s.mass*s.material.moisture;
 for(let i=0;i<40;i++)finishStock(sim,s);
 assert.ok(!tile.ellipsoids[0].severed);
 s.water=0;finishStock(sim,s);
 s.water=.097*s.mass;finishStock(sim,s);
 assert.ok(tile.ellipsoids[0].severed&&!tile.ellipsoids[1].severed&&!tile.g.coral.shed);
 const copy=make();
 wear(copy,copy.g,copy.g.sections[0],...edit.fuel[0]);
 assert.ok(copy.ellipsoids[0].severed&&!copy.ellipsoids[1].severed);
 Object.assign(copy.items[0],{x:0,y:.1,z:0,r:.02,materialId:s.material.id});
 const restored=w.fire.admit(stockFuel(sim,'a',copy,0));
 near(restored.water/restored.mass,.097);
 near(soundFraction(s.material,copy.g.sections[0]),soundFraction(s.material,restored));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {remaining,startDeposits,advanceDeposits,production,stockError,advanceCatchment,openCatchment} from '../src/asset-studio/coastal-deposits.js';
import {exchangeGel,presentLayer} from '../src/asset-studio/island-shore/gel-layers.js';
import {gels} from '../src/asset-studio/island-shore/gels.js';
import {coat,registerGel} from '../src/asset-studio/island-shore/contact-film.js';
import {enthalpyAt,surfaceState} from '../src/asset-studio/material-reactions.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {posedLobe} from '../src/asset-studio/island-shore/prop-contact.js';

const amber='shell-glue',green='slick-film',blue='wrack-gel';
const f={marineLight:.46,waterTempFactor:1,onshoreWindMs:4,waveEnergy:.8,tide:{strandingPulse:.2}};
const activity=production(f,.052,1.02);
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const land=new Wetland(2187);
const key='-1,-2';
function beach(stock=startDeposits(f,activity)){
 const sea={seaLevel:-1,height:()=>-1,flow:()=>({x:0,z:0})};
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
 const ecology={gelStock:stock,jellyStrandings:[]};
 const props=stones.motion.props=Object.assign(Object.create(CoastalPropsView.prototype),{
  ecology,land,visibleItems:[],tiles:new Map(),cuts:new Map(),dynamicGroups:new Map(),settledEdits:new Map(),
  view:{islandShore:true,spectralOptics:true,sea}
 });
 const sync=()=>props.syncDeposits(land,null,stones);
 const load=()=>props._loadTile(key,land);
 const get=(id,cycle=0)=>load().groups.filter(g=>g.deposit?.id===id&&(g.deposit.cycle??0)===cycle);
 function lift(groups){
  for(const g of groups){
   const st={key:key+':'+g.id,g,tile:load(),dx:0,dy:0,dz:0,vx:0,vy:0,vz:0,vPitch:0,vRoll:0};
   stones.carry(g,st);
   st.dy=.35;
  }
  stones.advance(1/24);
  sync();
 }
 return {props,ecology,stock,stones,sync,load,get,lift};
}

test('opening inventory matches a long-running control and finite drift cannot sustain an empty coast',()=>{
 for(const a of [0,.03,1,7]){
  const s=openCatchment(f,a),control=structuredClone(s),bare=openCatchment(f,0);
  for(let i=0;i<2400;i++){
   advanceCatchment(s,.25,f,a);
   advanceCatchment(bare,.25,f,a);
  }
  for(const k of ['precursor','drift','bed']){
   close(control[k],s[k]);close(bare[k],s[k],1e-8);
  }
  close(stockError(s),0);close(stockError(bare),0);
  assert.ok(s.produced<=s.opening+s.inflow);
  const blown=openCatchment({...f,onshoreWindMs:-30},a);
  close(blown.bed,0);
  if(a){
   assert.ok(blown.drift>0&&s.bed>0);
   const storm=openCatchment({...f,waveEnergy:3},a);
   assert.ok(storm.bed<s.bed);
  }
 }
});

test('production and export follow the accepted ecology clock through worker publication and save/restore',()=>{
 const options={shoreGels:true,naturalOrigins:true};
 const e=new CoastalEcologySim(options);
 e.reset(2187,{dayOfYear:220});
 const copy=new CoastalEcologySim(options);
 copy.restore(structuredClone(e.snapshot()));
 const worker=new WildlifeState(),reader=new WildlifeState();
 reader.apply(structuredClone(worker.encode(e)));
 const night={dayOfYear:220,solarHour:0};
 e.step(2,night);copy.step(2,night);
 assert.ok(e.gelStock[amber].produced>0);
 close(e.gelStock[green].produced,0);
 e.step(2,{...night,solarHour:12});copy.step(2,{...night,solarHour:12});
 assert.ok(e.gelStock[green].produced>0);
 assert.deepEqual(copy.gelStock,e.gelStock);
 assert.deepEqual(reader.apply(structuredClone(worker.encode(e))).gelStock,e.gelStock);
 for(const id of [amber,green])close(stockError(e.gelStock[id]),0);
 // Both filter feeding guilds at the food web's empty reserve.
 const produced=e.gelStock[amber].produced;
 e.guilds.coquinaClams=e.guilds.bayScallops=.02;
 e.step(.25,night);
 close(e.gelStock[amber].produced,produced);
 assert.equal(new CoastalEcologySim().gelStock,undefined);
});

test('harvest both beds, revisit and grip the new layer without moving or copying the old one',()=>{
 const {props,stock,stones,sync,get,lift,load}=beach();
 const before=[...get(amber),...get(green)];
 assert.equal(before.length,11);
 const original=before.map(g=>g.mass*stock[g.grain.gel].bed);
 lift(before);
 const ids=before.map(g=>stones.body(g).id);
 for(let i=0;i<4;i++){props.tiles.clear();load();sync();}
 assert.equal(stones.local.size,11);
 assert.equal(get(amber,1).length,0);
 for(let i=0;i<24;i++){advanceDeposits(stock,.25,f,.052,1.02);sync();}
 const after=[...get(amber,1),...get(green,1)];
 assert.equal(after.length,11);
 const total=stones.local.size;
 for(let i=0;i<5;i++){props.tiles.clear();load();sync();}
 assert.equal(stones.local.size,total);
 for(const g of after){
  const i=before.findIndex(a=>a.x===g.x&&a.z===g.z);
  const b=stones.body(g),old=stones.local.get(ids[i]),s=stock[b.gel];
  assert.ok(old.held&&!b.held&&old.mat!==b.mat);
  close(1/old.invMass,original[i]);
  close(1/b.invMass,original[i]*(1-Math.exp(-s.loss)));
  assert.equal(stones.body(load().groups[g.id]),b);
 }
 const g=get(amber,1).find(g=>g.matCenter);
 props.grainPose(g,load(),land);
 const e=posedLobe(load().ellipsoids[g.indices[0]],0,{});
 close(Math.hypot(e.nx,e.ny,e.nz),.54*stones.body(g).thickness);
 const p=new Vector3(e.cx,e.cy,e.cz);
 assert.equal(props.pick(new Ray(p.clone().add(new Vector3(0,.05,0)),new Vector3(0,-1,0)),null,true).materialId,amber);
 assert.ok(props.beginGrab(p,.005,g));
 assert.ok(stones.body(g).held);
});

test('local depletion, skipped publications and late discovery agree through wind and producer changes',()=>{
 const resident=beach(),away=beach(),late=beach();
 for(const run of [resident,away]){
  const patch=run.get(amber);
  for(const g of patch)run.stones.track(g,key);
  run.lift([patch[0]]);
 }
 away.props.tiles.clear();
 const reference=coastalPropsForTile(land,-1,-2,undefined,true,true).groups.find(g=>g.deposit?.id===amber).mass;
 for(let i=0;i<384;i++){
  const weather={...f,onshoreWindMs:i>150?5:-12,waveEnergy:i<20?2:.65};
  for(const r of [resident,away,late])advanceDeposits(r.stock,.25,weather,i>80?.06:0,0);
  resident.sync();
 }
 assert.equal(away.props.tiles.size,0);
 assert.equal(late.stones.local.size,0);
 away.sync();
 const atHome=resident.get(amber),returning=away.get(amber),discovered=late.get(amber);
 assert.equal(away.get(amber,1).length,1);
 assert.equal(resident.get(amber,1).length,1);
 for(let j=1;j<atHome.length;j++){
  const a=resident.stones.body(atHome[j]),b=away.stones.body(returning[j]);
  const g=discovered[j],tile=late.load();
  late.props.grainPose(g,tile,land);
  const shape=posedLobe(tile.ellipsoids[g.indices[0]],0,{});
  close(Math.hypot(shape.nx,shape.ny,shape.nz),.54*a.thickness);
  const c=late.stones.track(g,key);
  close(1/a.invMass,1/b.invMass);close(1/a.invMass,1/c.invMass);close(a.thickness,c.thickness);
 }
 const a=resident.stones.body(resident.get(amber,1)[0]),b=away.stones.body(away.get(amber,1)[0]);
 close(1/a.invMass,1/b.invMass);
 assert.ok(a.thickness>0&&a.thickness<late.stones.track(discovered[0],key).thickness);
 // A second clearing starts a fresh deficit, without erasing either old body.
 const piece=resident.get(amber,1)[0],kept=1/a.invMass;
 resident.lift([piece]);
 const before=structuredClone(resident.stock[amber]);
 for(let i=0;i<44;i++)advanceDeposits(resident.stock,.25,f,.04,1);
 resident.sync();
 const c=resident.stones.body(resident.get(amber,2)[0]);
 assert.notEqual(c,a);
 close(1/a.invMass,kept);
 const s=resident.stock[amber];
 close(1/c.invMass,reference*(s.bed-before.bed*Math.exp(before.loss-s.loss)));
});

test('a sterile tile cannot replenish, residual drift arrives once and the trace becomes ungraspable',()=>{
 const bare=beach(startDeposits(f,production(f,0,0))),spent=beach(),fed=beach();
 const original=spent.get(amber),g=bare.get(amber)[0];
 assert.equal(presentLayer(g,bare.ecology,bare.stones),false);
 const empty=bare.stones.track(g,key);
 assert.ok(empty.dormant);
 for(const r of [spent,fed])r.lift([...r.get(amber),...r.get(green)]);
 for(let i=0;i<960;i++){
  for(const r of [spent,bare,fed]){
   advanceDeposits(r.stock,.25,f,r===fed?.052:0,0);
   if(i%12===11){r.props.tiles.clear();r.sync();}
  }
  if(i===23){
   assert.ok(spent.get(amber,1).length);
   assert.ok(spent.stock[amber].drift<fed.stock[amber].drift);
  }
 }
 assert.equal(empty.invMass,0);
 for(const r of [spent,fed]){
  for(const id of [amber,green]){
   const patch=r.get(id,1);
   assert.ok(patch.length);
   for(const p of patch)assert.equal(presentLayer(p,r.ecology,r.stones),r===fed&&id===amber);
   close(stockError(r.stock[id]),0);
  }
 }
 for(const p of original)assert.ok(spent.stones.body(p).held);
 for(const site of spent.stones.layers.sites)close(site.opening+site.added-site.removed,1/site.b.invMass);
 for(let i=0;i<100;i++)advanceDeposits(bare.stock,.25,f,.052,1.02);
 bare.sync();
 assert.ok(!empty.dormant&&Number.isFinite(empty.invMass));
 close(1/empty.invMass,g.mass*bare.stock[amber].bed);
});

test('a spent bell has no regrowth, a later paid arrival at exactly the same place has its own age and body',()=>{
 const {props,stones,sync,ecology,stock}=beach();
 const arrival={x:0,z:0,speciesId:'moon-jelly',size:.1,yaw:0,serial:1,share:.5,loss:0};
 ecology.jellyStrandings.push(arrival);
 for(let i=0;i<8;i++)advanceDeposits(stock,.25,f,.1,2);
 sync();
 const centers=()=>props._loadTile('0,0',land).groups.filter(g=>g.matCenter&&g.deposit?.serial);
 const [old]=centers();
 close(1/stones.body(old).invMass,old.mass*.5*Math.exp(-stock[blue].loss));
 for(let i=0;i<880;i++)advanceDeposits(stock,.25,f,.1,2);
 sync();
 assert.ok(stones.body(old).dormant);
 assert.equal(centers().length,1);
 ecology.jellyStrandings.push({...arrival,serial:2,share:1,loss:stock[blue].loss});
 sync();
 props.tiles.clear();props.lastStranding=0;sync();
 const [first,next]=centers();
 assert.equal(centers().length,2);
 assert.equal(stones.body(first),stones.body(old));
 assert.notEqual(stones.body(next),stones.body(old));
 close(1/stones.body(next).invMass,next.mass);
 const oldTide={id:blue,h:.03};
 assert.equal(remaining(oldTide,stock),Math.exp(-stock[blue].loss));
 assert.ok(!presentLayer({deposit:oldTide},ecology));
});

test('coating transfer, weathering and fresh deposition mix surviving solvent, solutes and heat',()=>{
 const {stones,get}=beach();
 const g=get(amber)[0],b=stones.track(g,key);
 const water=seedLibrary().materials.find(m=>m.id==='water'),m={...water,...gels[amber],heatCapacity:3400};
 const kg=1/b.invMass,t=surfaceState(m,'test',new Vector3(),.02,kg);
 t.originalMass=t.mass;t.h=enthalpyAt(m,348);registerGel(b,t);
 const film=coat(b,m,{},.012),prior=1/b.invMass;
 close(prior+film.solvent+film.solids,kg);
 const h=t.h,c=b.solutes.binder,w=b.bulkWater,add=.007;
 exchangeGel(b,.58,add);
 close(t.mass,prior*.58+add);
 close(t.mass,1/b.invMass);close(b.bulkWater,.58*w+add*m.waterContent);
 close(b.solutes.binder,c*.58+add*(1-m.waterContent)*m.binder);
 close(t.h*t.mass,h*prior*.58+enthalpyAt(m,m.initialTemperature)*add,1e-8);
 close(b.thickness/g.grain.thickness,t.mass/g.mass);
});

test('the four-day opening coast and two more weeks of undisturbed tides have comparable stocks at the same solar hour',()=>{
 const e=new CoastalEcologySim({shoreGels:true,naturalOrigins:true,briefSquid:true,barrierWildlife:true,sketchWildlife:true});
 const climate=land.climate;
 e.reset(land.seed,climate);
 const opening=structuredClone(e.gelStock);
 for(let i=0;i<336;i++){
  const h=climate.solarHour+i+.5;
  e.step(1,{...climate,solarHour:h%24,dayOfYear:climate.dayOfYear+Math.floor(h/24)});
 }
 for(const id of [amber,green]){
  const s=e.gelStock[id];
  close(stockError(s),0);
  assert.ok(s.decayed>0&&s.washed>0&&s.landed>0&&s.exported>0&&s.produced>0);
  assert.ok(Math.abs(s.bed/opening[id].bed-1)<.12);
 }
});

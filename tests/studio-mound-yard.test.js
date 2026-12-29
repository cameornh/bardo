import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Ray,Scene,Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {regionalProfile} from '../src/asset-studio/coastal-morphology.js';
import {district,fillSurface,moundView,sitesNear} from '../src/asset-studio/island-shore/mound-survey.js';
import {houseLots,hutStock,sweepHuts} from '../src/asset-studio/island-shore/mound-huts.js';
import {yardLayout} from '../src/asset-studio/island-shore/mound-yard.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {sweepCases} from '../src/asset-studio/island-shore/case-contact.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {react} from '../src/asset-studio/material-reactions.js';

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
function coast(seed){
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 const [x,,z]=moundView(land).target;
 return {land,sites:sitesNear(land,x,z,230)};
}

test('broad and round platforms, terrace breaks and clear approaches across the coast',()=>{
 let halls=0,small=0,courts=0,steps=0,plain=0,inside=0,out=0,empty=0,wide=0,narrow=0;
 for(let n=0;n<96;n++){
  const profile=regionalProfile(n);
  for(let i=-16;i<16;i++)for(const s of district(profile,i)){
   const site={...s,x:0,z:0},lots=houseLots(site),pads=yardLayout(site);
   assert.ok(lots.length>=1&&lots.length<=4);
   if(lots.length>1)courts++;
   for(const h of lots){
    if(h.length>11)halls++;
    if(h.length<4)small++;
    assert.ok(h.length>3&&h.depth>2.6&&h.eave>2.2&&h.door>.76);
    for(const q of lots)if(q!==h)assert.ok(Math.hypot(q.x-h.x,q.z-h.z)>h.length+q.length);
   }
   assert.deepEqual(yardLayout(site),pads);
   if(!pads.length)empty++;
   for(const pad of pads)if(pad.kind==='hearth')pad.indoor?inside++:out++;
   const along=u=>fillSurface(profile,s.a-s.hand*u,s.b);
   near(along(s.r+s.extension-1),s.h);
   // Measure the actual widths on the uncut side of isolated fills.
   if(district(profile,i).length===1){
    const apron=s.r+s.extension+s.width+(s.h-.88)/.59;
    near(along(apron),.88);
    if(apron<41)narrow++;
    if(apron>60)wide++;
   }
   if(s.width>3){
    // Check across the inland face. A neighbour's apron can cover
    // part of the alongshore bench where two fills meet.
    const mid=s.r+s.step+s.width/2;
    for(const d of [-.45,.45])near(fillSurface(profile,s.a,s.b+mid+d),s.h-.59*s.step);
    steps++;
   }else if(!s.width)plain++;
   const ramp=t=>fillSurface(profile,s.a+s.hand*t*.86,s.b-s.r-t*.51);
   for(let t=1;t<=36;t++){
    const drop=ramp(t-1)-ramp(t);
    assert.ok(drop>=-1e-6&&drop<.31);
   }
  }
 }
 assert.ok(Math.min(halls,small,courts,steps,plain,inside,out)>45&&empty&&wide&&narrow);
});

test('smaller frames keep the entrance clear, with the same foundations at both drawing distances',()=>{
 let checked=0;
 for(const seed of [17,33,10,2187,4,18,34,87,44,8,19,22,63,20,45]){
  const {land,sites}=coast(seed);
  for(const s of sites){
   for(const h of houseLots(s)){
    const at=d=>new Vector3(h.x-d*Math.sin(h.angle),h.h+1.62,h.z+d*Math.cos(h.angle));
    for(const side of [-1,1]){
     assert.equal(sweepHuts(land,at(side*(h.depth+1.15)),at(side*(h.depth-h.overhang-1.05)),1.62,1.7,.118),false);
     checked++;
    }
   }
   const peak=coarse=>hutStock(s,coarse).reduce((v,e)=>Math.max(e.cy,v),0);
   near(peak(true),peak(false),.56);
   for(const pad of yardLayout(s)){
    for(let j=0;j<12;j++)near(land.height(pad.x+pad.r*Math.cos(j),pad.z+pad.r*Math.sin(j)),s.h);
   }
  }
 }
 assert.ok(checked>100);
});

function household(t){
 const {land,sites:[site]}=coast(17);
 const lib=seedLibrary();
 installCoastalMaterials(lib,true);
 const w=new MaterialWorld(lib.materials);
 w.fire=new FireDynamics(w);w.liquids=new LiquidHeat();
 w.lightning=new LightningHeat({fuelWetness:0,rainRateMmHr:0});
 const sand={version:0,offset:()=>0,height:(x,z)=>land.height(x,z)};
 const sea={seaLevel:0,time:0,height:()=>0,flow:()=>new Vector3(),pools:{get:()=>null}};
 const stones=sea.stones=new RollingStones(sea,sand.height,0,0);
 const sim={time:0,wind:{speed:1,heading:0},world:{gravity:new Vector3(0,-9.81,0)},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)},materialWorld:w,pondSea:sea,shore:{land,stones}};
 const props=sim.shore.props=new CoastalPropsView({scene:new Scene(),library:lib,sea,uniforms:{},liveStudio:true,
  islandShore:{},sketchWildlife:true,spectralOptics:true,activePhysics:sim},'');
 props.land=land;props.sand=sand;
 t.after(()=>props.dispose());
 const key=Math.floor(site.x/REED_TILE)+','+Math.floor(site.z/REED_TILE);
 const tile=props._loadTile(key,land,sand);
 const find=label=>tile.items.find(p=>p.label===label).anchor;
 return {props,land,sand,sea,w,sim,site,stones,key,tile,find};
}

test('a household is independent of tile order, detail and saved edits, and absent in archived scenes',t=>{
 const {props,land,sand,site,key,tile}=household(t);
 const [x,z]=key.split(',').map(Number);
 const inventory=a=>a.items.map(p=>[p.label,p.materialId,p.x,p.y,p.z,p.anchor.mass,p.anchor.indices.length]);
 assert.ok(tile.items.length>12&&tile.groups.every(g=>!g.fixed&&g.mass>0));
 const before=inventory(tile);
 props.tiles.clear();
 for(let i=-96;i<96;i++)district(land.coastProfile,i);
 hutStock(site,true);
 assert.deepEqual(inventory(props._loadTile(key,land,sand)),before);
 assert.deepEqual(inventory(coastalPropsForTile(coast(17).land,x,z,null,true,true,true)),before);
 for(const live of [false,true]){
  const old=new Wetland(17,undefined,null,1);
  assert.ok(!coastalPropsForTile(old,x,z,null,true,live).groups.some(g=>g.walls));
 }
});

test('thin objects can enter hollow vessels and hit the bottom while a larger object meets the lip',t=>{
 const {stones,find,key}=household(t);
 for(const name of ['Wooden bowl','Wooden cup','Woven basket']){
  const g=find(name),body=stones.track(g,key);
  near(1/body.invMass,g.mass);
  const cast=r=>sweepCases({radius:r,thickness:2*r,invMass:1,wx:0,wy:0,wz:0,rotation:new Quaternion(),
   px:0,pz:0,lift:1,floor:0,vx:0,vy:0,vz:0,slopeX:0,slopeZ:0},
   body,new Vector3(0,1-r,0),new Vector3(0,-1,0),1);
  const small=cast(.01),large=cast(g.grain.length*.65);
  assert.ok(small&&large);
  near(1-small.time,.01+g.walls[0].cy-g.baseH+g.walls[0].ny,.001);
  assert.ok(1-large.time>g.grain.thickness);
 }
});

test('a direct grab takes only one vessel and dropping it preserves height and momentum',t=>{
 const {props,stones,find,sea,sand,land,key,tile}=household(t);
 for(const name of ['Wooden bowl','Wooden cup','Woven basket']){
  const g=find(name),down=new Vector3(0,-1,0),p=new Vector3(g.x,g.baseH+1,g.z);
  const hit=props.pick(new Ray(p,down),null,true);
  assert.equal(hit?.propLabel,name);
  assert.equal(props.beginGrab(hit.point,.04,g),1);
  const st=props.hand[0].st;
  props.moveGrab(hit.point.clone().add(new Vector3(1,.8,0)));
  st.vx=.3;
  props.endGrab();
  const s=stones.body(g);
  assert.ok(!s.held&&s.caseReach>0);
  near(s.lift,.8);near(s.vx,.3);
  sea.time+=1/30;stones.advance(1/30);
  assert.ok(s.vy<0&&s.lift>.74&&s.lift<.8);
  const copy=coastalPropsForTile(land,...key.split(',').map(Number),null,true,true,true);
  assert.equal(stones.track(copy.groups[g.id],key),s);
  assert.equal(tile.groups[g.id],g);
  props.stepDynamic(1/30,land,sand);
 }
});

test('cold hearth wood only burns after receiving heat, consuming its own stock',t=>{
 const {sim,w,find,tile}=household(t);
 const g=find('Firewood'),e=tile.ellipsoids[g.indices[0]],mass=g.mass;
 const site=w.target(sim,{propGroup:g,point:new Vector3(e.cx,e.cy,e.cz)});
 function tick(count){
  for(let i=0;i<count;i++){
   sim.time+=.125;
   w.lightning.update(sim,[],.125);
   const rate=react(site,w.air,w.air.at(site.position),.125,1,w.fire);
   w.liquids.finish(sim,site,rate,.125);w.air.advance(.125,sim.wind);
  }
 }
 tick(12);
 assert.equal(site.fuel,1);assert.equal(site.flameW,0);
 assert.ok(w.apply(site,'bulkHeat',1.2));
 tick(40);
 assert.ok(site.flameW>0&&site.fuel<1&&g.mass<mass);
 sim.pondSea.height=()=>g.baseH+1;
 tick(2);
 assert.equal(site.flameW,0);
});

test('a hot vessel keeps its heat at its released height and loses contact material as it burns',t=>{
 const {sim,w,find,props,stones,land,sand,key,tile}=household(t);
 const g=find('Woven basket'),origin=tile.items[g.itemIndices[0]],mass=g.mass;
 const p=new Vector3(origin.x,origin.y,origin.z);
 const site=w.target(sim,{propGroup:g,point:p});
 assert.ok(site?.stock);
 const hit=props.pick(new Ray(p.clone().add(new Vector3(0,1,0)),new Vector3(0,-1,0)),null,true);
 assert.equal(props.beginGrab(hit.point,.04,g),1);
 props.moveGrab(hit.point.clone().add(new Vector3(.3,.8,0)));
 props.endGrab();
 const body=stones.body(g),radius=g.walls[0].ny;
 props.stepDynamic(1/60,land,sand);
 w.lightning.update(sim,[],.125);
 near(site.position.y,p.y+.8);
 near(site.position.x,p.x+.3);
 g.shift=.12; // Only the rendered terrain changed.
 body.rotation.setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
 w.lightning.update(sim,[],.125);
 const base=g.walls[0];
 near(site.position.x,base.cx-(origin.y-base.cy));
 body.rotation.identity();
 w.lightning.update(sim,[],.125);
 near(site.position.y,p.y+.8);
 g.shift=0;
 assert.ok(w.apply(site,'bulkHeat',1.2));
 for(let i=0;i<25;i++){
  const rate=react(site,w.air,w.air.at(site.position),.125,1,w.fire);
  w.liquids.finish(sim,site,rate,.125);
  w.air.advance(.125,sim.wind);
 }
 assert.ok(g.mass<mass&&g.mass>0&&g.walls[0].ny<radius);
 near(1/body.invMass,g.mass);near(g.mass,mass*site.fuel);
 assert.equal(g.manual.sleeping,true);
 const state=props.settledEdits.get(key+':'+g.id);
 near(state.fuel[0][0],site.fuel);
 const copy=coastalPropsForTile(land,...key.split(',').map(Number),null,true,true,true);
 props.dynamicGroups.clear();
 const saved=copy.groups[g.id];
 props._activateGroup(key,copy,saved);
 near(saved.mass,g.mass);
 near(saved.walls[0].ny,g.walls[0].ny);
 site.fuel=site.charFuel=0;
 w.liquids.finish(sim,site,0,.125);
 assert.ok(g.spent&&body.dormant);
});

test('the dry summit inventory is already at rest even after surf has moved the shingle',t=>{
 const {stones,sea,key,tile,site}=household(t);
 for(const p of stones.profiles){p.travel=.45;p.speed=.21;p.rolled=.1;}
 const groups=tile.groups.filter(g=>g.grain);
 assert.ok(groups.some(g=>g.walls)&&groups.some(g=>g.grain.stone));
 const bodies=groups.map(g=>stones.track(g,key));
 for(let i=0;i<600;i++){
  sea.time+=1/60;
  stones.advance(1/60);
 }
 for(const [i,b] of bodies.entries()){
  near(b.px,groups[i].x,.001);near(b.pz,groups[i].z,.001);
  near(b.floor+b.lift,site.h,.001);
  near(b.speed,0,.001);
 }
});

test('each stone and billet can be picked out of the hearth without carrying the ring',t=>{
 const {props,find,tile}=household(t);
 for(const name of ['Firewood','Hearth stone']){
  const g=find(name),p=new Vector3(g.x,g.baseH+1,g.z);
  const hit=props.pick(new Ray(p,new Vector3(0,-1,0)),null,true);
  assert.equal(hit?.propLabel,name);
  const steady=tile.groups.find(a=>a!==g&&a.timber);
  const neighbor=tile.ellipsoids[steady.indices[0]],before=neighbor.cy;
  assert.equal(props.beginGrab(hit.point,.026,g),1);
  const st=props.hand[0].st;
  props.moveGrab(hit.point.clone().add(new Vector3(0,.62,0)));
  assert.ok(st.held);near(st.dy,.62);
  near(neighbor.cy,before);
  props.endGrab();
  assert.ok(!st.held);
 }
});

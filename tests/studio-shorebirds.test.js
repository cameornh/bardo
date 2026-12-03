import test from 'node:test';
import assert from 'node:assert/strict';
import {birdAnatomy,featherGrowth} from '../src/asset-studio/shorebird-form.js';
import {growNestling,walkChick} from '../src/asset-studio/shorebird-brood.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const land={height:(x,z)=>.05*x+.02*z};
function bird(day=23){
 const parent={x:0,z:0,len:.39,width:.11,height:.095,wingSpan:1.02,satiation:.85,alive:true};
 const a={speciesId:'laughing-gull',id:1,natalIndex:0,natalSite:{x:0,z:0,start:128,parent,
  plan:{hatch:.075,grown:.30,young:43}},x:0,y:.04,z:0,yaw:0,satiation:1,phase:0};
 growNestling(a,day);createBipedRig(a,land);growNestling(a,day);return a;
}
test('feet take turns bearing weight through a 170-degree turn on sloping sand',()=>{
 const a=bird();Object.assign(a,{bout:'exploring',boutX:-1,boutZ:.18,boutTime:10});
 const lifts=new Set();let maxTurn=0;
 for(let i=0;i<128;i++){
  const before=a.yaw;
  walkChick(a,1/60,land,i/60,null);
  maxTurn=Math.max(maxTurn,Math.abs(Math.atan2(Math.sin(a.yaw-before),Math.cos(a.yaw-before))));
  assert.ok(a.bipedRig.supportCount>=1);
  for(const leg of a.bipedRig.legs)if(leg.inSwing&&leg.footY-land.height(leg.footX,leg.footZ)>.008)lifts.add(leg.side);
 }
 assert.deepEqual(lifts,new Set([-1,1]));
 assert.ok(a.x<-.15&&a.yaw>2.5);
 assert.ok(maxTurn<4/60);
});
test('an attending parent feeds a hungry chick, an empty parent cannot, and an alarm interrupts feeding',()=>{
 const a=bird(),adult=a.natalSite.parent;
 a.satiation=.23;const initial=adult.satiation;
 for(let i=0;i<60;i++)walkChick(a,1/60,land,i/60,null);
 assert.equal(a.state,'begging');assert.ok(a.begPose>.3&&a.satiation>.32&&adult.satiation<initial);
 for(let i=0;i<34;i++)walkChick(a,1/60,land,1+i/60,null,.75);
 assert.equal(a.state,'crouching');assert.ok(a.sitPose>.9);
 adult.satiation=0;a.fear=0;a.satiation=.12;
 for(let i=0;i<245;i++)walkChick(a,1/60,land,2+i/60,null);
 assert.ok(a.satiation<=.12&&a.askAgainAt>6);
});
test('older broods independently explore, peck, preen, rest and exercise',()=>{
 const a=bird(35),states=new Set();a.natalSite.parent.x=100;
 for(let i=0;i<6000;i++){
  walkChick(a,1/30,land,i/30,null);states.add(a.state);
 }
 for(const name of ['exploring','pecking','resting','preening','exercising'])assert.ok(states.has(name),name);
});
test('feather regions develop in order, wing length continues growing past first flight',()=>{
 const a=bird(0);
 for(const id of ['laughing-gull','royal-tern']){
  let prev=birdAnatomy(id,0);
  for(let d=.25;d<=58;d+=.25){
   const p=birdAnatomy(id,d);
   for(const key of ['wing','tail','face','body'])assert.ok(p[key]>=prev[key]&&p[key]-prev[key]<.025);
   prev=p;
  }
 }
 const early=featherGrowth(12);assert.ok(early.wing>0&&early.tail===0&&early.face===0);
 growNestling(a,43);const fledgingSpan=a.wingSpan;growNestling(a,60);
 assert.ok(fledgingSpan/a.wingSpan>.77&&fledgingSpan/a.wingSpan<.87);
});
test('one beach resident hatches from its own shell and grows through fledging across calendar changes',()=>{
 const habitat=new Wetland(2187),sim=new CoastalFaunaSim(2187);sim.spawn(habitat);
 const site=[...sim.sectorRecords.values()].flatMap(s=>s.nurseries).find(s=>s.parent.speciesId==='laughing-gull');
 const date=site.start+site.plan.eggs;
 const setDay=day=>{habitat.setClimate({...habitat.climate,dayOfYear:day});sim.syncCalendar();};
 setDay(date-1);setDay(date);
 const a=site.children[0],id=a.id;
 assert.equal(a.x,site.clutch[0][0]);assert.ok(a.hatchProgress===0);
 for(let i=0;i<72;i++)walkChick(a,1/30,habitat,i/30,null);
 assert.equal(a.hatchProgress,1);
 setDay(date+site.plan.young+.3);
 const start=a.plumageAge;sim.step(.03,habitat);
 assert.ok(a.plumageAge>start&&a.plumageAge<a.targetAge);
 assert.equal(site.children[0].id,id);assert.equal(a.lifeStage,'juvenile');
});

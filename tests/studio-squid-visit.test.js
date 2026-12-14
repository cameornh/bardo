import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceSurveyCalendar,seekSquidVisit} from '../src/asset-studio/squid-visit.js';
import {advanceMigration} from '../src/asset-studio/coastal-migration.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {resolveSurveyedSquid} from '../src/asset-studio/gulf-visitors.js';

test('seeking across an absence reaches the same visit and food balances as waiting',async()=>{
 const ecology=new CoastalEcologySim({briefSquid:true}),waiting=new CoastalEcologySim({briefSquid:true});
 const route=ecology.migration['brief-squid'],forcing={season:{day:155},waterTempC:26};
 const advance=(world,h)=>{for(let t=0;t<h;t+=.25)advanceMigration(world,.25,forcing);};
 while(route.mass){advance(ecology,.25);advance(waiting,.25);}
 const visit=route.visits,rest=route.rest;
 const result=await seekSquidVisit({ecology,seenVisit:visit,locate:()=>true,advance:h=>advance(ecology,h),cancelled:()=>false,progress(){}});
 advance(waiting,result.hours);
 assert.equal(result.visit,visit+1);
 assert.ok(result.hours>=rest && result.hours<rest+.25);
 assert.deepEqual(ecology.migration,waiting.migration);
 assert.deepEqual(ecology.guilds,waiting.guilds);
 const current=await seekSquidVisit({ecology,seenVisit:0,locate:()=>true,advance:assert.fail,cancelled:()=>false});
 assert.equal(current.hours,0);
});

test('the camera selects a funded squid from a real Gulf sector and leaves catches spent',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim({briefSquid:true}),sim=new CoastalFaunaSim(2187);
 sim.spectralWildlife=true;
 const [x,,z]=land.transectViewpoints().nearshore.target,origin={x,z};
 sim.ensureSectorsAround(x,z,land);
 sim.ecology=eco;
 const cohort=eco.migration['brief-squid'],opening=[cohort.mass,cohort.imports,cohort.visits];
 const animal=sim.surveySquidPassage(origin,land,{seaLevel:0});
 assert.ok(animal?.presence*animal?.visibility>=.15);
 assert.ok([...sim.sectorRecords.values()].some(r=>r.squid?.includes(animal)));
 assert.deepEqual([cohort.mass,cohort.imports,cohort.visits],opening);
 animal.consumedVisit=cohort.visits;animal.presence=0;
 assert.equal(resolveSurveyedSquid(animal,eco,0,-1),false);
 assert.notEqual(sim.surveySquidPassage(origin,land,{seaLevel:0}),animal);
 assert.equal(animal.presence,0);
});

test('a cancelled winter search retains elapsed time, crosses New Year and cannot frame an absent visit',async()=>{
 const climate={dayOfYear:365,solarHour:22.5,moonOffsetDeg:12};
 const ecology={season:{day:365},migration:{'brief-squid':{mass:0,visits:1,rest:0}}};
 const result=await seekSquidVisit({ecology,seenVisit:0,locate:assert.fail,progress(){},
  advance:h=>{advanceSurveyCalendar(climate,h);ecology.season.day=climate.dayOfYear;},
  cancelled:()=>climate.dayOfYear===1});
 assert.equal(result.cancelled,true);assert.equal(result.hours,4);
 assert.deepEqual(climate,{dayOfYear:1,solarHour:2.5,lunarHours:8762.5,moonOffsetDeg:12});
 const carry=advanceSurveyCalendar(climate,6,.875);
 assert.equal(carry,.125);assert.equal(climate.dayOfYear,2);assert.equal(climate.solarHour,8.5);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {meadow,seaWhip} from '../src/asset-studio/coastal-benthos.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {briefSquidSurvey} from '../src/asset-studio/coastal-migration.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

test('live flat leaves meet at each joint and retain species-specific widths and tips',()=>{
 const widths=[];
 for(const species of ['shoal','turtle']){
  const habitat={cover:.8,shoal:0,manatee:0,turtle:0,[species]:1},strokes=[];
  meadow({height:()=>-1},0,0,0,habitat,randomSequence(2187),(...s)=>strokes.push(s),true);
  const blades=strokes.filter(s=>s[9]);
  widths.push(Math.max(...blades.map(s=>Math.hypot(...s[3].slice(3,6))*2)));
  let last;
  for(const [x,y,z,axes,,,,root,,flag] of blades){
   const from=[x-axes[0],y-axes[1],z-axes[2]],expected=last??root;
   assert.ok(Math.hypot(...from.map((c,k)=>c-expected[k]))<1e-8);
   assert.ok(flag===4||flag===(species==='shoal'?6:5));
   last=flag===4?[x+axes[0],y+axes[1],z+axes[2]]:null;
  }
  assert.equal(last,null);
 }
 assert.ok(widths[0]>.001 && widths[0]<.003 && widths[1]>3*widths[0]);
});

test('live whips are rooted, have long slender rods and stay below the water surface',()=>{
 const root=[1,-.8,4],strokes=[];
 const colony=seaWhip(root,.7,.2,()=>.73,(...s)=>strokes.push(s),true);
 assert.equal(colony.stage,'established');
 const branches=strokes.filter(s=>s[6]>5);
 assert.ok(branches.length>=18);
 assert.ok(Math.min(...branches.map(s=>s[1]-Math.abs(s[3][1])/(2*.58)))<=root[1]+1e-6);
 assert.ok(branches.every(s=>s[1]+Math.abs(s[3][1])<0 && Math.hypot(...s[3].slice(3,6))<.003));
 assert.ok(strokes.some(s=>s[6]===5),'expanded calyces');
});

test('squid transect describes absence and only frames a visible member of the current visit',()=>{
 const cohort={mass:0,visits:2,rest:0};
 const eco={migration:{'brief-squid':cohort},season:{day:30},waterTempC:24,guilds:{baitfish:.7}};
 assert.match(briefSquidSurvey(eco),/day 65 to 330/);
 eco.season.day=155;eco.waterTempC=15;assert.match(briefSquidSurvey(eco),/17 °C/);
 eco.waterTempC=24;cohort.rest=31.2;assert.match(briefSquidSurvey(eco),/32 ecological hours/);
 cohort.rest=0;eco.guilds.baitfish=.09;assert.match(briefSquidSurvey(eco),/baitfish/);
 const a={speciesId:'brief-squid',x:0,z:0,y:-.7,yaw:1,size:.06,visibility:1,presence:1,visit:2};
 const sim={ecology:eco,sectorRecords:new Map([[0,{squid:[a]}]])};
 const view=()=>smallWildlifeView(sim,{height:()=>-1},'squid',{x:0,z:0});
 assert.equal(view(),null);
 cohort.mass=.015;assert.deepEqual(view().target,[0,-.7,0]);
 for(const change of [{presence:undefined},{consumedVisit:2},{visit:1}]){
  Object.assign(a,{presence:1,consumedVisit:0,visit:2},change);assert.equal(view(),null);
 }
});

import {strict as assert} from 'node:assert';
import test from 'node:test';
import {WindSea,SpectralBand} from '../src/asset-studio/ocean.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';
import {ShoreBreak,SURF_STEP} from '../src/asset-studio/shore-break.js';
import {ShoreBreakView} from '../src/asset-studio/shore-break-view.js';
import {wickingHeight} from '../src/asset-studio/island-shore/timber-surface.js';
import {setAntialias} from '../src/asset-studio/beach-antialias.js';
import {performanceControls} from '../src/asset-studio/performance-controls.js';

test('incoming wind components reconstruct the Fourier phase and exclude outgoing waves',()=>{
 const band=new SpectralBand({angle:Math.PI/2,metres:32,hz:20});
 band.speed=5;
 // Two conjugate coefficients travelling along local +x, i.e. world +z.
 band.modes=[{a:.08,phase:.7,omega:-1.12,index:3,mirror:29}];
 const [mode]=band.incidentModes(0,1,SURF_STEP);
 for(const t of [0,.1,.55]){
  band.sampleTime(t);
  for(const z of [0,1,4,-5]){
   const wave=mode.weight*Math.cos(mode.kz*z+mode.phase-mode.omega*t);
   assert.ok(Math.abs(wave-band.sample(0,z))<1e-6);
  }
 }
 assert.deepEqual(band.incidentModes(0,-1,SURF_STEP),[]);
 // Adding swell in the same Fourier bin leaves the wind component in place.
 band.swell=[{x:3,z:0}];
 assert.deepEqual(band.incidentModes(0,1,SURF_STEP),[mode]);
});

test('interference, slope and crossing phase distinguish plunging, spilling and cancelling crests',()=>{
 const surf=new ShoreBreak({},{coastVersion:1});
 const site={x:0,z:0,start:0,amp:.33,phase:0,omega:1.52,carrier:.5,bedSlope:.12,breakingFraction:1};
 const pair=(phase,bedSlope=site.bedSlope)=>surf.event({...site,bedSlope,group:[{kx:0,kz:0,phase,omega:1.52,weight:.165}]},0);
 const plunge=pair(0),spill=pair(0,.035);
 assert.equal(pair(Math.PI).strength,0);
 assert.ok(plunge.strength>.8);
 assert.equal(plunge.width,spill.width);
 assert.ok(plunge.curl>spill.curl*3&&plunge.fan<spill.fan);
 assert.ok(pair(.6).peak>pair(-.6).peak);
 assert.equal(surf.event({...site,breakingFraction:0,group:[]},0).strength,0);
});

test('the regional crest is continuous, camera-independent and uses the same coefficients as the drawing path',()=>{
 const land=new Wetland(2187,undefined,null,1,1.65);
 const sea=new WindSea(6,48);
 sea.coastal={land};
 const surf=sea.shoreBreak,view=new ShoreBreakView({});
 sea.sampleTime(32.3);
 const row=surf.section(0).cycle&1;
 const strengths=[];
 for(let i=-30;i<=30;i++){
  const s=surf.section(i);
  strengths.push(s.event.strength);
  for(const sign of [-1,1]){
   const edge=(s.phase+2*Math.PI*(s.cycle+.5*sign))/s.omega;
   assert.equal(surf.at(s.event,edge)[2],0);
  }
  // Only displacement has to meet at a cycle boundary. The neighbouring
  // row can be absent at a zero-gain seam.
  for(const phase of [0,1]){
   const l=surf.sample(i*SURF_STEP-1e-6,phase),r=surf.sample(i*SURF_STEP+1e-6,phase);
   for(const k of [2,3])assert.ok(Math.abs((l?.[k]??0)-(r?.[k]??0))<1e-4);
   if(s.rows[phase])for(const k of [0,1])assert.ok(Math.abs(l[k]-r[k])<1e-4);
  }
 }
 assert.ok(Math.max(...strengths)-Math.min(...strengths)>.6);
 const start=surf.site(0).start,x=nx*start,z=nz*start,h=sea.height(x,z);
 for(const eye of [{x,z},{x:x+14,z:z+2}]){
  view.update(sea,eye,()=>{});
  assert.equal(sea.height(x,z),h);
  for(let i=-10;i<=10;i++){
   const coef=surf.section(i).rows[row]??[0,0,0,0];
   const slot=4*(row*view.texture.image.width+i-view.window.x);
   assert.deepEqual(Array.from(view.data.slice(slot,slot+4)),coef.map(Math.fround));
  }
 }
 const original=surf.section(0).event;
 view.update(sea,{x,z},()=>{});
 const before=view.data.slice();
 sea.setWind(6,228);
 view.update(sea,{x,z},()=>{});
 assert.notDeepEqual(surf.section(0).event,original);
 assert.notDeepEqual(view.data,before);
 view.dispose();
 sea.setWind(6,48);
 assert.deepEqual(surf.section(0).event,original);
 sea.setWind(0,48);
 assert.equal(surf.height(x,z),0);
 assert.equal(surf.section(0).event.strength,0);
});

test('equilibrium capillary head falls inversely with the size of a wetted pore',()=>{
 const fine=wickingHeight(.00006);
 assert.ok(fine>.23&&fine<.25);
 assert.equal(wickingHeight(.00012),fine/2);
 assert.ok(wickingHeight(.00032)<.05);
});

test('only explicit supersampling changes the render scale and reset releases the filter',()=>{
 let resizes=0;
 const view={resize(){resizes++;}};
 for(const mode of ['off','fxaa','smaa','ssaa'])assert.ok(performanceControls.includes('value="'+mode+'"'));
 setAntialias(view,'fxaa');
 const pass=view.antialias;
 setAntialias(view,'fxaa');
 assert.equal(pass,view.antialias);
 assert.equal(resizes,0);
 setAntialias(view,'ssaa');
 assert.equal(view.antialias.scale,2);
 assert.equal(resizes,1);
 setAntialias(view,'off');
 assert.equal(view.antialias,null);
 assert.equal(resizes,2);
});

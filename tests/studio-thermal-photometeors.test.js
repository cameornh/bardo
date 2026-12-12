import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {ThermalSightlines} from '../src/thermal-sightlines.js';
import {hotAirFraction} from '../src/asset-studio/coastal-heat.js';
import {observationClimate,framePhotometeor} from '../src/asset-studio/photometeor-views.js';
import {DEFAULT_COASTAL_CLIMATE as base,solarGeometry} from '../src/asset-studio/coastal-climate.js';
import {Wetland} from '../src/asset-studio/wetland.js';

test('the hot-air finish accumulates only the hot part of a sightline and clears on cooling',()=>{
 assert.deepEqual([28,30,36,42,50].map(hotAirFraction),[0,0,.5,1,1]);
 const paths=new ThermalSightlines(true),{width,height}=paths.hotTexture.image;
 const forward=(height-1)/2*width*4;
 paths.update(0,0,0,0,'hot',(x,y,z,probe)=>{
  if(x>=32&&x<80)probe.hot=1;
  return 1;
 });
 assert.equal(paths.hasHot,true);
 const expected=Math.round(255*(1-Math.exp(-48/42)));
 assert.deepEqual([...paths.hotData.slice(forward,forward+4)],[0,0,expected,expected]);
 assert.deepEqual([...paths.hotData.slice(forward+2*width,forward+2*width+4)],[0,0,0,0]);
 assert.ok(paths.data[forward]>0);
 paths.update(0,0,0,1,'mild',()=>1);
 assert.equal(paths.hasHot,false);
 assert.ok(paths.hotData.every(v=>v===0));
 paths.dispose();
});

test('the three mirage cameras cover direct sun, later red light, and a return sightline over Gulf water',()=>{
 const land=new Wetland(2187,base);
 const camera=new PerspectiveCamera(),target=new Vector3(),renderer={};
 const view={garden:{land},camera,renderer,controls:{target,update(){}}};
 const frame=id=>{
  const climate=observationClimate(id,base);
  framePhotometeor(view,id,climate);
  return {solarY:solarGeometry(climate).sunDirection[1],exposure:renderer.toneMappingExposure};
 };
 const original=frame('mirage'),red=frame('mirage-red');
 assert.ok(red.solarY<original.solarY&&red.exposure<original.exposure/2);
 frame('mirage-land');
 const sightline=target.clone().sub(camera.position).normalize();
 const inland=camera.position.clone().addScaledVector(sightline,550);
 assert.ok(land.shoreDistance(camera.position.x,camera.position.z)<-400);
 assert.ok(land.shoreDistance(inland.x,inland.z)>0);
 assert.equal(camera.position.y,base.seaLevelOffset+1.8);
 assert.equal(renderer.toneMappingExposure,original.exposure);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {ThermalSightlines,pathEnds,warmAir} from '../src/thermal-sightlines.js';
import {CoastalHeat} from '../src/asset-studio/coastal-heat.js';

test('angular columns integrate only the warm section before each physical depth',()=>{
 const paths=new ThermalSightlines(),{width,height}=paths.texture.image;
 const forward=((height-1)/2)*width*4;
 const sample=(x,y,z)=>x>=32&&x<80?warmAir(32):0;
 paths.update(0,0,0,0,1,sample);
 const expected=Math.round(255*(1-Math.exp(-48/65)));
 assert.deepEqual([...paths.data.slice(forward,forward+4)],[0,0,expected,expected]);
 assert.deepEqual([...paths.data.slice(forward+width*2,forward+width*2+4)],[0,0,0,0]);
 assert.equal(paths.update(0,0,0,1,1,()=>assert.fail('stationary field resampled')),false);
 paths.update(0,0,0,2,2,()=>warmAir(32));
 assert.deepEqual([...paths.data.slice(forward,forward+4)],pathEnds.map(t=>Math.round(255*(1-Math.exp(-t/65)))));
 paths.dispose();
});

test('low sightlines over sun-warmed dunes shimmer more than paths over water or high overhead',()=>{
 const land={height:x=>x>=0?2:-2,climate:{airTemperature:30,seaLevelOffset:0}};
 const heat=new CoastalHeat(),view={garden:{land,heatSunlight:1},camera:{position:{x:0,y:2.6,z:0}}};
 heat.update(view,0);
 const {width,height}=heat.paths.texture.image,forward=width*((height-1)/2)*4+3;
 assert.ok(heat.paths.data[forward]>heat.paths.data[forward+width*2]*2);
 assert.ok(heat.paths.data[forward]>heat.paths.data.at(-1)*3);
 view.garden.heatSunlight=0;land.climate.airTemperature=2;heat.update(view,1);
 assert.ok(heat.paths.data.every(x=>x===0));
 view.camera.position.y=-3;land.climate.airTemperature=40;heat.update(view,2);
 assert.equal(heat.paths.data[forward],0);
 heat.dispose();
});

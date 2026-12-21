import test from 'node:test';
import assert from 'node:assert/strict';
import {DataUtils} from 'three';
import {airLength,solarPath,transmission,incident,dropletRadiance,dropHeight,DropletLight} from '../src/asset-studio/droplet-illumination.js';
import {phaseTableWidth} from '../src/asset-studio/photometeors.js';
import {climateAtmosphere,DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';

const column=(degrees,haze=.068,volcanicAod=0)=>({sunY:Math.sin(degrees*Math.PI/180),haze,volcanicAod});
const path=(degrees,...args)=>solarPath(column(degrees,...args));
const close=(a,b,eps)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);

test('columns are finite at grazing incidence and recover vertical density integrals',()=>{
 for(const h of [1.2,8]){
  close(airLength(1,0,h)/h,1,2e-5);
  close(airLength(1,h,h)/h,1/Math.E,2e-5);
  assert.ok(airLength(0,0,h)>airLength(.01,0,h));
  assert.ok(airLength(0,0,h)<300);
 }
 const zenith=solarPath({sunY:1,haze:.05,volcanicAod:.3});
 close(zenith.sulfate,.3,1e-9);
 close(zenith.aerosol,.06,.00001);
 assert.equal(solarPath(column(1,.1,.28),25).sulfate,0);
 const vacuum=solarPath({sunY:.003,pressure:0});
 for(const nm of [410,550,690])assert.equal(transmission(vacuum,nm),1);
});

function peaks(p,from,to){
 const maxima=[0,0,0],angles=[0,0,0];
 let green=0;
 for(let i=0;i<=300;i++){
  const angle=from+i*(to-from)/300;
  const rgb=dropletRadiance(p,angle);
  for(let k=0;k<3;k++)if(rgb[k]>maxima[k]){maxima[k]=rgb[k];angles[k]=angle;}
  if(rgb[1]>Math.max(rgb[0],rgb[2]))green++;
 }
 return {maxima,angles,green};
}
test('a broad incident spectrum gives opposite spectral order on the two arcs',()=>{
 const daylight=path(16.76);
 const primary=peaks(daylight,38,44),secondary=peaks(daylight,49,55);
 assert.ok(primary.green>0&&secondary.green>0);
 for(let i=1;i<3;i++){
  assert.ok(primary.angles[i]<primary.angles[i-1]);
  assert.ok(secondary.angles[i]>secondary.angles[i-1]);
 }
 assert.ok(dropletRadiance(daylight,46).every(v=>v<.001));
 assert.ok(dropletRadiance(daylight,36,1)[0]>dropletRadiance(daylight,36)[0]);
});

test('both arcs dim and redden continuously as the path lengthens below two degrees',()=>{
 for(const [from,to] of [[38,44],[49,55]]){
  let last=Infinity,ratio=Infinity;
  for(const el of [2,1.5,1,.75,.5]){
   const {maxima:[r,g,b],green}=peaks(path(el),from,to);
   assert.ok(r>0&&r<last&&g/r<ratio&&b<g);
   assert.equal(green,0);
   last=r;ratio=g/r;
  }
  assert.ok(ratio<.2);
 }
});

test('the same sun reaches a high droplet through less haze, with a separate elevated aerosol column',()=>{
 const input=column(2,.068,.28);
 const clear=path(2),thick=solarPath(input),aloft=solarPath(input,2);
 for(const nm of [440,550,670]){
  assert.ok(incident(thick,nm)<incident(clear,nm));
  assert.ok(incident(aloft,nm)>incident(thick,nm));
 }
 assert.ok(transmission(thick,440)/transmission(thick,670)<transmission(clear,440)/transmission(clear,670));
 for(const fine of [0,.37,1]){
  const r=dropletRadiance(clear,41,fine)[0],dim=dropletRadiance(thick,41,fine)[0];
  assert.ok(dim<r&&dim>0);
  close(dropletRadiance(clear,41,fine,.3)[0],.3*r,1e-10);
 }
});

test('a shadow, absent beam or night leaves no direct bow even when the Moon is up',()=>{
 const night=climateAtmosphere({...DEFAULT_COASTAL_CLIMATE,solarHour:0});
 assert.equal(night.incidentSun,0);
 for(const [p,v] of [[path(16),0],[path(-2),1],[solarPath({...column(17),source:0}),1]])
  for(const fine of [0,.5,1])for(const angle of [39,42.5,50])
   assert.ok(dropletRadiance(p,angle,fine,v).every(c=>c===0));
});

test('CPU fallback preserves signed weights across all height rows and replaces stale sunlight',()=>{
 const table=new DropletLight(null),input=column(1);
 table.update(null,input);
 const {data,width,height}=table.texture.image;
 assert.equal(width,phaseTableWidth);
 for(let h=0;h<height/2;h++)for(const fine of [0,1])for(const x of [148,225,239,291,349]){
  const p=solarPath(input,dropHeight(h));
  const rgb=dropletRadiance(p,27+34*x/(width-1),fine);
  for(let i=0;i<3;i++){
   const raw=data[4*((h+fine*height/2)*width+x)+i];
   close(Math.max(0,DataUtils.fromHalfFloat(raw)),rgb[i],.001*rgb[i]+1e-7);
  }
 }
 table.update(null,column(-1));
 assert.ok(data.every((value,i)=>i%4===3||value===0));
 table.dispose();
});

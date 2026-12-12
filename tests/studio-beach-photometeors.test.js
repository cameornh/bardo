import test from 'node:test';
import assert from 'node:assert/strict';
import {observationClimate} from '../src/asset-studio/photometeor-views.js';
import {gloryResponse,aerosolResponse,coastalPhaseTexture,volcanicScattering} from '../src/asset-studio/coastal-photometeor-optics.js';
import {integrateSpectrum,spectralBands} from '../src/asset-studio/spectral-optics.js';
import {solarContact,coastalAirColumn} from '../src/asset-studio/coastal-air.js';
import {DEFAULT_COASTAL_CLIMATE as base,solarGeometry,lunarGeometry,validateClimate} from '../src/asset-studio/coastal-climate.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';

test('beach views reproduce liquid, ice, spray-free fog, and astronomical contact conditions',()=>{
 const cases=['bow','fog','corona','irisation','halo','lunarhalo','lunarcorona','glory','bishop','mirage','shimmer','scintillation','flash','twilight','rays'];
 for(const id of cases)validateClimate(observationClimate(id,base));
 assert.equal(observationClimate('unlisted',base),null);
 const column=id=>{
  const c=observationClimate(id,base);
  return coastalAirColumn(c,solarGeometry(c).sunDirection[1],c.prevailingWindSpeed);
 };
 assert.ok(column('fog').fog>1 && column('corona').fog===0);
 assert.ok(column('corona').middleCover>.9 && column('corona').iceCover<.05);
 assert.ok(column('halo').iceCover>.7 && column('halo').middleCover<.05);
 const moon=observationClimate('lunarcorona',base);
 assert.ok(lunarGeometry(moon).illumination>.94 && lunarGeometry(moon).moonDirection[1]>.3);
 assert.ok(solarGeometry(moon).sunDirection[1]<0);
 assert.ok(Math.abs(solarGeometry(observationClimate('flash',base)).sunDirection[1]-solarContact-.0000525)<1e-9);
 assert.ok(solarGeometry(observationClimate('twilight',base)).sunDirection[1]<0);
 const c=observationClimate('bow',base),w=new CoastalWeatherSim();
 w.step(.1,c);assert.equal(w.rainRateMmHr,9);assert.ok(w.rainIntensity>0);
 w.step(.1,base);assert.equal(w.rainIntensity,0);
 assert.equal(volcanicScattering(base.volcanicAod),0);
 assert.ok(volcanicScattering(observationClimate('bishop',base).volcanicAod)>.4);
});

test('spectral glory and volcanic-aureole texture agrees with dense wavelength integration',()=>{
 const peak=(r,nm)=>Array.from({length:241},(_,i)=>1+i*.01)
  .reduce((a,x)=>gloryResponse(x,nm,r)>gloryResponse(a,nm,r)?x:a,1);
 assert.ok(Math.abs(peak(10,650)-2.4)<.02);
 assert.ok(peak(12,650)<peak(10,650) && peak(10,450)<peak(10,650));
 const {data,width}=coastalPhaseTexture().image,bands=spectralBands(384);
 for(let row=0;row<2;row++)for(let i=0;i<width;i+=9){
  const angle=(row?65:10)*i/(width-1);
  const dense=integrateSpectrum(bands,nm=>row?aerosolResponse(angle,nm):gloryResponse(angle,nm));
  for(let k=0;k<3;k++)assert.ok(Math.abs(data[4*(row*width+i)+k]/255-Math.max(0,Math.min(1,dense[k])))<.012);
 }
 assert.ok(aerosolResponse(25,650)>aerosolResponse(25,450));
});

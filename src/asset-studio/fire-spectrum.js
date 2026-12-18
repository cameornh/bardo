// Visible emission in linear light. Spectral weights describe effective
// optical strengths, not a material's mass fraction or a chemical assay.
import {wavelengthRGB} from './spectral-optics.js';
import {clamp,OXYGEN_ENERGY,ROOM} from './material-air.js';

export const emitters={
 auto:'From fuel and exposure',none:'No mineral traces',sodium:'Sodium · yellow',
 potassium:'Potassium · lilac',lithium:'Lithium · crimson',copper:'Copper compounds · blue-green',
 blue:'Molecular bands · blue',calcium:'Calcium · orange-red',strontium:'Strontium · red'
};
const sat=x=>clamp(x,0,1);
function normalize(rgb){
 const peak=Math.max(...rgb,1e-10);
 return rgb.map(x=>Math.max(0,x)/peak);
}
// Integrate Planck radiance with the engine's signed CIE matching weights.
// Only the chromaticity is tabulated. The exposed brightness is bounded
// separately so a hotter sample cannot dominate the entire HDR buffer.
function continuum(k){
 const rgb=[0,0,0];
 for(let nm=380;nm<=740;nm+=5){
  const w=(550/nm)**5/Math.expm1(1.4387769e7/(nm*k)),c=wavelengthRGB(nm);
  for(let i=0;i<3;i++)rgb[i]+=w*c[i];
 }
 return normalize(rgb);
}
const thermal=Array.from({length:81},(_,i)=>continuum(700+i*25));
export function sootRGB(k){
 const t=clamp((k-700)/25,0,80),i=Math.min(79,Math.floor(t));
 return thermal[i].map((x,c)=>x+(t-i)*(thermal[i+1][c]-x));
}

// Grouped visible lines and representative molecular bands. Relative
// weights include eye response. In particular the weak far-red K doublet
// is represented by its display primary outside the reliable fit.
function bands(...spec){
 const rgb=[0,0,0];
 for(const [nm,weight] of spec){
  const c=nm>740?[1,0,0]:normalize(wavelengthRGB(nm));
  for(let i=0;i<3;i++)rgb[i]+=weight*c[i];
 }
 return normalize(rgb);
}
const gas=bands([431.4,1],[473.7,.46],[516.5,.24],[563.6,.045]);
const lines={
 // A blue-weighted molecular band mixture for low-soot resin flames.
 blue:bands([431.4,.7],[465,1],[483,.38],[516.5,.09]),
 sodium:bands([589,2],[589.6,1]),
 // Ease the clipped violet into display gamut to retain a lilac fringe.
 potassium:bands([404.5,1],[766.5,.18],[769.9,.09]).map(v=>.12+.88*v),
 lithium:bands([670.8,1],[610.4,.08]),copper:bands([465,.22],[490,.48],[510.6,.6],[521.8,.4]),
 calcium:bands([610,.28],[622,1],[554,.14]),strontium:bands([606,.22],[647,1],[460.7,.06])
};
const salt=new Map([['driftwood',.19],['seagrass-wrack',.48],['sargassum-wrack',.63]]);

// Estimate the temperature of reacting gas, separately from the cooler
// fuel surface. Infer accompanying air mass from oxygen calorimetry.
// Heat loss, mixing and steam dilution are reduced-order approximations.
export function flameSpectrum(s,mixing,oxygen,wet,airK=ROOM){
 const m=s.material,energy=m.fuelEnergy;
 const heatRise=energy/(1240*(1+energy/(.232*OXYGEN_ENERGY)+wet*1.8));
 const flux=s.flameW/Math.max(.001,s.area);
 const load=flux/(flux+55000);
 const supply=sat(mixing)*sat(oxygen);
 const preheat=.22*clamp(airK-ROOM,-100,640)+.15*clamp(s.t-m.ignitionTemperature,-60,900);
 const kelvin=clamp(ROOM+preheat+heatRise*(.32+.32*supply+.16*load)/(1+1.8*wet),800,2600);
 const soot=sat(1-Math.exp(-32*m.smokeYield-3*(1-supply)));
 const clean=supply*(1-soot)**2;
 const sample=s.flameSample??'auto';
 const emitter=sample==='auto'?m.flameEmitter??'auto':sample;
 const strength=sample==='auto'?m.flameStrength??1:1;
 // Sea salt survives drying. Trace potassium is usually masked by soot
 // and sodium. Explicit material profiles replace the inferred traces.
 const marine=Math.max(salt.get(m.id)??0,.38*sat(s.saltExposure??0));
 const na=emitter==='auto'?marine:0;
 const k=emitter==='auto'&&m.porosity>.1?.014*(1-na):0;
 const line=lines[emitter];
 const trace=line??lines.sodium;
 const amount=strength*(line?1:na);
 function shade(f){
  const localK=kelvin*(.57+.43*f);
  const thermal=sootRGB(localK);
  const blaze=sat((localK-780)/1200);
  const excited=sat((localK-820)/620);
  const molecules=(.004+.98*clean)*f*f;
  const mineral=excited*amount;
  const dust=soot*(1-.97*mineral)*(.85+.15*f);
  // Keep blue emission concentrated near the hot reaction zone. Even
  // clean gas dims toward the tip without acquiring an orange soot core.
  // Compress bright, saturated line emission before the display clips
  // both of its strongest channels to the same value.
  const gain=(.68+3.95*blaze*blaze)*(1-.35*mineral);
  return thermal.map((v,c)=>gain*(dust*v+mineral*trace[c]+
   excited*k*strength*lines.potassium[c]+molecules*gas[c]*(1-.82*mineral)));
 }
 return {kelvin,emitter,cool:shade(0),mid:shade(.57),hot:shade(1)};
}

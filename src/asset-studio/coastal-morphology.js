// Cross-shore distances are metres from the Gulf shoreline, positive inland.
// These are procedural regional envelopes, not fitted surveys of named beaches.
import {randomSequence} from './family.js';

export function regionalProfile(seed) {
 const random = randomSequence((seed ^ 0x6efa32ab) >>> 0);
 // Packed as one shader uniform: terrace extension (m), berm crest distance (m),
 // dune relief multiplier and alongshore lagoon spacing (m).
 return [18 + 18 * random(), 7 + 5 * random(), .78 + .68 * random(), 360 + 440 * random()];
}
const gate = (a, b, d) => {
 const t = Math.max(0, Math.min(1, (d-a)/(b-a)));
 return t*t*(3-2*t);
};
const bell = x => Math.exp(-x*x);

export function backshoreExtension(profile, along) {
 return profile[0] + 4*Math.sin(along/132) + 2*Math.sin(along/47);
}

// Stretch the dry terrace, keeping the waterline fixed and rejoining the
// original interior beyond the swale. The map is monotone in cross-shore metres.
export function duneCoordinate(d, extra) {
 if (d <= 10 || d >= 165) return d;
 if (d < 21+extra) return 10 + (d-10)*11/(11+extra);
 return d - extra*(1-gate(76+extra,165,d));
}

export function strandCenter(along, extra, older) {
 return 12 + (older ? .82 : .33)*(extra+8)
  + 1.4*Math.sin(along/(older ? 25 : 16)) + .72*Math.sin(along/6.3 + (older ? 1 : 0));
}

export function strandTrace(along,d,extra,older) {
 const offset = d - strandCenter(along,extra,older);
 const exposure = .52 + .29*Math.sin(along/(older ? 13 : 18)) + .19*Math.sin(along/4.7 + (older ? 1 : 0));
 return gate(.12,.76,exposure)*bell(offset/(older ? 1.15 : .78));
}

export function terraceHeight(along,d,extra,crest) {
 const lip = crest + .95*Math.sin(along/13);
 const relief = .70*gate(-2,lip,d) + .16*bell((d-lip)/2.1)
  + .18*gate(lip+3,21+extra,d);
 if(d<10 || d>24+extra)return relief;
 return relief + .068*strandTrace(along,d,extra,false) + .105*strandTrace(along,d,extra,true);
}

export function barHeight(along,offshore,crest) {
 if(offshore>108)return 0;
 const inner = 16 + .95*crest + 3*Math.sin(along/63);
 const outer = inner + 25 + 7*Math.sin(along/117 + .7);
 return .67*bell((offshore-inner)/5.8) - .27*bell((offshore-inner+7)/4.7)
  + 1.16*bell((offshore-outer)/8.2);
}

export function lagoonFloor(along,d,spacing) {
 // Basin heads pinch out into marsh flats. A shallow sill divides the inner
 // basin from the open bay. Neither the bay nor the climate is bounded by it.
 const cell = Math.floor(along/spacing);
 const center = (cell+.5)*spacing;
 const half = spacing*(.27+.11*Math.sin(cell*2.13+1.2));
 const basin = 1-gate(.62,1,Math.abs(along-center)/half);
 const axis = 220 + 7*Math.sin(along/79);
 return -2.65*basin*bell((d-axis)/(14+7*basin)) + .65*basin*bell((d-axis-29)/8);
}

export const regionalMorphologyGLSL = /* glsl */`
 uniform vec4 coastProfile;
 float coastBell(float x){return exp(-x*x);}
 float backshoreExtension(float a){return coastProfile.x+4.*sin(a/132.)+2.*sin(a/47.);}
 float duneCoordinate(float d,float extra){
  if(d<=10. || d>=165.)return d;
  if(d<21.+extra)return 10.+(d-10.)*11./(11.+extra);
  return d-extra*(1.-smoothstep(76.+extra,165.,d));
 }
 float strandCenter(float a,float extra,bool older){
  return 12.+(older?.82:.33)*(extra+8.)+1.4*sin(a/(older?25.:16.))+.72*sin(a/6.3+(older?1.:0.));
 }
 float strandTrace(float a,float d,float extra,bool older){
  float line=strandCenter(a,extra,older);
  float exposure=.52+.29*sin(a/(older?13.:18.))+.19*sin(a/4.7+(older?1.:0.));
  return smoothstep(.12,.76,exposure)*coastBell((d-line)/(older?1.15:.78));
 }
 float terraceHeight(float a,float d,float extra,float crest){
  float lip=crest+.95*sin(a/13.);
  float relief=.70*smoothstep(-2.,lip,d)+.16*coastBell((d-lip)/2.1)+.18*smoothstep(lip+3.,21.+extra,d);
  if(d<10. || d>24.+extra)return relief;
  return relief+.068*strandTrace(a,d,extra,false)+.105*strandTrace(a,d,extra,true);
 }
 float barHeight(float a,float offshore,float crest){
  if(offshore>108.)return 0.;
  float inner=16.+.95*crest+3.*sin(a/63.),outer=inner+25.+7.*sin(a/117.+.7);
  return .67*coastBell((offshore-inner)/5.8)-.27*coastBell((offshore-inner+7.)/4.7)+1.16*coastBell((offshore-outer)/8.2);
 }
 float lagoonFloor(float a,float d,float spacing){
  float cell=floor(a/spacing),off=a-(cell+.5)*spacing,halfLen=spacing*(.27+.11*sin(cell*2.13+1.2));
  float basin=1.-smoothstep(.62,1.,abs(off)/halfLen),axis=220.+7.*sin(a/79.);
  return -2.65*basin*coastBell((d-axis)/(14.+7.*basin))+.65*basin*coastBell((d-axis-29.)/8.);
 }`;

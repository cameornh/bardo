import {benthicHabitat} from './coastal-benthos.js';
import {baySalt} from './wetland.js';
import {inletStrength} from './barrier-geology.js';

function hash2(ix, iz) {
 let n = (Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263)) >>> 0;
 n = Math.imul(n ^ (n >>> 13), 1274126177);
 return ((n ^ (n >>> 16)) >>> 8) / 16777216;
}

export function smooth2(wx, wz) {
 const ix = Math.floor(wx), iz = Math.floor(wz);
 const fx = wx - ix, fz = wz - iz;
 const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
 return (1 - uz) * ((1 - ux) * hash2(ix, iz) + ux * hash2(ix + 1, iz))
  + uz * ((1 - ux) * hash2(ix, iz + 1) + ux * hash2(ix + 1, iz + 1));
}

// The footprint of suitable limestone country is independent of
// which individual stones are resolved in the local prop survey.
export function reefGround(wx,wz,d,depth){
 return d>=-66&&d<=-5&&depth>=.44&&depth<=2.85&&smooth2(wx/9,wz/9)>.57;
}

export function bedPatch(wx, wz) {
 return 0.65 * smooth2(wx / 14 + 2.3, wz / 14 - 4.1) + 0.35 * smooth2(wx / 5.5 - 3.7, wz / 5.5 + 1.9);
}

// Existing bed patches describe the local substrate at 14 and 5.5 m.
// Colonisation spreads between patches where the bottom is continuous.
// Use mean water depth for establishment, not the instantaneous wave.
const ramp=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
// Partition fine-leaved runners by long-term exposure. The low creeping
// form of Ruppia competes best in shallow, diluted water. Salt is relative
// to the open Gulf. The response widths are habitat tuning, not lethal limits.
export function brackishShare(salt,depth){
 return (1-ramp(.51,.83,salt))*(1-ramp(.83,1.89,depth));
}
export function meadowSalt(land,x,z,h,d){
 const along=.906308*(x+land.x)-.422618*(z+land.z);
 return .92*Math.exp(-Math.max(0,d)/18)+baySalt(land.coastProfile,along,d,h,0,land.barrierRunup);
}
// Low whorls occupy a fraction of the marine runners. Deeper water
// weakens competition for light with the taller canopy. Retain the
// meadow's shared light limit and its total area of rootable sediment.
export function understoryShare(salt,depth,scour){
 return ramp(.58,.86,salt)*(1-scour)*(.12+.60*ramp(.84,2.55,depth));
}
export function fineRunners(bed,share,understory=0){
 bed.widgeon=bed.shoal*share;
 bed.shoal-=bed.widgeon;
 if(understory>0){
  bed.star=bed.shoal*understory;
  bed.shoal-=bed.star;
 }
 return bed;
}
export function meadowSite(land,x,z,h=land.height(x,z),slope){
 const d=land.shoreDistance(x,z),wx=x+land.x,wz=z+land.z;
 if(h>=-.22||h<=-3.4)return {cover:0};
 const along=.906308*wx-.422618*wz;
 const salt=meadowSalt(land,x,z,h,d);
 const plume=inletStrength(along,d,land.coastProfile[3]);
 const seed=bedPatch(wx,wz);
 const bed=benthicHabitat(-h,d,slope??land.slope(x,z,h),seed);
 const marine=ramp(.23,.55,salt);
 const fine=land.barrierRunup?brackishShare(salt,-h):0;
 const rootable=Math.max(marine,fine*ramp(.08,.32,salt));
 bed.cover*=rootable*(1-.96*plume);
 // Adjacent rhizomes share a local mix. Fast colonisers tolerate scour,
 // with broader leaves closing the canopy in stable, well lit shallows.
 const cohort=smooth2(wx/6.5+11,wz/6.5);
 bed.shoal*=.46+2.2*ramp(.5,.86,cohort)+1.7*plume;
 bed.turtle*=.42+1.72*(1-ramp(.39,.72,cohort));
 bed.manatee*=.45+2.9*(1-ramp(.03,.28,Math.abs(cohort-.52)));
 if(fine>0){
  bed.turtle*=marine;bed.manatee*=marine;
  bed.shoal*=1+2*fine;
 }
 const star=land.barrierRunup?understoryShare(salt,-h,bed.scour):0;
 return fine||star?fineRunners(bed,fine,star):bed;
}

// Same probability as the rooted colonies, evaluated at the seabed. The
// projected leaf area provides continuous attenuation below blade resolution.
export const submergedCoverGLSL=/* glsl */`
 float bedHash(ivec2 p){
  uint n=uint(p.x)*374761393u ^ uint(p.y)*668265263u;
  n=(n^(n>>13u))*1274126177u;
  return float((n^(n>>16u))>>8u)/16777216.;
 }
 float bedValue(vec2 w){
  ivec2 i=ivec2(floor(w));vec2 f=fract(w);f=f*f*(3.-2.*f);
  return mix(mix(bedHash(i),bedHash(i+ivec2(1,0)),f.x),
   mix(bedHash(i+ivec2(0,1)),bedHash(i+ivec2(1)),f.x),f.y);
 }
 float meadowCover(vec2 w,float d,float depth,float grade,float along){
  float seed=.65*bedValue(w/14.+vec2(2.3,-4.1))+.35*bedValue(w/5.5+vec2(-3.7,1.9));
  float salt=.92*exp(-max(0.,d)/18.)+baySalt(w-survey,d,-depth,0.);
  float plume=barrierFacies(along,d,0.).x;
  float fine=barrierRunup>0.?(1.-smoothstep(.51,.83,salt))*(1.-smoothstep(.83,1.89,depth)):0.;
  float scour=d>222.?.12:.83*(1.-smoothstep(.45,1.8,depth));
  float light=(1.-smoothstep(1.9,3.4,depth))*smoothstep(.22,.42,depth);
  return light*smoothstep(.23,.70,seed)*(1.-scour*.63)*(1.-smoothstep(.14,.38,grade))
   *max(smoothstep(.23,.55,salt),fine*smoothstep(.08,.32,salt))*(1.-.96*plume);
 }
`;

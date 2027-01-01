import {fillSurface,moundGLSL,surveyHash as hash} from './island-shore/mound-survey.js';
import {crownScale} from './coastal-succession.js';
import {leafHabitat} from './coastal-leaf-life.js';
import {varyCrowns} from './individual-traits.js';
import {creekCurrent,drainageAxis,looseDepth,flowPath,seepPotential} from './tidal-landforms.js';
import {inundation,marshById,swaleById,swalePlants,swaleBank,recruitMarsh} from './salt-marsh.js';
import {recruitPalms} from './hammock-palms.js';
import {beachBean,groundcherry,goldenrod,gopherApple,beachCroton,seasideSpurge,seabeachAmaranth,duneSandspur,blanketflower,duneBlueberry,woodyGoldenrod,frostweed,adamsNeedle,honeycombhead,beachPrimrose,recruitDrift,recruitStolons} from './drift-seed.js';
import {yaupon,sandHolly,redBay,sparkleberry,hammockTrees,recruitWoodland} from './woodland-edge.js';
import {myrtleOak,recruitScrub,chapmanOak,recruitChapman} from './dune-scrub.js';
import {barrierCell, barrierFacies, barrierHeight, barrierGLSL, inletStrength, inletOffset, sedimentCore} from './barrier-geology.js';
// Barrier-island geomorphology, continuous coastal environmental fields and
// travel-order-independent plant recruitment calibrated to St. Andrews State Park /
// Shell Island, Florida. CPU samplers and GLSL functions share exact arithmetic.
import {regionalProfile, regionalMorphologyGLSL, backshoreExtension, duneCoordinate,
 strandCenter, strandTrace, terraceHeight, barHeight, lagoonFloor} from './coastal-morphology.js';
import {coastalDriftGLSL} from './coastal-drift.js';
import {randomSequence} from './family.js';
import {
 ALONG_DIR_X, ALONG_DIR_Z, INLAND_DIR_X, INLAND_DIR_Z,
 DEFAULT_COASTAL_CLIMATE, climateHydrology
} from './coastal-climate.js';
import {COASTAL_SPECIES, SPECIES_BY_ID, clonalGrowth, phenotypicPlasticity, speciesSuitability} from './coastal-flora.js';

export const REED_TILE = 18;
const BALD_CELL = 11;
const clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));
const smooth = t => { const u = clamp(t); return u * u * (3 - 2 * u); };
const smoothstep = (a, b, x) => smooth((x - a) / (b - a));

function noise(x, z) {
 const i = Math.floor(x), j = Math.floor(z);
 const a = smooth(x - i), b = smooth(z - j);
 return (1 - b) * ((1 - a) * hash(i, j) + a * hash(i + 1, j))
  + b * ((1 - a) * hash(i, j + 1) + a * hash(i + 1, j + 1));
}

function coastCurve(along) {
 return 13.5 * (noise(along / 128 + 3.1, 7.7) - 0.5)
  + 5.2 * (noise(along / 48 - 1.7, 19.3) - 0.5)
  + 1.6 * (noise(along / 19 + 5.4, 2.3) - 0.5);
}

function crossShore(x, z) {
 const along = ALONG_DIR_X * x + ALONG_DIR_Z * z;
 const cross = INLAND_DIR_X * x + INLAND_DIR_Z * z;
 return cross - coastCurve(along);
}

// Landward marine influence extends into a low lagoon bed; dry sills keep
// adjacent interdune hollows fresh. The water table still uses the island lens.
export function baySalt(profile,along,d,h,sea,runup=0) {
 let bay=.72*smoothstep(235,275,d);
 if(runup && d>0 && d<275 && h<sea+1.1)bay=Math.max(bay,.63*smoothstep(186,232,d)*(1-smoothstep(.12,.68,h-sea)),.64*inletStrength(along,d,profile[3])*(1-smoothstep(.1,1.1,h-sea)));
 if(!profile || d<=170 || d>=260 || h>sea+1.1)return bay;
 const depression=-lagoonFloor(along,d,profile[3]);
 return Math.max(bay,.49*smoothstep(.1,1.8,depression)*(1-smoothstep(.1,1.1,h-sea)));
}

function land(x, z, profile, runup=0) {
 const along = ALONG_DIR_X * x + ALONG_DIR_Z * z;
 const cross = INLAND_DIR_X * x + INLAND_DIR_Z * z;
 const shore = cross - coastCurve(along);
 const extra = profile && shore>0 && (shore<165 || runup && shore<190) ? backshoreExtension(profile,along) : 0;
 const d = extra ? duneCoordinate(shore,extra) : shore;
 const beachFactor = smoothstep(-2, 4, d);

 // The shelf carries one bar on the original survey and inner and outer bars on regional beaches.
 let surf = 0;
 if (beachFactor < 1) {
  const offshore = Math.max(0, -d);
  const shelf = 1 - Math.exp(-offshore / 105);
  const shoreface = -3.7 * (1 - Math.exp(-offshore / 52)) - 6.8 * shelf * shelf * smoothstep(32,78,offshore);
  const longshoreBar = profile ? barHeight(along,offshore,profile[1]) : 0.72 * Math.exp(-Math.pow((d + 34) / 11, 2));
  surf = shoreface + longshoreBar;
 }
 if (beachFactor <= 0) return runup ? barrierHeight(surf,along,shore,extra,profile[3],runup) : surf;

 // The berm has its own crest seaward of the dune toe.
 const berm = profile ? (shore < 24+extra ? terraceHeight(along,shore,extra,profile[1]) : .88) : 0.88 * smoothstep(-2, 17, d)
  + 0.14 * Math.sin(along * 0.14) * Math.exp(-Math.pow((d - 7) / 8, 2));

 // Asymmetric wind-built primary foredune ridge (d ~ 33 m) with natural aeolian blowouts
 const foreShape = Math.exp(-Math.pow((d - 32.5) / 10.5, 2));
 let foredune = 0;
 if (foreShape > 1e-6) {
  const foreAsym = 0.65 + 0.55 * smoothstep(21, 35, d) * (1 - 0.35 * smoothstep(35, 48, d));
  const blowout = 0.42 + 0.58 * smoothstep(0.24, 0.76, noise(along / 44 + 4.2, 13.1));
  foredune = (2.15 + 1.65 * noise(along / 68, 29.7)) * foreShape * foreAsym * blowout * (profile?.[2] ?? 1);
 }

 // Primary interdunal swale trough (d ~ 58 m) undulating between freshwater slack ponds and damp banks
 const swaleMask = Math.exp(-Math.pow((d - 58.5) / 14.5, 2));
 let swale = 0;
 if (swaleMask > 1e-6) {
  const swaleWave = -2.15 + 1.45 * noise(along / 32 + 9.4, d / 26) + 0.50 * noise(along / 15, d / 14 + 3.1);
  swale = swaleMask * swaleWave;
 }

 // Back-barrier secondary/tertiary asymmetric ridges & interior slacks (d in [72, 235])
 const backMask = smoothstep(70, 96, d) * (1 - smoothstep(215, 265, d));
 let backDunes = 0;
 if (backMask > 0) {
  const warp = 17 * noise(along / 46, d / 26) + 7 * noise(along / 20 + 8, d / 48);
  const phase = (d + warp) * 0.195;
  const ridge = 0.5 + 0.5 * Math.sin(phase + 0.50 * Math.sin(phase - 0.48));
  const macroHills = 3.2 * (noise(along / 64, d / 50) - 0.42) + 1.6 * (noise(along / 31 + 11, d / 47) - 0.45);
  backDunes = backMask * (0.45 + macroHills + (1.1 + 2.9 * noise(along / 51, d / 33 + 17)) * ridge * ridge);
 }

 // Back-barrier estuarine bay / lagoon (d > 240 m) with scattered marsh hammocks
 const bayMask = smoothstep(230, 275, d);
 let backBay = 0;
 if (bayMask > 0) {
  const hammock = 1.55 * smoothstep(0.56, 0.84, noise(along / 38 + 21, d / 38 + 5));
  backBay = bayMask * (-1.35 + hammock + 0.45 * (noise(along / 22, d / 22) - 0.5));
 }

 if (profile && shore>155 && shore<300) {
  backBay += lagoonFloor(along,shore,profile[3])*smoothstep(155,175,shore)*(1-smoothstep(275,300,shore));
 }
 const micro = 0.065 * (noise(along / 5.5, cross / 5.5) - 0.5);
 const elevation = (1 - beachFactor) * surf + beachFactor * (berm + foredune + swale + backDunes + backBay + micro);
 return runup ? barrierHeight(elevation,along,shore,extra,profile[3],runup) : elevation;
}

// Depth of imported sand above the stratigraphic survey, before local edits.
function moundDepth(x,z,along,profile,runup){
 const cap=fillSurface(profile,along,INLAND_DIR_X*x+INLAND_DIR_Z*z);
 return cap>-5?Math.max(0,cap-land(x,z,profile,runup)):0;
}

// A zero coastProfile selects the archived terrain in standalone shader probes.
// Elevation has no dependency on mutable climate uniforms.
export const wetlandGLSL = `
 #define COASTAL_DRIFT_BED
 ${coastalDriftGLSL}
 ${regionalMorphologyGLSL}
 ${barrierGLSL}
 uniform vec2 survey;
 float landHash(ivec2 p){
  uint n=uint(p.x)*1597334677u ^ uint(p.y)*3812015801u;
  n=(n^(n>>16u))*2246822519u;
  return float((n^(n>>13u))>>8u)/16777216.;
 }
 float landNoise(vec2 p){
  ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(landHash(i),landHash(i+ivec2(1,0)),f.x),
   mix(landHash(i+ivec2(0,1)),landHash(i+ivec2(1)),f.x),f.y);
 }
 // Value and analytic spatial derivative from the same four lattice corners.
 vec3 landNoiseSlope(vec2 p){
  ivec2 i=ivec2(floor(p));vec2 f=fract(p),w=f*f*(3.-2.*f);
  float a=landHash(i),b=landHash(i+ivec2(1,0)),c=landHash(i+ivec2(0,1)),d=landHash(i+ivec2(1));
  vec2 grad=vec2(mix(b-a,d-c,w.y),mix(c-a,d-b,w.x))*6.*f*(1.-f);
  return vec3(mix(mix(a,b,w.x),mix(c,d,w.x),w.y),grad);
 }
 float landCoastCurve(float along){
  return 13.5*(landNoise(vec2(along/128.+3.1,7.7))-.5)
   +5.2*(landNoise(vec2(along/48.-1.7,19.3))-.5)
   +1.6*(landNoise(vec2(along/19.+5.4,2.3))-.5);
 }
 float landShoreDist(vec2 pos){
  vec2 p=pos+survey;
  float along=dot(p,vec2(.906308,-.422618));
  float crossV=dot(p,vec2(.422618,.906308));
  return crossV-landCoastCurve(along);
 }
 ${moundGLSL}
 float naturalBed(vec2 pos){
  vec2 p=pos+survey;
  float along=dot(p,vec2(.906308,-.422618));
  float crossV=dot(p,vec2(.422618,.906308));
  float shore=crossV-landCoastCurve(along);
  float extra=coastProfile.x>0. && shore>0. && (shore<165. || (barrierRunup>0. && shore<190.))?backshoreExtension(along):0.;
  float d=extra>0.?duneCoordinate(shore,extra):shore;
  float beachFactor=smoothstep(-2.,4.,d);
  float surf=0.;
  if(beachFactor<1.){
   float offshore=max(0.,-d), shelf=1.-exp(-offshore/105.);
   float shoreface=-3.7*(1.-exp(-offshore/52.))-6.8*shelf*shelf*smoothstep(32.,78.,offshore);
   float barOffset=(d+34.)/11.;
   float longshoreBar=coastProfile.x>0.?barHeight(along,offshore,coastProfile.y):.72*exp(-barOffset*barOffset);
   surf=shoreface+longshoreBar;
  }
  if(beachFactor<=0.)return barrierHeight(surf,along,shore,extra);
  float berm=coastProfile.x>0.?(shore<24.+extra?terraceHeight(along,shore,extra,coastProfile.y):.88):.88*smoothstep(-2.,17.,d)+.14*sin(along*.14)*exp(-pow(abs(d-7.)/8.,2.));
  float foreShape=exp(-pow(abs(d-32.5)/10.5,2.));
  float foredune=0.;
  if(foreShape>1e-6){
   float foreAsym=.65+.55*smoothstep(21.,35.,d)*(1.-.35*smoothstep(35.,48.,d));
   float blowout=.42+.58*smoothstep(.24,.76,landNoise(vec2(along/44.+4.2,13.1)));
   foredune=(2.15+1.65*landNoise(vec2(along/68.,29.7)))*foreShape*foreAsym*blowout*(coastProfile.x>0.?coastProfile.z:1.);
  }
  float swaleMask=exp(-pow(abs(d-58.5)/14.5,2.));
  float swale=0.;
  if(swaleMask>1e-6){
   float swaleWave=-2.15+1.45*landNoise(vec2(along/32.+9.4,d/26.))+.50*landNoise(vec2(along/15.,d/14.+3.1));
   swale=swaleMask*swaleWave;
  }
  float backMask=smoothstep(70.,96.,d)*(1.-smoothstep(215.,265.,d));
  float backDunes=0.;
  if(backMask>0.){
   float warp=17.*landNoise(vec2(along/46.,d/26.))+7.*landNoise(vec2(along/20.+8.,d/48.));
   float phase=(d+warp)*.195;
   float ridge=.5+.5*sin(phase+.50*sin(phase-.48));
   float macroHills=3.2*(landNoise(vec2(along/64.,d/50.))-.42)+1.6*(landNoise(vec2(along/31.+11.,d/47.))-.45);
   backDunes=backMask*(.45+macroHills+(1.1+2.9*landNoise(vec2(along/51.,d/33.+17.)))*ridge*ridge);
  }
  float bayMask=smoothstep(230.,275.,d);
  float backBay=0.;
  if(bayMask>0.){
   float hammock=1.55*smoothstep(.56,.84,landNoise(vec2(along/38.+21.,d/38.+5.)));
   backBay=bayMask*(-1.35+hammock+.45*(landNoise(vec2(along/22.,d/22.))-.5));
  }
  if(coastProfile.x>0. && shore>155. && shore<300.)
   backBay+=lagoonFloor(along,shore,coastProfile.w)*smoothstep(155.,175.,shore)*(1.-smoothstep(275.,300.,shore));
  float micro=.065*(landNoise(vec2(along/5.5,crossV/5.5))-.5);
  return barrierHeight((1.-beachFactor)*surf+beachFactor*(berm+foredune+swale+backDunes+backBay+micro),along,shore,extra);
 }
 float landHeight(vec2 pos){
  float h=naturalBed(pos);
  if(barrierRunup<=0.)return h;
  vec2 p=pos+survey;
  return max(h,moundSurface(dot(p,vec2(.906308,-.422618)),dot(p,vec2(.422618,.906308))));
 }
 float baySalt(vec2 pos,float d,float h,float sea){
  float bay=.72*smoothstep(235.,275.,d);
  if(barrierRunup>0. && d>0. && d<275. && h<sea+1.1){
   float a=dot(pos+survey,vec2(.906308,-.422618));
   bay=max(bay,.63*smoothstep(186.,232.,d)*(1.-smoothstep(.12,.68,h-sea)));
   bay=max(bay,.64*barrierFacies(a,d,0.).x*(1.-smoothstep(.1,1.1,h-sea)));
  }
  if(coastProfile.x<=0. || d<=170. || d>=260. || h>sea+1.1)return bay;
  float along=dot(pos+survey,vec2(.906308,-.422618));
  float depression=-lagoonFloor(along,d,coastProfile.w);
  return max(bay,.49*smoothstep(.1,1.8,depression)*(1.-smoothstep(.1,1.1,h-sea)));
 }
`;

// Continuous coastal environmental fields matching CPU Wetland.environment(x,z).
// coastalClimateA = vec4(seaLevel, lensHeight, capillaryFringe, saltScale)
// coastalClimateB = vec4(moistureIndex, windDirX, windDirZ, sandScale)
export const coastalFieldsGLSL = `
 uniform vec4 coastalClimateA,coastalClimateB;
 struct CoastalField{
  float h,d,waterTable,moisture,salinity,windExposure,saltSpray,sandMobility,organicMatter,rosemaryInhibition;
 };
 float baldStrength(vec2 pos,float d,float h){
  float baseDatum=coastalClimateA.x,lensHeight=coastalClimateA.y,capFringe=coastalClimateA.z,saltScale=coastalClimateA.w;
  float moistIdx=coastalClimateB.x;
  float tideFactor=max(.74+.26*exp(-max(0.,d)/24.),smoothstep(225.,270.,d));
  float datum=baseDatum*tideFactor;
  float wt=datum+lensHeight*(1.-exp(-max(0.,d)/42.));
  float psi=max(0.,h-wt);
  float alphaVG=1.65/max(.15,capFringe);
  float se=psi<=0.?1.:pow(1.+pow(max(1e-6,alphaVG*psi),3.2),-.6875);
  float moist=h<=datum+.02?1.:clamp(se*.94+.06*clamp(moistIdx*.6,0.,1.),0.,1.);
  float sal=clamp(.92*exp(-max(0.,d)/18.)+baySalt(pos,d,h,baseDatum)+clamp(1.-moistIdx*.45,.1,.9)*.18+max(0.,datum)*.45,0.,1.);
  float spray=h<=datum?0.:saltScale*(.14+.86*exp(-max(0.,d)/56.))*pow(14./(14.+max(0.,d)),.42)*(1.+.18*clamp(h,0.,5.));
  float e=smoothstep(1.35,2.0,h)*(1.-smoothstep(.10,.26,moist))*(1.-smoothstep(.24,.46,spray))*(1.-smoothstep(.12,.30,sal));
  return e;
 }
 float rosemaryBaldAt(vec2 pos){
  vec2 worldP=pos+survey;
  ivec2 base=ivec2(floor(worldP/${BALD_CELL}.));
  float best=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   ivec2 c=base+ivec2(i,j);
   float rx=landHash(c*ivec2(13,37)+ivec2(5,9));
   float rz=landHash(c*ivec2(29,11)+ivec2(17,3));
   float gate=landHash(c*ivec2(41,23)+ivec2(11,19));
   if(gate<.56)continue;
   vec2 fp=(vec2(c)+vec2(.15+.70*rx,.15+.70*rz))*${BALD_CELL}.-survey;
   vec2 diff=pos-fp;float d2=dot(diff,diff);
   if(d2>64.)continue;
   float fd=landShoreDist(fp),fh=landHeight(fp);
   float str=baldStrength(fp,fd,fh);
   if(str<.22)continue;
   float halo=exp(-d2/5.5225)*str;
   best=max(best,halo);
  }
  return clamp(best,0.,1.);
 }
 CoastalField sampleCoastalField(vec2 pos,float h,float slope){
  CoastalField f;
  f.h=h;
  f.d=landShoreDist(pos);
  float baseDatum=coastalClimateA.x,lensHeight=coastalClimateA.y,capFringe=coastalClimateA.z,saltScale=coastalClimateA.w;
  float moistIdx=coastalClimateB.x,sandScale=coastalClimateB.w;
  vec2 wDir=coastalClimateB.yz;
  float tideFactor=max(.74+.26*exp(-max(0.,f.d)/24.),smoothstep(225.,270.,f.d));
  float datum=baseDatum*tideFactor;
  f.waterTable=datum+lensHeight*(1.-exp(-max(0.,f.d)/42.));
  float dtw=h-f.waterTable;
  float psi=max(0.,dtw);
  float alphaVG=1.65/max(.15,capFringe);
  float se=psi<=0.?1.:pow(1.+pow(max(1e-6,alphaVG*psi),3.2),-.6875);
  f.moisture=h<=datum+.02?1.:clamp(se*.94+.06*clamp(moistIdx*.6,0.,1.),0.,1.);
  float gulfSal=.92*exp(-max(0.,f.d)/18.);
  float baySal=baySalt(pos,f.d,h,baseDatum);
  float lensDil=clamp(1.-moistIdx*.45,.08,.85)*.16*exp(-max(0.,dtw)/1.8);
  f.salinity=clamp(gulfSal+baySal+lensDil+max(0.,datum)*.45,0.,1.);
  // Jackson & Hunt (1975) / Hesp (2002) topographic speedup & upwind lee shelter
  float h6=landHeight(pos-wDir*6.),h16=landHeight(pos-wDir*16.),h34=landHeight(pos-wDir*34.),h58=landHeight(pos-wDir*58.);
  float relief=(h-h6)*.14+(h-h16)*.09+(h-h34)*.055+(h-h58)*.035;
  float shelter=max(0.,max(max(h6-h,h16-h*.95-.2),max(h34-h-.55,h58-h-1.05)));
  f.windExposure=clamp(1.+relief-clamp(shelter*.34,0.,.68),.28,1.58);
  float spDecay=(.14+.86*exp(-max(0.,f.d)/56.))*pow(14./(14.+max(0.,f.d)),.42);
  f.saltSpray=h<=datum?0.:saltScale*spDecay*f.windExposure*(1.+.18*clamp(h,0.,5.));
  f.sandMobility=h<=datum?0.:sandScale*pow(1.-f.moisture,2.2)*pow(f.windExposure,1.8)*(.30+.70*exp(-max(0.,f.d)/80.))*(1.-.45*smoothstep(.25,.6,slope));
  f.rosemaryInhibition=rosemaryBaldAt(pos);
  float habitatD=f.d;
  if(coastProfile.x>0. && f.d>10. && f.d<165.)
   habitatD=duneCoordinate(f.d,backshoreExtension(dot(pos+survey,vec2(.906308,-.422618))));
  float swaleOrg=smoothstep(-.25,.25,f.moisture)*(1.-smoothstep(.35,.75,f.sandMobility))*smoothstep(32.,68.,habitatD);
  float scrubOrg=smoothstep(.95,2.2,h)*(1.-smoothstep(.15,.45,f.sandMobility))*smoothstep(65.,115.,habitatD);
  f.organicMatter=clamp((.62*swaleOrg+.34*scrubOrg)*(1.-.85*f.rosemaryInhibition),0.,1.);
  return f;
 }`;

export function waterSurfaceHeight(land, x, z, windSpeed = 0) {
 if (!land) return 0;
 const d = land.shoreDistance(x, z);
 const seaLevel = land.waterDatum ?? land.climate?.seaLevelOffset ?? 0;
 const lensHeight = land.hydrology?.lensHeight ?? 0.31;
 const tideFactor = Math.max(0.74 + 0.26 * Math.exp(-Math.max(0, d) / 24), smoothstep(225, 270, d));
 const datum = seaLevel * tideFactor;
 const localWT = datum + lensHeight * (1 - Math.exp(-Math.max(0, d) / 42));
 const swashPad = 0.14 + 0.014 * Math.max(0, windSpeed - 5);
 const swash = swashPad * Math.exp(-Math.max(0, d) / 6.5);
 return Math.max(datum + swash, localWT);
}

export function isDrySandAt(land, x, z, windSpeed = 0, margin = 0.06) {
 if (!land) return true;
 return land.height(x, z) >= waterSurfaceHeight(land, x, z, windSpeed) + margin;
}

function baldSeedAt(cx, cz) {
 const rx = hash(Math.imul(cx, 13) + 5, Math.imul(cz, 37) + 9);
 const rz = hash(Math.imul(cx, 29) + 17, Math.imul(cz, 11) + 3);
 const gate = hash(Math.imul(cx, 41) + 11, Math.imul(cz, 23) + 19);
 if (gate < 0.56) return null;
 return {
  wx: (cx + 0.15 + 0.70 * rx) * BALD_CELL,
  wz: (cz + 0.15 + 0.70 * rz) * BALD_CELL
 };
}

// The scene, wildlife and the initial wind bed must agree on the sites
// left available around planted crowns. Only the wind bed freezes its inputs.
export function plantedCrowns(land,tx,tz,assets,placed){
 const crowns=land.crowns(tx,tz,assets).filter(s=>placed.every(p=>Math.hypot(p.x-s.x,p.z-s.z)>1.1));
 for(const p of placed){
  if(Math.floor(p.x/REED_TILE)===tx&&Math.floor(p.z/REED_TILE)===tz)
   crowns.push({...p,speciesId:assets[p.variant]?.speciesId??p.speciesId});
 }
 return crowns;
}

const windFetch=[0,6,16,34,58];
export class Wetland {
 constructor(seed, climate = DEFAULT_COASTAL_CLIMATE, sandMaterial = null, coastVersion = 0, runup = 0) {
  this.coastVersion = coastVersion;
  this.coastProfile = coastVersion === 1 ? regionalProfile(seed) : null;
  this.barrierRunup = this.coastProfile ? runup : 0;
  this.barrierRevision = 0;
  this.seed = seed >>> 0;
  this.sandMaterial = sandMaterial;
  this.setClimate(climate, sandMaterial);
  // Loose shoreline objects inherit the habitat at world generation. A tide
  // changes their transport, not the identity of the contents of a tile.
  this.depositionHabitat=Object.create(this);
  this.depositionHabitat.setClimate(this.climate,sandMaterial);
  // Mask the live tide. Each survey reads its own formation climate,
  // even if a worker first constructs it under a different water level.
  this.depositionHabitat.waterDatum=null;
  const rng = randomSequence(this.seed);
  const along0 = (rng() - 0.5) * 16000;
  const extra = this.coastProfile ? backshoreExtension(this.coastProfile,along0) : 0;
  const cross0 = 50 + extra;
  const baseX = ALONG_DIR_X * along0 + INLAND_DIR_X * cross0;
  const baseZ = ALONG_DIR_Z * along0 + INLAND_DIR_Z * cross0;
  const sample = (x,z) => land(x,z,this.coastProfile);
  let best = Infinity;
  // Survey along the interdunal foredune-toe / slack-pond corridor so (0,0) opens onto
  // a sloping pond bank overlooking both a primary foredune blowout and the open Gulf.
  for (let i = 0; i < 640; i++) {
   const alongShift = (i % 32 - 16) * 6.5 + (rng() - 0.5) * 3;
   const crossShift = (Math.floor(i / 32) - 10) * 2.2;
   const px = baseX + ALONG_DIR_X * alongShift + INLAND_DIR_X * crossShift;
   const pz = baseZ + ALONG_DIR_Z * alongShift + INLAND_DIR_Z * crossShift;
   const d = crossShore(px, pz);
   const ridgeD = this.coastProfile ? duneCoordinate(d,backshoreExtension(this.coastProfile,along0+alongShift)) : d;
   if (ridgeD < 36 || ridgeD > 66) continue;
   const h = sample(px, pz);
   const slope = Math.hypot(sample(px + 1, pz) - h, sample(px, pz + 1) - h);
   const pond = Math.min(
    sample(px + ALONG_DIR_X * 11, pz + ALONG_DIR_Z * 11),
    sample(px - ALONG_DIR_X * 11, pz - ALONG_DIR_Z * 11),
    sample(px + INLAND_DIR_X * 9, pz + INLAND_DIR_Z * 9)
   );
   const foredune = Math.max(
    sample(px - INLAND_DIR_X * 20, pz - INLAND_DIR_Z * 20),
    sample(px - INLAND_DIR_X * 25, pz - INLAND_DIR_Z * 25)
   );
   const backdune = sample(px + INLAND_DIR_X * 36, pz + INLAND_DIR_Z * 36);
   const cost = Math.abs(h - 0.24) * 1.4
    + Math.abs(slope - 0.16) * 0.55
    + 1.6 * Math.max(0, pond + 0.55)
    + 0.9 * Math.max(0, 2.3 - foredune)
    + 0.45 * Math.max(0, 1.5 - backdune);
   if (cost < best) { best = cost; this.x = px; this.z = pz; }
   if (cost < 0.04) break;
  }
 }

 setClimate(climate = DEFAULT_COASTAL_CLIMATE, sandMaterial = this.sandMaterial ?? null) {
  this.sandMaterial = sandMaterial;
  this.climate = {...DEFAULT_COASTAL_CLIMATE, ...(climate || {})};
  this.hydrology = climateHydrology(this.climate, sandMaterial);
  const rad = this.climate.prevailingWindHeading * Math.PI / 180;
  this.windDirX = Math.cos(rad);
  this.windDirZ = Math.sin(rad);
 }

 // Wildlife tests several nearly coincident footholds per limb per update.
 // Interpolate the immutable bed on a 12.5 cm lattice. Direct-mapped keys keep
 // storage bounded as the coast streams. Edits are sampled separately at x,z.
 faunaHeight(x,z) {
  if(!this.faunaBed){
   const count=32768;
   this.faunaBed={ix:new Float64Array(count).fill(NaN),iz:new Float64Array(count),height:new Float32Array(count)};
   const cells=8192;
   this.faunaCells={x:new Float64Array(cells).fill(NaN),z:new Float64Array(cells),corners:new Float32Array(cells*4)};
  }
  const u=x*8,v=z*8,i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
  // Successive feet and prey queries usually land in an already sampled cell.
  // Keep its four exact node values together for a single tag lookup.
  const cells=this.faunaCells,slot=(Math.imul(i,73856093)^Math.imul(j,19349663))&(cells.x.length-1);
  const at=slot*4,h=cells.corners;
  if(cells.x[slot]!==i||cells.z[slot]!==j){
   cells.x[slot]=i;cells.z[slot]=j;
   h[at]=this.faunaBedNode(i,j);h[at+1]=this.faunaBedNode(i+1,j);
   h[at+2]=this.faunaBedNode(i,j+1);h[at+3]=this.faunaBedNode(i+1,j+1);
  }
  const a=h[at],b=h[at+1],c=h[at+2],d=h[at+3];
  return (a+(b-a)*fx)*(1-fz)+(c+(d-c)*fx)*fz;
 }

 faunaBedNode(x,z) {
  const bed=this.faunaBed,i=(Math.imul(x,73856093)^Math.imul(z,19349663))&(bed.height.length-1);
  if(bed.ix[i]!==x||bed.iz[i]!==z){
   bed.ix[i]=x;bed.iz[i]=z;bed.height[i]=this.height(x*.125,z*.125);
  }
  return bed.height[i];
 }

 height(x, z) {
  const u=x+this.x,v=z+this.z,h=land(u,v,this.coastProfile,this.barrierRunup);
  if(!this.barrierRunup)return h;
  return Math.max(h,fillSurface(this.coastProfile,ALONG_DIR_X*u+ALONG_DIR_Z*v,INLAND_DIR_X*u+INLAND_DIR_Z*v));
 }

 setBarrierRunup(value) {
  if(this.barrierRunup===value)return;
  this.barrierRunup=value;
  this.barrierRevision++;
  this.faunaBed=null;
  this.height.invalidate?.();
 }

 addTidalCurrent(flow,x,z,rate){
  if(!this.barrierRunup || !rate)return;
  const a=ALONG_DIR_X*(x+this.x)+ALONG_DIR_Z*(z+this.z),d=this.shoreDistance(x,z);
  const jet=inletStrength(a,d,this.coastProfile[3]);
  const branch=creekCurrent(a,d,this.coastProfile[3],rate);
  if(branch){
   flow.x+=(1-jet)*(branch.cross*INLAND_DIR_X+branch.along*ALONG_DIR_X);
   flow.z+=(1-jet)*(branch.cross*INLAND_DIR_Z+branch.along*ALONG_DIR_Z);
  }
  const speed=clamp(5*rate,-.9,.9)*jet;
  const bend=9/56*Math.cos(d/56)+4/29*Math.cos(d/29+.6);
  flow.x+=speed*(INLAND_DIR_X+bend*ALONG_DIR_X);
  flow.z+=speed*(INLAND_DIR_Z+bend*ALONG_DIR_Z);
 }

 sedimentAt(x,z) {
  if(!this.barrierRunup)return null;
  const along=ALONG_DIR_X*(this.x+x)+ALONG_DIR_Z*(this.z+z),d=this.shoreDistance(x,z);
  const extra=d>0&&d<190?backshoreExtension(this.coastProfile,along):0;
  const fill=moundDepth(x+this.x,z+this.z,along,this.coastProfile,this.barrierRunup);
  return {along,d,fill,...barrierFacies(along,d,extra,this.coastProfile[3],this.barrierRunup)};
 }

 aquiferHead(d,datum) {
  if(datum===undefined)datum=this.climate.seaLevelOffset*Math.max(.74+.26*Math.exp(-Math.max(0,d)/24),smoothstep(225,270,d));
  return datum+this.hydrology.lensHeight*(1-Math.exp(-Math.max(0,d)/42));
 }

 coreAt(x,z) {
  const f=this.sedimentAt(x,z);
  if(!f)return null;
  const layers=sedimentCore(f.along,f.d,f.sheet,f.cut,f.shoal);
  if(f.fill>0)layers.unshift({name:'Mound sand',thickness:f.fill});
  return layers;
 }

 shoreDistance(x, z) {
  return crossShore(x + this.x, z + this.z);
 }

 slope(x, z, h = this.height(x, z)) {
  const dx = this.height(x + 0.4, z) - h;
  const dz = this.height(x, z + 0.4) - h;
  return Math.hypot(dx, dz) / 0.4;
 }

 // Survey prior to loading. Storm sediment and the groundwater boundary
 // also feed the live effective-stress solve.
 seepSite(x,z,externalHead=this.climate.seaLevelOffset){
  if(!this.barrierRunup)return 0;
  return seepPotential(this.environment(x,z),this.sedimentAt(x,z),externalHead);
 }

 // Cover every sample feeding a wind estimate, including the caller's
 // gradient stencil and the radius over which it reuses the estimate.
 windEditRevision(x,z,pad){
  const sand=this._sandTerrainRef;
  if(!sand)return 0;
  const version=sand.version+(sand.shoreBed?.version??0);
  if(!version)return 0;
  const cut=sand.editBounds,mound=sand.shoreBed;
  if(sand.version&&!cut||mound?.islands?.length&&!mound.bounds)return version;
  for(const d of windFetch){
   const u=x-this.windDirX*d,v=z-this.windDirZ*d;
   if(cut&&u>=cut.x0-pad&&u<=cut.x1+pad&&v>=cut.z0-pad&&v<=cut.z1+pad)return version;
   const b=mound?.bounds;
   if(b&&u>=b.x0-pad&&u<=b.x1+pad&&v>=b.z0-pad&&v<=b.z1+pad)return version;
  }
  return 0;
 }

 windExposure(x, z, h = this.height(x, z)) {
  const wx = this.windDirX, wz = this.windDirZ;
  const h6 = this.height(x - wx * windFetch[1], z - wz * windFetch[1]);
  const h16 = this.height(x - wx * windFetch[2], z - wz * windFetch[2]);
  const h34 = this.height(x - wx * windFetch[3], z - wz * windFetch[3]);
  const h58 = this.height(x - wx * windFetch[4], z - wz * windFetch[4]);
  const relief = (h - h6) * 0.14 + (h - h16) * 0.09 + (h - h34) * 0.055 + (h - h58) * 0.035;
  const shelter = Math.max(0, h6 - h, h16 - h * 0.95 - 0.2, h34 - h - 0.55, h58 - h - 1.05);
  return clamp(1 + relief - clamp(shelter * 0.34, 0, 0.68), 0.28, 1.58);
 }

 rosemaryBaldStrength(px, pz) {
  const d = this.shoreDistance(px, pz), h = this.height(px, pz);
  const {seaLevelOffset} = this.climate;
  const {lensHeight, capillaryFringe, moistureIndex, saltScale} = this.hydrology;
  const tideFactor = Math.max(0.74 + 0.26 * Math.exp(-Math.max(0, d) / 24), smoothstep(225, 270, d));
  const datum = seaLevelOffset * tideFactor;
  const wt = datum + lensHeight * (1 - Math.exp(-Math.max(0, d) / 42));
  const psi = Math.max(0, h - wt);
  const alphaVG = 1.65 / Math.max(0.15, capillaryFringe);
  const se = psi <= 0 ? 1 : Math.pow(1 + Math.pow(Math.max(1e-6, alphaVG * psi), 3.2), -0.6875);
  const moist = h <= datum + 0.02 ? 1 : clamp(se * 0.94 + 0.06 * clamp(moistureIndex * 0.6, 0, 1), 0, 1);
  const sal = clamp(0.92 * Math.exp(-Math.max(0, d) / 18) + baySalt(this.coastProfile,ALONG_DIR_X*(px+this.x)+ALONG_DIR_Z*(pz+this.z),d,h,seaLevelOffset,this.barrierRunup) + clamp(1 - moistureIndex * 0.45, 0.1, 0.9) * 0.18 + Math.max(0, datum) * 0.45, 0, 1);
  const spray = h <= datum ? 0 : saltScale * (0.14 + 0.86 * Math.exp(-Math.max(0, d) / 56)) * Math.pow(14 / (14 + Math.max(0, d)), 0.42) * (1 + 0.18 * clamp(h, 0, 5));
  return smoothstep(1.35, 2.0, h) * (1 - smoothstep(0.10, 0.26, moist)) * (1 - smoothstep(0.24, 0.46, spray)) * (1 - smoothstep(0.12, 0.30, sal));
 }

 rosemaryInhibition(x, z) {
  const wx = x + this.x, wz = z + this.z;
  const bx = Math.floor(wx / BALD_CELL), bz = Math.floor(wz / BALD_CELL);
  let best = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
   const seed = baldSeedAt(bx + i, bz + j);
   if (!seed) continue;
   const fx = seed.wx - this.x, fz = seed.wz - this.z;
   const dx = x - fx, dz = z - fz, d2 = dx * dx + dz * dz;
   if (d2 > 64) continue;
   const str = this.rosemaryBaldStrength(fx, fz);
   if (str < 0.22) continue;
   const halo = Math.exp(-d2 / 5.5225) * str;
   if (halo > best) best = halo;
  }
  return clamp(best, 0, 1);
 }

 environment(x, z, h = this.height(x, z)) {
  const d = this.shoreDistance(x, z);
  const slopeX=(this.height(x+.4,z)-h)/.4, slopeZ=(this.height(x,z+.4)-h)/.4;
  const slope = Math.hypot(slopeX, slopeZ);
  const {seaLevelOffset} = this.climate;
  const {capillaryFringe, moistureIndex, saltScale, sandScale} = this.hydrology;
  const tideFactor = Math.max(0.74 + 0.26 * Math.exp(-Math.max(0, d) / 24), smoothstep(225, 270, d));
  const datum = seaLevelOffset * tideFactor;
  const waterTable = this.aquiferHead(d,datum);
  const depthToWater = h - waterTable;
  const psi = Math.max(0, depthToWater);
  const alphaVG = 1.65 / Math.max(0.15, capillaryFringe);
  const se = psi <= 0 ? 1 : Math.pow(1 + Math.pow(Math.max(1e-6, alphaVG * psi), 3.2), -0.6875);
  const moisture = h <= datum + 0.02 ? 1
   : clamp(se * 0.94 + 0.06 * clamp(moistureIndex * 0.6, 0, 1), 0, 1);
  const gulfSal = 0.92 * Math.exp(-Math.max(0, d) / 18);
  const along = ALONG_DIR_X*(x+this.x) + ALONG_DIR_Z*(z+this.z);
  const baySal = baySalt(this.coastProfile,along,d,h,seaLevelOffset,this.barrierRunup);
  const lensDil = clamp(1 - moistureIndex * 0.45, 0.08, 0.85) * 0.16 * Math.exp(-Math.max(0, depthToWater) / 1.8);
  const salinity = clamp(gulfSal + baySal + lensDil + Math.max(0, datum) * 0.45, 0, 1);
  const windExposure = this.windExposure(x, z, h);
  const spDecay = (0.14 + 0.86 * Math.exp(-Math.max(0, d) / 56)) * Math.pow(14 / (14 + Math.max(0, d)), 0.42);
  const saltSpray = h <= datum ? 0 : saltScale * spDecay * windExposure * (1 + 0.18 * clamp(h, 0, 5));
  const sandMobility = h <= datum ? 0
   : sandScale * Math.pow(1 - moisture, 2.2) * Math.pow(windExposure, 1.8) * (0.30 + 0.70 * Math.exp(-Math.max(0, d) / 80)) * (1 - 0.45 * smoothstep(0.25, 0.6, slope));
  const rosemaryInhibition = this.rosemaryInhibition(x, z);
  const extra = this.coastProfile && d>0 && (d<165 || this.barrierRunup && d<190) ? backshoreExtension(this.coastProfile,along) : 0;
  const habitatD = extra ? duneCoordinate(d,extra) : d;
  const swaleOrg = smoothstep(-0.25, 0.25, moisture) * (1 - smoothstep(0.35, 0.75, sandMobility)) * smoothstep(32, 68, habitatD);
  const scrubOrg = smoothstep(0.95, 2.2, h) * (1 - smoothstep(0.15, 0.45, sandMobility)) * smoothstep(65, 115, habitatD);
  const organicMatter = clamp((0.62 * swaleOrg + 0.34 * scrubOrg) * (1 - 0.85 * rosemaryInhibition), 0, 1);
  let duneCover = 1, pioneerCover = 1, strand=0, burial=0;
  if (this.coastProfile && d >= 0 && d < 70) {
   duneCover = smoothstep(18+extra,27+extra,d);
   const oldLine = strandTrace(along,d,extra,true);
   strand=Math.max(oldLine,strandTrace(along,d,extra,false));
   pioneerCover = Math.max(duneCover, .025*smoothstep(15,24,d) + .27*oldLine);
  }
  if(this.barrierRunup && d>-40 && d<302){
   const f=barrierFacies(along,d,extra,this.coastProfile[3],this.barrierRunup);
   burial=f.sheet+moundDepth(x+this.x,z+this.z,along,this.coastProfile,this.barrierRunup);
   const cover=(1-f.cut)*(1-smoothstep(.035,.47,burial));
   duneCover*=cover;pioneerCover*=cover;
  }
  return {
   duneCover, pioneerCover, strand, burial, elevation: h, shoreDistance: d, slope, slopeX, slopeZ, waterTable, depthToWater,
   moisture, salinity, windExposure, saltSpray, sandMobility,
   organicMatter, rosemaryInhibition, windDirX: this.windDirX, windDirZ: this.windDirZ
  };
 }

 suitability(x, z, h = this.height(x, z)) {
  const env = this.environment(x, z, h);
  const reed = SPECIES_BY_ID.get('coastal-reed');
  const s = speciesSuitability(reed, env);
  if (s <= 0) return 0;
  return s * (0.15 + 0.85 * smoothstep(0.20, 0.75, noise((x + this.x) / 9, (z + this.z) / 9)));
 }

 // Wind-aligned biogeomorphic nebkha hummock vs blowout corridor patch field (Stallins 2005).
 nebkhaPatch(x, z) {
  const wx = x + this.x, wz = z + this.z;
  const alongW = wx * this.windDirX + wz * this.windDirZ;
  const crossW = -wx * this.windDirZ + wz * this.windDirX;
  const macro = noise(alongW / 24 + 3.7, crossW / 18 - 5.1);
  const meso = noise(alongW / 8.5 - 7.3, crossW / 6.5 + 11.4);
  return smoothstep(0.16, 0.80, 0.62 * macro + 0.38 * meso);
 }

 // Initial vegetative spread is limited by establishment niches, annual
 // flooding, safe rooting surface and the spatial reach of mature clones.
 // The same occupancy drives both individual ramets and distant cohorts.
 cloneCover(x,z){
  const wx=x+this.x,wz=z+this.z;
  return smoothstep(.21,.55,.72*noise(wx/15,wz/15)+.28*noise(wx/4,wz/4));
 }
 clonalHabitat(env){
  const wet=inundation(env.elevation-this.climate.seaLevelOffset);
  const saline=smoothstep(.13,.43,env.salinity);
  const bank=1-smoothstep(.14,.44,env.slope);
  return {
   tidal:bank*saline*(.25+.75*smoothstep(0,.15,wet))*(1-smoothstep(.78,1,wet)),
   fresh:bank*(1-saline)*smoothstep(-.55,-.25,env.elevation-this.climate.seaLevelOffset),
   dune:(1-wet)*(1-smoothstep(.28,.58,env.slope)),
   understory:(1-wet)*(1-smoothstep(.08,.36,env.sandMobility))
  };
 }

 // Deterministic, travel-order-independent clonal recruitment across all active coastal species.
 crowns(tx, tz, assetsOrCount = COASTAL_SPECIES.length) {
  const speciesPool = [];
  const recruits = new Map();
  const regional=this.regionalPalms?new Map():null;
  let hammock;
  let marsh,swale,scrub,chapman,chrysoma,verbesina,yucca,balduina,drift,perennial,autumn,apple,holly,dryHolly,berries,bays,croton,blanket,blueberry,spurge,primrose,amaranth,sandspur;
  if (Array.isArray(assetsOrCount)) {
   for (const [variant, a] of assetsOrCount.entries()) {
    // A missing asset leaves its slot empty. Never turn it into a reed.
    if(!a)continue;
    if(a.speciesId===chapmanOak.id){
     (chapman??=[])[a.id.endsWith('-young')?1:0]=variant;
     continue;
    }
    if(hammockTrees.some(t=>t.id===a.speciesId)){
     hammock??={};
     (hammock[a.speciesId]??=[])[a.id.endsWith('-young')?2:0]=variant;
     continue;
    }
    if(a.speciesId===redBay.id){
     (bays??=[])[a.id.endsWith('-young')?2:0]=variant;
     continue;
    }
    if(a.speciesId===yaupon.id||a.speciesId===sandHolly.id||a.speciesId===sparkleberry.id){
     const stage=a.id.endsWith('-young')?2:a.id.endsWith('-flowering')?1:0;
     const slots=a.speciesId===sparkleberry.id?(berries??=[]):a.speciesId===sandHolly.id?(dryHolly??=[]):(holly??=[]);
     slots[stage]=variant;
     continue;
    }
    if(a.speciesId===adamsNeedle.id){(yucca??=[])[a.id.endsWith('-young')?1:0]=variant;continue;}
    if(a.speciesId===honeycombhead.id){balduina=variant;continue;}
    if(a.speciesId===frostweed.id){verbesina=variant;continue;}
    if(a.speciesId===woodyGoldenrod.id){chrysoma=variant;continue;}
    if(a.speciesId===duneBlueberry.id){blueberry=variant;continue;}
    if(a.speciesId===duneSandspur.id){sandspur=variant;continue;}
    if(a.speciesId===seabeachAmaranth.id){amaranth=variant;continue;}
    if(a.speciesId===beachPrimrose.id){primrose=variant;continue;}
    if(a.speciesId===blanketflower.id){blanket=variant;continue;}
    if(a.speciesId===seasideSpurge.id){spurge=variant;continue;}
    if(a.speciesId===beachCroton.id){croton=variant;continue;}
    if(a?.speciesId===gopherApple.id){apple=variant;continue;}
    if(a?.speciesId===goldenrod.id){autumn=variant;continue;}
    if(a?.speciesId===groundcherry.id){perennial=variant;continue;}
    if(a?.speciesId===beachBean.id){drift=variant;continue;}
    if(a?.speciesId===myrtleOak.id){scrub=variant;continue;}
    if(swaleById.has(a?.speciesId)){
     (swale??=new Map()).set(a.speciesId,variant);
     continue;
    }
    if(marshById.has(a?.speciesId)){
     (marsh??=new Map()).set(a.speciesId,variant);
     continue;
    }
    if(a?.ecology?.palmRole){
     if(a.ecology.palmRole==='regional')regional?.set(a.id,variant);
     if(a.ecology.palmRole==='recruit')recruits.set(a.speciesId,variant);
     continue;
    }
    const spec = SPECIES_BY_ID.get(a?.speciesId) ?? COASTAL_SPECIES.find(s => a?.id === 'example-' + s.id || a?.name === s.name) ?? COASTAL_SPECIES[0];
    speciesPool.push({variant, spec});
   }
  } else {
   const count = Math.max(1, Number(assetsOrCount) || 1);
   if (count === 1) speciesPool.push({variant: 0, spec: COASTAL_SPECIES[0]});
   else for (let v = 0; v < Math.min(count, COASTAL_SPECIES.length); v++) speciesPool.push({variant: v, spec: COASTAL_SPECIES[v]});
  }
  if(!speciesPool.length&&!marsh&&!swale&&!bays&&!berries&&autumn===undefined&&perennial===undefined&&drift===undefined&&scrub===undefined)return [];

  const salt = (Math.floor(hash(tx, tz) * 4294967296) ^ this.seed) >>> 0;
  const r = randomSequence(salt);
  const out = [];
  // Crowns are append-only during a tile survey. For dense stands, check
  // clearance against local roots before sampling the soil and wind.
  let indexed=0,buckets;
  const nearSame = (x,z,radius) => {
   const r2=radius*radius;
   if(!this.varyPlantTraits||out.length<64)return out.some(p=>(p.x-x)**2+(p.z-z)**2<r2);
   buckets??=new Map();
   while(indexed<out.length){
    const p=out[indexed++],k=Math.floor(p.x)*256+Math.floor(p.z);
    let row=buckets.get(k);
    if(!row)buckets.set(k,row=[]);
    row.push(p);
   }
   for(let i=Math.floor(x-radius);i<=x+radius;i++)for(let j=Math.floor(z-radius);j<=z+radius;j++){
    const row=buckets.get(i*256+j);
    if(row)for(const p of row)if((p.x-x)**2+(p.z-z)**2<r2)return true;
   }
   return false;
  };

  const emitColony = (entry, cx, cz, founderIdx, patchVal = 0.5, founderEnv, cloneRandom, single=false) => {
   const draw = cloneRandom ?? r;
   const {variant, spec} = entry;
   const [rMin, rMax] = spec.ramets;
   const denseHummock = patchVal > 0.42 && (spec.guild === 'foredune' || spec.guild === 'wetland' || spec.id === 'beach-elder');
   const maxRamets = denseHummock ? rMax + 1 : rMax;
   const count = single?1:rMin + Math.floor(draw() * (maxRamets - rMin + 1));
   const orientation = draw() * Math.PI * 2;
   const colonyScale = (denseHummock ? 0.84 : 0.78) + 0.34 * draw();
   const isSward = typeof founderIdx === 'string' && founderIdx.startsWith('sward-');
   const clearScale = isSward ? 0.46 : (denseHummock ? 0.56 : 0.72);
   for (let j = 0; j < count; j++) {
    // A Serenoa colony follows creeping, occasionally forked rhizomes.
    const azimuthJitter = draw();
    const saw = spec.id === 'saw-palmetto';
    const angle = saw ? orientation + (j === 2 ? Math.PI : 0) + .59*(azimuthJitter-.5)
                      : orientation + j * 2.39996 + .45*azimuthJitter;
    const reach = !j ? 0 : spec.spreadRadius * (saw ? (j === 3 ? .87 : .50) + .13*draw() : Math.sqrt(draw()));
    const x = cx + reach * Math.cos(angle), z = cz + reach * Math.sin(angle);
    if (nearSame(x, z, spec.minClearance * clearScale)) continue;
    const env = j===0 && founderEnv ? founderEnv : this.environment(x, z);
    const {elevation:y,slopeX,slopeZ}=env;
    const suit = speciesSuitability(spec, env);
    if (suit < 0.07) continue;
    if (cloneRandom && j && suit*clonalGrowth(spec,this.clonalHabitat(env))<.035) continue;
    const plast = phenotypicPlasticity(spec, env, draw);
    const size = Math.max(0.45, Math.min(1.45, colonyScale * plast.sizeScale));

    const recruit=recruits.get(spec.id);
    // Long-lived, trunkless Sabal establishment; a few Serenoa crowns are
    // young seedlings among mature clonal ramets. Site age survives streaming.
    const young=recruit!==undefined && hash(x+this.x,z+this.z)<(spec.id==='cabbage-palm'?.34:.12);
    out.push({
     id: 'stand/' + tx + '/' + tz + '/' + founderIdx + '/' + j,
     x, y, z, terrainY:y, yaw: draw() * Math.PI * 2, size, variant:young?recruit:variant, speciesId: spec.id,
     subVariant: draw() < 0.5 ? 0 : 1,
     vitality: plast.vitality, leanX: plast.leanX, leanZ: plast.leanZ,
     slopeX, slopeZ,
     hueShift: (draw() - 0.5) * 0.16
    });
    if(this.varyPlantTraits)out.at(-1).leafSite=leafHabitat(spec.id,env);
   }
  };

  // Pass 1: Deterministic Florida Rosemary founders synchronized with allelopathic balds
  const rosemaryEntry = speciesPool.find(e => e.spec.id === 'rosemary');
  if (rosemaryEntry) {
   const x0 = tx * REED_TILE, x1 = (tx + 1) * REED_TILE;
   const z0 = tz * REED_TILE, z1 = (tz + 1) * REED_TILE;
   const cx0 = Math.floor((x0 + this.x) / BALD_CELL), cx1 = Math.floor((x1 + this.x) / BALD_CELL);
   const cz0 = Math.floor((z0 + this.z) / BALD_CELL), cz1 = Math.floor((z1 + this.z) / BALD_CELL);
   let bIdx = 0;
   for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
    const seed = baldSeedAt(cx, cz);
    if (!seed) continue;
    const fx = seed.wx - this.x, fz = seed.wz - this.z;
    if (fx < x0 || fx >= x1 || fz < z0 || fz >= z1) continue;
    const str = this.rosemaryBaldStrength(fx, fz);
    if (str >= 0.22) emitColony(rosemaryEntry, fx, fz, 'bald-' + bIdx++, 0.6);
   }
  }

  // Pass 2: Stochastic ecological lottery across the 18x18 m tile driven by
  // Stallins nebkha/blowout spatial clustering and Gibson & Looney zonation.
  const attempts = speciesPool.length === 1 ? 48 : 38;
  for (let i = 0; i < attempts; i++) {
   const cx = (tx + r()) * REED_TILE, cz = (tz + r()) * REED_TILE;
   const y = this.height(cx, cz);
   if (y < this.climate.seaLevelOffset - 0.62) continue;
   const env = this.environment(cx, cz, y);

   const patch = this.nebkhaPatch(cx, cz);
   const weights = [];
   let total = 0;
   for (const entry of speciesPool) {
    const sid = entry.spec.id;
    let w = speciesSuitability(entry.spec, env);
    if (sid === 'sea-oats' || sid === 'bitter-panic' || sid === 'beach-elder' || sid === 'gulf-bluestem' ||
        sid === 'saltmeadow-cordgrass' || sid === 'seashore-dropseed' || sid === 'broomsedge') {
     w *= 0.28 + 1.45 * patch;
    } else if (sid === 'railroad-vine' || sid === 'goldenaster' || sid === 'prickly-pear' || sid === 'sea-rocket' ||
               sid === 'dune-sunflower' || sid === 'sea-purslane' || sid === 'gulf-lupine') {
     // Edge / blowout colonists skirt hummocks and advance across open quartz sand
     w *= 0.35 + 0.65 * (1 - 0.55 * patch);
    } else if (sid === 'rosemary') {
     w *= 0.28;
    } else if (entry.spec.guild === 'wetland') {
     w *= 0.55 + 0.78 * patch;
    } else if (sid === 'beach-pennywort') {
     w *= 0.45 + 0.85 * patch;
    } else if (sid === 'slash-pine' || sid === 'sand-pine' || sid === 'sand-live-oak' || sid === 'cabbage-palm') {
     w *= 0.85 + 1.65 * patch;
    } else {
     w *= 0.35 + 0.85 * patch;
    }
    weights.push(w);
    total += w;
   }
   const maxSuit = Math.max(...weights);
   if (total <= 1e-4 || r() >= Math.min(0.95, maxSuit * 1.15)) continue;

   let pick = r() * total, chosen = speciesPool[0];
   for (let k = 0; k < speciesPool.length; k++) {
    pick -= weights[k];
    if (pick <= 0) { chosen = speciesPool[k]; break; }
   }
   emitColony(chosen, cx, cz, i, patch, env);
  }

  // Pass 3: High-density FNAI dune & coastal grassland sward recruitment.
  if (speciesPool.length > 1) {
   const grassIds = new Set([
    'sea-oats', 'bitter-panic', 'gulf-bluestem', 'saltmeadow-cordgrass',
    'seashore-dropseed', 'gulf-muhly', 'broomsedge', 'smooth-cordgrass', 'needlerush'
   ]);
   const grassPool = speciesPool.filter(e => grassIds.has(e.spec.id));
   if (grassPool.length) {
    for (let i = 0; i < 42; i++) {
     const cx = (tx + r()) * REED_TILE, cz = (tz + r()) * REED_TILE;
     const y = this.height(cx, cz);
     if (y < this.climate.seaLevelOffset - 0.58 || this.shoreDistance(cx,cz) < 12.5) continue;
     const env = this.environment(cx, cz, y);
     const patch = this.nebkhaPatch(cx, cz);
     const gWeights = [];
     let gTotal = 0, gMax = 0;
     for (const entry of grassPool) {
      const w = speciesSuitability(entry.spec, env) * (0.28 + 1.52 * patch);
      gWeights.push(w);
      gTotal += w;
      if (w > gMax) gMax = w;
     }
     if (gTotal <= 1e-4 || r() >= Math.min(0.96, gMax * 1.25)) continue;
     let pick = r() * gTotal, chosen = grassPool[0];
     for (let k = 0; k < grassPool.length; k++) {
      pick -= gWeights[k];
      if (pick <= 0) { chosen = grassPool[k]; break; }
     }
     emitColony(chosen, cx, cz, 'sward-' + i, Math.max(patch, 0.56), env);
    }
   }
  }
  // The founder lottery alone leaves large gaps even where a clone can
  // close its canopy. Sample independent rhizome fronts, then let ramets
  // compete with established crowns for rooting space (also at stand edges).
  if(this.barrierRunup){
   const clones=speciesPool.filter(e=>e.spec.spread);
   const step=REED_TILE/10,sea=this.climate.seaLevelOffset;
   if(clones.length&&this.shoreDistance((tx+.5)*REED_TILE,(tz+.5)*REED_TILE)>0){
    const weights=new Float64Array(clones.length);
    for(let i=0;i<100;i++){
     const draw=randomSequence(salt^Math.imul(i+1,0x6e39e3b5));
     const x=tx*REED_TILE+step*(i%10+draw()),z=tz*REED_TILE+step*(Math.floor(i/10)+draw());
     const h=this.height(x,z);
     if(h<sea-.54||h>sea+6.2)continue;
     const cover=this.cloneCover(x,z);
     if(draw()>=cover||nearSame(x,z,.39))continue;
     const env=this.environment(x,z,h),habitat=this.clonalHabitat(env);
     let total=0;
     for(let j=0;j<clones.length;j++){
      const spec=clones[j].spec;
      weights[j]=clonalGrowth(spec,habitat)*speciesSuitability(spec,env);
      total+=weights[j];
     }
     if(draw()>=total)continue;
     let pick=draw()*total;
     for(let j=0;j<clones.length;j++){
      pick-=weights[j];
      if(pick<0){
       emitColony(clones[j],x,z,'rhizome-'+i,cover,env,draw);
       break;
      }
     }
    }
   }
  }
  if(regional?.size)recruitPalms(this,tx,tz,REED_TILE,out,regional,randomSequence(salt^0x46e6f825));
  if(marsh)recruitMarsh(this,tx,tz,REED_TILE,out,marsh,randomSequence(salt^0x319de156));
  // Adding another plant family must not resample established individuals.
  if(this.varyPlantTraits){
   for(const s of out)if(s.speciesId==='dwarf-palmetto'||s.speciesId==='needle-palm')
    s.leafSite=leafHabitat(s.speciesId,this.environment(s.x,s.z,s.y));
   // One further generation at the margins of established clones. Keep the
   // original founders and their ids, including all edits to existing crowns.
   const parents=out.length;
   const clones=new Map(speciesPool.map(entry=>[entry.spec.id,entry]));
   for(let i=0;i<parents;i++){
    const p=out[i],entry=clones.get(p.speciesId);
    if(!entry?.spec.lateralBud)continue;
    const spec=entry.spec,tidal=spec.guild==='wetland';
    const draw=randomSequence(salt^Math.imul(i+1,0x34c293d));
    if(draw()>spec.lateralBud)continue;
    const a=draw()*Math.PI*2,reach=spec.spreadRadius*(.42+.58*draw());
    const x=p.x+Math.cos(a)*reach,z=p.z+Math.sin(a)*reach;
    if(Math.floor(x/REED_TILE)!==tx||Math.floor(z/REED_TILE)!==tz||nearSame(x,z,(tidal ? .59 : .74)*spec.minClearance))continue;
    const h=this.height(x,z);
    if(tidal&&(h<this.climate.seaLevelOffset-.26||h>this.climate.seaLevelOffset+.52))continue;
    const cover=tidal?1:this.cloneCover(x,z)*(spec.spread.dune?this.nebkhaPatch(x,z):1);
    if(draw()>cover)continue;
    const env=this.environment(x,z,h),habitat=this.clonalHabitat(env);
    const growth=tidal?habitat.tidal:clonalGrowth(spec,habitat);
    // Root connections subsidize a daughter shoot in marginal soil.
    if(draw()>Math.sqrt(growth*speciesSuitability(spec,env)))continue;
    // An advancing rhizome occupies a single gap, then stops. Never
    // recurse into the new cohort in the same generation.
    const before=out.length;
    emitColony(entry,x,z,'spread-'+i,cover,env,draw,true);
    if(out.length>before)out.at(-1).parent=p.id;
   }
  }
  // The rooted margins belong to the established stands. Only the gaps
  // they leave are available to the next generation of dispersed seed.
  if(scrub!==undefined)recruitScrub(this,tx,tz,REED_TILE,out,scrub,randomSequence(salt^0x33dc853e));
  if(drift!==undefined)recruitDrift(this,tx,tz,REED_TILE,out,drift,randomSequence(salt^0x612582d3));
  if(perennial!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,perennial,randomSequence(salt^0x799f45b));
  if(swale)recruitMarsh(this,tx,tz,REED_TILE,out,swale,randomSequence(salt^0x48ff1901),swaleBank);
  if(autumn!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,autumn,randomSequence(salt^0x3fe7a253),goldenrod);
  // Keep the original understory survey in place. Broad emergents
  // compete for gaps after the established vegetation has been sampled.
  const recruitBank=layer=>{
   for(const s of swalePlants)if(s.rates&&s.layer===layer&&swale.has(s.id))
    recruitStolons(this,tx,tz,REED_TILE,out,swale.get(s.id),randomSequence(salt^s.stream),s);
  };
  if(swale)recruitBank('understorey');
  if(apple!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,apple,randomSequence(salt^0x254eb379),gopherApple);
  if(holly)recruitWoodland(this,tx,tz,REED_TILE,out,holly);
  if(croton!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,croton,randomSequence(salt^0x318c7469),beachCroton);
  if(swale)recruitBank('broadleaf');
  if(blanket!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,blanket,randomSequence(salt^0x1b3d657a),blanketflower);
  if(blueberry!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,blueberry,randomSequence(salt^0x721f33d7),duneBlueberry);
  if(swale)recruitBank('tall');
  if(spurge!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,spurge,randomSequence(salt^0x176b2287),seasideSpurge);
  if(primrose!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,primrose,randomSequence(salt^0x344c0335),beachPrimrose);
  if(amaranth!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,amaranth,randomSequence(salt^0x74c173f9),seabeachAmaranth);
  if(sandspur!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,sandspur,randomSequence(salt^0x1a731f83),duneSandspur);
  if(dryHolly)recruitWoodland(this,tx,tz,REED_TILE,out,dryHolly,sandHolly);
  if(chapman)recruitChapman(this,tx,tz,REED_TILE,out,chapman);
  if(chrysoma!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,chrysoma,randomSequence(salt^0x57c1b9a3),woodyGoldenrod);
  if(berries)recruitWoodland(this,tx,tz,REED_TILE,out,berries,sparkleberry);
  let lightAt=bays&&recruitWoodland(this,tx,tz,REED_TILE,out,bays,redBay);
  if(hammock)for(const tree of hammockTrees){
   const slots=hammock[tree.id];
   if(slots)lightAt=recruitWoodland(this,tx,tz,REED_TILE,out,slots,tree,lightAt);
  }
  if(verbesina!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,verbesina,randomSequence(salt^0x62dc853b),frostweed);
  if(yucca)recruitStolons(this,tx,tz,REED_TILE,out,yucca,randomSequence(salt^0x7af194dc),adamsNeedle,lightAt);
  if(balduina!==undefined)recruitStolons(this,tx,tz,REED_TILE,out,balduina,randomSequence(salt^0x2857e415),honeycombhead,lightAt);
  if(this.varyPlantTraits)varyCrowns(this.seed,out);
  return out;
 }

 // Frame a real established crown. This local search runs only on a camera request.
 palmView(assets, origin, species='cabbage-palm', placed=[]) {
  return this.crownView(assets,origin,species,placed);
 }
 crownView(assets,origin,species,placed=[],succession){
  const tx = Math.floor(origin[0]/REED_TILE), tz = Math.floor(origin[2]/REED_TILE);
  let best, distance = Infinity;
  const tall=species==='cabbage-palm';
  for(let ring=0; ring<=(tall?2:12) && !best; ring++){
   for(let dz=-ring; dz<=ring; dz++)for(let dx=-ring; dx<=ring; dx++){
    if(Math.max(Math.abs(dx),Math.abs(dz))!==ring)continue;
    for(const p of this.crowns(tx+dx,tz+dz,assets)){
     if(p.speciesId!==species||(tall?assets[p.variant]?.ecology?.palmRole:assets[p.variant]?.palm?.maturity<.63))continue;
     if(placed.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<=1.1))continue;
     const d=Math.hypot(p.x-origin[0],p.z-origin[2]);
     if(d>=distance)continue;
     // The live stand and flower contact queries use the same canopy scale.
     const a=assets[p.variant];
     const guild=a?.ecology?.palmRole==='regional'?'scrub':SPECIES_BY_ID.get(species)?.guild??a?.ecology?.guild;
     const scale=crownScale(succession,guild,p.x,p.z);
     if(scale<=0)continue;
     best={...p,size:p.size*scale};
     distance=d;
    }
   }
  }
  if(!best)return null;
  const {x,y,z,size}=best;
  if(!tall){
   // Low fan palms grow underneath other crowns. Approach through the
   // widest gap in the understory rather than through the host tree.
   // Keep tall flower stalks in frame when looking through the gap.
   const {canopyHeight,canopyRadius=0,flowerHeight=0}=assets[best.variant]?.ecology??{};
   const stalk=canopyHeight??flowerHeight;
   const nearby=[...placed],reach=Math.max(3.1,1.47*stalk,2.2*canopyRadius)*size;
   const clearance=succession?Math.min(1.7,Math.max(.12,.64*reach)):1.7;
   for(let i=Math.floor((x-5)/REED_TILE);i<=Math.floor((x+5)/REED_TILE);i++)
    for(let j=Math.floor((z-5)/REED_TILE);j<=Math.floor((z+5)/REED_TILE);j++)
     for(const p of this.crowns(i,j,assets))if(p.id!==best.id&&Math.hypot(p.x-x,p.z-z)<5)nearby.push(p);
   let position,least=Infinity;
   for(let k=0;k<16;k++){
    const dx=Math.cos(k*Math.PI/8),dz=Math.sin(k*Math.PI/8);
    let penalty=0;
    for(const p of nearby){
     const u=Math.min(reach,Math.max(0,dx*(p.x-x)+dz*(p.z-z)));
     const dist=Math.hypot(p.x-x-u*dx,p.z-z-u*dz);
     penalty+=Math.max(0,1.55-dist)**2;
    }
    if(penalty>=least)continue;
    least=penalty;
    const px=x+dx*reach,pz=z+dz*reach;
    position=[px,Math.max(y+2.45*size,this.height(px,pz)+clearance),pz];
   }
   return {target:[x,y+Math.max(.67,.5*stalk)*size,z],position};
  }
  const reach=14.5*size;
  const eyeX=x-INLAND_DIR_X*reach, eyeZ=z-INLAND_DIR_Z*reach;
  return {target:[x,y+4*size,z],position:[eyeX,Math.max(y+2*size,this.height(eyeX,eyeZ)+1.7),eyeZ]};
 }

 regionalView(key,water=this.climate.seaLevelOffset,plants) {
  const profile=this.coastProfile;
  if(!profile)return null;
  const along0=ALONG_DIR_X*this.x+ALONG_DIR_Z*this.z;
  const point=(along,d,lift)=>{
   const cross=d+coastCurve(along);
   const x=ALONG_DIR_X*along+INLAND_DIR_X*cross-this.x;
   const z=ALONG_DIR_Z*along+INLAND_DIR_Z*cross-this.z;
   return [x,this.height(x,z)+lift,z];
  };
  if(key==='quicksand'&&this.barrierRunup){
   // Survey the flood shoal. Prefer a walkable, broad patch with some
   // head margin over isolated maxima or a deep channel under open water.
   const {inlet}=barrierCell(along0,profile[3]);
   const score=([x,y,z])=>{
    const f=this.sedimentAt(x,z),depth=looseDepth(f);
    const head=this.aquiferHead(f.d)-Math.max(water,y);
    if(depth<.04)return 0;
    const path=flowPath(depth);
    const margin=smoothstep(.4,1.12,head/path);
    // Through high slack retain a site that can still lose support on ebb.
    const ebb=smoothstep(.35,1.05,(this.aquiferHead(f.d)-Math.max(y,this.climate.seaLevelOffset-.16))/path);
    const access=1-smoothstep(-.13,.10,water-y);
    return depth*(.002+.12*ebb+margin)*(.06+.94*access)*(1-smoothstep(.10,.34,this.slope(x,z,y)));
   };
   let best=0,site;
   for(let a=inlet-95;a<=inlet+95;a+=2)for(let d=219;d<=315;d+=2){
    const position=point(a,d,0),s=score(position);
    if(s<=.5*best)continue;
    const target=point(a+.38,d+1.72,0);
    const clear=plants?.rootCover?
     (1-plants.rootCover(position[0],position[2],.7))*(1-plants.rootCover(target[0],target[2],.5))*
     (1-plants.rootCover((target[0]+position[0])/2,(target[2]+position[2])/2,.62)):1;
    const value=clear*(s+.25*(score(point(a+1,d,0))+score(point(a-1,d,0))
     +score(point(a,d+1,0))+score(point(a,d-1,0))));
    if(value>best){
     best=value;position[1]+=1.62;
     site={position,target};
    }
   }
   return site;
  }
  if(this.barrierRunup && (key==='tidal-flats'||key==='barrier-survey')){
   const pitch=profile[3]/3.2;
   let a=(Math.floor(along0/pitch)+.5)*pitch;
   // Find a visible pond and avoid cutting a transect through a tidal inlet.
   let best=-Infinity;
   for(let i=-3;i<=3;i++){
    const mid=(Math.floor(along0/pitch)+.5+i)*pitch;
    const reach=Math.sin(2.37*Math.floor(mid/pitch)+.8);
    const score=reach-.12*Math.abs(i)-3*inletStrength(mid,150,profile[3]);
    if(score>best){a=mid;best=score;}
   }
   if(key==='barrier-survey')return {position:point(a+39,137,331),target:point(a,137,0)};
   return {position:point(a+15,282,67),target:point(a+drainageAxis(231),231,0)};
  }
  if(key==='inlet'||key==='overwash'||key==='cove'){
   if(!this.barrierRunup)return null;
   const cell=barrierCell(along0,profile[3]);
   if(key==='cove'){
    // Look across the mouth from the low beach on the near spit.
    const mid=cell.inlet+inletOffset(3);
    const position=point(mid-38,7,1.64),target=point(mid+39,9,0);
    position[1]=Math.max(water+1.64,position[1]);
    target[1]=water+.63;
    return {position,target};
   }
   if(key==='inlet')return {target:point(cell.inlet+inletOffset(105),105,1.8),position:point(cell.inlet-36,-14,32)};
   const d=32+backshoreExtension(profile,cell.fan);
   return {target:point(cell.fan,d+23,.3),position:point(cell.fan-23,d+52,14)};
  }
  if(key==='lagoon'){
   // Frame one of the enclosed basin floors. Search only when this view is requested.
   const center=(Math.floor(along0/profile[3])+.5)*profile[3];
   let best,low=Infinity;
   for(let a=center-48;a<=center+48;a+=8)for(let d=209;d<=234;d+=3){
    const p=point(a,d,0);
    if(p[1]<low){best=p;low=p[1];}
   }
   best[1]=Math.max(this.climate.seaLevelOffset,low);
   const position=[best[0]-ALONG_DIR_X*28-INLAND_DIR_X*24,0,best[2]-ALONG_DIR_Z*28-INLAND_DIR_Z*24];
   position[1]=Math.max(this.height(position[0],position[2]),best[1])+9;
   return {position,target:best};
  }
  // Find an exposed segment of the higher line, looking along its shoreward edge.
  let best=along0,maximum=-Infinity;
  for(let a=along0-50;a<=along0+50;a+=2){
   const extra=backshoreExtension(profile,a),d=strandCenter(a,extra,true);
   const score=strandTrace(a,d,extra,true)-.002*Math.abs(a-along0);
   if(score>maximum){maximum=score;best=a;}
  }
  const d=strandCenter(best,backshoreExtension(profile,best),true);
  return {position:point(best-8,d-4.5,1.6),target:point(best+10,d+2,1.1)};
 }

 // Deterministic coastal transect camera viewpoints grounded in actual survey topography.
 transectViewpoints() {
  const sampleAt = dTarget => {
   if(this.coastProfile){
    const step=(dTarget-this.shoreDistance(0,0))/(INLAND_DIR_X**2+INLAND_DIR_Z**2);
    const x=INLAND_DIR_X*step,z=INLAND_DIR_Z*step;
    return {x,z,y:this.height(x,z)};
   }
   const along0 = 0;
   let bestX = 0, bestZ = 0, bestErr = Infinity;
   for (let step = -90; step <= 110; step += 2) {
    const px = INLAND_DIR_X * step + ALONG_DIR_X * along0;
    const pz = INLAND_DIR_Z * step + ALONG_DIR_Z * along0;
    const err = Math.abs(this.shoreDistance(px, pz) - dTarget);
    if (err < bestErr) { bestErr = err; bestX = px; bestZ = pz; }
   }
   return {x: bestX, z: bestZ, y: this.height(bestX, bestZ)};
  };
  const alongW0 = ALONG_DIR_X * this.x + ALONG_DIR_Z * this.z;
  const extra = this.coastProfile ? backshoreExtension(this.coastProfile,alongW0) : 0;
  const swale = sampleAt(54+extra);
  const foredune = sampleAt(30+extra);
  const beach = sampleAt(this.coastProfile ? 15+extra*.22 : 11);
  const wrackD = 9.8 + (this.climate?.seaLevelOffset ?? 0) * 5.0 + 2.2 * Math.sin(alongW0 * 0.14) + 1.8 * Math.sin(alongW0 * 0.053 + 1.4);
  const wrackEdge = sampleAt(wrackD);
  const reef = sampleAt(-11);
  const scrub = sampleAt(96+.78*extra);

  // Find nearest open freshwater swale pond basin (h < -0.22 within d in [42, 74]).
  let pond = null, fallbackPond = null;
  for (let along = -54; along <= 54; along += 3) {
   for (let cross = -20; cross <= 32; cross += 2) {
    const px = ALONG_DIR_X * along + INLAND_DIR_X * cross;
    const pz = ALONG_DIR_Z * along + INLAND_DIR_Z * cross;
    const d = this.shoreDistance(px, pz);
    const q = this.coastProfile ? duneCoordinate(d,backshoreExtension(this.coastProfile,alongW0+along)) : d;
    if (q < 42 || q > 74) continue;
    const h = this.height(px, pz);
    const score = h + 0.008 * Math.hypot(px, pz);
    if (h < -0.22 && (!pond || score < pond.score)) pond = {x: px, z: pz, y: h, score};
    if (!fallbackPond || score < fallbackPond.score) fallbackPond = {x: px, z: pz, y: h, score};
   }
  }
  pond ??= fallbackPond ?? swale;
  const bankX = pond.x + ALONG_DIR_X * 6 + INLAND_DIR_X * 3.5;
  const bankZ = pond.z + ALONG_DIR_Z * 6 + INLAND_DIR_Z * 3.5;
  const bankY = Math.max(this.height(bankX, bankZ), 0.35) + 1.65;

  return {
   overview: {
    label: 'Coastal transect overview',
    target: [foredune.x, Math.max(0.8, foredune.y * 0.55), foredune.z],
    position: [swale.x + INLAND_DIR_X * 22 - ALONG_DIR_X * 14, Math.max(swale.y, 1.5) + 8.6, swale.z + INLAND_DIR_Z * 22 - ALONG_DIR_Z * 14]
   },
   beach: {
    label: 'Gulf beach, wrack & pioneers',
    target: [beach.x + INLAND_DIR_X * 4 + ALONG_DIR_X * 5, Math.max(0.25, beach.y + 0.25), beach.z + INLAND_DIR_Z * 4 + ALONG_DIR_Z * 5],
    position: [beach.x - INLAND_DIR_X * 5 - ALONG_DIR_X * 8, Math.max(0.6, beach.y) + 1.85, beach.z - INLAND_DIR_Z * 5 - ALONG_DIR_Z * 8]
   },
   wildlife: {
    label: 'Swash, crabs & wrack wildlife',
    target: [wrackEdge.x - INLAND_DIR_X * 2.4 + ALONG_DIR_X * 1.6, Math.max(0.06, wrackEdge.y - 0.18), wrackEdge.z - INLAND_DIR_Z * 2.4 + ALONG_DIR_Z * 1.6],
    position: [wrackEdge.x + INLAND_DIR_X * 1.4 - ALONG_DIR_X * 2.2, Math.max(0.45, wrackEdge.y + 0.72), wrackEdge.z + INLAND_DIR_Z * 1.4 - ALONG_DIR_Z * 2.2]
   },
   nearshore: {
    label: 'Nearshore reef & seafloor',
    target: [reef.x - INLAND_DIR_X * 1.0 + ALONG_DIR_X * 1.2, -0.55, reef.z - INLAND_DIR_Z * 1.0 + ALONG_DIR_Z * 1.2],
    position: [reef.x + INLAND_DIR_X * 2.4 - ALONG_DIR_X * 1.4, 2.75, reef.z + INLAND_DIR_Z * 2.4 - ALONG_DIR_Z * 1.4]
   },
   foredune: {
    label: 'Foredune hummocks & sea oats',
    target: [foredune.x, foredune.y + 0.7, foredune.z],
    position: [foredune.x - INLAND_DIR_X * 8 + ALONG_DIR_X * 10, foredune.y + 2.7, foredune.z - INLAND_DIR_Z * 8 + ALONG_DIR_Z * 10]
   },
   swale: {
    label: 'Interdunal swale pond & reeds',
    target: [pond.x, 0.15, pond.z],
    position: [bankX, bankY, bankZ]
   },
   scrub: {
    label: 'Backdune pines, oaks & rosemary balds',
    target: [scrub.x + INLAND_DIR_X * 8, Math.max(1.8, scrub.y + 2.2), scrub.z + INLAND_DIR_Z * 8],
    position: [scrub.x - INLAND_DIR_X * 18 + ALONG_DIR_X * 10, Math.max(2.0, scrub.y) + 4.4, scrub.z - INLAND_DIR_Z * 18 + ALONG_DIR_Z * 10]
   }
  };
 }
}

// Regional seed rain from outside the island. The same stranding event
// delivers a pod and organic debris. Annual rates are survey estimates.
export const beachBean={
 id:'beach-bean',name:'Beach bean',scientificName:'Canavalia rosea',
 note:'Follow low runners across open sand near an old wrack line. Each leaf has three broad leaflets. Pink-purple flowers give way to pods. Buoyant seeds arrive from offshore, but deep burial and repeated flooding leave gaps.'
};
export const groundcherry={
 id:'coastal-groundcherry',name:'Coastal groundcherry',scientificName:'Physalis angustifolia',
 note:'Look for a low scatter of narrow leaves on the dry side of the strand. Underground runners send up new shoots across gaps in the dunes. Single yellow flowers give way to orange berries in papery lanterns.'
};
export const goldenrod={
 id:'seaside-goldenrod',name:'Seaside goldenrod',scientificName:'Solidago sempervirens',
 note:'Look for clumps of tall leafy stems behind the beach. Broad lower leaves taper to narrow blades up the stalk. Arching sprays of yellow flower heads provide nectar in late summer and fall.',
 rates:goldenrodRates,gap:.38,scale:[.17,.13],survey:'solidago'
};
const ramp=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
function strandSite(e,datum){
 const dry=ramp((e.elevation-datum-.22)/.43)*ramp((.66-e.moisture)/.29);
 const salt=ramp((.71-e.salinity)/.29)*ramp((1.22-e.saltSpray)/.57);
 const stable=ramp((.56-e.slope)/.36)*ramp((1.42-e.sandMobility)/.73);
 const nutrients=Math.min(1,e.organicMatter+e.strand);
 const uncovered=ramp((.14-e.burial)/.12);
 const fit=dry*salt*stable*uncovered*(1-e.rosemaryInhibition)*(.48+.52*nutrients);
 const loss=.38+.95*(1-stable)+1.6*(1-dry)+1.25*(1-uncovered);
 return {loss,fit};
}
export function driftRates(e,datum){
 const {loss,fit}=strandSite(e,datum);
 return {arrival:1.8*e.strand*fit,loss,fit};
}

// A perennial can reclaim a blowout from the landward seed rain. Rooted
// plants share the flood, sand transport, spray and burial filters above.
export function perennialRates(e,datum){
 const site=strandSite(e,datum);
 const light=ramp((.55-e.organicMatter)/.39);
 const fit=site.fit*light*ramp((.54-e.salinity)/.23);
 return {arrival:1.15*e.pioneerCover*fit,loss:site.loss,fit};
}
// A salt-tolerant, light-demanding perennial. Shifting sand and long
// immersion still prevent rooting. Dune cover excludes fresh overwash.
export function goldenrodRates(e,datum){
 const drained=ramp((e.elevation-datum-.1)/.45)*ramp((.82-e.moisture)/.3);
 const open=ramp((.58-e.organicMatter)/.42)*(1-e.rosemaryInhibition);
 const anchor=ramp((.6-e.slope)/.35)*ramp((1.22-e.sandMobility)/.83)*ramp((.24-e.burial)/.17);
 const fit=drained*open*anchor*ramp((.85-e.salinity)/.51)*(.55+.45*ramp(e.moisture/.24));
 return {arrival:.86*e.duneCover*fit,loss:.43+1.36*(1-anchor)+1.8*(1-drained),fit};
}
// Croton recruits from seed into sunlit gaps. The strand model already
// couples old wrack to fertility and mobile sand to root loss.
export const beachCroton={
 id:'beach-croton',name:'Beach croton',scientificName:'Croton punctatus',
 note:'Look for small silvery mounds on the open face of the dunes. Pale, oval leaves alternate along spreading stems. Tiny cream flowers cluster at the tips and give way to seed capsules. Old wrack helps seedlings establish where the sand has settled.',
 rates:crotonRates,gap:.39,scale:[.32,.24],survey:'croton',buds:0
};
export function crotonRates(e,datum){
 const site=strandSite(e,datum);
 const light=1-ramp((e.duneCover-.22)/.74);
 const fit=site.fit*light;
 return {arrival:1.28*e.pioneerCover*fit,loss:site.loss+.47*(1-light),fit};
}
// Established strand herbs share seed supply and exposure. Small fleshy
// shoots need open ground and have less height to survive fresh sand.
export const seasideSpurge={
 id:'seaside-spurge',name:'Seaside spurge',scientificName:'Euphorbia mesembryanthemifolia',
 note:'Look just above the wash for low, forked stems with pairs of fleshy leaves. Some leaves fold up and flush red. Tiny pale flowers form where the leaves meet the stem, followed by three-lobed capsules.',
 rates:spurgeRates,gap:.23,scale:[.092,.072],survey:'spurge',buds:0
};
export function spurgeRates(e,datum){
 const site=strandSite(e,datum);
 const light=1-ramp((e.duneCover-.12)/.62);
 const exposed=ramp((.08-e.burial)/.064);
 const fit=site.fit*light*exposed;
 return {arrival:1.86*e.pioneerCover*fit,loss:site.loss+.9*(1-light*exposed),fit};
}
// The persistent unit of an annual is a patch of viable seed. It can
// be lost to scour or burial and replenished by seed carried up the beach.
// A low plant tolerates spray better than salt in its rooting zone.
export const seabeachAmaranth={
 id:'seabeach-amaranth',name:'Seabeach amaranth',scientificName:'Amaranthus pumilus',
 note:'Look for a flat mat of red stems on open sand above the wash. Rounded, dark green leaves bunch at the tips in spring and summer. Tiny flowers sit in the leaf axils. The annual dies back after setting seed. This plant comes from the Atlantic part of the island’s range of coastal models.',
 rates:amaranthRates,gap:.32,scale:[.13,.117],survey:'amaranth',buds:0
};
export function amaranthRates(e,datum){
 const {fit:strand,loss}=strandSite(e,datum);
 const light=1-ramp((e.duneCover-.10)/.45);
 const clear=ramp((.091-e.burial)/.068)*ramp((.56-e.salinity)/.34);
 const fit=strand*light*clear;
 const supply=.81*e.strand+.19*e.pioneerCover;
 return {arrival:3.6*supply*fit,loss:loss+.51+1.2*(1-light*clear),fit};
}
// Annual seed patches need a source in the foredune and enough open
// sand to sprout. Age describes the occupied patch, not one year's culm.
export const duneSandspur={
 id:'dune-sandspur',name:'Dune sandspur',scientificName:'Cenchrus tribuloides',
 note:'Find low, spreading stems in sunny gaps among taller dune grasses. Each bends upward to carry a short spike of prickly green burs. As the burs turn straw-colored, their grain joins the seed supply that beach mice forage and cache.',
 rates:sandspurRates,gap:.31,scale:[.137,.106],survey:'sandspur',buds:0
};
export function sandspurRates(e,datum){
 const site=strandSite(e,datum);
 const light=ramp((.61-e.organicMatter)/.37)*ramp((1-e.duneCover)/.59);
 const fit=site.fit*light*ramp((.53-e.salinity)/.27);
 return {arrival:3.1*e.duneCover*fit,loss:site.loss+.55+.92*(1-light),fit};
}

// Short-lived, sun-loving composite. Bare gaps can receive seed from
// both the strand and the foredune. Dense cover limits establishment.
export const blanketflower={
 id:'blanketflower',name:'Blanketflower',scientificName:'Gaillardia pulchella',
 note:'Look for red rays with golden tips around a raised wine-colored center. Each flower stands alone above narrow gray-green leaves. Butterflies and other insects visit from spring into fall. The dry heads scatter seed into gaps in the dunes.',
 rates:blanketRates,gap:.29,scale:[.24,.19],survey:'gaillardia',buds:0
};
export function blanketRates(e,datum){
 const site=strandSite(e,datum);
 const sun=ramp((.56-e.organicMatter)/.38)*(1-ramp((e.duneCover-.47)/.51));
 const fit=site.fit*sun*ramp((.54-e.salinity)/.32);
 return {arrival:2.65*(e.pioneerCover+e.duneCover)*fit,loss:site.loss+.89+.61*(1-sun),fit};
}
// A low perennial has little clearance under fresh sand. The same
// overwash and salinity filters apply to its dispersed seeds.
export const beachPrimrose={
 id:'beach-evening-primrose',name:'Beach evening primrose',scientificName:'Oenothera humifusa',
 note:'Look for reddish runners with alternating silvery leaves on open dunes. Four pale yellow petals unfold near sunset. Early visitors can reach the flowers before they fade in the morning. The flowers can also pollinate themselves. Slender capsules hold the seeds.',
 rates:primroseRates,gap:.37,scale:[.113,.095],survey:'oenothera',buds:0
};
export function primroseRates(e,datum){
 const site=strandSite(e,datum);
 const light=ramp((.54-e.organicMatter)/.38)*ramp((.93-e.duneCover)/.54);
 const exposed=ramp((.095-e.burial)/.067);
 const fit=site.fit*light*exposed*ramp((.61-e.salinity)/.32);
 return {arrival:2.9*(e.pioneerCover+.4*e.duneCover)*fit,loss:site.loss+.46+.84*(1-light*exposed),fit};
}

function ageAtSurvey(u,loss){
 return -Math.log1p(-u)/loss;
}

// Limiting occupancy for switching between a bare gap and an established
// root under fixed local conditions. Conditional age has the same hazard
// as loss. Local views query the same survey, including after streaming.
export function recruitDrift(land,tx,tz,tile,out,variant,rand){
 const mid=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 if(mid<0||mid>80)return;
 const datum=land.climate.seaLevelOffset??0;
 for(let i=0;i<38;i++){
  const x=(tx+rand())*tile,z=(tz+rand())*tile,u=rand(),life=rand(),yaw=rand()*6.283185;
  const e=land.environment(x,z);
  if(!e.strand)continue;
  const {arrival,loss,fit}=driftRates(e,datum);
  if(u>=arrival/(arrival+loss)||out.some(p=>(p.x-x)**2+(p.z-z)**2<.86**2))continue;
  const years=ageAtSurvey(life,loss);
  out.push({id:'stand/'+tx+'/'+tz+'/drift-'+i,speciesId:beachBean.id,variant,x,z,
   origin:'stranded seed',years,terrainY:e.elevation,y:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,
   size:(.55+.63*fit)*(.36-.64*Math.expm1(-3.4*years)),vitality:fit,yaw,
   subVariant:i%2,leanX:0,leanZ:0,hueShift:(fit-.5)*.14});
 }
}

// Sample one generation of underground lateral growth in the same survey.
// A bud has to reach the new site before it can lose its own shoot. Draw
// the potential buds in a fixed order even when a neighbour blocks one.
export function recruitStolons(land,tx,tz,tile,out,variant,rand,spec=groundcherry,lightAt){
 const {rates=perennialRates,gap:radius=.32,scale=[.25,.12],survey='perennial'}=spec;
 const mid=land.shoreDistance((tx+.5)*tile,(tz+.5)*tile);
 if(mid<0||mid>(spec.reach??105))return;
 const datum=land.climate.seaLevelOffset??0;
 const gap=(x,z)=>!out.some(p=>(p.x-x)**2+(p.z-z)**2<radius**2&&
  (!spec.understorey||p.speciesId===spec.id));
 function localRates(e,x,z){
  const light=lightAt?.({x,z,size:scale[0]+scale[1]})??1;
  return rates(e,datum,light);
 }
 function shoot(id,x,z,e,years,fit,yaw,parent){
  const stage=Array.isArray(variant)?variant[years<spec.maturity?1:0]:variant;
  if(stage==null)return;
  const size=(scale[0]+scale[1]*fit)*(.23-.77*Math.expm1(-(spec.growthRate??3)*years));
  out.push({id,speciesId:spec.id,variant:stage,x,z,y:e.elevation,terrainY:e.elevation,
   slopeX:e.slopeX,slopeZ:e.slopeZ,years,yaw,size,vitality:fit,leanX:0,leanZ:0,
   origin:parent?(spec.origin??'stolon'):'seed rain',parent,subVariant:0,hueShift:(fit-.5)*.12});
 }
 for(let i=0;i<20;i++){
  const x=(tx+rand())*tile,z=(tz+rand())*tile,u=rand(),life=rand(),yaw=rand()*6.283185;
  const e=land.environment(x,z);
  if(!gap(x,z))continue;
  const {arrival,loss,fit}=localRates(e,x,z);
  if(u>=arrival/(arrival+loss))continue;
  const years=ageAtSurvey(life,loss),id='stand/'+tx+'/'+tz+'/'+survey+'-'+i;
  shoot(id,x,z,e,years,fit,yaw);
  for(let j=0;j<(spec.buds??4);j++){
   const a=yaw+j*2.4+.34*rand(),d=.35+.48*rand(),survival=rand();
   const age=years-(spec.budAge??0)-d/((spec.runnerSpeed??1)*(.42+.86*fit));
   const px=x+d*Math.cos(a),pz=z+d*Math.sin(a);
   if(age<=0||Math.floor(px/tile)!==tx||Math.floor(pz/tile)!==tz||!gap(px,pz))continue;
   const bed=land.environment(px,pz),q=localRates(bed,px,pz);
   if(!q.arrival||survival>=Math.sqrt(q.fit)*Math.exp(-q.loss*age))continue;
   shoot(id+'-'+j,px,pz,bed,age,q.fit,a,id);
  }
 }
}

// Two strategies on the same well drained ridge. The light estimate
// includes neighbouring red bays on either side of a tile boundary.
export const adamsNeedle={
 id:'adams-needle',name:'Adam’s needle',scientificName:'Yucca filamentosa',
 note:'Look for evergreen rosettes of pointed, blue-green leaves with pale threads curling from the edges. A tall stalk bears nodding ivory bells in early summer. Smaller rosettes can grow from an older plant’s underground stem.',
 rates:yuccaRates,gap:.5,scale:[.29,.145],survey:'yucca',understorey:true,reach:215,
 origin:'rhizome',buds:3,budAge:1.6,runnerSpeed:.22,maturity:3.2,growthRate:.48
};
export const honeycombhead={
 id:'coastalplain-honeycombhead',name:'Coastalplain honeycombhead',scientificName:'Balduina angustifolia',
 note:'Look in sunny gaps on dry sand. Narrow leaves climb branching stems tipped with golden flower heads. Bees and butterflies visit in late summer and fall. After the rays drop, the round heads dry into a honeycomb of little cups.',
 rates:honeycombRates,gap:.29,scale:[.185,.11],survey:'balduina',understorey:true,reach:210,buds:0
};
function scrubOpening(e,datum,light,tolerance){
 const site=ridgeSite(e,datum);
 const sun=ramp((light-tolerance)/(1-tolerance));
 const cover=ramp((.62-e.saltSpray)/.41)*sun;
 return {fit:site.fit*cover,stress:site.stress+(1-cover)};
}
export function yuccaRates(e,datum,light=1){
 const {fit,stress}=scrubOpening(e,datum,light,.08);
 return {arrival:.097*fit,loss:.073+.62*stress,fit};
}
// Age here belongs to a patch occupied by successive annual or biennial
// shoots. Newly buried seed and the first flowering season are vulnerable.
export function honeycombRates(e,datum,light=1){
 const site=scrubOpening(e,datum,light,.48);
 const exposed=ramp((.074-e.burial)/.065);
 const fit=site.fit*exposed;
 return {arrival:1.14*fit,loss:.71+1.8*site.stress+1-exposed,fit};
}

export const frostweed={
 id:'frostweed',name:'Frostweed',scientificName:'Verbesina virginica',
 note:'Look for tall, winged stems with broad alternate leaves where open scrub meets damp, sheltered sand. In late summer and fall, flat clusters of white flower heads draw insects. Look closely for the dark anthers among the white florets.',
 rates:frostweedRates,gap:.41,scale:[.21,.145],survey:'verbesina',buds:0,understorey:true,reach:210
};
// A moist, aerated edge. The same root zone that supports blueberry
// can be too dry for this tall herb, or shaded by a closed canopy.
export function frostweedRates(e,datum){
 const moist=ramp((e.moisture-.032)/.115)*ramp((.74-e.moisture)/.29);
 const drained=ramp((e.elevation-Math.max(datum,e.waterTable)-.055)/.245);
 const sheltered=ramp((.25-e.salinity)/.14)*ramp((.42-e.saltSpray)/.27);
 const stable=ramp((.56-e.sandMobility)/.32)*ramp((.125-e.burial)/.105)*ramp((.48-e.slope)/.31);
 const light=ramp((e.organicMatter-.06)/.21)*ramp((.76-e.organicMatter)/.25)*(1-e.rosemaryInhibition);
 const fit=moist*drained*sheltered*stable*light*e.duneCover;
 return {arrival:.73*fit,loss:.39+1.12*(1-moist*drained*sheltered)+.75*(1-stable),fit};
}

export const woodyGoldenrod={
 id:'woody-goldenrod',name:'Woody goldenrod',scientificName:'Chrysoma pauciflosculosa',
 note:'Look in open patches of scrub behind the dunes. Small gray-green leaves grow along woody branches. Clusters of bright yellow flower heads tip the shoots in fall, long after dune blueberry finishes flowering.',
 rates:chrysomaRates,gap:.56,scale:[.17,.125],survey:'chrysoma',buds:0,understorey:true,reach:205
};

// Share the open, stabilized seedbed with gopher apple. Salt spray
// limits how far down the exposed seaward face the shrubs establish.
export function chrysomaRates(e,datum){
 const site=gopherRates(e,datum),shelter=ramp((.72-e.saltSpray)/.43);
 const fit=site.fit*shelter;
 return {arrival:.29*fit,loss:site.loss+.38*(1-shelter),fit};
}

// Low evergreen scrub in the lee of stabilized dunes. Root-zone
// drainage, exposure and humus stand in for a full soil chemistry model.
export const duneBlueberry={
 id:'dune-blueberry',name:'Dune blueberry',scientificName:'Vaccinium darrowii',
 note:'Look for low bushes with small blue-green leaves on sheltered sand behind the dunes. Clusters of pink and white bells hang near the shoot tips in spring. The berries turn from green to dusty blue in summer.',
 rates:blueberryRates,gap:.52,scale:[.19,.112],survey:'vaccinium',buds:0,understorey:true,reach:205
};
export function blueberryRates(e,datum){
 const drained=ramp((e.elevation-Math.max(datum,e.waterTable)-.18)/.48)*ramp((.62-e.moisture)/.37);
 const shelter=ramp((.23-e.salinity)/.15)*ramp((.39-e.saltSpray)/.28);
 const stable=ramp((.66-e.sandMobility)/.43)*ramp((.16-e.burial)/.13)*ramp((.52-e.slope)/.35);
 const soil=ramp((e.organicMatter-.055)/.19)*ramp((.91-e.organicMatter)/.32)*(1-e.rosemaryInhibition);
 const fit=drained*shelter*stable*soil*e.duneCover;
 return {arrival:.24*fit,loss:.133+.96*(1-drained*shelter)+.54*(1-stable),fit};
}

export const gopherApple={
 id:'gopher-apple',name:'Gopher apple',scientificName:'Geobalanus oblongifolius',
 note:'Look for knee-low patches on sunny, well-drained dunes. Several woody shoots can share one underground runner. Stiff oval leaves alternate up the stems. Cream flowers at their tips give way to pale fruit with a pink blush.',
 rates:gopherRates,gap:.29,scale:[.16,.085],survey:'geobalanus',origin:'rhizome',understorey:true,buds:5,reach:230
};
// Rootstock survives salt spray better than salt in the root zone. Open
// stable sand above the water table favours persistence between seasons.
function ridgeSite(e,datum,baseline=0){
 const dry=ramp((e.elevation-Math.max(datum,e.waterTable)-.32)/.62)*ramp((.56-e.moisture)/.26);
 const stable=ramp((.7-e.sandMobility)/.42)*ramp((.14-e.burial)/.11)*ramp((.55-e.slope)/.35);
 const light=ramp((.61-e.organicMatter)/.38)*(1-e.rosemaryInhibition);
 const salt=ramp((.42-e.salinity)/.27)*ramp((1.18-e.saltSpray)/.54);
 const fit=dry*stable*salt*light*e.duneCover;
 return {fit,stress:baseline+1.5*(1-dry*salt)+1-stable};
}
export function gopherRates(e,datum){
 const {fit,stress}=ridgeSite(e,datum,.21);
 return {arrival:.48*fit,loss:stress,fit};
}

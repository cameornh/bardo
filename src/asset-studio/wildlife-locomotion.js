import {bodyLength} from './wildlife-anatomy.js';
import {aquaticSpecies} from './wildlife-metabolism.js';
import {liveBirdForms as shorebirdForms} from './shorebird-form.js';
import {crabForms} from './crab-form.js';
import {profile} from './shelter-traits.js';
import {shoreSketchById} from './sketch-fauna/residents.js';
import {bedById} from './coastal-bed-stocks.js';

// Long-range movement uses the same habitat and anatomy as a short burst.
// Distinguish habitual travel from what is possible at an air/water boundary.
const flies=new Set(['eastern-pondhawk','american-sand-wasp','southeastern-blueberry-bee','mining-bee','dragonlet','kelp-fly','shore-fly','sand-gnat','bees','sweat-bee','common-buckeye','gulf-fritillary','saltmarsh-moth']);
const swash=new Set(['coffee-bean-snail','saltmarsh-isopod','water-strider','green-treefrog','mole-crab','coquina-clam','mudbean','checker-curl','diamondback-terrapin','fiddler-crab','gulf-marsh-fiddler','purple-marsh-crab','marsh-tree-crab','marsh-conehead']);
const drifting=new Set(['moon-jelly','sea-nettle','portuguese-man-o-war']);
const bottom=new Set(['southern-quahog','lightning-whelk','dwarf-sea-hare','flatback-mud-crab','marsh-mud-crab','double-crab','green-porcelain-crab','atlantic-oyster-drill','southern-flounder','gulf-flounder','atlantic-stingray','blue-crab','speckled-crab','bay-scallop','milk-star','live-sea-star','live-sand-dollar']);
const pace={
 'southern-quahog':0,'lightning-whelk':.006,'dwarf-sea-hare':.0013,'naked-goby':.14,'flatback-mud-crab':.036,'marsh-mud-crab':.047,'green-porcelain-crab':.038,'atlantic-oyster-drill':.0004,'marsh-periwinkle':.002,'coquina-clam':.007,'mole-crab':.04,'bay-scallop':.025,
 'grass-shrimp':.1,'arrow-shrimp':.09,'pink-shrimp':.1,'pink-thread':.016,'petal-mite':.033,'hobbleshell':.072,
 'milk-star':.044,'diamondback-terrapin':.09,'sand-field-cricket':.06,
 'coffee-bean-snail':.004,'saltmarsh-isopod':.024,
 'wrack-springtail':.006,'carrion-beetle':.046,'rove-beetle':.021,'beach-earwig':.054,'wrack-isopod':.031,'beach-darkling-beetle':.022,'seaside-grasshopper':.075,'american-bird-grasshopper':.102,'marsh-conehead':.04,
 mice:.35,spiders:.055,snakes:.22
};
export const idOf=a=>a.kind??a.speciesId;
export function travelMode(a){
 const id=idOf(a);
 if(a.jet||a.oars||bedById.get(id)?.swimmer)return 'swim';
 if(a.subtidal||a.bedAnimal||a.sandShell||bottom.has(id))return 'bottom';
 if(flies.has(id)||shorebirdForms[id]&&!a.downy&&!a.natalSite&&!a.dependent||a.airborne)return 'air';
 if(swash.has(id)||bedById.get(id)?.intertidal)return 'shore';
 if(drifting.has(id))return 'drift';
 if(aquaticSpecies.has(id)||id==='brief-squid')return 'swim';
 return 'land';
}

export function travelSpeed(a,mode){
 if(a.siphons)return 0;
 return a.pace??pace[idOf(a)]??bedById.get(idOf(a))?.pace??Math.max(.015,Math.min(1.1,bodyLength(a)*(mode==='swim'?1.45:.9)));
}

// Additional effectors with no joint rig. These describe motor patterns.
// Flight and swimming can be available together, as can walking and diving.
const burrowingFilter={dig:true,withdraw:true,valves:true,run:0};
const effectors={
 'southern-quahog':burrowingFilter,'lightning-whelk':{withdraw:true},
 'mole-crab':{dig:true},'coquina-clam':{dig:true,withdraw:true},
 'hermit-crab':{withdraw:true},'bead-hermit':{withdraw:true},'bay-hermit-crab':{withdraw:true},'marsh-periwinkle':{withdraw:true},'atlantic-oyster-drill':{withdraw:true},
 'bay-scallop':{valves:true,jet:true},'grass-shrimp':{tail:true,jet:true},'arrow-shrimp':{tail:true,jet:true},'pink-shrimp':{tail:true,jet:true},
 'beach-hopper':{leap:true},'sand-field-cricket':{leap:true},
 'diamondback-terrapin':{amphibious:true},'green-treefrog':{amphibious:true,leap:true},
 'moon-jelly':{bell:true},'sea-nettle':{bell:true}
};
export const flightless=a=>!!(a.downy||a.dependent||a.targetAge!=null&&
 a.plumageAge<(a.natalSite?.plan?.flight??a.natalSite?.plan?.young)-.05);

export function locomotion(a){
 const id=idOf(a),form=a.siphons?burrowingFilter:effectors[id]??{},sketch=shoreSketchById.get(id);
 const bed=bedById.get(id),mode=travelMode(a);
 const bird=!!(shorebirdForms[id]||a.bipedRig);
 const length=bodyLength(a)*(a.sizeScale??1),stride=Math.sqrt(9.81*length);
 const swim=!!(aquaticSpecies.has(id)||mode==='swim'||sketch?.swims||form.amphibious);
 const foot=!swim||!!(form.amphibious||crabForms[id]||sketch?.amphibious);
 const pace=sketch?.pace??a.pace??profile(a)?.run;
 // Dynamic similarity at a comparable stride, or the animal's measured
 // travelling gait when available. All velocities are metres per second.
 const run=foot?(bed?.speed?3.6*bed.speed:bird ? .85*stride :
  pace?Math.min(2.6*pace,1.85*stride):Math.min(1.7,Math.max(2*travelSpeed(a,mode),stride))):0;
 const flight=bird?Math.min(7.5,3.65*stride):flies.has(id)?Math.min(2,1.8*stride):0;
 const water=swim?Math.min(3.8,pace&&!bird?2.4*pace:Math.max(.35,5.8*length)):0;
 return {length,bird,passive:drifting.has(id),fixed:!!(a.sessile||bed?.sessile||/(?:^|-)(?:oyster|barnacle|sponge|coral|sea-whip)$/.test(id)),
  run,water,flight,...form,...a.locomotion,...(flightless(a)?{flight:0}:null)};
}

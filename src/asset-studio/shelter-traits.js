// Local travel speed (m/s), search radius (m), tolerated water above the
// floor. "wet" requires immersion, "shore" accepts both sides of the tide.
// A shell-bearing resident must pass with its own case. Ranges are tunings.
const profiles=new Map();
function register(ids,run,range,water,interior=false,strand=0){
 for(const id of ids.split(' '))profiles.set(id,{run,range,water,interior,strand});
}
register('mudbean',.39,1.8,.06,false,.24);
register('petal-mite',.19,1.1,.003,true,.65);
register('pink-thread',.087,.68,.003,true,.54);
register('beach-hopper',.18,.61,.004,true);
register('fiddler-crab',.21,.72,.023,true);
register('ghost-crab',.69,1.35,.035,true);
register('blue-crab speckled-crab',.35,1.2,'wet');
register('hermit-crab',.13,.65,'shore',true);
register('tiger-beetle',.24,.65,.003,true);
register('racerunner',.83,1.45,.002);
register('marsh-periwinkle',.012,.12,'shore',true);
register('grass-shrimp',.24,.95,'wet',true);
register('pinfish baitfish killifish',.38,1.2,'wet',true);
register('southern-flounder',.39,.87,'wet');
register('diamondback-terrapin',.26,.92,'shore');
register('blue-veilfin',.56,1.45,'wet');
register('checker-curl',.17,.84,'shore',true);
register('milk-star',.08,.38,'shore',true);
register('violet-lookout',.32,.82,.012);
register('hobbleshell',.12,.61,.015);
register('sand-amphipod grass-isopod',.057,.35,'wet',true);
register('grass-cerith dwarf-brittle-star',.021,.19,'wet',true);
register('ribbon-worm clam-worm',.034,.23,'wet',true);
register('variegated-urchin florida-sea-cucumber',.012,.15,'wet');
register('mice',.82,1.2,.002);
register('spiders',.112,.33,.001,true);
register('snakes',.42,1.35,.003);
register('sand-field-cricket marsh-conehead',.152,.45,.003,true);
export const profile=a=>profiles.get(a.speciesId??a.kind);
export const established=new Set(['mudbean','petal-mite','pink-thread']);
export const swimmers=new Set(['grass-shrimp','pinfish','baitfish','killifish','checker-curl','blue-veilfin','diamondback-terrapin']);
// Site animals store a length or a call site rather than body dimensions.
const siteSizes={mice:[.09,.035,.041],spiders:[.024,.017,.007],snakes:[.29,.026,.028],
 'sand-field-cricket':[.021,.009,.009],'marsh-conehead':[.039,.009,.012]};
export function body(a){
 const site=siteSizes[a.kind],s=a.sizeScale??1;
 const length=site?.[0]??a.len??a.size??.03,l=length*s;
 const w=(site?.[1]??a.width??.35*length)*s,h=(site?.[2]??a.height??.3*length)*s;
 return {l,w,h,r:.44*Math.max(l,w),cross:.5*Math.max(h,w)};
}
export const inCover=a=>a.refuge?.gap!=null;

// Stop closing only when a strike can actually land. The ordinary
// open-ground ranges are still useful outside occupied shelters.
export function withinStrike(hunter,prey,ctx,openRange){
 return prey&&inCover(prey)?!!ctx.shelters?.canReach(hunter,prey,true):openRange;
}

import {marshPlants,swalePlants} from '../../src/asset-studio/salt-marsh.js';
import {yaupon,sandHolly,redBay,sparkleberry,hammockTrees} from '../../src/asset-studio/woodland-edge.js';
import {beachBean,groundcherry,goldenrod,gopherApple,beachCroton,seasideSpurge,seabeachAmaranth,duneSandspur,blanketflower,beachPrimrose,duneBlueberry,woodyGoldenrod,frostweed,adamsNeedle,honeycombhead} from '../../src/asset-studio/drift-seed.js';
import {arrowShrimp} from '../../src/asset-studio/arrow-shrimp.js';
import {myrtleOak,chapmanOak} from '../../src/asset-studio/dune-scrub.js';
import {shorebirdForms} from '../../src/asset-studio/shorebird-form.js';
import {development} from '../../src/asset-studio/crab-development.js';
import {crabForms} from '../../src/asset-studio/crab-form.js';
import {profile} from '../../src/asset-studio/shelter-traits.js';
import {readFileSync} from 'node:fs';
import {locomotion} from '../../src/asset-studio/wildlife-locomotion.js';
import {smallBed,bedById,crownCoral,antlerCoral} from '../../src/asset-studio/coastal-bed-stocks.js';
import {nightCommunity} from '../../src/asset-studio/night-life/residents.js';
import {portraits} from './giltjaw-gallery.mjs';
import {shoreSketches} from '../../src/asset-studio/sketch-fauna/residents.js';
import {raftSpecies} from '../../src/asset-studio/raft-fauna.js';
import {fishProfiles} from '../../src/asset-studio/fish-form.js';
// The two main rosters come from production. The additional lists cover
// separate dune, visitor and benthic emitters. One row per visual identity.
import {COASTAL_SPECIES} from '../../src/asset-studio/coastal-flora.js';
import {doubleCrab,marshMudCrab} from '../../src/asset-studio/reef-traits.js';
import {giantClam,giantPearl} from '../../src/asset-studio/giant-clam.js';
import {lantern,vacant} from '../../src/asset-studio/lantern-hermit.js';
import {beadHermit,bayHermit} from '../../src/asset-studio/coastal-hermits.js';
import {REGIONAL_FAUNA} from '../../src/asset-studio/coastal-fauna.js';

const records=[];
const add=(status,kind,habitat,id,name,latin='',note='',sources)=>records.push({status,kind,habitat,id,name,latin,note,...(sources?{sources}:{})});
const guilds={wetland:'Marsh & swale',foredune:'Foredune',woodland:'Woodland',scrub:'Dune scrub',pioneer:'Open beach'};
for(const s of COASTAL_SPECIES){
 add('Beach','Plants & algae',guilds[s.guild],s.id,s.name,s.scientificName,
  s.id==='prickly-pear'?'Low chains of flattened pads bear tiny bristle clusters on both faces. Yellow flowers along the rim give way to red fruit.':
  s.id==='cabbage-palm'?'The newest fans unfold at the center. Older fans yellow from the tips as the root zone dries or nutrients run low.':
  s.id==='needlerush'?'Look for stiff, dark green clumps among the lighter cordgrass on brackish banks. Older needles turn russet as they dry, often starting at the tips.':
  s.id==='smooth-cordgrass'?'Spreading roots knit dense stands along low, salty creek banks. Older blades turn straw-colored. Look for gaps where long submersion leaves an open tidal flat.':
  s.id==='coastal-reed'?'Forms tall stands in fresh and brackish swales. Flexible blades grow from a jointed stem. A cut between joints leaves the lower stalk rooted. A partly cut stem can still support its leaves.':
  s.id==='sand-pine'?'Look for woody chips below a fresh notch. A narrowing strip of wood supports the crown until it breaks under load or the cut reaches through.':
  s.id==='bitter-panic'?'Spreading stems fill gaps in open foredune grassland where sand and spray reach the roots. Look for dry tips above green leaf bases.':
  s.id==='saw-palmetto'?'Creeping stems form an understory in sheltered, stable dune scrub. Older fans can form a tan skirt below green spears. Look for gaps near flooded swales.':
  s.id==='sea-oats'?'Clumps spread on mobile dune sand. Dry lower blades curl beneath the newer leaves. The rooted stalk can bend or break where a cut has narrowed it. Loose blades fall into the litter. Ripening seeds enter the shared dune seed bank. Beach mice eat some and carry others to shallow stores.':'');
}
for(const s of [...marshPlants,...swalePlants])add('Beach','Plants & algae','Marsh & swale',s.id,s.name,s.scientificName,s.note);
for(const s of [beachBean,groundcherry,beachCroton,seasideSpurge,seabeachAmaranth])add('Beach','Plants & algae','Open beach',s.id,s.name,s.scientificName,s.note);
for(const s of [goldenrod,blanketflower,beachPrimrose,duneSandspur])add('Beach','Plants & algae','Foredune',s.id,s.name,s.scientificName,s.note);
add('Beach','Plants & algae','Woodland',yaupon.id,yaupon.name,yaupon.scientificName,yaupon.note);
add('Beach','Plants & algae','Woodland',redBay.id,redBay.name,redBay.scientificName,redBay.note);
add('Beach','Plants & algae','Woodland',sparkleberry.id,sparkleberry.name,sparkleberry.scientificName,sparkleberry.note);
for(const tree of hammockTrees)add('Beach','Plants & algae','Woodland',tree.id,tree.name,tree.scientificName,tree.note);
add('Beach','Plants & algae','Dune scrub',sandHolly.id,sandHolly.name,sandHolly.scientificName,sandHolly.note);
for(const s of [myrtleOak,chapmanOak,gopherApple,duneBlueberry,woodyGoldenrod,frostweed,adamsNeedle,honeycombhead])add('Beach','Plants & algae','Dune scrub',s.id,s.name,s.scientificName,s.note);
const habitats={
 'Open beach':['mole-crab','beach-hopper','ghost-crab','kelp-fly','sanderling','laughing-gull','coquina-clam','tiger-beetle','wilsons-plover'],
 'Marsh & swale':['fiddler-crab','sand-gnat','dragonlet','killifish','marsh-periwinkle','diamondback-terrapin'],
 'Shallows':['blue-crab','speckled-crab','pompano','red-drum','spotted-seatrout','american-oystercatcher','baitfish','hermit-crab','royal-tern','bonnethead-shark'],
 'Seagrass & seabed':['bay-scallop','pinfish','southern-flounder','grass-shrimp','atlantic-stingray'],
 'Dune scrub':['racerunner']
};
const fieldNotes={
 'kelp-fly':'Look for the larger brown flies above washed-up seaweed. They land to feed on exposed wrack and sometimes visit stranded remains. A breaking wave sends them up again.',
 racerunner:'Watch for this lizard hunting on warm sand in daylight. A short dash into cover can put it beyond a coachwhip’s reach. In the open, a nearby lizard can draw a strike even when the snake spots a larger meal farther off. It hides when the sand gets too hot.',
 'laughing-gull':'Look for a red bill and two pale arcs around each eye. Pairs favor gaps among low plants on raised ground. Where stems screen one pair from another, they can nest closer together. Both adults incubate up to three eggs and bring back partly digested food. One can swoop at intruders while the other stays with the eggs. A gull can also see over low grass and raid an exposed nest to feed its brood.',
 'royal-tern':'Look for a bright orange bill, a narrow dark crest and black webbed feet. Pairs search level, open sand above the wash, often settling within a few steps of another tern nest. Both parents incubate a single egg and defend it against gulls and crabs. A sand ridge can hide the egg from an approaching crab. Chicks gather with nearby broods. Each pair brings fish to its own young, even after first flight. Watch for a plunge after a small tide nautilus near the surface.',
 'ghost-crab':'Hungry crabs can take exposed eggs and small downy chicks. At eye-stalk height, a few stems between crab and nest can interrupt the search. Watch them retreat toward cover when a parent swoops.',
 sanderling:'Look for a dark shoulder patch as it follows the retreating wash. The pale feathers of the head and breast turn rusty in spring. The scales on the legs and toes stay black. Watch the slim black bill dip to pick exposed horseshoe crab eggs from the wet sand.',
 'wilsons-plover':'Look for returning plovers in spring, picking beach hoppers along the Gulf and fiddler crabs on the bay flats as the tide falls. A jumping hopper can escape the bill. Most of these birds leave by autumn. A dark band of feathers crosses the pale breast. Look for a stout black bill and pale pink scales on the legs. The female usually incubates by day and the male at night. A threatened parent can trail one wing to draw danger away. On the flats, adults pick up horseshoe crab eggs uncovered by waves. Chicks pick up their own prey within hours of hatching.',
 'american-oystercatcher':'Winter visitors join the island’s year-round birds. Look for them taking coquinas in the wash or bay scallops on exposed flats. Dark feathers on the head set off the long orange bill. The scales on the legs are a softer red. Both birds incubate, warn their chicks of danger and carry shellfish back from the flats. The young depend on deliveries for about two months.',
 'atlantic-stingray':'Look for a lone ray settling into sand. It fans the bottom for worms and bivalves and takes swimming crabs and shrimp near the grass.',
 'bonnethead-shark':'Look for the rounded, shovel-shaped head and gray back of this small hammerhead.',
 'diamondback-terrapin':'Look for nested rings on each shell plate, a knobby ridge down the back and a spotted neck. Watch the spotted head turn toward prey. Its feet push against the bottom, then paddle as the shell floats. The paddling feet leave small currents beneath the shell that can run against the surface drift.',
 'coquina-clam':'The short, angular end carries two siphons. A muscular foot pulls the rounded end into wet sand. Some shells have dark rays across their growth rings, while others are almost plain.',
 'marsh-periwinkle':'Grazes algal film along the swale edge and climbs cordgrass as the tide rises.',
 'grass-shrimp':'Grazes algae from seagrass. Thinning blades leave less shelter from predators.',
 'spotted-seatrout':'Black spots run down the olive back and onto the broad tail. Look for the long jaw and a deep notch between the dorsal fins. Watch it turn and rise after small filefish beneath passing weed.',
 'southern-flounder':'Both eyes look up from the mottled side. Long fin fringes trace the flat body as it settles into the sand. A small filefish passing low over the bed can draw it out of ambush. Before they reach the bottom, young flounder drift and feed on plankton. Poor feeding can delay settlement.',
 'red-drum':'Look for a black spot just above the base of the tail. The copper back fades to a pale belly. A hunting drum can follow a small filefish or a bright swimming crab out of the Sargassum.',
 pompano:'The deep silver body narrows sharply at the yellow forked tail. Two tall, swept fins face each other across the body. In the surf, small groups can pass unnoticed between hunts. The larvae start on tiny drifting prey and take larger zooplankton as they grow.',
 killifish:'A small upturned mouth, dark bars and a rounded tail distinguish this swale fish. Males can show a blue nape and orange belly.',
 pinfish:'A black shoulder spot interrupts the narrow gold stripes. Dense seagrass shelters the fish as it feeds on blade algae and small animals. Young pinfish away from the meadow can shelter beneath passing Sargassum.'
};
for(const s of REGIONAL_FAUNA){
 const place=Object.keys(habitats).find(key=>habitats[key].includes(s.id));
 add('Beach','Animals',place,s.id,s.commonName,s.scientific,
  s.id==='baitfish'?'Look for a silver stripe along the flank. Anchovy and silverside share one schooling form. The scientific name describes the anchovy. Hatchlings pick at tiny plankton and shift to larger prey around 7 mm. They share this food with drifting pompano and flounder larvae. Low oxygen and scarce food slow growth. Where schools pass through drifting spawn, larger fish can also swallow their own eggs and the smallest fry.':fieldNotes[s.id]??s.group);
}
add('Beach','Animals','Marsh & swale',marshMudCrab.id,marshMudCrab.name,marshMudCrab.scientific,
 'A broad plum or brown shell covers four pairs of walking legs. Look for pale stripes along the claws and white fingertips. When water covers the mud, the smaller claw picks up tiny prey around clusters of ribbed mussels.');
add('Beach','Animals','Marsh & swale','ribbed-mussel','Ribbed mussel','Geukensia granosissima',
 'Look for clusters of brown shells at the base of cordgrass and black needlerush. Fine ridges fan out from each narrow hinge. The valves part on the flood tide to filter phytoplankton. A tug closes the shell and a stronger pull can break its anchoring threads.');
add('Beach','Animals','Shallows','atlantic-surfclam','Atlantic surfclam','Spisula solidissima similis',
 'Look for a pale, broad shell with fine growth lines curving away from its beak. On the Gulf side a muscular foot draws the shell into sand. Two short siphons above the surface filter passing phytoplankton.');
add('Beach','Animals','Shallows','atlantic-jackknife-clam','Atlantic jackknife clam','Ensis leei',
 'A narrow pair of amber valves stands almost upright. The foot extends and anchors below the shell. Watch the valves squeeze as the foot pulls. Often only the blunt end and two siphons show above the sand.');
add('Beach','Animals','Shallows','southern-quahog','Southern quahog','Mercenaria campechiensis',
 'Look for two short siphons above a thick cream shell with concentric ridges. A clam draws them in when lifted. After it settles, watch it work down into soft sand and resume filtering phytoplankton. A deep covering of sediment can cut off its water supply.');
add('Beach','Animals','Seagrass & seabed','lightning-whelk','Lightning whelk','Sinistrofulgur sinistrum',
 'Chestnut streaks run from a knobby shoulder toward a long, narrow canal. The shell coils to the left. Look beneath it for a dark foot and two feelers. Follow a hunting whelk toward an open clam. With a firm grip on the bottom it can wedge the valves apart and feed.');
add('Beach','Animals','Seagrass & seabed',arrowShrimp.id,arrowShrimp.commonName,arrowShrimp.scientific,arrowShrimp.note);
add('Beach','Animals','Seagrass & seabed',bayHermit.id,bayHermit.commonName,bayHermit.scientific,
 'Look for pale bands on the legs and a heavier right claw under a small spiral shell. McLaughlin’s hermit braces on its walking legs while grazing the film on seagrass. Look for occupied and empty shells together among the blades. A resting crab stays in its shell. Loss of blades cuts off its food. Growing crabs need a wider shell opening to molt.');
add('Beach','Animals','Shallows',beadHermit.id,beadHermit.commonName,beadHermit.scientific,
 'The young show just a sliver of orange and tapered green legs under a round shell with a pale tip. After two molts, look for a speckled shell and jointed moss-green legs. Even adults are only 9–12 mm long without the shell. They graze at the wet margin and leave a tiny empty whorl behind when they move into a larger one. A loose shell can turn as it glances off the curved back of the occupied one.');
add('Beach','Animals','Seagrass & seabed',giantClam.id,giantClam.name,'Imagined species',
 'Look for a ripple of blue, green or violet between two fluted valves on the outer Gulf shelf. Adults grow six to nine metres long. In daylight, dive between the open valves to find a chamber tall enough to stand in. A large visitor triggers a strong contraction. Once the muscle tires, the valves open again. A few clams cradle a giant pearl. After death each valve can be lifted separately.');
add('Beach','Animals','Open beach',lantern.id,lantern.name,'Imagined species',
 'Only adult Lantern hermits come ashore. Look for a giant hobbleshell creeping across the sand. Its mouth faces down, concealing the crab even as it walks. A fox-sized animal can draw out the teal hunter and its copper claws. It backs away from people at close range.');
add('Beach','Animals',antlerCoral.zone,antlerCoral.id,antlerCoral.name,'Imagined species',antlerCoral.note+' A deep enough patch of stable limestone or coquina can shelter a young colony.');
add('Beach','Animals',crownCoral.zone,crownCoral.id,crownCoral.name,'Imagined species',crownCoral.note+' Broad, nearly level faces on submerged stone can support a colony in offshore water. A cut can divide a branch between forks. The tip carries its polyps with it. The cord on a stranded bundle can separate between twists.');
for(const s of shoreSketches)add('Beach','Animals',s.zone,s.id,s.name,'Imagined species',s.note);
for(const s of nightCommunity.values()){
 const role=s.jet?'Active after dark in the gulf and bay.':s.subtidal?'Active on submerged beds after dark.':s.hip?'Lumbers after dark and pursues failing prey. Its eyes reflect light back toward the source.':
  s.pedal?'Glides over litter at night on ripples of muscular contraction.':
  s.pace?'Crawls over litter at night and retreats after a grab.':'Grows and feeds only at night.';
 add(s.aggregate?'Aggregate':'Beach','Decomposers',s.jet?'Water column':s.subtidal?'Subtidal seabed':'Island litter',s.id,s.name,'Imagined species',s.note+' '+role);
 Object.assign(records.at(-1),{group:'Night decomposers',animal:!!s.pace});
 if(s.form==='mask')records.at(-1).gallery=portraits;
}
function group(status,kind,place,rows){
 for(const row of rows)add(status,kind,place,...row);
}
add('Beach','Animals','Open beach','wrack-springtail','Wrack springtail','Anurida maritima','Look for a tiny slate-blue crawler under damp folds of seaweed as the water recedes. Six pale feet pull a flexible, bristled abdomen toward scraps of dead animals. This shore springtail has no jumping fork.');
add('Beach','Animals','Open beach','carrion-beetle','Carrion beetle','Necrophila americana','Look for the broad yellow collar with a dark central patch on the drier side of the wrack. A visitor from the backshore, it searches for remains and for fly larvae when they surface.');
add('Beach','Animals','Open beach','rove-beetle','Rove beetle','Cafius bistriatus','Look in damp washed-up seagrass after dark. A pair of short chestnut wing cases leaves most of the dark, flexible abdomen exposed. The beetles search the folds for young flies.');
add('Beach','Animals','Open beach','beach-earwig','Beach earwig','Anisolabis maritima','Look along the damp ends of washed-up seaweed after dark. Six yellow legs carry a dark, wingless body. The rear pincers can be curved and uneven or nearly straight. Watch the feelers turn toward the strand as it probes for fly eggs and larvae.');
add('Beach','Animals','Open beach','wrack-isopod','Wrack isopod','Tylos sp.','Look for a low, oval crustacean with overlapping sandy plates and two prominent feelers. More come out after dark. Watch the head turn toward the damp edge of a softening strand and the mouth reach down to graze.');
add('Beach','Animals','Open beach','beach-darkling-beetle','Beach darkling beetle','Phaleria testacea','Watch the edge of damp seaweed for a small amber beetle with a dark head and clubbed antennae. Adults are most active after dusk. Stranded seaweed and grass feed the larvae and adults. A bare patch can lose its beetles to a neighboring wrack line.');
add('Beach','Animals','Dune scrub','southeastern-blueberry-bee','Southeastern blueberry bee','Habropoda laboriosa','In spring, look for a black bee with a shaggy golden back among flowering blueberry bushes. A female grips a blueberry flower and vibrates her flight muscles to shake pollen through tiny pores. Mining bees collect exposed pollen without this buzz. She carries the load on her hind legs to a nest in well-drained sand.');
group('Beach','Animals','Foredune',[
 ['mining-bee','Mining bee','Andrena spp.','On warm spring mornings, watch the open sand for a small bee with a rusty back and bands of fine pale hairs. Females brush pollen onto the hind legs and carry it underground. Look for them on different kinds of flowers, including evening primroses still open after sunrise.'],
 ['american-sand-wasp','American sand wasp','Bembix americana','Look for green eyes, pale legs and five broken ivory bands on a black abdomen. Females search for flies over the wrack line and carry them under the body to a nest in open sand. When looking for nectar, a wasp can spot a broad flower farther away. A smaller one can draw it in up close while the flower is open.'],
 ['gulf-fritillary','Gulf fritillary','Agraulis vanillae','Look for orange wings with three pale spots ringed in black on each forewing. The folded hindwings show long pale marks. On warm days adults share dune nectar with bees and carry pollen between flowers of the same species. Watch for more visitors in autumn.'],
 ['saltmarsh-moth','Saltmarsh caterpillar moth','Estigmene acrea','After dusk, look for a white moth with scattered black spots landing on sunflower, groundcherry or amaranth leaves. Males have amber hindwings and feathery antennae. Females have pale hindwings. The adults visit without feeding.'],
 ['common-buckeye','Common buckeye','Junonia coenia','Watch for low flights between patches of bare sand and dune flowers, especially in the fall. A cream band curves around the large eyespot on each forewing. Look for violet crescents and an orange border on the hindwings. The pattern fades to muted browns underneath. Adults share nectar with bees. A flower open in the morning can disappear from the search by midday. Visits help the dunes set seed.'],
 ['sweat-bee','Sweat bee','Agapostemon sp.','Watch the green shell flash teal as the bee turns over a dune flower. Look for dark, curved eyes and pale pollen brushes on the hind legs. These bees share nectar with leafcutters and spring mining bees. They nest in sand. Floods and deep burial can destroy the brood.'],
 ['bees','Leafcutter bee','Megachile sp.','Carries nectar and pollen from open dune flowers to nest cells in standing stems. Young can spend the short days of winter inside. Burial and flooding can destroy occupied cells.'],
 ['mice','Choctawhatchee beach mouse','Peromyscus polionotus allophrys','Look for a buff back, white cheeks and a pale, short-haired tail. Its nose tracks movement before its body turns. Look for planted paws and the tail trailing the turn. The mouse brings its forepaws to its muzzle as it eats. Seeds and crickets help feed the litter. Surplus grain carried to a burrow can sprout. A cricket tucked deep under a stone can stay beyond the mouse’s muzzle. At dawn and dusk a hunting coachwhip can turn from a racerunner toward a mouse. Burrows in dry, rooted sand give the mouse a better chance of escape.'],
 ['spiders','Dune wolf spider','Arctosa sp.','Hunts near ground level. A low roof can shield a cricket if the spider cannot bring its jaws close enough.'],
 ['snakes','Eastern coachwhip','Masticophis flagellum','Hunts racerunners on warm days and beach mice at dawn and dusk. When both are in view, the larger meal can be worth a longer chase. A nearby racerunner can still be the better catch. Summer meals help fund clutches in dry sand sheltered by roots.'],
 ['american-bird-grasshopper','American bird grasshopper','Schistocerca americana','Look for a pale stripe down the back and dark flecks on long tawny wings. Green nymphs have short wing pads. Both stages feed on grasses and low herbs in sunny openings. Adults survive the winter and can spread their wings after jumping.'],
 ['seaside-grasshopper','Seaside grasshopper','Trimerotropis maritima','Look for mottled wings and long folded hind legs on open dune sand. Nymphs hatch in spring, graze low on grass tufts and grow into summer adults. Eggs overwinter in the sand.'],
 ['sand-field-cricket','Sand field cricket','Gryllus firmus','Sings from warm, dry sand.']
]);
group('Beach','Animals','Marsh & swale',[
 ['eastern-pondhawk','Eastern pondhawk','Erythemis simplicicollis','Look low over a sunny pond edge for four clear wings held out to the sides. A mature male has a powder-blue body and green face. A female is green with dark bands. Watch the head turn before a short flight to intercept a gnat.'],
 ['diving-beetle','Predaceous diving beetle','Dytiscidae','Watch for a dark green oval with an amber rim in the freshwater dune ponds. The two fringed hind feet sweep back together. It hunts rising midges with paired jaws, then lets its air pocket lift it tail first to the surface.'],
 ['giant-water-bug','Giant water bug','Belostomatidae','A flat brown hunter with folded wings and two short breathing straps at its tail. Look just under the surface of a fresh dune pond. It can wait nearly still with the forelegs open and fold them around a rising midge.'],
 ['backswimmer','Backswimmer','Notonectidae','Look just below the surface of fresh dune ponds with room to dive. This insect swims upside down, with a pale back, reddish eyes and two long, fringed oars. The shorter legs catch midges on their way up. The tip of the abdomen breaks the surface to renew its air supply.'],
 ['water-strider','Water strider','Gerridae','A slender dark insect with pale stripes along its sides. Look across quiet dune ponds for the long middle legs sweeping back in pairs. The short front legs catch emerging insects at the surface.'],
 ['marsh-conehead','Marsh conehead','Neoconocephalus palustris','Calls from emergent stems.']
]);
for(const s of raftSpecies)add('Beach','Animals',s.paddles?'Gulf surface':'Gulf surface & seabed',s.id,s.name,s.scientific,s.paddles?
 'Look for orange crabs of several sizes among the blades. Hooked feet grip a twig while the claws catch plankton. After a molt the pale empty shell sinks and the crab rests its claws until the new shell hardens. Flattened paddles help it escape a hunting red drum. Adults face each other briefly. Look under the female for a clutch that darkens as the eggs develop. The larvae drift and feed before tiny crabs about 2 mm wide begin swimming on their own. A change in current can carry them back out to sea.':
 'Look for the sloping snout, rippling fins and a spine above the eye. Young of different sizes shelter under floating Sargassum. The smallest are more common in summer. As their mouths grow, they start nipping tiny animals from submerged twigs while still catching plankton. Watch them veer away when they spot a hunting fish through a gap in the weed. In oxygen-poor water, fewer survive the drift toward shore. As they grow, they move down to browse the seabed. Well-fed adults can spawn in pairs in warm water. A few hatchlings stay near shore.');
group('Beach','Animals','Gulf visitors',[
 ['moon-jelly','Moon jelly','Aurelia spp.','Four rings show through the bell. Alongside plankton, the short fringe can catch drifting eggs and very small fish.'],
 ['sea-nettle','Sea nettle','Chrysaora spp.','Long tentacles trail beneath a striped bell. The nettle shares its feeding time between plankton, drifting eggs and small fish. Larger fry have a better chance of swimming clear.'],
 ['portuguese-man-o-war','Portuguese man o’ war','Physalia physalis','A floating colony, shown stranded on sand. In the water its trailing strands catch small fish. A fry can still be vulnerable after it leaves the nursery.'],
 ['brief-squid','Atlantic brief squid','Lolliguncula brevis','Broad fins ripple along the blunt end of the mantle. A solid core shows through the translucent, iridescent surface. The eyes track prey and the pupils narrow to crescents in bright light. Two feeding tentacles extend beyond eight shorter arms. Look for small groups near baitfish in warm water. A Spanish mackerel can take a squid here, leaving fewer to head offshore and return.'],
 ['gulf-menhaden','Gulf menhaden','Brevoortia patronus','Watch for a dark spot behind the gill cover and smaller spots trailing along a silvery flank. These deep-bodied fish swim in schools high in the water. Look for open mouths as they strain plankton from the passing water.'],
 ['striped-mullet','Striped mullet','Mugil cephalus','A blunt snout, two separate dorsal fins and fine lengthwise stripes distinguish this seasonal visitor. Watch a loose school tip down in the shallows to graze on bottom algae and organic particles.'],
 ['atlantic-croaker','Atlantic croaker','Micropogonias undulatus','Broken bronze stripes run diagonally across a silver flank. Watch for short barbels under the chin as a summer visitor tips down toward a clam worm or a burrowing sand amphipod. Deep sand can put a meal out of reach.'],
 ['spanish-mackerel','Spanish mackerel','Scomberomorus maculatus','Gold spots and a dark first dorsal fin mark this fast swimmer. Finlets lead back to a deeply forked tail. Watch a school turn toward baitfish. When they are out of reach, a mackerel can turn on a nearby brief squid. How well the school feeds on the beach and offshore affects its next visit.'],
 ['cownose-ray','Cownose ray','Rhinoptera bonasus','Seasonal schools dip toward the bottom to feed. Burrowing amphipods draw them over sand and exposed scallops attract them to shell beds. Rich feeding grounds can hold a school longer. When the water cools the rays leave, and the size of the next school depends on how many survive offshore.']
]);
group('Beach','Animals','Seagrass & seabed',[
 ['spot','Spot','Leiostomus xanthurus','A single dark spot sits behind each gill cover. Fine slanted bars cross the silver back above yellow fins. Follow a school over the sand and watch for one fish tipping its short snout down to take a shallow amphipod or exposed clam worm. A deeper burrow puts the prey out of reach.'],
 ['sea-sponge','Gulf reef sponge','','Look for a broad, porous wall with a rounded lip on limestone, coquina or a shaded underwater structure. Follow the wall down to its attachment on the rock. Two openings can share one base, with room for a small resident in each canal.'],
 ['pore-sponge','Porous mound sponge','','A low, porous mound on limestone. Look past the rolled rim for a small invertebrate sheltering in the submerged passage.'],
 ['sea-whip','Sea whip','Gorgonian coral','A branching colony anchored on exposed reef stone or a submerged structure. A block can support a fan if it stays still long enough and has room in the current.'],
 ['pen-shell','Stiff pen shell','Atrina sp.','Filters phytoplankton while anchored point first in sand. Detached valves can expose nacre.'],
 ['live-sand-dollar','Live sand dollar','Mellita tenuis','A coat of short spines gives this sand dollar its velvety brown surface. It feeds on organic matter in shallow sand beds. Lift one from the bed and watch the current carry it sideways as it sinks.'],
 ['burrowing-mud-shrimp','Burrowing mud shrimp','Upogebia affinis','Look for loose sediment beyond two openings on a sheltered bottom. The shrimp rakes out a turning chamber and a blind side passage. Four pairs of paddles pump water through the run. Lift away part of the roof to see where the remaining mud holds.'],
 ['parchment-tube-worm','Parchment tube worm','Chaetopterus spp.','Two papery cuffs mark the ends of a U-shaped tunnel. The worm braces against the walls while translucent wings hold a feeding net and three fans pump water through it. Loose sediment can block the current. Follow the worm to see the passage beneath the roof.'],
 ['arbacia-urchin','Arbacia sea urchin','Arbacia punctulata','Look for long purple spines above patches of exposed limestone. Tube feet below the rim can lead in any direction while the mouth underneath scrapes up the algal film. A fresh layer of sand puts that film out of reach.'],
 ['heart-urchin','Heart urchin','Moira atropos','Look for a small ochre heart with a velvety coat of short spines. Follow the groove down the front to where it gathers organic particles. In loose sediment the lower half sinks out of sight. Watch the banks of nearby burrows loosen as it passes.'],
 ['longnose-spider-crab','Longnose spider crab','Libinia dubia','Follow the six spines down the back to a forked point above the eyes. Fine hairs cover the mottled brown shell. Eight long legs brace on curved tips while a pair of pale-tipped pincers picks algae from seagrass.'],
 ['skeleton-shrimp','Skeleton shrimp','Caprellidae','Look for a slender, translucent green body clinging to a blade by three pairs of hooks. Light passes through the leaf-shaped gills and fine antennae. The dark eyes stand out as the front claws scrape the film on the grass.'],
 ['tube-amphipod','Tube-building amphipod','Ampelisca abdita','Look for a curved amber body and two pairs of eyes at the mouth of a sediment pocket. The front limbs fan water over the mouth to catch phytoplankton. Lift the animal and the rim stays in the sand. An untended rim breaks down faster in a strong current.'],
 ['lined-seahorse','Lined seahorse','Hippocampus erectus','Look for pale lines fanning out from the eye and following the bend of the neck. The ridged chest narrows to a curled tail dotted with cream. A nearly transparent fin ripples along the back as the fish hovers among seagrass blades. Its eyes turn independently to track tiny prey within reach of the tubular snout.'],
 ['gulf-pipefish','Gulf pipefish','Syngnathus scovelli','A wave runs down the short dorsal fin of this narrow, ringed fish. Watch the head tip toward the blades. By day the tubular snout takes tiny prey among the leaves. When a current catches it broadside, the tail bends and the whole fish can drift out of cover.'],
 ['spionid','Spionid worm','Spionidae','Paired palps feed at a tube opening. Shown as a sample of the local worm population.']
]);
group('Beach','Plants & algae','Seagrass & seabed',[
 ['star-grass','Star grass','Halophila engelmannii','Look between the taller blades for a star of four to eight small leaves on a short stalk. Each leaf has a pale midrib. A creeping runner connects neighbouring stars in saltier parts of the meadow. Pick a leaf and the others stay on the shoot.'],
 ['widgeon-grass','Widgeon grass','Ruppia maritima','Look for threads with pointed tips along a zigzag runner in the shallow brackish lagoon. The creeping shoots share the bed with shoal grass. Shade reduces the canopy and a torn leaf can grow back from its base.'],
 ['seagrass-bed','Turtle grass','Thalassia testudinum','Broad ribbons with rounded tips close over stable, sunlit bottoms and can root in newly settled sand. A short bloom can feed the meadow, but prolonged shade thins the canopy. Pull a ribbon through its neighbors and it can catch, then slip past a tip. A well-lit shoot can replace a torn ribbon.'],
 ['shoal-grass','Shoal grass','Halodule wrightii','A pioneer of disturbed shallows, its narrow, notched leaves can sprout on fresh sand once it settles. The canopy thins after sustained shading and regrows as light returns. A pull can free one blade while the rest of the shoot stays rooted. The loose blade stirs the water as it rises. New growth starts at the base if the shoot stays submerged and clear of deep sand.'],
 ['manatee-grass','Manatee grass','Syringodium filiforme','Cylindrical leaves rise among the ribbons of other grasses, including on new deposits of stable sand. Look for dense patches in slightly deeper, well-lit water. Follow a curved leaf past the side of a stone to its base in the sand. A loose strand can snag among these leaves and drift free again.'],
 ['mermaids-wineglass','Mermaid’s wineglass','Acetabularia crenulata','Several pale stalks rise from a small holdfast on a submerged solid. Look down into a cup to see the rays joined along its scalloped rim. The broad disc fares best in gentle currents.'],
 ['green-sea-grapes','Green sea grapes','Caulerpa racemosa','Small green beads grow in tiers on upright fronds. Follow the creeping stem across a sunny patch of sand or rock. A torn frond can drift away while the other shoots stay anchored.'],
 ['sea-lettuce','Sea lettuce','Ulva spp.','Look for fans of thin green sheets on sunlit, submerged rock. A broad holdfast site and gentle flow favour this form. Tug a blade free and the rest of the fan can keep growing.'],
 ['benthic-algae','Benthic macroalgae','','Upright fronds grow from the seabed or a submerged surface that stays in place within reach of sunlight. Two lobes share a stalk that can snag on a blade of grass. Where the base survives a tear, new growth depends on light and nutrients.'],
 ['algal-crust','Encrusting algae','','Olive and wine-red tufts trail from wet ledges. Short turf can also cover sunlit patches of limestone or settled coquina blocks. The blades bend in the surf. A torn upright fork can grow back from its base. Pulling hard enough peels their holdfast away, leaving a loose clump that washes up as wrack.'],
 ['epiphytes','Blade algae','','Films on seagrass blades intercept light. Nutrient enrichment can thicken them, while shrimp and pinfish graze them down.']
]);
group('Beach','Animals','Water column',[
 ['zooplankton','Zooplankton','','A millimetre-scale copepod with long antennae, swimming legs and a forked tail. Growing anchovies take an increasing share of their meals from this larger plankton. Among floating weeds, swimming crabs and tiny filter feeders also catch it.']
]);
group('Beach','Animals','Marsh & swale',[
 ['swale-larvae','Swale insect larvae','','This red midge larva alternates its front and rear hooks to inch across a flooded swale. When oxygen runs low, new larvae can no longer settle on the bed. Lift it off the bed and watch the whole body undulate. Segments at different depths can push water in opposite directions.']
]);
group('Aggregate','Other organisms','Water column',[
 ['marine-bacteria','Marine bacteria','','With few protozoan grazers, a pale, wispy film coats the darker fragments of marine snow. Compare the same floc after two hours of heavier grazing under Protozoa.'],
 ['protozoa','Protozoa','','Two hours of heavier grazing leave a thinner bacterial coating and expose more of the underlying debris. Compare with Marine bacteria. These tiny grazers also feed newly hatched fish.']
]);
group('Aggregate','Plants & algae','Water column',[
 ['phytoplankton','Phytoplankton','','A bloom seen through the water column. Algal pigment changes the colour of the water.']
]);
group('Aggregate','Animals','Seagrass & seabed',[
 ['meiofauna','Meiofauna','','Look for shallow, meandering grooves and grains pushed up along their edges. These traces show where tiny animals have disturbed the sediment.']
]);
group('Beach','Plants & algae','Woodland',[
 ['needle-palm','Needle palm','Rhapidophyllum hystrix','Scattered adults grow in sheltered, damp litter. Young offsets emerge beside the parent clump. Watch for yellowing at the ends of older fans.'],
 ['dwarf-palmetto','Dwarf palmetto','Sabal minor','Seeds from fallen fruit establish below trees along freshwater margins, clear of salt spray. The oldest fan tips dry first.']
]);
group('Beach','Plants & algae','Gulf surface',[
 ['floating-sargassum','Floating Sargassum','Sargassum spp.','Converging currents gather loose branches into mats. The tissue is denser than seawater. Gas bladders provide lift, so a branch with less gas rides lower. The mat rides the swell while a curling wave can wash right over it. Downward currents pull less buoyant branches deeper. Tiny filter feeders settle on submerged twigs, where young filefish feed. Onshore drift leaves these branches in the beach wrack, where they mix with blades torn from seagrass beds.']
]);
group('Beach','Animals','Seagrass & seabed',[
 ['flatback-mud-crab','Flatback mud crab','Eurypanopeus depressus','Look for a low, mottled shield and two unequal claws with pale tips. When the reef floods, this crab picks through organic deposits with the smaller claw. Four pairs of walking legs let it sidestep beneath an oyster lip. After a drop it needs a foothold to push off.'],
 [doubleCrab.id,doubleCrab.name,doubleCrab.scientific,'Count the four black eyes along the front of two overlapping olive shells. A pair of broad claws flanks two smaller ones that sift the bottom among the oysters. Watch all sixteen legs carry one crab sideways.'],
 ['naked-goby','Naked goby','Gobiosoma bosc','Dark bands cross the smooth, scaleless sides of this little fish. Look for the two eyes high on its broad head. It hunts tiny prey when daylight and high water coincide. Disturb it and watch it dart beneath a tilted shell, then settle against the rock.'],
 ['green-porcelain-crab','Green porcelain crab','Petrolisthes armatus','Look under the free edges of oyster shells for a flattened olive crab about a centimetre across. Watch the small fans between its broad claws comb food from the water. The crab folds them away when disturbed and backs into gaps it can fit through. Drop one onto the upper valve and watch its feet catch on the curved shell.'],
 ['dwarf-sea-hare','Dwarf sea hare','Aplysia parvula complex','Look for two wavy folds on a rust-colored back flecked with cream. Light passes through the thin edges and the tips of the feelers. Two rolled feelers rise above a shorter pair beside the mouth. Look for different ages together where the tide has repeatedly covered algal turf. The hare slows to graze wet rock and draws its head in when the tide drops or a hand lifts it.'],
 ['atlantic-oyster-drill','Atlantic oyster drill','Urosalpinx cinerea','Follow the ridges of a small pointed shell above a creeping foot. On a flooded reef, watch the snail reach onto the upper valve of a living oyster. A single meal can take several tides. Its feelers withdraw when disturbed. A released drill sinks until its foot has support.'],
 ['hooked-mussel','Hooked mussel','Ischadium recurvum','Look for the dark wedge riding on the upper shell of a living oyster. Coarse ribs fan out from its curved hinge. A tuft of threads holds it in place as the oyster opens. It closes when disturbed and filters phytoplankton when flooded.'],
 ['crested-oyster','Crested oyster','Ostrea equestris','Look among the longer eastern oysters on salty, tide-washed rock. A small round cup with a crimped rim sits beneath a flatter lid. Watch the lid close when disturbed and slowly reopen underwater. Both kinds of oyster filter the same phytoplankton and their young compete for bare rock.'],
 ['eastern-oyster','Eastern oyster','Crassostrea virginica','Look on broad, tide-washed rock for long fluted shells. Smaller, rounder crested oysters can settle beside them in salty water. The lower valve stays cemented while the upper valve lifts to let water through. Submerged oysters filter phytoplankton. A touch shuts the shell and a hard pull can break the bond. A loose oyster sinks and can feed again underwater. Small animals can shelter beneath projecting lips. Look for unfinished drill holes or a dark hooked mussel riding on the upper valve.'],
 ['ivory-barnacle','Ivory barnacle','Amphibalanus eburneus','Clusters grow on wetted limestone, intertidal coquina, exposed forks of grounded driftwood and submerged structures that stay still long enough to develop a film. Six chalky plates form a tapered shell with a notched rim. Shells grow straighter in crowded patches. Underwater, two pairs of lids part and feathery legs sweep up plankton. Part of each meal becomes tissue and the rest settles into the sediment. Disturbance closes the lids. A strong pull can break the cement at the base, and a dislodged adult cannot reattach.'],
 ['live-sea-star','Gray sea star','Luidia clathrata','A five-armed predator of small clams on sandy bottoms. Strong surf can carry its remains ashore.']
]);
group('Shore finds','Remains','Open beach',[
 [vacant.id,vacant.name,'','A broad, hollow shell with a fluted shoulder and a rolled lip tucked under the base. Most arrive from offshore with a Lantern hermit inside. A vacant shell looks the same at rest. Lift it clear of the sand and walk in from below.',['hobbleshell',lantern.id]],
 ['sea-star','Dried sea star','Luidia clathrata','Waves carry the remains of gray sea stars onto the strand. Exposed arms dry between tides.',['live-sea-star']],
 ['sand-dollar','Bleached sand dollar','Mellita tenuis','Surf carries the fragile skeleton, or test, ashore. Five pairs of pore rows form a flower on top. Turn it over to see the feeding grooves that lead to the mouth. In water the broad face slows its descent.',['live-sand-dollar']],
 ['shell-calc','Mollusk shell','','The surf sorts coquina valves and spiral periwinkle shells along older waterlines. Turn a coquina valve over to see the violet lining inside.',['coquina-clam','marsh-periwinkle']],
 ['sargassum-wrack','Sargassum wrack','Sargassum spp.','Look for small branching fronds among the flat ribbons of seagrass. Onshore drift brings in the Sargassum. Strong waves tear up the grass. Beach hoppers and crabs feed on the local mix, and the swash can carry part of it back out.',['floating-sargassum']]
]);
group('Shore finds','Remains','Seagrass & seabed',[
 [giantPearl.id,giantPearl.name,'','An ivory sphere can rest in the low saddle between a giant clam’s two valves. Look down into the open shell. Lift the pearl separately and it sinks through the water when released.',[giantClam.id]],
 ['ribbed-valve','Ribbed shell valve','','After a bay scallop dies, currents shift its detached valves into pockets of coarse shell gravel.',['bay-scallop']],
 ['pen-nacre','Exposed pen shell nacre','','A dead pen shell sheds its valves. Short rolls and abrasion expose the lustrous inner layer close to the parent bed.',['pen-shell']]
]);

const bedNotes={
 bedDiatoms:'Light and dissolved nutrients feed this ochre film. Waves scour it and brittle stars collect some of the material.',
 sandAmphipods:'Look for short bursts of movement across wet sand. Broad hind limbs paddle as these amphipods filter phytoplankton. Ribbon worms hunt them at close range. Passing cownose rays also feed on these patches.',
 grassCeriths:'A small grazer with a pointed, ribbed shell. It slows to scrape thick algal films from seagrass. Where the same film is spread thinly over more blades, it spends longer searching. Dense blades help hide it from horseshoe crabs.',
 brittleStars:'Five jointed arms curl over the bottom as this slow crawler collects organic particles and grazes the diatom film. Feeding slows as oxygen falls.',
 ribbonWorms:'The copper stripe follows the bend of the probing head. Tiny beating cilia glide the body across the bed. As the head climbs, it can meet a different current from the tail. On a wet surface it can climb the outside of a sponge and slip down the inside of the rim. It finds prey more often in dense patches of sand amphipods. A crevice can shield an amphipod from a strike.',
 ghostShrimp:'Unequal claws and a translucent fan tail distinguish this shrimp. It sorts organic particles from sand near its burrow. Watch for horseshoe crabs probing busy patches.',
 clamWorms:'Paired bristled paddles press against the bottom and fan through the water. Each travelling stroke stirs a thin layer of water just above the sand. The paddles can also find purchase on a steep wet face. Worms feed in organic sediment, where horseshoe crabs can find them.',
 grassIsopods:'This flattened olive grazer settles beside seagrass and browses the film on its blades. Seven pairs of legs carry it in short bursts. It covers more ground on clean blades and lingers where algae are concentrated. Thicker grass helps hide it from probing horseshoe crabs.',
 variegatedUrchins:'Short, pale spines part around five rows of tube feet. This grazer slows down in thick stands to crop living seagrass. It moves on as blades grow scarce and leaves scraps in the sediment. Where many graze together, look for a thinner canopy than in neighboring stretches of meadow.',
 seaCucumbers:'Look for the mottled back and small feeding tentacles sweeping the sand. It sifts organic particles left by other feeders and returns the rest to the bottom. Low oxygen slows its feeding.',
 horseshoeCrabs:'Shell Island’s horseshoe crabs have a fringe of long white hair around the front shield. It fans across the sand and trails in the current. On a rising spring or fall tide, watch for several shells moving up the same stretch of sheltered sand. A pair pauses face-to-face for three seconds before the female buries eggs at different depths. If the crabs separate, they have to start the pause again. Other adults may gather nearby. As the tide ebbs, the adults head back toward deeper water. Watch for olive eggs exposed by the wash. Shorebirds can eat them. Moisture, temperature and oxygen affect how many hatch with the tide. Hatchlings start without a long tail. Young crabs sift tiny prey and shed pale hollow shells as they grow. Larger crabs probe for worms, snails and small crustaceans. Dense seagrass screens the grazers on the blades. On the way to shore, a lone adult can pick up prey that passes beneath its shield.'
};
for(const s of smallBed)add(s.aggregate?'Aggregate':'Beach',s.aggregate?'Plants & algae':'Animals',
 'Seagrass & seabed',s.id,s.name,s.scientific,bedNotes[s.pool]+' Look under Microhabitats in the transect menu.');

add('Beach','Animals','Woodland','yellow-rumped-warbler','Yellow-rumped warbler','Setophaga coronata','Watch the scrub edge in fall and winter. A yellow rump flashes between brownish wings with two pale bars. Look for a white throat and small yellow patches on the sides. These visitors share fallen berries and small insects with mockingbirds.');
add('Beach','Animals','Woodland','northern-mockingbird','Northern mockingbird','Mimus polyglottos','Look for two white bars on each folded wing. In flight, white wing patches and the white edges of a long dark tail stand out. Watch a bird scan from a branch or pause between short runs after crickets and grasshoppers. In winter, mockingbirds and yellow-rumped warblers share fallen holly and sparkleberry fruit.');
add('Beach','Animals','Marsh & swale','gulf-marsh-fiddler','Gulf marsh fiddler crab','Minuca longisignalis','Look for dark crabs on damp, sheltered bay banks as the tide falls. Adult males plant their feet and wave one large, pale claw. Watch a feeding crab sidestep toward its burrow as the water rises or a blue crab approaches.');
add('Beach','Animals','Marsh & swale','blue-winged-teal','Blue-winged teal','Spatula discors','Check shallow ponds from autumn through spring. A spring drake has a white crescent ahead of each eye. Look for a dark eye stripe on the mottled brown birds. Both show powder-blue patches when they spread their wings. Watch them dip their flat bills to sift larvae from the bottom.');
add('Beach','Animals','Marsh & swale','green-treefrog','Green treefrog','Hyla cinerea','Look for round toe pads, gold eyes and a pale stripe along the jaw. These small green frogs cling to sturdy stems above fresh ponds and hunt flying insects on warm nights. Froglets arrive after several weeks of uninterrupted fresh water.');
add('Beach','Animals','Dune scrub','green-anole','Green anole','Anolis carolinensis','Look for a long tapering tail, pointed snout and blue-green eyelids. On warm days anoles bask on low branches and dart after crickets and young grasshoppers. Cooler air and fading light slow the hunt.');
add('Beach','Animals','Open beach','raccoon','Raccoon','Procyon lotor','Look for widely spaced eyes in a dark mask, pale brows and a ringed tail near the dunes. At night some woodland visitors search the upper beach for unattended gull and tern eggs or small chicks. A defending parent can drive them away.');
add('Beach','Animals','Shallows','great-blue-heron','Great blue heron','Ardea herodias','Follow the black stripe above the eye to the fine plumes behind the head. A hint of cinnamon shows at the shoulder. Watch the long neck unfold for a strike, then tuck back in flight as dark flight feathers fan out under the blue-grey wing.');
add('Beach','Animals','Marsh & swale','coffee-bean-snail','Coffee bean snail','Melampus bidentatus','Look for a chestnut shell with a low spire and pale spiral bands on the damp bank. At night the snail rasps fallen plant material. Watch it turn up a rooted cordgrass stem when the flat floods.');
add('Beach','Animals','Marsh & swale','saltmarsh-isopod','Saltmarsh isopod','Cyathura polita','Pale markings branch across the head and fade along seven narrow shields. Three pairs of legs reach forward, with a stout hooked pair beside the head. Four pairs sweep back toward a flared tail fan. Watch it forage in quiet shallows and retreat into the mud on the ebb.');
add('Beach','Animals','Marsh & swale','marsh-tree-crab','Marsh tree crab','Aratus pisonii','Look for a small olive-brown crab with long legs and orange pincers on the bay side. At low water it grazes at the foot of smooth cordgrass. As the water rises, watch alternate feet take hold higher up the stem.');
add('Beach','Animals','Marsh & swale','purple-marsh-crab','Purple marsh crab','Sesarma reticulatum','Look for a square violet shell and two stout claws. At low tide it leaves a bank burrow to graze the nearest smooth cordgrass.');
add('Beach','Animals','Shallows','bluefish','Bluefish','Pomatomus saltatrix','A blue-green back, forked tail and black mark at the base of the side fin distinguish this fast hunter. Watch a school split up to chase small fish.');
add('Beach','Animals','Shallows','pink-shrimp','Pink shrimp','Farfantepenaeus duorarum','Look for a dark spot midway down the pink abdomen. Small shrimp shelter in bay grass. Larger ones rake the sandy Gulf bottom after dark.');
add('Beach','Animals','Shallows','scaled-sardine','Scaled sardine','Harengula jaguana','Look for a dark dot behind the gill, a blue-green back and a deeply forked tail. Schools weave through grass and over Gulf reefs. Watch for quick darts as they hunt plankton.');
add('Beach','Animals','Shallows','redhead','Redhead duck','Aythya americana','Winter flocks dive for shoal grass roots. A drake has a round chestnut head, black breast and a blue-grey bill with a black tip. Hens are warm brown. Watch for flights inland to drink in fresh swales.');
add('Beach','Animals','Shallows','lesser-scaup','Lesser scaup','Aythya affinis','Check sheltered bays for small winter flocks. A peaked crown, yellow eye and blue-grey bill stand out on a drake. Females show white at the bill base. Watch the feet paddle down to the bottom for amphipods.');
add('Beach','Animals','Shallows','gulf-flounder','Gulf flounder','Paralichthys albigutta','Three ringed spots break up the mottled camouflage. This stylized flounder has matching fin fringes and two eyes set evenly across the centerline. From the side, look for a small, fan-shaped pectoral fin rising between the front rings. The tail drives a sudden strike at passing fish.');
add('Beach','Animals','Open beach','shore-fly','Shore fly','Scatella spp.','Look closely at damp, softening strands on the Gulf beach. This tiny charcoal fly has rusty eyes and pale windows in its smoky wings. Watch it land to graze and lift off when the wash covers the strand.');
add('Beach','Animals','Shallows','least-tern','Least tern','Sternula antillarum','Look for a white forehead below a black cap and a yellow bill with a dark tip. This small summer visitor can slow to a hover before diving at a fish. Cloudy water shortens its view. Look along the dry bank after dark.');
add('Beach','Animals','Shallows','black-skimmer','Black skimmer','Rynchops niger','The red and black lower bill extends beyond the upper one. Watch it dip into the water on low passes over the shallows. A fish near the surface can brush the blade even at night. The bird lifts its bill as it turns.');
add('Beach','Animals','Shallows','semipalmated-plover','Semipalmated plover','Charadrius semipalmatus','In the cooler months, scan the wet edge on either side of the island for quick runs between pauses. One dark band crosses the white breast. Look for orange legs and a short, black-tipped bill. It picks up exposed beach hoppers and retreats to higher ground as the flat floods.');
add('Beach','Animals','Shallows','ruddy-turnstone','Ruddy turnstone','Arenaria interpres','Look along the Gulf wash and stranded wrack, especially in the cooler months. Orange legs and a short, stout bill distinguish this visitor. The dark bib and brown back give way to bolder black, white and chestnut markings in spring. Watch it step toward a beach hopper and dip its bill before the hopper jumps or burrows.');
add('Beach','Animals','Shallows','willet','Willet','Tringa semipalmata','Look for a straight dark bill, slate legs and a grey-brown back. A broad white stripe shows across each dark wing in flight. On the bay flats watch a willet turn toward an exposed fiddler crab, step within reach and lower its bill. A crab inside its burrow is out of reach.');
add('Beach','Animals','Open beach','snowy-plover','Snowy plover','Anarhynchus nivosus','Two dark patches leave a gap across the white breast. Look for a fine black bill and gray legs. Winter visitors join birds that stay through summer. They pick beach hoppers from damp Gulf sand. A pair can rest on a crowded bank but needs open ground above the wash to nest. Both parents tend the scrape and the chicks feed themselves.');
add('Beach','Animals','Shallows','snowy-egret','Snowy egret','Egretta thula','Follow the yellow from the eye to the base of the black bill. In the shallows, long yellow toes gather as the foot lifts and spread as it lands. The S-shaped neck straightens to strike at grass shrimp. In flight it folds under the chin, the long white wing feathers fan out and the black legs trail behind. Look for fine spring plumes on the crown, breast and back.');

// Keep proposals in the human-readable ecology backlog. One row is a
// batch with shared habitat and a first check. Give each candidate a card.
const backlog=readFileSync(new URL('../../development/ecology/DIVERSITY.md',import.meta.url),'utf8');
const kinds={Plants:'Plants & algae',Invertebrates:'Animals',Vertebrates:'Animals','Life stages':'Animals','Other organisms':'Other organisms'};
for(const row of backlog.split('\n')){
 if(!/^\| \d+ \|/.test(row))continue;
 const [item,category,habitat,names,reason]=row.slice(1,-1).split('|').map(s=>s.trim());
 if(!kinds[category]||!reason)throw Error('Invalid diversity batch '+row);
 for(const name of names.split(', ')){
  add('Planned',kinds[category],habitat,null,name,'',reason);
  Object.assign(records.at(-1),{item:Number(item),category});
 }
}
// Describe only responses that can be observed in the live beach.
const handling=[
 [['least-tern','black-skimmer'],'Disturbing a feeding bird can send it climbing away. Watch the wingtips trail the shoulders as it banks after release.'],
 [['great-blue-heron'],'A startled bird can push off, fold its neck and fly to another stretch of shore.'],
 [['bluefish'],'Release it in open water and watch the tail drive it away from your hand.'],
 [['gulf-flounder'],'Follow the tail as it twists free. After a short escape it settles back onto the sand.'],
 [['ruddy-turnstone','semipalmated-plover','willet'],'A released bird can fly off. Look for it on higher ground when the flat floods.'],
 [['snowy-egret'],'A startled egret can take flight. After dark it roosts on the bank and seeks higher ground if the tide covers its usual spot.'],
 [['sargassum-crab'],'After release it swims away from the hand before seeking cover again.'],
 [['planehead-filefish'],'The tail flexes in your grip. On release the fish dives away before resuming its search for food.'],
 [['sanderling','laughing-gull','royal-tern','wilsons-plover','snowy-plover','american-oystercatcher'],'Adults take flight on release. Flightless chicks run for cover. On dry ground they pause to watch the release site before returning to feed or tend the nest. Repeated grabs prolong this watch. Nearby birds may also flush.'],
 [['marsh-tree-crab'],'Lifting it breaks its foothold. After release, watch the legs reach for support again.'],
 [['blue-crab','speckled-crab','ghost-crab','fiddler-crab','gulf-marsh-fiddler','purple-marsh-crab'],'Legs paddle or tuck during a pull. Released crabs scuttle or swim away. Recent handling makes nearby reaches more alarming.'],
 [['pompano','pinfish','killifish','baitfish','red-drum','spotted-seatrout','southern-flounder','bonnethead-shark'],'The tail beats against the grip. The fish dives away and stays alert to further disturbance in the water. Nearby fish may scatter too.'],
 [['hermit-crab','bead-hermit','bay-hermit-crab','marsh-periwinkle'],'Withdraws into the shell before cautiously moving away. Another nearby reach can trigger a second retreat.'],
 [['coquina-clam','mole-crab'],'Digs back into the sand after release and remains sensitive to disturbances nearby.'],
 [['blue-winged-teal','lesser-scaup','redhead'],'Watch the wings open on release and the feet start paddling on landing.'],
 [['green-treefrog'],'Lift a frog clear of its perch and let go. Watch the hind feet push off sand or kick against the water.'],
 [['diving-beetle','giant-water-bug'],'Watch the hind legs sweep in your grip. Drop it over water to see it swim away. On dry sand the same stroke gets no purchase.'],
 [['backswimmer'],'Try lifting it out of the pond by a hind leg. Release it over deep water and watch it dive, coast and return for air.'],
 [['water-strider'],'You can lift it by an outstretched leg. Watch the feet regain purchase on the water after release.'],
 [['southeastern-blueberry-bee','mining-bee','american-sand-wasp','common-buckeye','gulf-fritillary','saltmarsh-moth'],'Beats its wings when held and flies away from a nearby hand after release.'],
 [['sweat-bee'],'Beats its wings in the hand and flies away on release.'],
 [['wrack-springtail','carrion-beetle'],'Lift one off the wrack and put it down on exposed sand. Watch its feet find support and its feelers turn as it retreats.'],
 [['rove-beetle','beach-earwig'],'Lift it by the abdomen and release it on firm sand. Watch the feet regain traction and the abdomen bend as it turns.'],
 [['coffee-bean-snail'],'Lifting the foot breaks its grip. Once it lands, watch it creep away from your hand.'],
 [['saltmarsh-isopod'],'Its seven pairs of legs reach for the bottom after release. The shelter stays behind.'],
 [['wrack-isopod'],'After release, seven pairs of legs find purchase and push away from the hand.'],
 [['beach-darkling-beetle'],'Walks on alternating sets of three feet and runs from a disturbance.'],
 [['seaside-grasshopper','american-bird-grasshopper'],'Pushes off with its long hind legs when it has a foothold.'],
 [['sand-field-cricket'],'Falls silent and jumps away. Another reach nearby can startle it again.'],
 [['marsh-conehead'],'Falls silent and retreats down the stem when handled or startled by a nearby grab.'],
 [['bees','mice','spiders','snakes'],'Flees or seeks cover. After a close call it responds to a hand from farther away.'],
 [['spot','striped-mullet','scaled-sardine','gulf-menhaden','atlantic-croaker','spanish-mackerel','brief-squid','cownose-ray'],'Breaks off its route to escape a grab and stays wary of nearby reaches in the water.'],
 [['moon-jelly','sea-nettle'],'Pulses faster when released in water and drifts with the current. A stranded bell can refloat or dry out and leave blue spring gel.'],
 [['portuguese-man-o-war'],'Drifts with the wind and current after release.'],
 [['bay-scallop'],'Claps its valves and swims in bursts after handling. Repeated disturbance can trigger another escape.'],
 [['grass-shrimp','arrow-shrimp','pink-shrimp'],'Flicks its tail and bursts away underwater. Further reaches can startle it from farther away.'],
 [['atlantic-stingray'],'Undulates its fins while held and swims away on release. Stays alert to more reaches in the water.'],
 [['racerunner'],'Hatchlings have a smooth olive-brown back and a short tail. Faint markings appear as the tail lengthens. Look for six muted tan stripes along the adult’s back as it bends between diagonal footfalls. The long tail trails through turns and can catch against obstacles.'],
 [['beach-hopper'],'Leaps away after release or a nearby grab and stays alert for the next approach.'],
 [['shore-fly'],'A startled fly lifts off on beating wings. Watch it settle again on nearby wrack.'],
 [['sand-gnat','kelp-fly','dragonlet'],'Flies away from a grab and becomes quicker to dodge subsequent reaches.'],
 [['tiger-beetle'],'Sprints away when released. May start running before the next grab closes.'],
 [['diamondback-terrapin'],'Scrambles for cover on land or strokes away in water. A recent scare increases the distance at which it retreats.']
];
// The dune food web resolves three layers over each 48 m stretch. Describe
// the shared response without implying a shadow cast by a particular stem.
const ecologyNotes={
 'sea-oats':'Cool, damp sand breaks seed dormancy. Look for grass returning from surviving runners even where seeds have yet to sprout. In the shade of scrub, runners spread more slowly and less grain fills. Roots share the nutrients released by decaying wrack with low vines and scrub.',
 'bitter-panic':'After a storm, look for grass spreading from the edges of bare patches. Surviving roots compete with creeping vines for the open sand. The same roots draw from the local supply of soil nutrients.',
 'railroad-vine':'Moving sand wears down the hard seed coat. A worn seed can sprout once the bed is warm, moist and shallow enough. Surviving stems also spread into gaps. Flowers beneath dense grass yield less nectar. Roots compete with grasses for nutrients even where the leaves get full sun.',
 'beach-elder':'Look for openings in the grass where light reaches new seedlings before creeping plants fill the gaps. New growth draws on the same soil nutrients as the taller grass.',
 goldenaster:'Look for autumn flowers among grass heads. Seedlings have a better chance in gaps where sunlight reaches the sand. Scrub overhead also limits nectar. Below ground, the grass layer shares a supply of nutrients with creeping plants and scrub.',
 'prickly-pear':'Look for sunny gaps at the edges of scrub. As the surrounding crowns expand, they shade both grass and new seedlings. Scrub roots also draw from the soil beneath those gaps.',
 'saw-palmetto':'On stable sand, the edge of a thicket can expand into gaps. Thick stands leave less light for dune grasses and low flowers. On the dune, thickets and grasses compete for soil nutrients.',
 rosemary:'Florida rosemary is also called sand heath. Look between thickets for well-lit sand where seedlings can take hold. Scrub spreads more slowly where sand keeps burying the shoots. In the dune scrub, neighboring roots compete for nutrients released as litter breaks down.',
 'sand-live-oak':'Sheltered scrub can expand into bare patches on the ridge, shading the grass below. Its roots share the nutrient supply with the grass.',
 'sand-pine':'As neighboring crowns fill gaps on the ridge, shade slows the spread of grass below. The scrub and grass also draw nutrients from the same sand.',
 'myrtle-oak':'A well-rooted dune crest shelters scrub from smaller surges. Water crossing the whole ridge can still thin the stand. Scrub on the sheltered side shares soil nutrients with the crest grasses.',
 'dwarf-palmetto':'Look for fans behind the dune ridge. Gaps in the ridge expose more of the sheltered vegetation to salt water during storms. On the dune, the scrub layer shares a nutrient supply with the plants below.',
 'needle-palm':'Look for sheltered stands inland. A surge that overtops the ridge can still reach this layer of vegetation. Where the scrub survives, its roots keep drawing on the local nutrient supply.',
 'sea-rocket':'On open sand the low flowers get more light and supply more nectar. Spreading vines compete for the same gaps. Low beach plants and dune grasses also compete for nutrients below ground.',
 'gulf-bluestem':'Watch the grass at the edges of open patches. Scrub shade slows its spread and leaves more room for other plants. Even in open sun, new growth depends on the nutrients left in the sand.',
 'dune-sunflower':'Bees find less nectar in shade. A visit to an open flower can start fruit that feeds mice or leaves seeds in the sand. The foredune plants draw on nutrients released by decaying litter.',
 'sea-purslane':'Look for low growth spreading across sunny gaps. After overwash, salt left in the sand can delay new seedlings. Established plants share the soil’s nutrients with taller grass.',
 'saltmeadow-cordgrass':'As the grass fills gaps it shades low flowers and young seedlings. A break in the grass admits more light to the sand. Where it grows on dunes, this grass shares nutrients with low plants and scrub.',
 'seashore-dropseed':'On the ridge, grass competes with low runners for space. Taller scrub slows both by shading them. All three draw on the same local supply of nutrients.',
 broomsedge:'Dense grass shades the seed bed. After a disturbance, surviving grass can reclaim space before new seeds sprout. New growth draws on nutrients released by decaying plant matter.',
 'beach-pennywort':'Look between grass clumps. Light reaching the lowest leaves helps creeping plants spread into open sand. Roots share the soil’s nutrients with neighboring grasses.',
 'gulf-lupine':'Spring flowers offer more nectar in bright light. Bee visits help replenish the seed supply that mice collect and bury. The foredune layer shares its soil nutrients with low plants and scrub.',
 bees:'After adults disappear, young can still emerge from surviving nests. Nearby bees can also move in to forage.',
 snakes:'After a local loss, adults can move in from nearby dunes before the next clutch hatches.',
 baitfish:'A predator passing on the deep side can drive the school into shallower water. A pass through the middle can split it. Watch for silver backs breaking the surface when a hunter comes from below. A close escape can carry a fish clear of the water.'
};
const digging=[
 [['ghost-crab','fiddler-crab','gulf-marsh-fiddler','purple-marsh-crab'],'Look for a fan of loose grains beside the entrance. If sand blocks the opening, the crab has to clear room for its shell before it can hide.'],
 [['mice'],'A mouse can retreat only if the entrance is still open. Sand tipped into the hollow can block its return.'],
 [['mole-crab','coquina-clam','beach-hopper'],'Watch where the animal digs. The depression stays in the sand when you lift it out.'],
 [['sand-amphipod','ghost-shrimp','clam-worm'],'Look for shallow cuts where the animal works the bottom between meals.'],
 [['atlantic-stingray'],'A resting ray can push a shallow hollow into soft sand.'],
 [['heart-urchin','southern-quahog','atlantic-surfclam','atlantic-jackknife-clam'],'Lift one from soft sand to see how deep it worked. Loose grains can slip back into the hollow.'],
 [['saltmarsh-isopod','tube-amphipod'],'Look beside the narrow slot for displaced grains. The banks take the force of the current while the animal shelters between them.'],
 [['sweat-bee','mining-bee','southeastern-blueberry-bee','american-sand-wasp'],'Follow a returning adult to a tiny opening in the sand. Watch it work at the entrance if the opening fills.'],
 [['burrowing-mud-shrimp','parchment-tube-worm'],'Try cutting a side passage into the tunnel. An opening through the roof can divert water from the feeding current.']
];
for(const r of records){
 const excavation=digging.find(([ids])=>ids.includes(r.id))?.[1];
 if(excavation)r.note=(r.note?r.note.replace(/\.?$/,'. '):'')+excavation;
 if(ecologyNotes[r.id])r.note=(r.note?r.note+' ':'')+ecologyNotes[r.id];
 if(marshPlants.some(s=>s.id===r.id))r.group='Salt marsh';
 if(r.id==='blue-winged-teal'||r.id==='green-treefrog'||r.id==='water-strider'||r.id==='backswimmer'||r.id==='diving-beetle'||r.id==='giant-water-bug'||r.id==='eastern-pondhawk'||swalePlants.some(s=>s.id===r.id))r.group='Freshwater swale';
 if(fishProfiles[r.id]||r.id==='planehead-filefish'||r.id==='gulf-pipefish'||r.id==='lined-seahorse'||r.id==='naked-goby')r.group='Bony fish';
 const note=handling.find(([ids])=>ids.includes(r.id))?.[1];
 if(note)r.note=(r.note?r.note.replace(/\.?$/,'. '):'')+note;
 if(r.kind==='Animals'&&r.status==='Beach'&&(note||shoreSketches.some(s=>s.id===r.id)||bedById.has(r.id))){
  const gait=locomotion({speciesId:r.id});
  const response=gait.fixed||gait.passive?'':bedById.get(r.id)?.bed&&!bedById.get(r.id).swimmer?
   'After sinking back to the bottom, a tired animal makes a slower retreat.':
   gait.bird?'A close pursuer can turn the escape. Struggling in a grip shortens the first burst.':
   gait.dig?'Digging starts on contact with the bed and slows with fatigue.':
   gait.withdraw?'While tucked in, it saves effort for its retreat.':
   gait.water?'Immersion gives it purchase. A long struggle leaves less strength for the next swim.':
   gait.flight?'A long struggle reduces the speed of its next flight.':
   gait.leap?'Repeated struggles shorten its next leap.':
   'It can push harder with a foothold. Struggling tires it and slows its retreat.';
  if(response)r.note=(r.note?r.note.replace(/\.?$/,'. '):'')+response;
  const reach=shorebirdForms[r.id]?'A spread wing is within reach well beyond the body. It folds against the bird on landing.':
   r.id===marshMudCrab.id?'A small crab can sidestep under a shell lip if there is room for its back.':
   r.id===doubleCrab.id?'Lift either side and the whole animal comes with it.':
   r.id==='sargassum-crab'?'You can catch a paddle or claw beyond the edge of its shell.':
   crabForms[r.id]?'An extended claw can be reached past the edge of a rock.':
   r.id==='snakes'?'Watch the head turn toward prey while bends travel down the body. The belly pushes sideways against the ground. Loose footing or a branch across a bend changes how far each wave carries it. In a tight fold the two sides press against one another.':
   r.id==='mining-bee'||r.id==='southeastern-blueberry-bee'?'Watch the wings fold as the feet take hold of a blossom.':
   r.id==='american-sand-wasp'?'A heavy fly makes the wings work harder on the return trip.':
   r.id==='eastern-pondhawk'?'The legs fold forward into a basket in flight. A fly has to pass between them to be caught.':
   r.id==='saltmarsh-moth'?'Watch the wings fold like a roof over the abdomen when the feet settle.':
   r.id==='gulf-fritillary'?'Watch the four walking legs take hold before the long mouthpart reaches into the flower.':
   r.id==='common-buckeye'?'Watch the four long legs settle and the mouth reach the flowers.':
   r.id==='sweat-bee'?'Follow a short flight from the sand to a blossom on a warm day.':
   r.id==='lined-seahorse'?'Watch the tail flex as the fish turns or drifts in a current.':
   r.id==='marsh-tree-crab'?'Check the cordgrass just above the waterline on a rising tide.':
   r.id==='purple-marsh-crab'?'Check exposed burrow mouths beside cordgrass on the bay.':
   r.id==='bluefish'?'Look above the Gulf sandbars when baitfish are schooling in warm water.':
   r.id==='gulf-flounder'?'Look down on shallow Gulf sand during a warm feeding visit.':
   r.id==='great-blue-heron'?'Look for a solitary bird in ankle-deep water, or on a dry bank after dark.':
   r.id==='spot'?'Watch the bottom of the Gulf shallows in warm weather.':
   r.id==='crested-oyster'?'Compare the scalloped edges of neighbouring shells at low tide.':
   r.id==='gulf-menhaden'?'Look just below the Gulf surface in the warmer months.':
   r.id==='striped-mullet'?'Look just above the bottom when the water is warm.':
   r.id==='bees'?'Look for the small body just above the flower head.':
   r.id==='mice'?'A mouse inside its burrow is out of reach.':
   r.id==='seaside-grasshopper'||r.id==='american-bird-grasshopper'?'Short wing pads distinguish a nymph from a long-winged adult.':
   r.id==='sand-field-cricket'||r.id==='marsh-conehead'?'A nymph is smaller and much lighter than an adult.':
   r.id==='bay-scallop'?'Reach the exposed shell above the seabed.':
   r.id==='cownose-ray'||r.id==='atlantic-stingray'?'The flat disc extends well to either side of the head.':
   r.id==='brief-squid'?'The mantle turns as the squid switches from swimming to jetting.':
   r.id==='spanish-mackerel'?'A departing school may still be visible after it leaves the local stretch of water.':
   r.id==='portuguese-man-o-war'?'The float remains within reach when stranded.':
   gait.passive?'A stranded bell remains within reach until it dries out.':
   profile({speciesId:r.id})?.interior?'Reach through the opening or lift the cover to expose it.':
   profile({speciesId:r.id})?'A covering rock can be lifted without taking the animal underneath.':
   bedById.has(r.id)||gait.dig?'Only exposed parts can be reached from above the sand.':
   gait.water?'The flank is a broad target from the side and a narrow one from above.':
   gait.flight?'The body occupies only a small part of the space between the wings.':'';
  if(!gait.fixed&&reach)r.note+=' '+reach;
 }
 const cover=profile({speciesId:r.id});
 if(cover){
  const habitat=cover.water==='wet'?'underwater':cover.water==='shore'?'at the water’s edge':'on exposed ground';
  r.note=(r.note?r.note.replace(/\.?$/,'. '):'')+'Can take cover beneath a low overhang '+habitat+'.';
  if(cover.interior)r.note+=typeof cover.water==='number'?' A dry, empty hobbleshell can offer a snug hiding place.':
   ' A sufficiently wide shell opening or submerged sponge canal can also provide cover.';
  if(r.id==='hobbleshell')r.note+=' After death the hollow case can shelter small animals. A narrow spine can slip inside the flared lip and catch on the way out. Wide openings let large hermit crabs take the shell away. The carried shell can deflect a falling case.';
  if(r.id==='violet-lookout')r.note+=' Its flexible nose can dip beneath an edge, provided the thick tip still fits.';
 }
 if(shorebirdForms[r.id])
  r.note+=' A bill tip may fit a crevice that stops the wider base. A shorter juvenile bill reaches less far past the lip.';
 if(r.id==='hermit-crab')r.note+=' Look for green legs under a round, speckled shell. Pale stripes and heavier claws develop as the crab grows. Most rest inside their shells by day. At dusk, watch for short trips to feed. Adults still molt, leaving a pale cast. A growing crab needs a roomy opening and leaves its old shell behind. A falling shell can glance off a spine or lodge between the ridges of the one it carries. Giants can carry hobbleshells.';
 const motion={
  sanderling:'Watch a planted foot stay in the sand while the other steps past it on a turn. In deeper wash the moving foot pushes against water.',
  'wilsons-plover':'Watch a change of direction start with a turn of the head, followed by a weight shift between the feet. A foot swept through the wash can stir the water close to the bed.',
  'american-oystercatcher':'Watch the long legs stir the shallows, then pause as the bird plants its feet and lowers its bill to reach a meal.',
  'laughing-gull':'The webbed feet sweep back below the surface, leaving short wakes. The webs fold on the return stroke.',
  'royal-tern':'A plunge drives water down under the bird and back up beside it. Look for the outer wing trailing the shoulder at takeoff.'
 };
 if(motion[r.id])r.note+=' '+motion[r.id];
 if(r.id==='pink-thread')r.note+=' Flooded segments feel the current low against the wood or sand.';
 if(r.id==='checker-curl')r.note+=' A dive sends water back up behind the shell.'
 if(development[r.id])r.note+=' On Shell Island the young grow in steps. Look for pale, empty molts. Claws appear only at the final molt, when the crab reaches full size.';
 if(crabForms[r.id]){
  if(crabForms[r.id].largeClaw)r.note+=' The male’s small claw fits into narrower gaps than the large display claw.';
  else r.note+=' Look for the thicker joint behind the tips of the claws. A tight opening can keep that joint outside.';
 }
}
export const inventory=records;

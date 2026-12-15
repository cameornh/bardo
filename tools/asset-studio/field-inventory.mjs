// The two main rosters come from production. The additional lists cover
// separate dune, visitor and benthic emitters. One row per visual identity.
import {COASTAL_SPECIES} from '../../src/asset-studio/coastal-flora.js';
import {REGIONAL_FAUNA} from '../../src/asset-studio/coastal-fauna.js';

const records=[];
const add=(status,kind,habitat,id,name,latin='',note='')=>records.push({status,kind,habitat,id,name,latin,note});
const guilds={wetland:'Marsh & swale',foredune:'Foredune',woodland:'Woodland',scrub:'Dune scrub',pioneer:'Open beach'};
for(const s of COASTAL_SPECIES){
 add('Beach','Plants & algae',guilds[s.guild],s.id,s.name,s.scientificName,
  s.id==='coastal-reed'?'One general wetland reed form.':'');
}
const habitats={
 'Open beach':['mole-crab','beach-hopper','ghost-crab','kelp-fly','sanderling','laughing-gull','coquina-clam','tiger-beetle','wilsons-plover'],
 'Marsh & swale':['fiddler-crab','sand-gnat','dragonlet','killifish','marsh-periwinkle','diamondback-terrapin'],
 'Shallows':['blue-crab','speckled-crab','pompano','red-drum','spotted-seatrout','american-oystercatcher','baitfish','hermit-crab','royal-tern','bonnethead-shark'],
 'Seagrass & seabed':['bay-scallop','pinfish','southern-flounder','grass-shrimp','atlantic-stingray'],
 'Dune scrub':['racerunner']
};
for(const s of REGIONAL_FAUNA){
 const place=Object.keys(habitats).find(key=>habitats[key].includes(s.id));
 add('Beach','Animals',place,s.id,s.commonName,s.scientific,
  s.id==='baitfish'?'Anchovy and silverside share one schooling form. The scientific name describes the anchovy.':s.group);
}
function group(status,kind,place,rows){
 for(const row of rows)add(status,kind,place,...row);
}
group('Beach','Animals','Foredune',[
 ['bees','Leafcutter bee','Megachile sp.','Visits open dune flowers.'],
 ['mice','Choctawhatchee beach mouse','Peromyscus polionotus allophrys','Feeds on grass seeds and crickets.'],
 ['spiders','Dune wolf spider','Arctosa sp.','Hunts near ground level.'],
 ['snakes','Eastern coachwhip','Masticophis flagellum','Hunts along the dune edge.'],
 ['sand-field-cricket','Sand field cricket','Gryllus firmus','Sings from warm, dry sand.']
]);
group('Beach','Animals','Marsh & swale',[
 ['marsh-conehead','Marsh conehead','Neoconocephalus palustris','Calls from emergent stems.']
]);
group('Beach','Animals','Gulf visitors',[
 ['moon-jelly','Moon jelly','Aurelia spp.','A translucent bell with four central rings.'],
 ['sea-nettle','Sea nettle','Chrysaora spp.','Long tentacles trail beneath a striped bell.'],
 ['portuguese-man-o-war','Portuguese man o’ war','Physalia physalis','A floating colony. Shown stranded on sand.'],
 ['brief-squid','Atlantic brief squid','Lolliguncula brevis','Appears during brief school visits.'],
 ['spanish-mackerel','Spanish mackerel','Scomberomorus maculatus','A seasonal hunting school.'],
 ['cownose-ray','Cownose ray','Rhinoptera bonasus','A seasonal visitor to shallow feeding grounds.']
]);
group('Beach','Animals','Seagrass & seabed',[
 ['sea-sponge','Gulf reef sponge','','Attached to hardbottom.'],
 ['pore-sponge','Porous mound sponge','','A second sponge growth form on limestone.'],
 ['sea-whip','Sea whip','Gorgonian coral','A branching colony anchored on a ledge.'],
 ['pen-shell','Stiff pen shell','Atrina sp.','A live bivalve embedded point first in sand.'],
 ['live-sand-dollar','Live sand dollar','','Living bed form. Feeding remains open work.'],
 ['spionid','Spionid worm','Spionidae','Paired palps feed at a tube opening. Shown as a sample of the local worm population.']
]);
group('Beach','Plants & algae','Seagrass & seabed',[
 ['seagrass-bed','Turtle grass','Thalassia testudinum','Broad ribbon blades with rounded tips.'],
 ['shoal-grass','Shoal grass','Halodule wrightii','Narrow leaves with notched tips.'],
 ['manatee-grass','Manatee grass','Syringodium filiforme','Cylindrical leaves.'],
 ['benthic-algae','Benthic macroalgae','','Upright segments rooted in sediment.'],
 ['algal-crust','Encrusting algae','','Low growth on limestone.'],
 ['epiphytes','Blade algae','','Attached film and pale colonies on living seagrass.']
]);
group('Placed only','Plants & algae','Dune scrub',[
 ['needle-palm','Needle palm','Rhapidophyllum hystrix','Available for manual planting.'],
 ['dwarf-palmetto','Dwarf palmetto','Sabal minor','Available for manual planting.']
]);
group('Shore finds','Remains','Open beach',[
 ['sea-star','Dried sea star','','The living predator is planned.'],
 ['sand-dollar','Bleached sand dollar','','The empty test left by a sand dollar.'],
 ['shell-calc','Mollusk shell','','Loose shell on the strandline.'],
 ['sargassum-wrack','Sargassum wrack','Sargassum spp.','Washed-up fronds in a wrack bank.']
]);
group('Shore finds','Remains','Seagrass & seabed',[
 ['ribbed-valve','Ribbed shell valve','','A detached valve.'],
 ['pen-nacre','Exposed pen shell nacre','','The inner surface of a detached valve.']
]);

// References are item numbers in development/ecology/BACKLOG.md. Keep groups
// at the specificity of the proposal. A food pool alone earns no live card.
function future(item,kind,habitat,names,reason){
 for(const name of names){
  add('Planned',kind,habitat,null,name,'',reason);
  records.at(-1).item=item;
 }
}
const pool='The food web tracks this group. Its visible form is still planned.';
future(15,'Plants & algae','Water column',['Phytoplankton'],pool);
future(15,'Animals','Water column',['Zooplankton'],pool);
future(15,'Other organisms','Water column',['Marine bacteria','Protozoa'],pool);
future(15,'Animals','Seagrass & seabed',['Meiofauna'],pool);
future(15,'Animals','Marsh & swale',['Swale insect larvae'],pool);
future(15,'Plants & algae','Seagrass & seabed',['Benthic microalgae'],'Separate microscopic producers from the existing larger algae.');
future(15,'Animals','Water column',['Marine invertebrate larvae'],'Link drifting larvae to the food web.');
future(16,'Animals','Seagrass & seabed',['Burrowing shrimp','Marine amphipods','Grazing marine snails','Sea urchins','Oysters','Living sea stars'],'Extend the seafloor community and its feeding interactions.');
future(17,'Animals','Open beach',['Raccoons'],'Search for exposed nests at night.');
future(18,'Other organisms','Marsh & swale',['Cordgrass fungi'],pool);
future(18,'Other organisms','Woodland',['Litter fungi'],'Break down fallen plant material.');
future(19,'Animals','Foredune',['Grasshoppers','Additional native bees','Moths','Ants','Additional beetles'],'Dune food web candidate. The species is still open.');
future(19,'Animals','Marsh & swale',['Frogs'],'Explore predation on swale insects.');
future(19,'Animals','Dune scrub',['Songbirds','Additional snakes','Bats','Owls','Hawks','Foxes','Other visiting mammals'],'Dune food web candidate. The species is still open.');
future(20,'Animals','Shallows',['Gulf flounder'],'Ambush prey from the bottom.');
future(20,'Animals','Shallows',['Atlantic croaker'],'Search for buried prey.');
future(20,'Animals','Shallows',['Striped mullet'],'Graze algae and detritus.');
future(20,'Animals','Shallows',['Gulf menhaden'],'Filter plankton from the water.');
future(20,'Animals','Shallows',['Bluefish'],'Chase schooling prey.');
future(21,'Animals','Gulf visitors',['Bottlenose dolphins','Brown pelicans','Ospreys','Black skimmers','Larger coastal sharks'],'Model feeding visits, departures and long absences.');
future(21,'Animals','Shallows',['Great blue herons','Snowy egrets','Additional seasonal shorebirds'],'Track passage and foraging in the shallows.');
future(21,'Animals','Gulf visitors',['Green sea turtles','Loggerhead sea turtles'],'Seasonal marine turtle visits and feeding.');
export const inventory=records;

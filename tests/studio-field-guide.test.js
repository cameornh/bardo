import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';
import {marshPlants} from '../src/asset-studio/salt-marsh.js';
import {COASTAL_SPECIES} from '../src/asset-studio/coastal-flora.js';
import {REGIONAL_FAUNA} from '../src/asset-studio/coastal-fauna.js';

const dir=new URL('./results/shell-island-field-guide/',import.meta.url);
test('the published guide covers the live rosters and keeps future forms separate',()=>{
 const script=readFileSync(new URL('inventory.js',dir),'utf8');
 assert.deepEqual(JSON.parse(script.slice('const inventory='.length,-2)),inventory);
 const current=new Set(inventory.filter(r=>r.status==='Beach').map(r=>r.id));
 for(const {id} of [...COASTAL_SPECIES,...marshPlants,...REGIONAL_FAUNA])assert.ok(current.has(id),id);
 assert.deepEqual(inventory.filter(r=>r.group==='Salt marsh').map(r=>r.id).sort(),marshPlants.map(s=>s.id).sort());
 assert.ok(current.has('spionid')&&current.has('epiphytes'));
 for(const id of ['arbacia-urchin','heart-urchin','gulf-fritillary','saltmarsh-moth','atlantic-surfclam','atlantic-jackknife-clam','least-tern','black-skimmer','longnose-spider-crab','skeleton-shrimp','wrack-springtail','carrion-beetle','burrowing-mud-shrimp','parchment-tube-worm','mermaids-wineglass','green-sea-grapes','southern-live-oak','southern-magnolia','adams-needle','coastalplain-honeycombhead','coffee-bean-snail','saltmarsh-isopod','scaled-sardine','redhead','shore-fly','semipalmated-plover','sparkleberry','yellow-rumped-warbler','pink-shrimp','lesser-scaup','red-bay','marsh-tree-crab','frostweed','ruddy-turnstone','purple-marsh-crab','bluefish','woody-goldenrod','rove-beetle','chapman-oak','arrow-shrimp','sand-holly','bay-hermit-crab','sand-cordgrass','marsh-mud-crab','gulf-flounder','great-blue-heron','dune-sandspur','american-bird-grasshopper','southern-quahog','lightning-whelk','seabeach-amaranth','beach-earwig','maidencane','backswimmer','diving-beetle','giant-water-bug','seaside-spurge','wrack-isopod','blue-winged-teal','gulf-marsh-fiddler','southern-cattail','green-treefrog','dune-blueberry','southeastern-blueberry-bee','crested-oyster','spot','blanketflower','american-sand-wasp','hooked-mussel','lined-seahorse','duck-potato','eastern-pondhawk','beach-croton','snowy-plover','northern-mockingbird','yaupon-holly','green-anole','gopher-apple','water-strider','gulf-coast-spikerush','needle-palm','dwarf-palmetto','live-sea-star','floating-sargassum'])assert.ok(current.has(id),id);
 assert.ok(!current.has('sea-star')&&!current.has('sargassum-wrack'));
 for(const row of inventory){
  if(row.status==='Shore finds'){
   assert.ok(row.sources?.length,row.name);
   for(const source of row.sources)assert.ok(current.has(source),source);
  }
  if(['wrack-springtail','carrion-beetle','beach-earwig','wrack-isopod','coffee-bean-snail'].includes(row.id))
   assert.doesNotMatch(row.note,/between the wings/,row.id);
  assert.ok(row.name&&row.habitat);
  assert.equal(!row.id,row.status==='Planned',row.name);
  if(!row.id)assert.ok(row.item>=15&&row.item<=21,row.name);
 }
});

test('each visible entry has its own screenshot and no planned entry gets a substitute',()=>{
 const paths=inventory.filter(r=>r.id).map(r=>r.id+'.webp');
 assert.deepEqual(readdirSync(dir).filter(s=>s.endsWith('.webp')).sort(),paths.sort());
 const hashes=new Set();
 for(const path of paths){
  const bytes=readFileSync(new URL(path,dir));
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  const hash=createHash('sha256').update(bytes).digest('hex');
  assert.ok(!hashes.has(hash),path);
  hashes.add(hash);
 }
});

test('natural diversity totals reconcile with named batches, excluding remains, sketches and aggregates',()=>{
 const vertebrates=new Set(['least-tern','black-skimmer','scaled-sardine','redhead','semipalmated-plover','yellow-rumped-warbler','lesser-scaup','ruddy-turnstone','bluefish','gulf-flounder','great-blue-heron','sanderling','laughing-gull','royal-tern','wilsons-plover','snowy-plover','american-oystercatcher','snowy-egret','willet','raccoon',
  'planehead-filefish','baitfish','red-drum','spotted-seatrout','southern-flounder','pompano','pinfish','killifish',
  'atlantic-stingray','bonnethead-shark','spanish-mackerel','atlantic-croaker','spot','striped-mullet','gulf-menhaden','gulf-pipefish','lined-seahorse','naked-goby','cownose-ray','racerunner','northern-mockingbird','blue-winged-teal','green-anole','green-treefrog','diamondback-terrapin','mice','snakes']);
 const names=new Set(),living={Plants:0,Invertebrates:0,Vertebrates:0},planned={...living};
 for(const r of inventory){
  if(r.status==='Beach'&&r.latin!=='Imagined species'){
   living[r.kind==='Plants & algae'?'Plants':vertebrates.has(r.id)?'Vertebrates':'Invertebrates']++;
  }else if(r.status==='Planned'){
   if(Object.hasOwn(planned,r.category))planned[r.category]++;
   assert.ok(r.note.length>0&&r.category);
  }
  const name=r.name.toLowerCase();
  assert.ok(!names.has(name),r.name);
  names.add(name);
 }
 assert.ok(inventory.some(r=>r.id==='myrtle-oak'&&r.status==='Beach'));
 assert.deepEqual(living,{Plants:74,Invertebrates:93,Vertebrates:47});
 assert.deepEqual(planned,{Plants:0,Invertebrates:63,Vertebrates:17});
 assert.equal(inventory.filter(r=>r.status==='Planned').length,82);
 for(const name of ['Brown pelican','Osprey','Blacktip shark']){
  assert.ok(inventory.some(r=>r.name===name&&r.kind==='Animals'&&r.status==='Planned'));
 }
});

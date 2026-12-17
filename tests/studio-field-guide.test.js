import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';
import {COASTAL_SPECIES} from '../src/asset-studio/coastal-flora.js';
import {REGIONAL_FAUNA} from '../src/asset-studio/coastal-fauna.js';

const dir=new URL('./results/shell-island-field-guide/',import.meta.url);
test('the published guide covers the live rosters and keeps future forms separate',()=>{
 const script=readFileSync(new URL('inventory.js',dir),'utf8');
 assert.deepEqual(JSON.parse(script.slice('const inventory='.length,-2)),inventory);
 const current=new Set(inventory.filter(r=>r.status==='Beach').map(r=>r.id));
 for(const {id} of [...COASTAL_SPECIES,...REGIONAL_FAUNA])assert.ok(current.has(id),id);
 assert.ok(current.has('spionid')&&current.has('epiphytes'));
 for(const id of ['needle-palm','dwarf-palmetto','live-sea-star','floating-sargassum'])assert.ok(current.has(id),id);
 assert.ok(!current.has('sea-star')&&!current.has('sargassum-wrack'));
 for(const row of inventory){
  if(row.status==='Shore finds'){
   assert.ok(row.sources?.length,row.name);
   for(const source of row.sources)assert.ok(current.has(source),source);
  }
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

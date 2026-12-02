import test from 'node:test';
import assert from 'node:assert/strict';
import {strandWrack,shedLitter} from '../src/asset-studio/coastal-detritus.js';
import {coastalPropsForTile,wrackCenter} from '../src/asset-studio/coastal-props.js';
import {horizonStandsForCell} from '../src/asset-studio/coastal-lod.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';

const land={seed:2187, height:(x,z)=>.60+.001*x+.002*z,
 shoreDistance:(x,z)=>x*INLAND_DIR_X+z*INLAND_DIR_Z,windDirX:1,windDirZ:0};

function recording(budget=Infinity){
 const rows=[];
 let current,used=0;
 return {rows,remaining:()=>budget-used,height:land.height,
  begin(){current=[];},
  ribbon(...stroke){used++;current.push(stroke);},
  end(x,z,r,material,label,source){rows.push({x,z,r,material,label,source,strokes:current});}
 };
}

test('the same irregular wrack lines and complete strands cross streaming tile boundaries',()=>{
 const large=recording(),small=recording();
 strandWrack(land,-36,-36,72,false,0,wrackCenter,large);
 for(let z=18;z>=-36;z-=18)for(let x=18;x>=-36;x-=18)strandWrack(land,x,z,18,false,0,wrackCenter,small);
 const sort=rows=>rows.sort((a,b)=>a.x-b.x||a.z-b.z);
 assert.deepEqual(sort(large.rows),sort(small.rows));
 assert.ok(large.rows.length>15);
 assert.deepEqual(new Set(large.rows.map(row=>row.source)),new Set(['storm line','strandline']));
 assert.equal(new Set(large.rows.map(row=>[row.x,row.z].join(','))).size,large.rows.length);
 for(const row of large.rows) {
  const tips=new Set();
  for(const seg of row.strokes){
   if(tips.size)assert.ok(tips.has(seg.slice(0,3).join(',')),'branch starts on its own strand');
   tips.add(seg.slice(3,6).join(','));
   assert.ok(seg[1]>=land.height(seg[0],seg[2])&&seg[4]>=land.height(seg[3],seg[5]));
  }
 }
});

test('land litter follows its source plant, exposure and available geometry budget',()=>{
 const crowns=['sea-oats','sand-live-oak','sand-pine','saw-palmetto','beach-elder'].map((speciesId,i)=>({x:i*4,z:2,y:1,speciesId}));
 const full=recording();
 shedLitter(land,crowns,[],randomSequence(423),0,full);
 assert.deepEqual(new Set(full.rows.map(row=>row.material)),new Set(['reed-husk','oak-leaf','pine-needle','palmetto-frond','elder-leaf']));
 for(const row of full.rows){
  const crown=crowns.find(s=>s.speciesId===row.source);
  assert.ok(Math.hypot(row.x-crown.x,row.z-crown.z)<1.2);
 }
 const flooded=recording();
 shedLitter(land,crowns,[],randomSequence(423),2,flooded);
 assert.equal(flooded.rows.length,0);
 const limited=recording(9);
 shedLitter(land,crowns,[],randomSequence(423),0,limited);
 assert.ok(limited.remaining()>=0&&limited.rows.length>0);
});

test('sand on wood follows the bed under each piece, leaving the underwater habitat clear',()=>{
 const coast=new Wetland(2187);
 let wood=0,underwater=0;
 for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++){
  const tile=coastalPropsForTile(coast,x,z);
  for(const e of tile.ellipsoids)if(e.benthic){assert.equal(e.deposit,undefined);underwater++;}
  for(const group of tile.groups??[]){
   const item=tile.items[group.itemIndices[0]];
   for(const index of group.indices){
    const e=tile.ellipsoids[index];
    if(item?.materialId!=='driftwood'||group.baseH<(coast.climate?.seaLevelOffset??0)+.025)continue;
    assert.ok(e.deposit.every(Number.isFinite));
    const gap=Math.min(1,Math.max(-1,e.cy-coast.height(e.cx,e.cz)));
    assert.ok(Math.abs(-2-e.deposit[3]-gap)<1e-7);
    wood++;
   }
  }
 }
 assert.ok(wood>20&&underwater>20);
});

test('horizon trunks and crowns retain a common sand datum across terrain elevations',()=>{
 const coast=new Wetland(2187);
 let elevatedCrowns=0,rooted=0;
 for(let z=-2;z<=3;z++)for(let x=-2;x<=3;x++){
  const lobes=horizonStandsForCell(coast,x,z);
  for(const [index,lobe] of lobes.entries()){
   assert.ok(Number.isFinite(lobe.bedY)&&lobe.y>=lobe.bedY);
   const lower=lobes[index-1];
   if(lower&&lobe.bedY===lower.bedY&&lobe.y>lower.y+1){
    assert.ok(Math.abs(coast.height(lower.x,lower.z)-lobe.bedY)<1e-6);
    elevatedCrowns++;
   }else if(Math.abs(lobe.y-lobe.halfH-lobe.bedY)<.05)rooted++;
  }
 }
 assert.ok(elevatedCrowns>5&&rooted>50);
});

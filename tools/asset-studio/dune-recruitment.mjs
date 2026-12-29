// Paired disturbance trials in the live regional food web. Resolve the same
// five sectors in every trial, including the undisturbed reference.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import archive from '../../src/asset-studio/island-shore/coastal-history.json' with {type:'json'};
import {changeFood,localStock,trackHabitat,PATCH_COUNT} from '../../src/asset-studio/coastal-food.js';
import {duneFamilies} from '../../src/asset-studio/coastal-nest-audit.js';
import {run} from './build-coastal-history.mjs';
import {residuals} from '../coastal-recovery.mjs';

const site='gulf:0',ids=['bees','snakes'];
const cells=[-2,-1,0,1,2].map(i=>'gulf:'+i);
const treatments={control:[],adults:[site],local:[site],wide:cells.slice(1,4),regional:[]};
const adult=id=>'dune.'+id;
export function disturb(e,mode){
 const audit={};
 for(const id of ids){
  const [home,a,b]=duneFamilies[id];
  const stages=[adult(id),home+'.'+a,home+'.'+b];
  // Resolve the end sites as neighbours without extending the boundary.
  for(const stage of stages)for(const i of [1,2,3])trackHabitat(e,stage,cells[i]);
  const before=e.dunes[id];
  let removed=0;
  if(mode==='regional'){
   // The census setter scales all three stages, including the pooled coast.
   removed=before;
   e.dunes[id]=0;
  }
  for(const key of treatments[mode]){
   for(const stage of stages){
    if(mode==='adults'&&stage!==adult(id))continue;
    removed-=changeFood(e,stage,key,-localStock(e,stage,key)/PATCH_COUNT);
   }
  }
  // The removed tissue leaves the domain, without a local food subsidy.
  assert.ok(Math.abs(before-e.dunes[id]-removed)<1e-12);
  audit[id]={removed,net:0,local:0,totalNet:0,totalLocal:0};
 }
 e.startShoreBudget();
 e.onDuneRecruitment=(id,key,share,net,local)=>{
  const row=audit[id];
  if(!row)return;
  row.totalNet+=net;
  row.totalLocal+=local;
  if(key!==site)return;
  row.net+=net/share;
  row.local+=local/share;
 };
 return audit;
}

export function recovery(seed,mode,from=120,days=90){
 const row=archive.samples[archive.seeds.indexOf(seed)];
 const entry=row?.[(from-archive.first)/archive.spacing];
 assert.ok(entry,'Choose a stored season and coast');
 const state=JSON.parse(gunzipSync(Buffer.from(entry,'base64')));
 let audit,error=0;
 const sample=e=>{
  error=Math.max(error,...Object.values(residuals(e)));
  for(const id of ids){
   const a=audit[id],nest=e.duneBudgets[id].nest;
   error=Math.max(error,Math.abs(a.totalNet),Math.abs(nest.emerged/nest.unit-a.totalLocal));
   a.end=localStock(e,adult(id),site);
  }
 };
 const e=run(seed,(d,e)=>{
  if(d===from)audit=disturb(e,mode);
  if((d-from)%15===0)sample(e);
 },{state,from,until:from+days});
 sample(e);
 assert.ok(error<1e-7,String(error));
 for(const id of ids){
  const a=audit[id];
  if(mode==='regional')assert.ok(Math.abs(a.end)+Math.abs(a.local)+Math.abs(a.net)<1e-10,id);
  delete a.totalNet;
  delete a.totalLocal;
 }
 return {seed,mode,from,days,error,...audit};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const seeds=process.argv.slice(2).map(Number);
 for(const seed of seeds.length?seeds:archive.seeds){
  for(const mode in treatments){
   console.log(JSON.stringify(recovery(seed,mode)));
  }
 }
}

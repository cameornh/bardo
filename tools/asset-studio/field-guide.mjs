// Run with Node 22+. The normal build of the guide needs no browser.
// Optional --capture takes a local preview URL and a disposable Chromium
// debugging port. Only create and operate a new page in that session.
// Append one or more inventory IDs to refresh just those entries. Omit for all.
// Example: node tools/asset-studio/field-guide.mjs --capture http://127.0.0.1:5201 9478 marine-bacteria protozoa
import {readFile,writeFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {inventory} from './field-inventory.mjs';
import {portraits} from './giltjaw-gallery.mjs';
import {microSurvey as microLife} from '../../src/asset-studio/coastal-microhabitat.js';

const dir=new URL('../../tests/results/shell-island-field-guide/',import.meta.url);
const ids=inventory.filter(r=>r.id).map(r=>r.id).sort();
const closeups=[...microLife.filter(s=>!s.walker).map(s=>s.id),'phytoplankton','protozoa'];
async function capture(base,port,micro,requested){
 const target=new URL('tools/asset-studio/field-capture.html',base);
 if(micro)target.searchParams.set('micro','1');
 assert.ok(['localhost','127.0.0.1'].includes(target.hostname)&&target.protocol==='http:');
 assert.ok(/^\d+$/.test(port));
 const api='http://127.0.0.1:'+port+'/json/';
 const tab=await (await fetch(api+'new?about:blank',{method:'PUT'})).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 try{
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  let next=0;
  function command(method,params){
   const id=++next;
   return new Promise((resolve,reject)=>{
    // A cold island survey can block evaluation for several minutes
    // while the regional history and vegetation buffers initialise.
    const timeout=setTimeout(()=>reject(Error('Timeout waiting for '+method)),method==='Runtime.evaluate'?300000:60000);
    ws.onmessage=({data})=>{
     const message=JSON.parse(data);
     if(message.id!==id)return;
     clearTimeout(timeout);
     if(message.error)reject(Error(message.error.message));
     else resolve(message.result);
    };
    ws.send(JSON.stringify({id,method,params}));
   });
  }
  async function evaluate(expression){
   const value=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
   if(value.exceptionDetails)throw Error(value.exceptionDetails.exception?.description??value.exceptionDetails.text);
   return value.result.value;
  }
  await command('Page.navigate',{url:target.href});
  for(let i=0;i<540;i++){
   await new Promise(resolve=>setTimeout(resolve,400));
   if(await evaluate('!!window.field || !!window.problem'))break;
  }
  const problem=await evaluate('window.problem');
  if(problem)throw Error(problem);
  const order=await evaluate('field.ids');
  assert.deepEqual([...order].sort(),ids.filter(id=>closeups.includes(id)===micro),'Reconcile the capture list with field-inventory.mjs');
  for(const id of order){
   if(!requested.includes(id))continue;
   if(id==='coastalplain-honeycombhead'){
    const spent=await evaluate('field.take("coastalplain-honeycombhead",null,{dayOfYear:345,direction:[-.3,1.24,1]})');
    assert.ok(spent.data.startsWith('data:image/webp;base64,'));
    await writeFile(new URL('../../../development/ecology/honeycombhead-winter.webp',dir),Buffer.from(spent.data.split(',')[1],'base64'));
   }
   if(id==='dune-blueberry'){
    const spring=await evaluate('field.take("dune-blueberry",null,{spring:true,solarHour:12.2})');
    assert.ok(spring.data.startsWith('data:image/webp;base64,'));
    await writeFile(new URL('../../../development/ecology/dune-blueberry-spring.webp',dir),Buffer.from(spring.data.split(',')[1],'base64'));
   }
   // On a cold capture the first two exposures can precede the
   // canopy shadow map. Reuse the still specimen while it fills.
   if(id==='southern-magnolia'){
    await evaluate('field.take("southern-magnolia").log');
    await evaluate('field.take("southern-magnolia").log');
   }
   const {data}=await evaluate('field.take('+JSON.stringify(id)+')');
   assert.ok(data.startsWith('data:image/webp;base64,'));
   await writeFile(new URL(id+'.webp',dir),Buffer.from(data.split(',')[1],'base64'));
   if(id==='saltmarsh-isopod'){
    const shot=await evaluate('field.take("saltmarsh-isopod",null,{detail:true})');
    await writeFile(new URL('../../../development/ecology/saltmarsh-isopod-profile.webp',dir),Buffer.from(shot.data.split(',')[1],'base64'));
   }
   if(id==='longnose-spider-crab'){
    const shot=await evaluate('field.take("longnose-spider-crab",null,{detail:true})');
    await writeFile(new URL('../../../development/ecology/longnose-profile.webp',dir),Buffer.from(shot.data.split(',')[1],'base64'));
   }
   if(['parchment-tube-worm','burrowing-mud-shrimp','ghost-crab','fiddler-crab'].includes(id)){
    const shot=await evaluate('field.take('+JSON.stringify(id)+',null,{exterior:true})');
    await writeFile(new URL('../../../development/ecology/'+id+'-entrances.webp',dir),Buffer.from(shot.data.split(',')[1],'base64'));
   }
   if(id==='parchment-tube-worm'){
    const shot=await evaluate('field.take("parchment-tube-worm",null,{detail:true})');
    await writeFile(new URL('../../../development/ecology/parchment-tube-worm-fans.webp',dir),Buffer.from(shot.data.split(',')[1],'base64'));
   }
   if(id==='southern-live-oak'||id==='southern-magnolia'){
    const nameRoot=id.slice('southern-'.length);
    const views=id==='southern-magnolia'?{
     bud:{direction:[0.41,0.48,0.88],range:1.26,span:0.84,terminal:1,solarHour:10.7,dayOfYear:120,offset:[0,-0.34,0]},
     flower:{direction:[0.41,0.48,0.88],range:1.06,span:0.69,terminal:1,solarHour:10.7,dayOfYear:135,offset:[0,-0.32,0]},
     fruit:{direction:[0.41,0.48,0.88],range:1.01,span:0.59,terminal:1,solarHour:10.7,dayOfYear:282,offset:[0,-0.371,0]},
     seeds:{direction:[-0.27,0.47,-0.93],range:1.05,span:0.64,terminal:2,solarHour:14.4,dayOfYear:280,offset:[0,-0.43,0]},
     underside:{direction:[0.62,-0.42,-0.9],range:1.26,span:0.84,terminal:1,solarHour:12.5,dayOfYear:131,offset:[-0.1,-0.39,0]}
    }:{
     understory:{understory:true,direction:[.27,-.15,-.93],solarHour:13.7},
     sapling:{young:true,direction:[.23,-.08,-1],solarHour:13.7}
    };
    for(const [name,exposure] of Object.entries(views)){
     const shot=await evaluate('field.take('+JSON.stringify(id)+',null,'+JSON.stringify(exposure)+')');
     assert.ok(shot.data.startsWith('data:image/webp;base64,'));
     await writeFile(new URL('../../../development/ecology/'+nameRoot+'-'+name+'.webp',dir),Buffer.from(shot.data.split(',')[1],'base64'));
    }
   }
   // Hold pose and camera fixed to compare the structural colour as the
   // sun moves. The daylight triptych lives with the ecology checks.
   if(id==='sweat-bee'){
    for(const [name,solarHour] of [['morning',9.15],['afternoon',14.45]]){
     const shot=await evaluate('field.take("sweat-bee",null,'+JSON.stringify({solarHour})+')');
     await writeFile(new URL('../../../development/ecology/sweat-bee-'+name+'.webp',dir),Buffer.from(shot.data.split(',')[1],'base64'));
    }
   }
   if(id==='planehead-filefish'||id==='sargassum-crab'){
    // Look up between the fronds from behind the swimming paddles.
    const exposure=id==='sargassum-crab'?{adult:true,direction:[.309,-1,.951]}:{adult:true};
    const shot=await evaluate('field.take('+JSON.stringify(id)+',null,'+JSON.stringify(exposure)+')');
    assert.ok(shot.data.startsWith('data:image/webp;base64,'));
    const name=id==='sargassum-crab'?'sargassum-brood':'planehead-adult';
    await writeFile(new URL('../../../development/ecology/'+name+'.webp',dir),Buffer.from(shot.data.split(',')[1],'base64'));
   }
   // Keep one full animal in the roster and compare the three skull
   // families under identical lighting in the ecology notes.
   if(id==='giltjaw'){
    for(const {image,rank} of portraits){
     const shot=await evaluate('field.take("giltjaw",'+rank+')');
     assert.ok(shot.data.startsWith('data:image/webp;base64,'));
     await writeFile(new URL(image,dir),Buffer.from(shot.data.split(',')[1],'base64'));
    }
   }
  }
 }finally{
  ws.close();
  await fetch(api+'close/'+tab.id);
 }
}
const [, ,arg,a,b]=process.argv;
if(arg==='--capture'){
 const requested=process.argv.length>5?process.argv.slice(5):ids;
 // Recreate both sides of the matched experiment on every refresh.
 if(requested.some(id=>id==='marine-bacteria'||id==='protozoa')&&requested!==ids)
  requested.push('marine-bacteria','protozoa');
 for(const id of requested)assert.ok(ids.includes(id),'Unknown field guide entry '+id);
 for(const micro of [false,true]){
  if(requested.some(id=>closeups.includes(id)===micro))await capture(a,b,micro,requested);
 }
}
const files=(await readdir(dir)).filter(s=>s.endsWith('.webp')).sort();
assert.deepEqual(files,ids.map(s=>s+'.webp'));
for(const r of inventory){
 assert.ok(r.name&&r.habitat);
 assert.equal(!r.id,r.status==='Planned');
 if(r.id){
  const data=await readFile(new URL(r.id+'.webp',dir));
  assert.equal(data.toString('ascii',8,12),'WEBP');
  if(arg==='--portable')r.image='data:image/webp;base64,'+data.toString('base64');
 }
}
// --gallery writes a separate offline contact sheet. The full portable
// guide also includes the close-ups in its own comparison viewer.
const gallery=arg==='--gallery',portable=gallery||arg==='--portable';
for(const row of portraits){
 const data=await readFile(new URL(row.image,dir));
 assert.equal(data.toString('ascii',8,12),'WEBP');
 if(portable)row.image='data:image/webp;base64,'+data.toString('base64');
}
const records=gallery?[{gallery:portraits}]:inventory;
const js='const inventory='+JSON.stringify(records,null,1).replaceAll('<','\\u003c')+';\n';
if(portable){
 const template=await readFile(new URL(gallery?'giltjaw-gallery.html':'index.html',dir),'utf8');
 await writeFile(a,template.replace('<script src="./inventory.js"></script>',()=>'<script>'+js+'</script>'));
}else await writeFile(new URL('inventory.js',dir),js);
console.log(files.length+' screenshots, '+portraits.length+' mask studies, '+(inventory.length-files.length)+' planned entries');

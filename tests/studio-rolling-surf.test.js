import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {shoreProfilePoint,shoreTop} from '../src/asset-studio/shore-profile.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';
import {SURF_PARTICLES} from '../src/asset-studio/shore-break.js';

function shore(){
 const sea=new WindSea(10,65);sea.coastal={land:new Wetland(2187)};sea.organicLoad=.5;
 return sea;
}
test('the same crest folds along its length and is continuous between soundings',()=>{
 const sea=shore(),surf=sea.shoreBreak,site=surf.section(0),cycle=site.cycle+2,e=surf.event(site,cycle);
 sea.sampleTime(e.peak);
 for(let a=-24;a<=24;a+=.25){
  const l=surf.sample(a-1e-5,cycle&1),r=surf.sample(a+1e-5,cycle&1);
  for(let j=0;j<4;j++)assert.ok(Math.abs(l[j]-r[j])<1e-4);
  assert.ok(1+r[2]*shoreProfilePoint(.54)[2]<0,'underside faces downward');
  assert.ok(r[3]*r[1]>.6,'one continuous raised lip');
 }
 const atPeak=surf.at(e,e.peak),impact=surf.at(e,e.peak+.30*e.duration);
 assert.ok(impact[0]>atPeak[0]+1&&impact[3]<.4*atPeak[3]&&impact[2]>.6*atPeak[2]);
});
test('upper contact includes the hooked jet and remains independent of camera and cache eviction',()=>{
 const sea=shore(),surf=sea.shoreBreak,site=surf.section(0),cycle=site.cycle+2,event=surf.event(site,cycle);
 sea.sampleTime(event.peak);
 const s=surf.sample(0,cycle&1),q=.76;
 const h=shoreTop(q,s[2]);let upper=-Infinity,crossings=0;
 let prevX=-1,prevY=0;
 for(let i=1;i<=3000;i++){
  const u=-1+i/1000,[x,y]=shoreProfilePoint(u),end=u+s[2]*x;
  if((end-q)*(prevX-q)<0){upper=Math.max(upper,prevY+(y-prevY)*(q-prevX)/(end-prevX));crossings++;}
  prevX=end;prevY=y;
 }
 assert.equal(crossings,3);assert.ok(Math.abs(h-upper)<.001);
 const c=s[0]+q*s[1],x=c*nx,z=c*nz,before=sea.height(x,z);
 assert.ok(before>sea.baseHeight(x,z)+.5);
 for(let i=200;i<760;i++)surf.section(i);
 assert.equal(before,sea.height(x,z));
 sea.setWind(0,65);assert.equal(sea.height(x,z),sea.baseHeight(x,z));
});
test('tide moves the break and impact produces bounded spray and drifting mist over a lingering wake',()=>{
 const sea=shore(),surf=sea.shoreBreak;
 const low=surf.site(0).start;sea.seaLevel+=.6;assert.ok(surf.site(0).start>low+3);
 const site=surf.section(0),e=surf.event(site,site.cycle+2),eye={x:nx*e.start,z:nz*e.start};
 function byKind(phase){
  const parts={drop:[],mist:[],wake:[]};sea.sampleTime(e.peak+phase*e.duration);
  surf.particles(eye,(x,y,z,r,dx,dy,dz,aspect,alpha,air)=>{
   assert.ok([x,y,z,r,alpha].every(Number.isFinite));assert.ok(alpha>0&&alpha<=1.5);
   if(air)assert.ok(y>=sea.baseHeight(x,z)-.001);
   parts[!air?'wake':aspect===1.65?'mist':'drop'].push({x,y,z});
  });
  assert.ok(Object.values(parts).flat().length<=SURF_PARTICLES);return parts;
 }
 const before=byKind(-.39),impact=byKind(.28),late=byKind(.95);
 assert.ok(impact.drop.length>before.drop.length&&impact.drop.length>60);
 assert.ok(impact.mist.length>10&&late.wake.length>0);
 assert.ok(impact.mist.some(p=>p.y-sea.baseHeight(p.x,p.z)>.5));
 sea.setWind(0,0);let count=0;surf.particles(eye,()=>count++);assert.equal(count,0);
 sea.setWind(10,65);assert.equal(surf.height(ax*25+nx*(e.start+90),az*25+nz*(e.start+90)),0);
});

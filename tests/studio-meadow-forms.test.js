import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3 as V} from 'three';
import {pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {segmentPoint} from '../src/asset-studio/meadow-frame.js';
import {meadowGrazers} from '../src/asset-studio/coastal-bed-stocks.js';
import {startBrowser,pick} from '../src/asset-studio/meadow-grazers.js';
import {grazerShape,grazerContacts} from '../src/asset-studio/meadow-forms.js';
import {originalLongnose} from '../src/asset-studio/longnose-original.js';
import {shellSection,shieldTag} from '../src/asset-studio/longnose-surface.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {stanceProjection,projectSegments,shellBedOffset} from '../src/asset-studio/fauna-contact.js';
import {pickAnimal} from '../src/asset-studio/island-shore/animal-contact.js';
import {envelope,rayDistance} from '../src/asset-studio/wildlife-envelope.js';
import {volumeTransport,dielectric} from '../src/asset-studio/volume-transport.js';

function grazer(i=0,sizeScale=1,yaw=.2){
 const spec=meadowGrazers[i],len=spec.span;
 const a={x:.14,y:-.45,z:-.17,id:75,phase:1.5,gait:1,yaw,len,width:spec.width*len,
  height:spec.height*len,sizeScale,alive:true,speciesId:spec.id,bedY:-.48};
 startBrowser(a);
 return a;
}
function draw(a,pixels=390,shape=grazerShape){
 const out=[];
 shape(a,out,pushSegment,0,pixels>=12,1,pixels);
 return out;
}
const centre=e=>new V(e.cx,e.cy,e.cz);
const axis=e=>new V(e.ax,e.ay,e.az);
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const end=e=>centre(e).addScaledVector(axis(e).normalize(),e.seaForm.tag[0]*.5);
const links=rows=>rows.filter(e=>e.seaForm?.tag[3]===-19);
const eyes=rows=>rows.filter(e=>e.materialId==='fauna-eye-gloss');

test('the old crab remains independently callable on the same saved pose',()=>{
 const a=grazer(),before=structuredClone(a);
 const old=draw(a,390,originalLongnose);
 assert.ok(old.length>80&&old.some(e=>e.mottle)&&!old.some(e=>e.seaForm));
 const now=draw(a);
 assert.equal(now.filter(e=>e.seaForm?.tag[3]===shieldTag).length,1);
 assert.ok(!now.some(e=>e.mottle));
 assert.deepEqual(draw(a,390,originalLongnose),old);
 assert.deepEqual(a,before);
});

test('the tapered shield follows the tilted back, with open water beside the nose',()=>{
 for(const scale of [.48,1,1.7]){
  const a=grazer(0,scale,scale*3),L=scale*a.len;
  a.stride.pitch=scale-.96;
  const [shell]=draw(a);
  const hover=new WildlifeHover({surfacePicking:true});
  hover.record(a,0,1);
  const p=(x,y,w)=>new V().copy(segmentPoint(a,x*L,y*L,w*L));
  const down=p(0,-1,0).sub(a).normalize();
  const hit=(x,w)=>hover.pick(new Ray(p(x,2,w),down),[shell]);
  for(const x of [-.4,-.24,-.09,.11,.24]){
   for(const f of [-.78,0,.48]){
    const {w,y,h}=shellSection(x,f);
    near(hit(x,w).point.distanceTo(p(x,y+h,w)),0,.003*L);
   }
  }
  assert.ok(hit(-.15,.31));
  assert.ok(hit(.59,.047)&&hit(.59,-.047)&&!hit(.59,0));
  assert.ok(!hit(.34,.24));
  assert.ok(!hit(-.49,0));
 }
});

test('leg arcs end on their planted tips and the fixed fingers reach the feeding contacts at either detail',()=>{
 for(const scale of [.42,1.4]){
  const a=grazer(0,scale,-.66);
  for(const step of [0,1.8,3.4]){
   a.gait=step;
   const targets=a.stride.feet.slice();
   pick(a,(base,target)=>targets.push(target));
   assert.equal(targets.length,10);
   const before=structuredClone(a),contact=()=>{const out=[];grazerContacts(a,out,pushSegment);return out;};
   const base=contact(),fine=draw(a),coarse=draw(a,6);
   for(const rows of [fine,coarse,base]){
    const tips=links(rows).map(end);
    for(const t of targets)assert.ok(tips.some(q=>q.distanceTo(t)<1e-9));
    assert.equal(eyes(rows).length,2);
   }
   assert.ok(fine.length>coarse.length);
   assert.deepEqual(contact(),base);
   assert.deepEqual(a,before);
   a.browse.eyes[1]+=.45;
   const lenses=rows=>eyes(rows).map(centre);
   const [left,right]=lenses(draw(a));
   near(left.distanceTo(lenses(fine)[0]),0);
   assert.ok(right.distanceTo(lenses(fine)[1])>.001*a.len);
  }
 }
});

test('skeleton shrimp transmit through their actual thickness, including a thinner gill and opaque eyes',t=>{
 function direct(e){
  const {frame:[,ext],optics:[index,albedo,g]}=e.seaForm;
  const r=Math.hypot(e.sx,e.sy,e.sz)*e.thirdRatio;
  const f=dielectric(1,1.333/index).reflection;
  const scatter=ext*albedo*Math.sqrt(e.g);
  const tr=volumeTransport(2*r,ext-scatter,scatter,g,f,f);
  near(tr.reflection+tr.direct+tr.front+tr.rear+tr.absorbed,1);
  return tr.direct;
 }
 const a=grazer(1),before=structuredClone(a),rows=draw(a);
 const eyesOnly=eyes(rows);
 assert.equal(eyesOnly.length,2);
 assert.ok(eyesOnly.every(e=>!e.seaForm&&!e.trans&&e.soft<.42));
 assert.ok(rows.every(e=>eyesOnly.includes(e)||e.seaForm?.optics&&e.soft>=.42));
 const gills=rows.filter(e=>e.thirdRatio===.61);
 assert.equal(gills.length,4);
 const trunk=direct(rows[0]),gill=direct(gills[0]);
 assert.ok(trunk>.07&&trunk<.6&&gill>trunk);
 near(direct(draw(grazer(1,1,2.6))[0]),trunk);
 assert.ok(direct(draw(grazer(1,.52))[0])>trunk);
 assert.ok(direct(draw(grazer(1,1.3))[0])<trunk);
 const hover=new WildlifeHover({surfacePicking:true});
 hover.record(a,0,1);
 const ray=new Ray(centre(rows[0]).add(new V(0,.15,0)),new V(0,-1,0));
 assert.equal(hover.pick(ray,[rows[0]]).animal,a);
 assert.deepEqual(a,before);
 t.diagnostic(JSON.stringify({trunk,gill}));
});

test('the same crab keeps its coat when a streamed sector assigns a new runtime ID',()=>{
 const a=grazer(),saved=JSON.parse(JSON.stringify(a));
 saved.id+=106;
 assert.deepEqual(draw(saved),draw(a));
 const close=draw(a),far=draw(a,35);
 const solid=rows=>rows.filter(e=>e.soft<.42);
 assert.deepEqual(solid(close),solid(far));
 assert.ok(close.length>far.length);
 a.stride.feet.reverse();
 const now=draw(a);
 assert.deepEqual(now[0],close[0]);
 assert.deepEqual(now.at(-1),close.at(-1));
});

test('the moving eye clears the end of its stalk at either limit of gaze',()=>{
 for(const size of [.48,1.33]){
  const a=grazer(0,size,.91);
  a.stride.pitch=.57;
  for(const gaze of [-.8,0,.8]){
   a.browse.eyes.fill(gaze);
   const rows=draw(a,12);
   for(const lens of eyes(rows)){
    const dir=axis(lens).normalize();
    const stalk=links(rows).find(e=>axis(e).normalize().dot(dir)>.999999 &&
     centre(lens).distanceTo(end(e))<.03*size*a.len);
    assert.ok(stalk);
    const tip=end(stalk),r=stalk.seaForm.frame[0]*stalk.seaForm.tag[0];
    // The end cap joins inside the globe and stays behind its equator.
    const gap=centre(lens).sub(tip).dot(dir);
    assert.ok(r<gap&&gap<axis(lens).length());
   }
  }
 }
});


test('the collision solver supports the feet and fixed fingers but leaves the fork open',()=>{
 for(const kind of [0,1])for(let i=0;i<50;i++){
  const scale=.43+.017*i,a=grazer(kind,scale,.22*i),L=a.len*scale;
  a.gait=i*.33;
  a.stride.pitch=Math.sin(i*.85)*.64;
  const p=(x,y,w)=>new V().copy(segmentPoint(a,x*L,y*L,w*L));
  const down=p(0,-1,0).sub(a).normalize(),parts=envelope(a,{});
  const distance=from=>{
   const ray=new Ray(from,down);
   return Math.min(...parts.map(part=>rayDistance(part,ray)));
  };
  for(const foot of a.stride.feet)assert.equal(distance(foot),0);
  pick(a,(_,tip)=>assert.equal(distance(tip),0));
  if(!kind){
   const h=2-distance(p(-.12,2,.15))/L;
   const section=shellSection(-.12,.15/shellSection(-.12,1).w);
   near(h,section.h+section.y,.02);
   assert.equal(distance(p(.595,2,0)),Infinity);
  }
 }
});


test('a sloping display bed carries the planted pose and pointer together without driving the legs',()=>{
 for(const scale of [.47,1.35]){
  const a=grazer(0,scale,1.44),L=a.len*scale;
  a.emerged=true;
  a.bed=a.bedY=a.y-.5*a.height*scale;
  const flat=()=>a.bedY;
  const land={height:flat,faunaHeight:flat,shoreDistance:()=>-8};
  const sim={land,agents:[a],sectorRecords:new Map(),habitatTravel:true};
  const bed={land,height:(x,z)=>flat()+.21*L+.11*(x-a.x)-.31*(z-a.z)};
  const dy=shellBedOffset(a,land,bed);
  const before=structuredClone(a);
  const frame=stanceProjection(a,land,bed,dy);
  assert.ok(frame);
  const rows=[];
  grazerShape(a,rows,pushSegment,dy,true,1,110);
  const old=rows.map(centre);
  projectSegments(rows,0,frame);
  for(let i=0;i<rows.length;i++){
   const t=centre(rows[i]);
   near(t.distanceTo(centre(rows[0])),old[i].distanceTo(old[0]));
   near(frame.undo(t).distanceTo(old[i]),0);
  }
  const normal=new V(-.11,1,.31).normalize();
  for(const foot of a.stride.feet){
   const tip=frame.rotate(new V(foot.x,foot.y+dy,foot.z));
   assert.ok(links(rows).some(e=>end(e).distanceTo(tip)<1e-9));
   near((tip.y-bed.height(tip.x,tip.z))*normal.y,foot.y-flat());
   const ray=new Ray(tip.clone().addScaledVector(normal,.16),normal.clone().negate());
   assert.equal(pickAnimal(sim,ray,null,1,null,null,bed)?.animal,a);
  }
  assert.deepEqual(a,before);
  assert.ok(!stanceProjection(a,land,{height:()=>flat()+dy},dy));
  for(const state of ['carried','falling']){
   assert.ok(!stanceProjection({...a,[state]:true},land,bed,dy));
   near(shellBedOffset({...a,[state]:true},land,bed),0);
  }
 }
 const shrimp=grazer(1);
 shrimp.stride.onAxis=true;
 assert.ok(!stanceProjection(shrimp,{height:()=>0},{height:(x,z)=>x},.01));
});

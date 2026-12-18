import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';
import {crownCut,crownSource} from '../src/asset-studio/crown-budget.js';
import {reduceGaussians,reduceProps,reduceActors} from '../src/asset-studio/gaussian-budget.js';

const stroke=(x,y=0)=>({cx:x,cy:y,cz:0,ax:0,ay:.1,az:0,bx:.025,by:0,bz:0,nx:0,ny:0,nz:.018,
 rough:.55,r:.6,g:.54,b:.27});
const cut=(rows,b,live=true)=>{
 const out=[];
 reduceGaussians(rows,b,out,false,0,rows.length,live);
 return out;
};
const length=e=>Math.hypot(e.ax,e.ay,e.az);

test('a transverse run of parallel samples resolves across the grain, without rotating a straight stem',()=>{
 const rows=[-.105,-.035,.035,.105].map(x=>stroke(x)).concat([0,.07,.14,.21].map(y=>stroke(.5,y)));
 const [across,along]=cut(rows,2);
 assert.ok(Math.abs(across.ax)>.99*length(across));
 assert.ok(Math.abs(along.ay)>.99*length(along));
 assert.ok(Math.abs(cut(rows,2,false)[0].ay)>.09);
 assert.deepEqual(cut(rows,1),cut(rows,1,false));
 assert.deepEqual(cut(rows,8),rows);
});

test('a perpendicular split retains projected area throughout the turn',()=>{
 const rows=[stroke(-.3),stroke(.3)];
 for(let i=0;i<=100;i++){
  const [e]=cut(rows,1+i/100);
  const area=Math.abs(e.ax*e.by-e.ay*e.bx);
  assert.ok(area>.002,i+' '+area);
 }
});

test('the union closes small facing gaps, keeps openings and rebases the original holdfast',()=>{
 const rows=[0,0,.05,.05,.4,.4].map(x=>({...stroke(x),benthic:[x,0,0,2]}));
 const original=structuredClone(rows);
 const [l,r,far]=cut(rows,3);
 assert.ok(l.cx+Math.abs(l.bx)>r.cx-Math.abs(r.bx));
 assert.ok(r.cx+Math.abs(r.bx)<far.cx-Math.abs(far.bx)-.25);
 assert.ok(Math.abs(far.cx-.4)<1e-10);
 for(const e of [l,r,far])assert.ok(Math.abs(e.cx-e.benthic[0])<1e-10);
 assert.deepEqual(rows,original);
});

test('a translucent join conserves the face-on optical weight',()=>{
 const rows=[0,0,.05,.05].map(x=>({...stroke(x),sx:.025,sy:0,sz:0,thirdRatio:.72,soft:.65,density:.6}));
 const proxy=live=>{
  const out=[];
  reduceGaussians(rows,2,out,true,0,rows.length,live);
  return out[0];
 };
 const weight=e=>length(e)*Math.hypot(e.sx,e.sy,e.sz)*e.density;
 const original=proxy(false),joined=proxy(true);
 assert.ok(joined.cx>original.cx);
 assert.ok(joined.density<original.density);
 assert.ok(Math.abs(weight(joined)-weight(original))<1e-10);
});

test('neighbouring props and animal poses simplify exactly as they would in isolation',()=>{
 const eye={x:0,y:0,z:3},left={},right={};
 const rows=[0,0,.05,.05,.10,.10].map(x=>({...stroke(x),anchor:left}));
 const next=rows.map(e=>({...e,cx:e.cx+.001,anchor:right}));
 for(const animal of [false,true]){
  function reduce(group){
   if(!animal)return reduceProps(group,eye,70,false,null,true);
   return reduceActors(group.map(e=>({...e,sx:e.bx,sy:0,sz:0,thirdRatio:.72,soft:.1,density:1})),
    group.map(e=>e.anchor),eye,70,[],null,true);
  }
  const single=reduce(rows);
  assert.ok(single.length>1&&single.length<rows.length);
  assert.deepEqual(reduce([...rows,...next]),[...single,...reduce(next)]);
 }
});

const lib=exampleWorlds.find(w=>w.id==='wetland').create(null,2187);
const plants=reedFamily(lib);
function crown(asset){
 const g=crownGeometry(asset,lib.materials,0,null,true);
 try{return crownSource(g,true,true);}finally{g.dispose();}
}

test('a changing crown budget splits one node at a time without losing its pose or season',()=>{
 const source=crown(plants.find(p=>p.id==='example-sand-live-oak'));
 for(const group of source.layers){
  const original=group.map(e=>({...e}));
  for(let i=1;i<group.length;i++){
   const a=cut(group,i),b=cut(group,i+.5),c=cut(group,i+.99999),d=cut(group,i+1);
   assert.equal(a.length,i);
   assert.equal(b.length,i+1);
   assert.equal(c.length,d.length);
   assert.equal(a.filter(e=>!b.includes(e)).length,1);
   for(const [j,e] of c.entries()){
    assert.equal(e.season,group[0].season);
    assert.ok(e.part>=0&&Number.isFinite(e.rough+e.density+e.soft));
    assert.ok(Math.hypot(e.cx-d[j].cx,e.cy-d[j].cy,e.cz-d[j].cz)<1e-7);
    assert.ok(Math.abs(length(e)-length(d[j]))<1e-7);
   }
  }
  assert.deepEqual([...group],original);
 }
});

// Orthographic CPU reference for the crisp foliage covariance, pixel filter
// and Beer-Lambert coverage. Compare alpha footprints, independent of lighting.
const size=200;
function mask(rows,center,scale,angle){
 const out=new Float32Array(size*size),co=Math.cos(angle),si=Math.sin(angle);
 const [cx,cy,cz]=center,gain=rows.widthGain??1;
 for(const e of rows){
  const x=size/2+((e.cx-cx)*co+(e.cz-cz)*si)*scale,y=size/2-(e.cy-cy)*scale;
  const ax=scale*(co*e.ax+si*e.az),ay=-e.ay*scale;
  const bx=gain*scale*(co*e.bx+si*e.bz),by=-e.by*scale*gain;
  const nx=gain*scale*(co*e.nx+si*e.nz),ny=-e.ny*scale*gain;
  const u=ax*ax+bx*bx+nx*nx,v=ay*ay+by*by+ny*ny,xy=ax*ay+bx*by+nx*ny;
  const xx=u+.24,yy=v+.24,det=xx*yy-xy*xy;
  const ewa=Math.max(.07,Math.sqrt(Math.max(0,u*v-xy*xy)/det));
  const k=.75-.71*e.soft,low=.045-.027*e.soft,high=.28+.44*e.soft;
  const density=e.density*ewa*(4.2-2.35*e.soft);
  const dx=2.7*Math.sqrt(xx),dy=2.7*Math.sqrt(yy);
  for(let j=Math.max(0,Math.floor(y-dy));j<Math.min(size,y+dy+1);j++){
   for(let i=Math.max(0,Math.floor(x-dx));i<Math.min(size,x+dx+1);i++){
    const a=i+.5-x,b=j+.5-y,r2=(a*a*yy-2*a*b*xy+b*b*xx)/det;
    const w=Math.exp(-.5*r2*(1+k*r2));
    const t=Math.max(0,Math.min(1,(w-low)/(high-low)));
    out[j*size+i]+=density*t*t*(3-2*t);
   }
  }
 }
 for(let i=0;i<out.length;i++)out[i]=1-Math.exp(-out[i]);
 return out;
}

test('reduced crowns follow the full silhouette across 72 fixed views at the original budget',()=>{
 let overlap=0,error=0,count=0;
 for(const asset of plants.filter(p=>/(sea-oats|bitter-panic|saw-palmetto|sand-live-oak|slash-pine|cabbage-palm)$/.test(p.id))){
  const source=crown(asset).layers.find(layer=>!layer[0].season);
  const bounds=['cx','cy','cz'].map(key=>{
   const values=source.map(e=>e[key]);
   return [Math.min(...values),Math.max(...values)];
  });
  const center=bounds.map(([lo,hi])=>(lo+hi)/2),span=Math.max(...bounds.map(([lo,hi])=>hi-lo));
  for(const pixels of [17,30,45,75]){
   const reduced=crownCut(source,pixels,.1);
   const budget=Math.min(source.length,1+.13*(.37*pixels)**2);
   assert.equal(reduced.length,Math.ceil(budget<32?Math.round(budget*16)/16:budget));
   for(const angle of [0,1.57,.75]){
    const ref=mask([...source],center,2*pixels/span,angle),sample=mask(reduced,center,2*pixels/span,angle);
    let intersection=0,union=0,area=0,rendered=0;
    for(let i=0;i<ref.length;i++){
     intersection+=Math.min(ref[i],sample[i]);union+=Math.max(ref[i],sample[i]);
     area+=ref[i];rendered+=sample[i];
    }
    overlap+=intersection/union;error+=Math.abs(rendered/area-1);count++;
   }
  }
 }
 assert.equal(count,72);
 assert.ok(overlap/count>.65,overlap/count);
 assert.ok(error/count<.17,error/count);
});

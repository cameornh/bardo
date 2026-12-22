import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {AeolianBed,STEP,prepareAeolianBed} from '../src/asset-studio/island-shore/aeolian.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {habitatPlanting,createHabitat} from '../src/asset-studio/wildlife-habitat.js';
import {CPUFilm,advanceFilm,HZ} from '../src/asset-studio/island-shore/swash.js';
import {METRES,M,N,WIDTH,STRIDE,origin,descriptor,key} from '../src/asset-studio/island-shore/film-grid.js';
import {SwashHistory} from '../src/asset-studio/island-shore/swash-history.js';

const sum=h=>h.reduce((s,x)=>s+x,0);
const close=(x,y,e=1e-8)=>assert.ok(Math.abs(x-y)<e,`${x} != ${y}`);
const dry=(speed=9,level=2)=>new AeolianBed({
 seed:17,hydrology:{lensHeight:0,capillaryFringe:.4},shoreDistance:()=>30,
 setClimate(){},height:()=>level
},{prevailingWindHeading:0,prevailingWindSpeed:speed,seaLevelOffset:0},4,
 (i,j)=>i||j?[]:[{x:0,z:0,speciesId:'sea-oats',size:1.6}]);
function volume(bed){
 let balance=0;
 for(const j of [-1,0])for(const i of [-1,0])balance+=sum(bed.page(i,j).relief);
 return balance*STEP**2;
}
const read=(bed,x)=>bed.sample(x,0,1,0);
test('wind rebuilds old deposits, including unsampled sites, without moving sand during calm or rain',()=>{
 const bed=dry(1),sand=new WindSand();
 sand.aeolian=bed;
 const mat={density:1600,moisture:0,cohesion:0,adhesion:0,friction:.5};
 const initial=bed.ripples;
 assert.equal(read(bed,-STEP),0);
 sand.advance(1,{heading:0,speed:3},mat);
 assert.equal(bed.version,0);
 sand.landscape={surfaceWetness:1,height:()=>3};
 sand.advance(1,{heading:0,speed:10},mat);
 assert.equal(bed.version,0);
 sand.landscape=null;
 for(let t=0;t<90;t++)sand.advance(1/30,{heading:0,speed:11},mat);
 assert.ok(read(bed,-STEP)>.001);
 assert.notEqual(bed.ripples,initial);
 close(sum(bed.ripples),sum(initial));
 close(volume(bed),0);
 const snapshot=bed.page(-1,0);
 sand.depositedBed=sand.bed.slice();
 close(sand.driftHeight(-STEP,0,sand.depositedBed),sand.driftLayer(-STEP,0,sand.depositedBed));
 bed.pages.clear();bed.sources.clear();bed.responses.clear();bed.profiles.clear();
 assert.deepEqual(bed.page(-1,0),snapshot);
 const soaked=dry(9,0);
 soaked.advance(3,1,0,9);
 assert.equal(sum(soaked.page(0,0).mobile),0);
});

test('turnover is gradual, conservative across a four-way join and independent of visit order',()=>{
 const bed=dry(),initial=read(bed,-STEP),impact=sum(bed.ripples);
 bed.advance(.5,-1,0,8);
 assert.ok(read(bed,-STEP)>0&&read(bed,-STEP)<initial);
 for(let s=0;s<36;s++)bed.advance(.5,-1,0,8);
 assert.ok(read(bed,STEP)>read(bed,-STEP));
 close(volume(bed),0);
 for(let i=0;i<12;i++)bed.advance(.5,Math.cos(.71),Math.sin(.71),7);
 close(sum(bed.ripples),impact);close(volume(bed),0);
 const before=read(bed,STEP);
 bed.advance(.2,1,0,3);
 bed.shelter({active:new Map([[1,{site:{x:0,z:0},records:[{part:{joint:{parentId:'ground'}},jointBroken:true}]}]])});
 bed.pages.clear();
 close(read(bed,STEP),before);
 for(let s=0;s<44;s++)bed.advance(.5,-1,0,9);
 assert.ok(Math.abs(read(bed,STEP))<Math.abs(before)*.03);
 close(volume(bed),0);
 const at=bed.sample(-.063,.124);
 bed.pages.clear();bed.responses.clear();
 assert.equal(bed.sample(-.063,.124),at);
});
test('sparse wind contacts match full pages through repeated gusts, joins and cache evictions',()=>{
 const sparse=dry(),full=dry();
 const early=sparse.page(0,0),copy=structuredClone(early);
 for(let t=0;t<8;t++){
  for(const bed of [sparse,full])bed.advance(.5,Math.cos(t),Math.sin(t),7);
  if(t===4)sparse.pages.clear();
  for(const j of [-1,0])for(const i of [-1,0])full.page(i,j);
  for(const x of [-.73,-.091,0,.055,.29])for(const z of [-.2,-.003,.1,.57])
   assert.equal(sparse.sample(x,z),full.sample(x,z));
  assert.deepEqual(sparse.page(0,-1),full.page(0,-1));
 }
 assert.deepEqual(early,copy);
});

test('worker terrain inherits ongoing transport and immutable ripple updates',()=>{
 const mat=seedLibrary().materials.find(m=>m.id==='sand');
 const land=new Wetland(2187,undefined,mat,1,.6),wind=new WindSand(land);
 const assets=[{speciesId:'sea-oats'}],placed=[{x:-8,z:-15,variant:0,size:1.5}];
 prepareAeolianBed(wind,land,{assets,placed});
 const planting=structuredClone(habitatPlanting({land,view:{sand:wind},fauna:{sim:{marshAssets:assets}},props:{},reeds:{placed}}));
 const worker=createHabitat(2187,land.climate,mat,planting,1,.6);
 const bed=wind.aeolian;
 for(let t=0;t<3;t++){
  if(t===1)bed.history.shelter(placed[0],0);
  const old=bed.ripples;
  bed.advance(t===2?.5:3,0,1,6);
  const input={climate:land.climate,barrierRunup:.6,sand:{bed:wind.bed},
   windBed:bed.history.state,impacts:old===bed.ripples?undefined:bed.ripples,perches:[],broken:[],edits:[],bodies:[]};
  worker.apply(structuredClone(input),{agents:[]},{});
  for(const x of [-8.2,-8.1,-7.8])assert.equal(worker.sand.base.height(x,-15.12),wind.height(x,-15.12));
 }
});

test('a reordering mosaic of 25 blocks agrees with a continuous 20 m wave field, including every join',()=>{
 const q=5,m=q*(M-1)+1,n=q*N,film=new CPUFilm();
 let a=new Float32Array(4*n*n),b=a.slice(),slots=new Map(),error=0;
 const forcing=new Float32Array(m*m*4);
 for(let t=0;t<16;t++){
  const pages=[];
  for(let j=0;j<q;j++)for(let i=0;i<q;i++){
   const id=key(i,j);
   pages.push({id,x:i-3,z:j-2,old:slots.get(id)??-1});
  }
  if(t%2)pages.reverse();
  const f=film.prepare(pages);
  for(let j=0;j<m;j++)for(let i=0;i<m;i++){
   const k=4*(i+j*m);
   forcing[k]=.028*Math.sin(.32*i+.14*j);
   forcing[k+1]=.062*Math.sin(t*.43-i*.09+j*.23);
  }
  pages.forEach((p,slot)=>{
   slots.set(p.id,slot);
   for(let j=0;j<M;j++){
    const k=4*((p.x+3)*(M-1)+m*(j+(p.z+2)*(M-1)));
    f.set(forcing.subarray(k,k+4*M),descriptor(slot)+4*(j+1)*STRIDE);
   }
  });
  advanceFilm(a,b,forcing,n,m);
  const packed=film.step().image.data;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const p=slots.get(key(Math.floor(i/N),Math.floor(j/N)));
   const k=4*(origin(p)+i%N+j%N*WIDTH);
   for(let c=0;c<4;c++)error=Math.max(error,Math.abs(b[4*(i+j*n)+c]-packed[k+c]));
  }
  [a,b]=[b,a];
 }
 assert.ok(error<2e-6,'maximum error '+error);
 film.dispose();
});

function scene(){
 const sea={time:0,seaLevel:0,pools:{cells:new Map()},height(x,z){
  return .025+.019*Math.sin(this.time*4+.25*x+.31*z);
 }};
 const land={height:()=>0};
 const history=new SwashHistory(new CPUFilm());
 const tick=(t,eye)=>{
  sea.time=t/HZ;history.advance(sea,land,null,null,eye);
 };
 const at=(x,z)=>{
  const i=Math.floor(x/METRES),j=Math.floor(z/METRES);
  const page=history.pages.get(key(i,j));
  if(!page)return null;
  const a=4*(origin(page.old)+Math.floor((x/METRES-i)*N)+WIDTH*Math.floor((z/METRES-j)*N));
  return history.texture.image.data.slice(a,a+4);
 };
 return {sea,land,history,tick,at};
}
test('surf sites 112 m apart stay live through travel, growth and compaction without an intervening strip',()=>{
 const a=scene(),control=scene();
 const site={x:-2,z:2,d:.02},other={x:110,z:2,d:.04};
 for(const s of [a,control])s.sea.pools.cells.set(1,site);
 for(let t=0;t<24;t++){
  if(t===4){
   a.sea.pools.cells.set(2,other);
   for(let i=3;i<=12;i++)a.sea.pools.cells.set(i,{...other,z:6+4*i});
  }
  if(t===9)for(let i=3;i<=12;i++)a.sea.pools.cells.delete(i);
  a.tick(t);control.tick(t);
  assert.deepEqual(a.at(-2,2),control.at(-2,2));
 }
 assert.ok(a.at(-2,2)[2]>.02&&a.at(110,2)[2]>.02);
 assert.equal(a.at(54,2),null);
 a.tick(2200);control.tick(2200);
 assert.deepEqual(a.at(-2,2),control.at(-2,2));
 assert.equal(a.history.pages.size,2);
 a.sea.pools.cells.clear();
 a.tick(2330);
 assert.ok(a.at(110,2)[1]>0&&a.at(110,2)[2]<.004);
 a.tick(4400);
 assert.equal(a.history.pages.size,0);
});
test('view changes cannot evict wet sites. Rewind starts with no prior water or inherited shine',()=>{
 const {sea,history,tick,at}=scene(),camera=new PerspectiveCamera(55,1.6,.05,200);
 sea.pools.cells.set(1,{x:-2,z:2,d:.02});
 for(let t=0;t<3;t++){
  camera.position.set(110*t,1,2);camera.updateMatrixWorld();tick(t,camera);
 }
 assert.ok(at(-2,2)[1]>.8);
 const before=at(-2,2);
 tick(2,camera);assert.deepEqual(at(-2,2),before);
 sea.height=()=>-1;
 tick(0);
 assert.equal(history.pages.size,1);
 assert.deepEqual(Array.from(at(-2,2)),[-1,0,0,0]);
});

test('fine disturbance and ambient surveys share exactly the same wave samples at every edge',()=>{
 const {sea,history,tick}=scene();
 const eye=new PerspectiveCamera(55,1.6,.05,200);
 eye.position.set(2,2,4);eye.updateMatrixWorld();
 sea.pools.cells.set(1,{x:2,z:-2,d:.02});
 tick(0,eye);
 const {pages,forcing}=history.film,f=forcing.image.data;
 const fine=pages.findIndex(p=>p.fine);
 assert.ok(fine>=0);
 const d=descriptor(fine);
 for(let side=0;side<4;side++){
  const slot=f[d+4+side];
  assert.ok(slot>=0&&!pages[slot].fine);
  for(let i=0;i<M;i++){
   const a=side<2?(side?M-1:0):i,b=side<2?i:(side===3?M-1:0);
   const u=side<2?M-1-a:a,v=side<2?b:M-1-b;
   for(const channel of [0,1])assert.equal(f[d+4*((1+b)*STRIDE+a)+channel],
    f[descriptor(slot)+4*((1+v)*STRIDE+u)+channel]);
  }
 }
});


test('newly visited unmodified coast can recover a passing wave from the sea even after the crest retreats',()=>{
 const {sea,history,tick,at}=scene();
 const band={mix:0,frames:[[0],[0]],sample(){return this.frames[0][0];}};
 sea.bands=[band];
 sea.coastalAttenuation=()=>({waveFactor:1,tideFactor:1});
 sea.height=()=>band.frames[0][0];
 // Both sea and shore advance with no local film allocation or camera.
 for(let t=0;t<12;t++){
  band.frames[0][0]=t===4?.025:-.04;
  tick(t);
 }
 assert.equal(history.pages.size,0);
 const camera=new PerspectiveCamera(55,1.6,.05,200);
 camera.position.set(110,1,5);camera.updateMatrixWorld();
 tick(12,camera);
 const [depth,wet,froth,water]=at(110,2);
 assert.ok(depth<0&&wet>.9&&froth>.01);
 assert.equal(water,0);
 assert.equal(sea.pools.cells.size,0);
});

test('an unchanged wind layer is reused across digs and refreshed on transport or replacement',()=>{
 const a=scene(),b=scene();
 for(const s of [a,b])s.sea.pools.cells.set(1,{x:2,z:2,d:.02});
 let reads=0,layer=.01;
 const drift=(x,z)=>layer*(x+z)/4;
 let sand={version:1,driftHeight(x,z){reads++;return drift(x,z);}};
 const terrain={version:0,offset:(x,z)=>x>1&&z<3?-.035:0};
 for(let t=0;t<7;t++){
  if(t===2)terrain.version++;
  if(t===4){layer=.025;sand.version++;}
  if(t===5){layer=.005;sand={...sand};}
  a.sea.time=b.sea.time=t/HZ;
  const before=reads;
  a.history.advance(a.sea,a.land,sand,terrain);
  b.history.advance(b.sea,b.land,{driftHeight:drift},terrain);
  assert.equal(reads-before,[0,4,5].includes(t)?M*M:0);
  assert.deepEqual(a.history.film.forcing.image.data,b.history.film.forcing.image.data);
  assert.deepEqual(a.history.texture.image.data,b.history.texture.image.data);
 }
 for(const s of [a,b])s.history.film.dispose();
});

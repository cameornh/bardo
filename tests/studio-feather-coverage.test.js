import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {FeatherCoat,downLimit} from '../src/asset-studio/feather-coat.js';
import {birdMaterials} from '../src/asset-studio/organism-materials.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {throatDepth,throatPoint,throatRadius} from '../src/asset-studio/wader-neck.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,stepBird} from '../src/asset-studio/shorebird-motion.js';

const land={height:()=>0,climate:{dayOfYear:155}},eye={x:0,y:.2,z:1};
const center=e=>new V(e.cx,e.cy,e.cz),axis=e=>new V(e.ax,e.ay,e.az),side=e=>new V(e.sx,e.sy,e.sz);
const third=(e,u,v)=>new V().crossVectors(u,v).setLength(v.length()*e.thirdRatio);
function bird(rank=.312){
 const a={speciesId:'snowy-egret',len:.61,width:.119,height:.1281,wingSpan:1.01,
  x:0,y:.256,z:0,bedY:0,yaw:0,phase:.22,rank};
 createBipedRig(a,land);initBird(a);
 return a;
}
function coatOf(agents,pixels=3000){
 const coat=new FeatherCoat();
 const rows=collectFaunaEllipsoids({agents,land,seed:2187,shapedBeachBirds:true,birdMaterials},eye);
 coat.begin();
 for(const p of rows)if(p.down)coat.collect(p,eye,pixels);
 coat.finish({r:1,g:1,b:1});
 return coat;
}

// Probe overlap from the surface outwards. The closest point on that
// half-ray in unit covariance space gives the unfiltered optical profile.
const inverse=u=>u.multiplyScalar(1/u.lengthSq());
function fan(e){
 const u=axis(e),v=side(e),w=third(e,u,v),c=center(e),delta=new V();
 inverse(u);inverse(v);inverse(w);
 return (point,n)=>{
  delta.subVectors(point,c);
  const a=u.dot(delta),b=v.dot(delta),d=w.dot(delta),x=u.dot(n),y=v.dot(n),z=w.dot(n);
  const t=Math.max(0,-(a*x+b*y+d*z)/(x*x+y*y+z*z));
  const r2=(a+t*x)**2+(b+t*y)**2+(d+t*z)**2;
  return e.density*Math.exp(-.5*r2*(1+(.84-.62*e.soft)*r2))>.06;
 };
}
test('overlapping fans cover the curved neck and the tapered breast and wing',t=>{
 const a=bird(),coat=coatOf([a]),{neck}=billLandmarks(a);
 const at=x=>new V(...throatPoint(neck,x));
 for(const name of ['throat','breast','fold']){
  const rows=coat.pool.filter(e=>e.featherRoot.bird.name===name);
  const p=rows[0].featherRoot,cover=rows.filter(e=>e.featherRoot===p).map(fan);
  let covered=0,overlap=0;
  for(let i=0;i<24;i++)for(let j=0;j<28;j++){
   const f=(i+.5)/24,angle=2*Math.PI*(j+.5)/28;
   const u=axis(p),v=side(p),w=third(p,u,v);
   let point,n;
   if(name==='throat'){
    const x=.18+.69*f;
    const along=at(x+.0001).sub(at(x-.0001)).normalize();
    n=w.normalize().applyAxisAngle(along,angle);
    point=at(x).addScaledVector(n,a.len*throatRadius(x));
   }else{
    const x=f*1.4-.7,r=Math.sqrt((1-x*x)*(1-.78*x));
    const y=r*Math.cos(angle),z=r*Math.sin(angle);
    point=center(p).addScaledVector(u,x).addScaledVector(v,y).addScaledVector(w,z);
    n=inverse(u).multiplyScalar(x+.39*(1-3*x*x)).addScaledVector(inverse(v),y).addScaledVector(inverse(w),z).normalize();
   }
   const layers=cover.reduce((count,hit)=>count+hit(point,n),0);
   if(layers)covered++;
   if(layers>=2)overlap++;
  }
  t.diagnostic(name+' covered '+covered+'/672, overlapping '+overlap+'/672');
  assert.ok(covered>.9*672&&overlap>.6*672,name);
 }
});

test('seasonal plumes share the down allowance when several birds take flight',()=>{
 const group=[bird(.11),bird(.29),bird(.5),bird(.88)];
 for(let tick=0;tick<=45;tick++){
  if(tick%15===0){
   const coat=coatOf(group);
   assert.ok(coat.count+coat.plumes.length<=downLimit);
   for(const a of group){
    const fans=coat.plumes.filter(e=>e.down.rank===a.rank);
    assert.deepEqual(new Set(fans.map(e=>e.bird.name)),new Set(['crest','bib','mantle']));
    assert.ok(fans.every(e=>e.soft>=.42&&e.density<1&&third(e,axis(e),side(e)).length()>0));
    assert.ok(coat.pool.some(e=>e.featherRoot.down.rank===a.rank));
   }
  }
  for(const a of group)stepBird(a,1/60,{land},{heading:a.yaw,speed:2,flight:true,vy:.7});
 }
 const far=coatOf(group,10);
 assert.equal(far.count,0);
});

const parts=a=>collectFaunaEllipsoids({agents:[a],land,seed:2187,shapedBeachBirds:true,birdMaterials},eye);
const end=p=>center(p).add(axis(p));

test('a long-legged bird can pass over a planted foot while the free toes fold and spread again',()=>{
 for(const sign of [-1,1]){
  const a=bird(),feet=a.bipedRig.legs;
  const raised=new Set();
  let supported=0,top=0;
  for(let i=0;i<150;i++){
   stepBird(a,1/60,{land},{heading:a.yaw,speed:sign*.25});
   if(a.bipedRig.supportCount>0)supported++;
   const high=feet.findIndex(f=>f.footY>.11*a.len);
   if(high<0)continue;
   top=Math.max(top,feet[high].footY/a.len);
   if(raised.has(high))continue;
   raised.add(high);
   const rows=parts(a),digits=rows.filter(e=>e.bird.name==='toe');
   assert.equal(rows.filter(e=>e.bird.name==='claw').length,16);
   const width=i=>end(digits[i*8+5]).distanceTo(end(digits[i*8+1]));
   assert.ok(width(high)<width(1-high)*.65);
   assert.ok(end(digits[high*8+3]).y<feet[high].footY-.035*a.len);
  }
  assert.equal(raised.size,2);
  assert.ok(top>.125&&supported===150);
  assert.ok(sign*a.x>.43);
 }
});


test('airspeed sweeps the legs aft and the flexed throat stays under the head in flight',()=>{
 const a=bird(),order={speed:2,heading:0,flight:true,vy:1};
 const leg=()=>a.bipedRig.legs[0],levels=[];
 const view=parts(a),standing=billLandmarks(a);
 assert.ok(standing.tip.y<standing.eye.y-.07*a.len);
 assert.ok(view.some(e=>e.bird.name==='fold')&&!view.some(e=>e.bird.name==='primary'));
 for(let i=0;i<140;i++){
  if(i===82)order.speed=5;
  stepBird(a,1/60,{land},order);
  if(i===81||i===139)levels.push([a.x-leg().footX,a.y-leg().footY]);
 }
 assert.ok(levels[1][0]>levels[0][0]&&levels[1][1]<levels[0][1]-.062);
 const {neck,eye:inFlight,tip}=billLandmarks(a);
 assert.ok(inFlight.y-a.y<.1*a.len&&Math.abs(tip.y-inFlight.y)<.04*a.len);
 assert.ok(throatPoint(neck,.3)[0]>throatPoint(neck,.7)[0]);
 const flying=parts(a),outer=flying.filter(e=>e.bird.name==='primary'&&e.cz>a.z);
 assert.ok(!flying.some(e=>e.bird.name==='fold'));
 assert.equal(outer.length,10);
 const span=outer.map(e=>end(e).z-a.z);
 assert.ok(Math.max(...span)-Math.min(...span)>.13*a.len);
 const toe=flying.filter(e=>e.bird.name==='toe');
 assert.ok(end(toe[3]).x<leg().footX);
});


test('the folded throat surface and the feather attachment curve coincide across the stroke',()=>{
 const a=bird();
 for(const spread of [0,.43,1])for(const probing of [0,.29,.51,.78]){
  Object.assign(a.bipedRig,{spread,neckPitch:probing});
  const {neck}=billLandmarks(a);
  const row=parts(a).find(r=>r.bird.name==='throat');
  const tag=row.bird.tag;
  assert.ok(tag[2]>0);
  for(const t of [.19,.32,.52,.69,.86]){
   const point=new V(...throatPoint(neck,t)).sub(center(row));
   const u=axis(row),v=side(row);
   const o=new V(point.dot(u)/u.lengthSq(),point.dot(v)/v.lengthSq(),0);
   const d=throatDepth(tag,o,new V(0,0,1));
   assert.ok(Math.abs(d*.079-throatRadius(t))<.0003);
  }
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3 as V} from 'three';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {FeatherCoat,downLimit} from '../src/asset-studio/feather-coat.js';
import {birdMaterials,OrganismSurfaces} from '../src/asset-studio/organism-materials.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,stepBird} from '../src/asset-studio/shorebird-motion.js';
import {turnCarried} from '../src/asset-studio/island-shore/hand-tilt.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {throatPoint,throatRadius} from '../src/asset-studio/wader-neck.js';

const land={height:()=>0,climate:{dayOfYear:155}},white={r:1,g:1,b:1};
const center=e=>new V(e.cx,e.cy,e.cz),axis=e=>new V(e.ax,e.ay,e.az),side=e=>new V(e.sx,e.sy,e.sz);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
function bird(sizeScale=1){
 const a={speciesId:'snowy-egret',len:.61,height:.1281,width:.119,wingSpan:1.01,sizeScale,
  x:.4,y:.256*sizeScale,z:.1,bedY:0,yaw:.38,phase:.22,rank:.312};
 createBipedRig(a,land);initBird(a);
 return a;
}
const pose=a=>collectFaunaEllipsoids({agents:[a],seed:2187,land,shapedBeachBirds:true,birdMaterials},
 {x:a.x,y:a.y,z:a.z+1});
function draw(parts,pixels=3000,tint=white,coat=new FeatherCoat()){
 coat.begin();
 for(const e of parts)if(e.down)coat.collect(e,{x:0,y:0,z:1},pixels);
 return coat.pool.slice(0,coat.finish(tint));
}

test('the fur follows feathered sections through a strike and takeoff, leaving hard parts bare',()=>{
 const a=bird(),stations=[];
 // Identify each insertion plane with the neck extended. The closest
 // point alone becomes ambiguous where two folds meet during a tuck.
 for(const phase of ['strike','standing','flying']){
  let station=0;
  a.bipedRig.neckPitch=phase==='strike'?.78:0;
  if(phase==='flying')for(let i=0;i<42;i++)stepBird(a,1/60,{land},{heading:a.yaw,speed:2,flight:true,vy:1});
  const saved=structuredClone(a),parts=pose(a),tufts=draw(parts),covered=new Set();
  const {neck}=billLandmarks(a);
  for(const e of tufts){
   const p=e.featherRoot,name=p.bird.name;
   covered.add(name);
   assert.equal(e.materialId,birdMaterials.feather);
   assert.ok(e.density>0&&e.soft>=.42&&e.thirdRatio>0);
   const u=axis(e),v=side(e);
   assert.ok(u.length()>v.length()&&v.length()>0);
   close(u.dot(v),0);
   // Recover the root at its insertion on the actual posed surface.
   const root=center(e).addScaledVector(u,-.49);
   const d=root.clone().sub(center(p)),x=axis(p),y=side(p);
   const t=d.dot(x)/x.lengthSq();
   if(name==='throat'){
    const delta=f=>root.clone().sub(new V(...throatPoint(neck,f)));
    function axial(f){
     const along=new V(...throatPoint(neck,f+.00001)).sub(new V(...throatPoint(neck,f-.00001)));
     return delta(f).dot(along.normalize());
    }
    if(phase==='strike'){
     let lo=0,hi=1;
     for(let i=0;i<40;i++){
      const f=(lo+hi)/2;
      if(axial(f)>0)lo=f;else hi=f;
     }
     stations.push((lo+hi)/2);
    }
    const f=stations[station++];
    close(delta(f).length(),throatRadius(f)*a.len);
    close(axial(f),0);
   }else{
    const z=new V().crossVectors(x,y).setLength(y.length()*p.thirdRatio);
    const r2=(d.dot(y)/y.lengthSq())**2+(d.dot(z)/z.lengthSq())**2;
    close(r2,(1-t*t)*(1-(p.bird.tag[0]===10?.78:0)*t));
   }
  }
  assert.ok(station>0);
  for(const name of ['breast','crown','throat','bib','thigh',a.airborne?'primary':'fold'])assert.ok(covered.has(name),name);
  for(const name of ['iris','lore','bill','leg','foot','toe','pupil'])assert.ok(!covered.has(name),name);
  assert.deepEqual(a,saved);
 }
});

test('tufts inherit the posed terrain seat, rotation, scale and edited feather material',()=>{
 const a=bird(),parts=pose(a);
 const b=bird(.65);
 const small=draw(pose(b));
 const full=draw(parts);
 const turn=new Quaternion().setFromAxisAngle(new V(1,2,1).normalize(),1.1);
 const pivot=new V().copy(a);
 const lifted=pose(a);
 turnCarried(lifted,lifted.map(()=>a),[{animal:a,turn}]);
 for(const p of lifted){p.bedAligned=true;p.cy+=.15;}
 const materials=new OrganismSurfaces();
 materials.apply([{id:birdMaterials.feather,color:'#db6646',roughness:.41}],lifted);
 const tilted=draw(lifted,3000,materials.uniforms.featherTint.value);
 assert.equal(tilted.length,full.length);
 assert.equal(small.length,full.length);
 for(let i=0;i<full.length;i+=11){
  const e=full[i],m=tilted[i];
  assert.ok(m.bedAligned&&m.r>m.b&&m.rough===.41);
  close(center(e).sub(pivot).applyQuaternion(turn).add(pivot).add(new V(0,.15,0)).distanceTo(center(m)),0);
  close(axis(e).applyQuaternion(turn).distanceTo(axis(m)),0);
  close(axis(small[i]).length(),axis(e).length()*.65);
 }
});

test('detail fades over fixed roots with a bounded budget and no simulation state',()=>{
 const a=bird(),parts=pose(a),copy=structuredClone(parts),coat=new FeatherCoat();
 const closeup=draw(parts),mid=draw(parts,300);
 assert.ok(mid.length>0&&mid.length<closeup.length);
 const roots=new Set(closeup.map(e=>center(e).toArray().join(',')));
 for(const e of mid)assert.ok(roots.has(center(e).toArray().join(',')));
 assert.equal(draw(parts,10,white,coat).length,0);
 const group=Array.from({length:4},()=>pose(bird()));
 const many=draw(group.flat(),3000,white,coat);
 assert.ok(many.length<=downLimit);
 for(const rows of group)assert.ok(many.some(e=>rows.includes(e.featherRoot)));
 assert.deepEqual(draw(parts,3000,white,coat),closeup);
 assert.deepEqual(parts,copy);
});

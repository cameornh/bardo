import {Vector3} from 'three';

const up=new Vector3(0,1,0);
const length=points=>points.slice(1).reduce((s,p,i)=>s+p.distanceTo(points[i]),0);

// A taut line over the sampled profile touches the upper convex hull.
// Keep both lips of a broad crest. Points below the line add no detour.
function overRidge(a,b,ridge){
 const hull=[{t:0,lift:0}];
 for(const p of [...ridge,{t:1,lift:0}]){
  while(hull.length>1){
   const q=hull.at(-2),r=hull.at(-1);
   if((r.lift-q.lift)*(p.t-r.t)>(p.lift-r.lift)*(r.t-q.t))break;
   hull.pop();
  }
  hull.push(p);
 }
 return hull.map(({t,lift})=>a.clone().lerp(b,t).addScaledVector(up,lift));
}

function obstructed(scene,a,b,emitters){
 return scene.spans(a,b,emitters).some(s=>s.material?.phase!=='gas'&&s.material?.phase!=='liquid');
}

// A finite screen can be cleared on either side, above or below. Search
// for the first open contour in each section, keeping both shoulders of
// thick screens. Check the complete path, including any intervening wall.
function aroundScreen(scene,a,b,spans,emitters,medium,best){
 const dir=b.clone().sub(a),d=dir.length();dir.divideScalar(d);
 const left=new Vector3().crossVectors(dir,up);
 if(left.lengthSq()<1e-9)left.set(1,0,0);
 left.normalize();
 const high=new Vector3().crossVectors(left,dir);
 // Break ties on the same side of a centred screen in either direction.
 if(left.x<0||(!left.x&&left.z<0))left.negate();
 if(!high.y&&high.z<0)high.negate();
 const near=Math.min(...spans.map(s=>s.a)),far=Math.max(...spans.map(s=>s.b));
 const start=a.clone().addScaledVector(dir,near),end=a.clone().addScaledVector(dir,far);
 const s=new Vector3(),e=new Vector3();
 for(const axis of [high,left,left.clone().negate(),high.clone().negate()]){
  const clear=r=>{
   s.copy(start).addScaledVector(axis,r);
   e.copy(end).addScaledVector(axis,r);
   return !obstructed(scene,a,s,emitters)&&!obstructed(scene,e,b,emitters)&&!obstructed(scene,s,e,emitters);
  };
  let lo=0,hi=.04;
  for(;hi<=5.12;hi*=2){
   if(clear(hi))break;
   lo=hi;
  }
  if(hi>5.12)continue;
  for(let i=0;i<7;i++){
   const mid=(lo+hi)/2;
   if(clear(mid))hi=mid;else lo=mid;
  }
  s.copy(start).addScaledVector(axis,hi);e.copy(end).addScaledVector(axis,hi);
  const path=[a,s.clone(),e.clone(),b];
  if(best&&length(path)>=length(best))continue;
  if(path.slice(1).every((p,i)=>scene.clearLeg(path[i],p,medium,emitters)))best=path;
 }
 return best;
}

// Maekawa–Tatge single-screen approximation, N = 2 ΔL / wavelength.
// The path receives only a share of power excluded from the straight ray.
// Keep a single dominant detour. Summing all trial directions would count
// the same acoustic shadow more than once.
export function diffraction(scene,a,b,route,survey,spans,emitters){
 const medium=route.listenerMedium;
 if(!survey.blocked||survey.mixed||medium!==survey.fluid||medium!==route.sourceMedium||
   route.direct<.04||route.direct>65||route.transmission>=1)return;
 const solids=spans.filter(s=>s.material?.phase!=='gas'&&s.material?.phase!=='liquid');
 let path;
 if(survey.ridge.length){
  const crest=overRidge(a,b,survey.ridge);
  // The upper hull already clears the entire piecewise linear bed.
  if(crest.slice(1).every((p,i)=>medium.phase==='gas'?!scene.spans(crest[i],p,emitters).length:
    scene.clearLeg(crest[i],p,medium,emitters)))path=crest;
 }
 if(solids.length)path=aroundScreen(scene,a,b,solids,emitters,medium,path);
 if(!path)return;
 const distance=length(path),extra=Math.max(0,distance-route.direct);
 const power=f=>1/(3+40*extra*f/medium.speed);
 // Match the 250 Hz and 4 kHz power ratio with one second-order low pass.
 const ratio=power(4000)/power(250);
 const cutoff=Math.min(15480,4000*(ratio/(1-ratio))**.25);
 const gain=route.direct/distance*Math.exp(-medium.loss*distance)*
  Math.sqrt((1-route.transmission**2)*power(250));
 return {length:distance,seconds:distance/medium.speed,direction:path[1].clone().sub(a).normalize(),gain,cutoff};
}

// Continuous beds have a single existing spatial voice. Combine incoherent
// band powers at that voice. Impacts and calls retain separate delayed paths.
export function combinedPath(route){
 const bend=route.bend;
 if(!bend)return route;
 const a=route.transmission**2,b=bend.gain**2;
 const highs=c=>1/(1+(4000/c)**4);
 const high=(a*highs(route.cutoff)+b*highs(bend.cutoff))/(a+b);
 return {...route,transmission:Math.sqrt(a+b),cutoff:4000*(high/(1-high))**.25};
}

import {Vector3} from 'three';
import {acousticMaterial,noiseGenerator} from './sound-synthesis.js';

// Three-band Eyring estimate. Absorption coefficients are approximations from
// the studio bulk properties, not measured data for architectural finishes.
function absorption(material){
  const {hard}=acousticMaterial(material), p=material?.porosity??.12;
  return [.065+.12*p+.07*(1-hard), .088+.55*p+.08*(1-hard), .13+.73*p+.10*(1-hard)];
}

// In a sculpt there is no room manifest or assumed centre. After the first
// hit, measure wall-to-wall flights with cosine-weighted diffuse directions.
// An escaping ray returns zero power. Identical points use identical probes,
// even while the head turns or a continuous source is playing.
const directions=Array.from({length:48},(_,i)=>{
  const y=(i+.5)/24-1,r=Math.sqrt(1-y*y),a=i*2.3999632297;
  return new Vector3(r*Math.sin(a),y,r*Math.cos(a));
});
function scatter(n,i){
  const u=new Vector3().crossVectors(n,Math.abs(n.y)<.9?new Vector3(0,1,0):new Vector3(1,0,0)).normalize();
  const v=new Vector3().crossVectors(n,u);
  const r=Math.sqrt((i*.754877666+.5)%1),a=2*Math.PI*((i*.569840291+.5)%1);
  return n.clone().multiplyScalar(Math.sqrt(1-r*r)).addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a));
}
export function localResponse(scene,ear){
  if(scene.underwater||scene.exposure===1)return;
  let enclosed=0,flights=0,hits=0,distance=0;
  const kept=[0,0,0];
  for(const [i,d] of directions.entries()){
    let origin=ear.clone(),dir=d;
    for(let j=0;j<4;j++){
      if(j)flights++;
      const h=scene.hit(origin,dir,65);
      if(!h||h.t<.012||h.n.lengthSq()<.1||h.material?.phase==='liquid'||h.material?.phase==='gas')break;
      if(!j)enclosed++;
      else{
        hits++;distance+=h.t;
        const alpha=absorption(h.material);
        for(let k=0;k<3;k++)kept[k]+=Math.max(0,1-alpha[k]);
      }
      origin.addScaledVector(dir,h.t).addScaledVector(h.n,.018);
      dir=scatter(h.n,3*i+j);
    }
  }
  if(!hits||!kept[1])return;
  // Eyring in flight form. After t*c/L bounces the power fraction is
  // (mean retained power)^(t*c/L), with an independent loss in air.
  const chord=distance/hits,air=[.0001,.0006,.004];
  const t60=kept.map((sum,k)=>Math.log(1e6)*chord/(343*(-Math.log(sum/flights)+air[k]*chord)));
  const capture=enclosed/directions.length,retention=kept[1]/flights;
  // Send the energy surviving the early bounces to the late field. The
  // spatial mixer is relative, with a bounded half-metre source radius.
  const gain=Math.sqrt(capture)*retention**1.5/Math.hypot(1,chord/4);
  if(gain<.01||t60[1]<.08)return;
  return {t60,predelay:Math.min(.09,2.2*chord/343),gain,chord,capture,retention};
}

export function roomResponse(layout,library){
  const {space,panels}=layout,[w,h,d]=space.size,volume=w*h*d, shellArea=2*(w*h+w*d+h*d);
  const materials=new Map(library.materials.map(m=>[m.id,m]));
  const loss=[0,0,0];
  function add(id,area){
    const band=absorption(materials.get(id));
    for(let k=0;k<3;k++)loss[k]+=area*band[k];
  }
  add(library.world.groundMaterialId,w*d);
  const instances=new Map(library.world.instances.map(i=>[i.id,i]));
  const assets=new Map(library.assets.map(a=>[a.id,a]));
  for(const p of panels){
    if(!p.area)continue;
    const instance=instances.get(p.id),stamp=assets.get(instance?.assetId)?.parts[0]?.stamps[0];
    const pose=instance?.transform,axis=p.axis;
    // A missing boundary, or one pulled out of its plane, lets sound escape.
    // Clip translated/resized rectangular faces to their original opening.
    if(axis!==null){
      let covered=0;
      if(stamp&&Math.abs(pose.position[axis]-p.position[axis])<.25&&pose.rotation.every(a=>Math.abs(a)<1)){
        covered=1;
        for(let i=0;i<3;i++)if(i!==axis){
          const half=stamp.size[i]*pose.scale[i],offset=pose.position[i]-p.position[i],span=p.size[i];
          covered*=Math.max(0,Math.min(span/2,offset+half)-Math.max(-span/2,offset-half))/span;
        }
      }
      if(covered)add(stamp.materialId,p.area*covered);
      for(let k=0;k<3;k++)loss[k]+=p.area*(1-covered);
    }else if(stamp&&interiorWeight({x:pose.position[0],y:pose.position[1],z:pose.position[2]},space.size)>0){
      add(stamp.materialId,p.area);
    }
  }
  // Interior absorbers add equivalent absorption area; the flight distance
  // remains set by the enclosing surfaces. Air removes extra high frequencies.
  const air=[.0001,.0006,.004];
  const t60=loss.map((a,k)=>.161*volume/(-shellArea*Math.log1p(-Math.min(.97,a/shellArea))+4*air[k]*volume));
  const meanFlight=4*volume/(343*shellArea);
  return {size:space.size,t60,predelay:Math.min(.09,2.2*meanFlight),gain:Math.min(.78,2.8/Math.sqrt(loss[1])+.30)};
}

function interiorWeight(p,[w,h,d]){
  const clearance=Math.min(w/2-Math.abs(p.x),p.y,h-p.y,d/2-Math.abs(p.z));
  return Math.max(0,Math.min(1,1+clearance/.5));
}

// The strongest short paths can mask a distant end-wall slap in a long hall.
// Keep one later image-source path if the real wall is visible from both ends.
export function endWallReturn(scene,response,ear,source,path){
  if(!interiorWeight(ear,response.size)||!interiorWeight(source,response.size))return;
  const depth=response.size[2];
  let best;
  for(const side of [-1,1]){
    const image=new Vector3(source.x,source.y,side*depth-source.z);
    const direction=image.sub(ear),length=direction.length();
    if(length-path.direct<12||length>100||path.echoes.some(e=>Math.abs(length-e.length)<.8))continue;
    direction.divideScalar(length);
    if(Math.abs(direction.z)<.001)continue;
    const distance=(side*depth/2-ear.z)/direction.z;
    if(distance<=0||distance>=length)continue;
    const hit=scene.hit(ear,direction,distance+.08);
    if(!hit||Math.abs(hit.t-distance)>.08)continue;
    const point=ear.clone().addScaledVector(direction,hit.t-.035);
    const mat=acousticMaterial(hit.material);
    const a=scene.leg(ear,point),b=scene.leg(point,source);
    const gain=mat.reflect*a.transmission*b.transmission/(1+.095*length);
    if(gain>.018&&(!best||gain>best.gain))best={direction,length,gain,seconds:a.seconds+b.seconds,cutoff:Math.min(a.cutoff,b.cutoff,650+9500*(1-mat.damping))};
  }
  if(best)path.echoes.push(best);
}

// One deterministic stereo diffuse field per room, shared by simultaneous
// sounds. A short rise leaves room for the geometry-traced early reflections.
export function makeRoomImpulse(response,rate){
  const {t60,predelay}=response, start=Math.round(predelay*rate);
  const n=start+Math.ceil(rate*Math.min(4.5,Math.max(...t60)));
  const decay=t60.map(s=>Math.exp(-Math.log(1000)/(rate*s)));
  const low=1-Math.exp(-2*Math.PI*380/rate),high=1-Math.exp(-2*Math.PI*2900/rate);
  return [31327,83149].map(seed=>{
    const noise=noiseGenerator(seed), samples=new Float32Array(n);
    let bass=0,bass2=0,treble=0,treble2=0,a=1,b=1,c=1,energy=0;
    const rise=Math.max(.012,predelay*.7)*rate,fade=Math.min(n-start,.02*rate);
    for(let i=start;i<n;i++){
      const x=noise();
      bass+=low*(x-bass);bass2+=low*(bass-bass2);
      treble+=high*(x-treble);treble2+=high*(treble-treble2);
      const top=x-2*treble+treble2,mid=x-bass2-top;
      const onset=Math.min(1,(i-start)/rise),end=Math.min(1,(n-1-i)/fade);
      const v=(bass2*a+mid*b+top*c)*onset*end;
      samples[i]=v;energy+=v*v;a*=decay[0];b*=decay[1];c*=decay[2];
    }
    const scale=1/Math.sqrt(Math.max(.000001,energy));
    for(let i=start;i<n;i++)samples[i]*=scale;
    return samples;
  });
}

function convolver(ctx,bus,response){
  const channels=makeRoomImpulse(response,ctx.sampleRate);
  const buffer=ctx.createBuffer(2,channels[0].length,ctx.sampleRate);
  channels.forEach((ch,i)=>buffer.copyToChannel(ch,i));
  const input=ctx.createConvolver();
  input.normalize=false;input.buffer=buffer;
  const output=ctx.createGain();output.gain.value=0;input.connect(output).connect(bus);
  return {input,output};
}

export function createRoomReverb(ctx,bus,response){
  const {input,output}=convolver(ctx,bus,response);
  return {input,sendLevel:source=>response.gain*interiorWeight(source,response.size),
    listen(ear,enabled=true){output.gain.setTargetAtTime(enabled?interiorWeight(ear,response.size):0,ctx.currentTime,.03);},
    dispose(){input.disconnect();output.disconnect();}};
}

// All voices keep their send while the listener moves. Keep at most two
// kernels during a crossfade, and release both after the listener goes out.
export class LocalReverb{
  constructor(ctx,bus){
    this.ctx=ctx;this.bus=bus;this.input=ctx.createGain();
  }
  sendLevel(){return 1;}
  release(slot){
    if(!slot)return;
    this.input.disconnect(slot.input);slot.input.disconnect();slot.output.disconnect();
  }
  update(scene,ear,enabled){
    const now=this.ctx.currentTime;
    if(this.old&&now>=this.until){this.release(this.old);this.old=null;}
    const r=enabled&&localResponse(scene,ear);
    const last=this.current?.response;
    const changed=r&&(!last||r.t60.some((t,i)=>Math.abs(t-last.t60[i])>.15*last.t60[i])||
      Math.abs(r.predelay-last.predelay)>.008);
    if(!r||changed&&(!this.old||!this.current)){
      if(this.current){
        this.release(this.old);this.old=this.current;this.current=null;
        this.old.output.gain.setTargetAtTime(0,now,.05);this.until=now+.3;
      }
      if(!r)return;
      this.current={...convolver(this.ctx,this.bus,r),response:r};
      this.input.connect(this.current.input);
    }
    if(this.current)this.current.output.gain.setTargetAtTime(r.gain,now,.05);
  }
  dispose(){
    this.release(this.old);this.release(this.current);this.old=this.current=null;
  }
}

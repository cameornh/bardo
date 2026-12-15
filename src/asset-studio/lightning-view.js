import {Vector3} from 'three';
import {exposure,channelTransmission} from './lightning-discharge.js';

// This is a read-only shutter. Scrubbing cannot emit sound, start a fire,
// change the charge reservoir or advance the underlying storm.
export function visibleChannels(weather){
 const {preview,last}=weather.storm;
 if(preview==null||!last)return weather.bolts;
 const from=Math.max(0,preview-.001),age=preview+.001;
 return [{...last,from,age,currentEnvelope:exposure(last,from,age)}];
}

export function prepareStormView(view){
 const w=view.garden.weather,eye=view.camera.position;
 const frame=w.storm.frame??={direction:new Vector3(0,1,0),ends:[new Vector3(),new Vector3()],lamp:{object:{visible:false}}};
 frame.light=0;frame.foot=null;frame.bolts=visibleChannels(w);
 let best=0;
 for(const bolt of frame.bolts){
  const cloud=bolt.kind==='cloud';
  const center=cloud?bolt.segments[bolt.trunk>>1].b:
   bolt.segments.find(s=>s.b.y<=bolt.cloudBase)?.b??bolt.start;
  const range=eye.distanceTo(center),f=bolt.currentEnvelope??0;
  // Multiple scattering makes an embedded source visible even if no
  // individual segment survives direct extinction through the cloud.
  const light=f*(cloud ? 1.1 : .72)/(1+(range/5400)**2)*Math.exp(-.16*range/w.visibilityM);
  if(light>frame.light){
   frame.light=Math.min(1,light);
   frame.direction.subVectors(center,eye).normalize();
   // Spread the sheet along the actual buried channel. For a ground
   // flash, stop at cloud base rather than carrying the glow to its foot.
   frame.ends[0].subVectors(bolt.segments[Math.floor(.14*bolt.trunk)].b,eye).normalize();
   frame.ends[1].subVectors(cloud?bolt.segments[Math.floor(.86*bolt.trunk)].b:center,eye).normalize();
  }
  if(cloud)continue;
  const score=f/(1+eye.distanceToSquared(bolt.end)/90000);
  if(score>best){frame.foot=bolt;best=score;}
 }
 const water=view.oceanView.uniforms;
 water.strikeFoot.value.w=0;
 const b=frame.foot;
 if(!b)return frame;
 const {x,y,z}=b.end;
 const intensity=Math.min(1.5,b.currentEnvelope);
 water.strikeFoot.value.set(x,y,z,intensity*channelTransmission(b,b.end,eye,w));
 // Approximate the lowest luminous channel with a short down-facing
 // source. Its cone fits one shadow atlas face, even during restrikes.
 if(eye.distanceToSquared(b.end)<120**2&&intensity>.025){
  const pos=frame.position??=new Vector3();
  pos.lerpVectors(b.end,b.segments[b.trunk-3].a,.6);
  pos.y=y+13;
  frame.power=.25*intensity;
 }else frame.foot=null;
 return frame;
}

export function writeChannelSegments(frame,weather,eye,starts,ends,styles){
 let n=0;
 for(const b of frame.bolts){
  for(const s of b.segments){
   const f=exposure(b,b.from,b.age,s);
   if(f<.004)continue;
   const strength=f*channelTransmission(b,s.b,eye,weather);
   if(strength<.002)continue;
   const i=n*3;
   starts[i]=s.a.x;starts[i+1]=s.a.y;starts[i+2]=s.a.z;
   ends[i]=s.b.x;ends[i+1]=s.b.y;ends[i+2]=s.b.z;
   styles[2*n]=.024*(s.taper??1);
   styles[2*n+1]=strength*(s.taper??1);
   if(++n>=styles.length/2)return n;
  }
 }
 return n;
}

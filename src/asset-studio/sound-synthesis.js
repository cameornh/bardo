// Source signals are built in memory. All frequencies are Hz and durations are seconds.
const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
const tau=2*Math.PI;
export function acousticMaterial(m={}){
 const density=m.density??1700, porous=clamp(m.porosity??.12,0,1);
 const waveSpeed=Math.sqrt(Math.max(100,m.youngModulus??1e8)/Math.max(1,density));
 const hard=clamp((Math.log2(1+waveSpeed)-4)/8,0,1);
 const ring=clamp((.52*hard+.55*(m.metallic??0)+.16*(m.restitution??.15))*(1-porous),0,1);
 return {density,hard,ring,reflect:clamp(.15+.76*hard+.12*(m.metallic??0)-.48*porous,.06,.93),
  damping:clamp(.2+.68*porous+.14*(1-hard),.08,.94)};
}

export function noiseGenerator(seed){
 let state=seed>>>0||1;
 return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/2147483648-1;};
}
export const birdSounds=new Set(['laughing-gull','royal-tern','sanderling']);
const birdPhrases={
 'laughing-gull':[[0,.20,830,1640],[.23,.16,960,1780],[.42,.19,880,1490],[.65,.22,700,1170]],
 'royal-tern':[[0,.25,1560,2480],[.31,.18,1310,2130]],
 'sanderling':[[0,.065,2670,3630],[.12,.081,2850,3990]]
};

export function synthesize(kind,material={},size=.4,seed=1,rate=24000){
 const random=noiseGenerator(seed), {hard,ring}=acousticMaterial(material);
 const bird=birdPhrases[kind], splash=kind==='splash'||kind==='breaker', brush=kind==='scrape'||kind==='release';
 const duration=bird?bird.at(-1)[0]+bird.at(-1)[1]:splash?(kind==='breaker'?.94:.49):brush?.15:kind==='crackle'?.10:.19+ring*.94;
 const out=new Float32Array(Math.ceil(duration*rate));
 const variance=1+.075*random();
 const fundamental=clamp((135+220*hard)*variance/Math.sqrt(clamp(size,.04,5)),75,1500);
 const modes=[1,1.61,2.68,4.13].map((ratio,i)=>{
  const w=tau*Math.min(rate*.43,fundamental*ratio)/rate;
  const decay=Math.exp(-1/(rate*(.023+ring*ring*.25)/(1+i*.36)));
  return {a:2*Math.cos(w)*decay,b:decay*decay,previous:0,current:Math.sin(w)*decay/(1+i*.8)};
 });
 let low=0,mid=0,slow=0,phase=0,grain=0,chirp=0,chirpFreq=0,interval=0,birdIndex=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,white=random();
  low+=.085*(white-low);mid+=(.22+.35*hard)*(white-mid);slow+=.013*(white-slow);
  let value=0;
  if(bird){
   if(birdIndex+1<bird.length&&t>=bird[birdIndex+1][0])birdIndex++;
   const [on,length,f0,f1]=bird[birdIndex],u=(t-on)/length;
   if(u>=0&&u<1){
    const arch=Math.sin(Math.PI*u),frequency=(f0+(f1-f0)*arch-.17*f0*u)*variance;
    phase+=tau*frequency*(1+.016*Math.sin(t*97))/rate;
    const rasp=kind==='sanderling'?.04:.19;
    value=arch**1.5*(.54*Math.sin(phase+rasp*Math.sin(phase*2.07))+.16*Math.sin(2*phase)+rasp*mid)
     *(.91+.09*Math.sin(t*(kind==='royal-tern'?690:310)));
   }
  }else if(splash){
   const attack=kind==='breaker'?.075:.011;
   const env=(1-Math.exp(-t/attack))*Math.exp(-t/(duration*.23));
   if(--interval<=0){
    interval=rate*(.012+.045*(random()+1));chirpFreq=(500+670*(1+random()))*variance;
    chirp=1;phase=0;
   }
   phase+=tau*chirpFreq/rate;chirpFreq*=1.0005;chirp*=.990;
   value=env*(1.6*low+.65*(mid-low)+.18*chirp*Math.sin(phase));
  }else if(kind==='crackle'){
   const ember=Math.exp(-t/.006)+.43*Math.exp(-Math.abs(t-.029)/.002)+.22*Math.exp(-Math.abs(t-.054)/.003);
   value=ember*(mid+.55*(white-low));
  }else if(brush){
   if(--interval<=0){interval=rate*(.005+.009*(random()+1));grain=1;}
   grain*=.987;
   value=Math.sin(Math.PI*t/duration)**1.3*(.45+.55*grain)*(kind==='release'?low*1.5:1.4*mid-.95*low);
  }else{
   let tone=0;
   for(const m of modes){tone+=m.current;const next=m.a*m.current-m.b*m.previous;m.previous=m.current;m.current=next;}
   value=(.11+.18*ring)*tone+.97*(low+hard*.6*(mid-low))*Math.exp(-t/(.014+.03*(1-hard)))
    +slow*.62*Math.exp(-t/.047);
  }
  out[i]=Math.tanh(value)*Math.min(1,i/(rate*.0015),(out.length-1-i)/(rate*.009));
 }
 return out;
}

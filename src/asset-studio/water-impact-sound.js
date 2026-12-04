const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const tau=2*Math.PI;

// Diameter is the width of water displaced at the surface, in metres.
// Contact noise, cavity closure and individual bubble oscillations have
// different clocks. Returning parcels already have their own flight times.
export function waterImpactSignal(type,underwater,diameter,speed,viscosity,random,rate){
 const width=clamp(diameter,.012,5),velocity=clamp(speed,.08,18);
 const gravityTime=Math.sqrt(width/9.81),froude=velocity/Math.sqrt(9.81*width);
 const mobility=1/(1+.65*Math.log1p(Math.max(0,viscosity)));
 const entrainment=mobility*(-Math.expm1(-.52*froude*froude));
 const entry=type==='entry',jet=type==='impulse',returning=type==='return';
 const contact=clamp(width/velocity*(jet ? .44 : .14),.004,jet ? .12 : .048);
 const closure=clamp(gravityTime*(entry ? .44 : jet ? .69 : .25)*(.95+.12*random()),.013,.37);
 const tail=clamp(gravityTime*(jet ? .85 : entry ? .60 : .49),.018,.32);
 const output=new Float32Array(Math.ceil(rate*(closure+tail*3+.035)));
 const bright=1-Math.exp(-tau*Math.min(rate*.4,(1900+530*velocity)*mobility)/rate);
 const body=1-Math.exp(-tau*clamp(85/Math.sqrt(width),60,550)/rate);
 const slapAttack=Math.exp(-1/(rate*contact*(jet ? .45 : .12))),slapDecay=Math.exp(-1/(rate*contact));
 const washAttack=Math.exp(-1/(rate*tail*.29)),washDecay=Math.exp(-1/(rate*tail));
 let low=0,high=0,slapOnset=1,slapTail=1,washOnset=1,washTail=1;
 for(let i=0;i<output.length;i++){
  const n=random();
  low+=body*(n-low);high+=bright*(n-high);
  const hit=(1-slapOnset)*slapTail*(returning ? .19 : 1),wash=(1-washOnset)*washTail;
  slapOnset*=slapAttack;slapTail*=slapDecay;washOnset*=washAttack;washTail*=washDecay;
  output[i]=underwater?low*(hit*1.35+wash*.66*entrainment):
   hit*((high-low)*(jet ? .41 : .84)+low*1.8)+wash*entrainment*((high-low)*(jet ? .68 : .39)+low*.9);
 }

 // A larger air pocket rings lower. Use a damped oscillator for only
 // the few cycles that contribute, including overlapping smaller bubbles.
 function bubble(onset,radius,gain){
  const frequency=clamp(3.26/radius,50,rate*.38);
  const omega=tau*frequency/rate,decay=Math.exp(-frequency/(rate*(2.1+2.3*mobility)));
  const a=2*decay*Math.cos(omega),b=decay*decay;
  let previous=0,current=Math.sin(omega)*gain;
  const start=Math.round(onset*rate),end=Math.min(output.length,start+Math.ceil(26*rate/frequency));
  for(let i=start;i<end;i++){
   output[i]+=current;
   const next=a*current-b*previous;previous=current;current=next;
  }
 }
 const cavityRadius=clamp(width*(entry ? .069 : jet ? .025 : .050)*(.78+.20*random())*(.48+.52*entrainment),.0005,.064);
 bubble(closure,cavityRadius,entrainment*(underwater ? .78 : .30)*(entry ? 1 : jet ? .31 : .075));
 const count=Math.round(2+entrainment*Math.min(19,4+7*Math.sqrt(width))*(jet?1.4:1));
 for(let i=0;i<count;i++){
  const u=(i+.5+.48*random())/count;
  const radius=cavityRadius*(.045+.28*(1-u))*(1+.5*random());
  bubble(closure+tail*2.3*u,radius,(underwater ? .38 : .17)*entrainment*(1-u)*(.72+.25*random())*(returning ? .30 : 1));
 }
 for(let i=0;i<output.length;i++)
  output[i]=Math.tanh(output[i])*(returning ? .52 : 1)*Math.min(1,i/(rate*.0008),(output.length-1-i)/(rate*.014));
 return output;
}

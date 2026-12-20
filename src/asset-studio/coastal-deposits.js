import {landingDrive} from './coastal-origins.js';

// A representative swash catchment. One unit is the hydrated mass of
// its reference layer, scaled by the receiving area at materialization.
// This is a non-food matrix balance. Filtered meals and algal tissue
// drive conversion of a separate dissolved supply, never re-credit food.
const exchange=.12;
const empty=()=>({precursor:0,drift:0,bed:0,loss:0,opening:0,inflow:0,produced:0,
 landed:0,exported:0,decayed:0,washed:0});

export function production(f,filtered,algae){
 return {'shell-glue':Math.max(0,filtered)/.052,
  'slick-film':Math.max(0,algae-.02)*f.marineLight/.46};
}

// Integrate dM/dt = input - k M at constant rates. Only actual
// withdrawals pass downstream. The fixed point is independent of dt.
function after(m,input,k,h){
 return m+(input/k-m)*(-Math.expm1(-k*h));
}

function rates(f,activity){
 const shore=landingDrive(f),stir=Math.max(0,f.waveEnergy);
 const convert=.24*activity/(1+activity);
 const land=.18*shore,escape=.07+.13*(1-shore);
 const decay=.024*f.waterTempFactor,wash=.014*stir*stir;
 return {convert,land,escape,decay,wash};
}

export function openCatchment(f,activity){
 const {convert,land,escape,decay,wash}=rates(f,activity);
 const s=empty();
 s.precursor=exchange/(exchange+convert);
 s.drift=s.precursor*convert/(land+escape);
 s.bed=s.drift*land/(decay+wash);
 s.opening=s.precursor+s.drift+s.bed;
 return s;
}

export function advanceCatchment(s,h,f,activity){
 if(!(h>0))return;
 const {convert,land,escape,decay,wash}=rates(f,activity);
 const p=after(s.precursor,exchange,exchange+convert,h);
 const out=s.precursor+exchange*h-p,release=out*convert/(exchange+convert);
 const d=after(s.drift,release/h,land+escape,h);
 const moved=s.drift+release-d,arrived=moved*land/(land+escape);
 const b=after(s.bed,arrived/h,decay+wash,h);
 const removed=s.bed+arrived-b,broken=removed*decay/(decay+wash);
 s.inflow+=exchange*h;
 s.produced+=release;
 s.landed+=arrived;
 s.exported+=out-release+moved-arrived;
 s.decayed+=broken;
 s.washed+=removed-broken;
 // Integral of the fractional loss. A cleared or partly stripped site
 // can skip arbitrary intervals and recover exactly the same new layer.
 s.loss+=(decay+wash)*h;
 s.precursor=p;s.drift=d;s.bed=b;
}

export function stockError(s){
 return s.opening+s.inflow-s.precursor-s.drift-s.bed-s.exported-s.decayed-s.washed;
}

export function startDeposits(f,activity){
 const stock={};
 for(const id in activity){
  stock[id]=openCatchment(f,activity[id]);
 }
 // A stranded carcass has no inlet. The decay integral also dates
 // discrete arrivals, including those not yet seen by the renderer.
 stock['wrack-gel']={loss:0};
 return stock;
}

export function rebaseDeposits(stock){
 for(const s of Object.values(stock)){
  if(s.bed==null){s.loss=0;continue;}
  const {precursor,drift,bed}=s;
  Object.assign(s,empty(),{precursor,drift,bed,opening:precursor+drift+bed});
 }
}

export function advanceDeposits(stock,h,f,filtered,algae){
 const activity=production(f,filtered,algae);
 for(const id in activity)advanceCatchment(stock[id],h,f,activity[id]);
 const {decay,wash}=rates(f,0);
 stock['wrack-gel'].loss+=h*(decay+wash);
}

export function remaining(layer,stock){
 const s=stock?.[layer.id];
 if(!s)return layer.share??1;
 const survival=Math.exp(Math.min(0,(layer.loss??0)-s.loss));
 return s.bed==null?(layer.share??1)*survival:Math.max(0,s.bed-(layer.cleared??0)*survival);
}

import {workSound} from './sound-work.js';

// A contact patch in metres, the compliance of its pad, and the fraction
// of the step spent rolling the load from heel to toe.
export const walkingFoot={width:.095,pad:.84,roll:.84};
export function rigFoot(animal){
 const bodyWidth=animal.width??animal.len*.3;
 if(animal.crabRig)return {width:Math.max(.001,bodyWidth*.028),pad:.07,roll:.04};
 const spread=Math.min(1,(animal.wingSpan??animal.len)/(3*animal.len));
 return {width:Math.max(.003,bodyWidth*(.1+.21*spread)),pad:.36+.22*spread,roll:.24};
}

export function footContact(point,material,foot,movingMass,strikeSpeed){
 const energy=.5*movingMass*strikeSpeed**2;
 const event=workSound('footfall',point,material,undefined,foot.width,energy,strikeSpeed);
 if(!event)return null;
 // A tiny tip moves very little air even when it strikes rapidly. Keep the
 // microscopic contacts audible up close without raising the entire beach.
 event.level*=Math.min(1,.11+2.8*Math.sqrt(foot.width));
 event.foot=foot;
 return event;
}

export function footSignal(response,width,foot,speed,noise,rate){
 const {pad,roll}=foot,{grain,contact}=response;
 const pace=Math.max(.6,Math.min(1.45,Math.sqrt(speed)));
 const settle=(.012+.21*Math.sqrt(width)*(.35+pad)+.018*grain)/pace;
 const toeDelay=settle*roll*(1.12+.14*noise()),duration=settle*3.8+toeDelay;
 const out=new Float32Array(Math.ceil(duration*rate));
 const alpha=hz=>1-Math.exp(-2*Math.PI*Math.min(hz,rate*.43)/rate);
 const bodyCut=alpha((32+13/Math.sqrt(width))*(.8+.6*contact));
 const gritCut=alpha((650+170/Math.sqrt(width))*(.7+grain+.7*contact));
 const attack=.0012+.004*pad+.05*settle;
 let body=0,grit=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,x=noise();
  body+=bodyCut*(x-body);grit+=gritCut*(x-grit);
  const heel=(1-Math.exp(-t/attack))*Math.exp(-3.3*t/settle);
  const u=Math.max(0,(t-toeDelay)/settle),push=u*Math.exp(1-2*u);
  const dust=(.14+.86*grain)*(.66*heel+(.32+roll)*push);
  const tip=heel*(1-pad)*(.12+.58*contact);
  out[i]=(3.6*pad*body*(heel+.7*roll*push)+(grit-body)*dust+(x-grit)*tip)
   *Math.min(1,(out.length-i-1)/(.005*rate));
 }
 return out;
}

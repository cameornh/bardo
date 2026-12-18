// Single well-mixed cubic metre. Rectangles on a vertical face are solid
// panels in metres, including overlapping shutters. Nothing else leaks.
import {Vector3} from 'three';
import {AIR_CAPACITY,AIR_OXYGEN,MaterialAir,ROOM,saturation} from '../../asset-studio/material-air.js';
import {surfaceState,heat,react} from '../../asset-studio/material-reactions.js';
import {FireDynamics} from '../../asset-studio/fire-dynamics.js';
import {seedLibrary} from '../../asset-studio/model.js';

const materials=seedLibrary().materials;
const material=id=>materials.find(m=>m.id===id);
const clip=x=>Math.max(0,Math.min(1,x));

export function openBands(panels){
  const cuts=[...new Set([0,1,...panels.flatMap(p=>[clip(p.y),clip(p.y+p.h)])])].sort((a,b)=>a-b);
  const bands=[];
  for(let i=1;i<cuts.length;i++){
    const lo=cuts[i-1],hi=cuts[i],mid=(lo+hi)/2;
    const walls=panels.filter(p=>p.y<=mid&&p.y+p.h>=mid).sort((a,b)=>a.x-b.x);
    let width=1,end=0;
    for(const p of walls){
      const right=clip(p.x+p.w);
      width-=Math.max(0,right-Math.max(end,clip(p.x)));
      end=Math.max(end,right);
    }
    if(width>1e-10)bands.push({lo,hi,width});
  }
  return bands;
}

// Integrate the orifice speed over the opening on each side of the neutral
// height. Balance inlet and exhaust volume (constant-density transport).
export function draft(bands,inside,outside){
  if(!bands.length||inside===outside)return {flow:0,neutral:null};
  const k=.62*(2/3)*Math.sqrt(2*9.81*Math.abs(inside-outside)/Math.max(inside,outside));
  const power=h=>h>0?h*Math.sqrt(h):0;
  let a=0,b=1,below,above,neutral;
  for(let i=0;i<32;i++){
    neutral=(a+b)/2;below=above=0;
    for(const {lo,hi,width} of bands){
      below+=width*(power(neutral-lo)-power(neutral-hi));
      above+=width*(power(hi-neutral)-power(lo-neutral));
    }
    if(below>above)b=neutral;
    else a=neutral;
  }
  return {flow:k*Math.min(below,above),neutral};
}

export function shutters(low,high){
  return [{x:0,y:low,w:1,h:1-high-low}];
}

// The sample shares the studio's latent heat plateaus. Escaped steam carries
// its enthalpy into the vapour inventory. No pressure work in this probe.
export class WaterSample {
  constructor(kg=.25){
    this.state=surfaceState(material('water'),'sample',new Vector3(.5,.5,.5),.08,kg);
    this.initial=kg;this.steamKg=0;this.inputJ=0;
  }
  apply(joules,dt){
    const s=this.state;
    if(!s.mass)return 0;
    const limit=(s.material.boilingPoint*s.material.heatCapacity+s.material.latentHeat+2.26e6-s.h)*s.mass;
    const q=Math.max((50*s.material.heatCapacity-s.h)*s.mass,Math.min(joules,limit));
    this.inputJ+=q;heat(s,q,dt);
    if(s.gas>0){
      const released=s.gas*s.mass;
      this.steamKg+=released;
      s.mass-=released;s.bulkWater=s.mass;
      s.h=s.material.boilingPoint*s.material.heatCapacity+s.material.latentHeat;
      s.t=s.material.boilingPoint;s.gas=0;s.melt=1;
      if(s.mass<1e-10){this.steamKg=this.initial;s.mass=s.bulkWater=0;}
    }
    return q;
  }
  get iceKg(){return this.state.mass*(1-this.state.melt);}
}

export class Chamber{
  constructor({panels=[],ambient=ROOM,moisture=0,ignitionJ=120000,stock=material('wood'),mass=.4}={}){
    this.air=new MaterialAir();
    this.air.temperature=ambient;
    this.air.humidity=.4;
    this.cell=this.air.cell(0,0,0,true);
    this.fire=new FireDynamics(this);
    this.fuel=surfaceState(stock,'stock',new Vector3(.5,.1,.5),.22,mass);
    this.fuel.water=mass*moisture;
    heat(this.fuel,ignitionJ);
    this.sample=new WaterSample();
    this.wallK=ambient;
    this.time=this.flow=this.ventJ=this.ventOxygen=this.heatLoss=this.exhaustKg=0;
    this.neutral=null;
    this.setPanels(panels);
  }
  setAmbient(kelvin){
    // Changing the exterior cannot instantly warm, cool or humidify
    // trapped air. Move its departures to the new reservoir reference.
    this.cell.heat+=AIR_CAPACITY*(this.air.temperature-kelvin);
    this.cell.water+=this.air.humidity*(saturation(this.air.temperature)-saturation(kelvin));
    this.air.temperature=kelvin;
  }
  setPanels(panels){
    this.bands=openBands(panels);
    this.openArea=this.bands.reduce((a,b)=>a+(b.hi-b.lo)*b.width,0);
  }
  get gasK(){return this.air.temperature+this.cell.heat/AIR_CAPACITY;}
  get oxygen(){return (AIR_OXYGEN-this.cell.oxygenUsed)/AIR_OXYGEN;}
  step(){
    const dt=.125,c=this.cell,ambient=this.air.temperature;
    this.fire.flux.length=0;
    react(this.fuel,this.air,c,dt,0,this.fire);
    // Plume heats the gas. Radiation hits the sample or enclosure or escapes
    // in proportion to exposed area. No free ambient refresh inside walls.
    let radiant=0;
    for(const f of this.fire.flux){c.heat+=f.plume;radiant+=f.radiant;}
    const direct=radiant*.08;
    const escaped=(radiant-direct)*this.openArea/6;
    const wallCapacity=18000;
    const exchange=(this.gasK-this.wallK)*(6-this.openArea)*12*dt;
    c.heat-=exchange;
    const loss=(this.wallK-ambient)*18*dt;
    this.wallK+=(exchange+radiant-direct-escaped-loss)/wallCapacity;
    this.heatLoss+=escaped+loss;
    const sample=this.sample,old=sample.steamKg;
    const contact=(this.gasK-sample.state.t)*Math.min(4*dt,.25*sample.state.mass*sample.state.material.heatCapacity);
    c.heat+=direct-sample.apply(contact+direct,dt);
    c.water+=sample.steamKg-old;
    const {flow,neutral}=draft(this.bands,this.gasK,ambient);
    this.flow=flow;this.neutral=neutral;
    const exchanged=-Math.expm1(-flow*dt);
    this.ventOxygen+=exchanged*c.oxygenUsed;
    this.ventJ+=exchanged*c.heat;
    this.exhaustKg+=exchanged*(c.smoke+c.vapour);
    for(const k of ['oxygenUsed','heat','water','smoke','vapour'])c[k]*=1-exchanged;
    this.time+=dt;
  }
}

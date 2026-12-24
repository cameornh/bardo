import {AIR_CAPACITY,AIR_OXYGEN,ROOM} from '../asset-studio/material-air.js';
import {CurrentGrid} from '../asset-studio/current-grid.js';
import {GasTransport,buoyancy,dryAir} from '../asset-studio/gas-transport.js';
import {reference,fuelJ,oxygenRatio,sootYield} from './reaction.js';

export const stepTime=1/48;
export const sum=(grid,q)=>{
 let total=0;for(const k of grid.cells)total+=q[k];
 return total;
};

// A cutaway of a burner chamber. The transparent front and back are
// impermeable. Placing a different obstruction starts a fresh inventory.
export class FireBox{
 constructor({obstacle='shelf',wind=.10,vent=2/3,feed=.003,lit=true}={}){
  const g=this.grid=new CurrentGrid(26,26,6,.05,dryAir,{open:[true,true,false]});
  this.obstacle=obstacle;
  this.setAir(wind,vent);
  const field=()=>new Float64Array(g.p.length);
  this.fuel=field();this.oxygen=field();this.smoke=field();this.products=field();
  this.energy=field();this.power=field();this.area=field();
  this.changes=new Float64Array(g.p.length*2);
  this.capacity=AIR_CAPACITY*g.h**3;
  this.initialOxygen=AIR_OXYGEN*g.h**3;
  this.transport=new GasTransport(g,[this.fuel,this.oxygen,this.energy,this.smoke,this.products],[0,this.initialOxygen]);
  for(const k of g.cells)this.oxygen[k]=this.initialOxygen;
  this.areas();
  this.ports=[];
  // Equal pressure drops at the burner holes, weighted by their areas.
  let total=0;
  for(let z=1;z<=4;z++)for(let x=9;x<=16;x++){
   const area=.7+.3*Math.sin(7.14*x+3.13*z);
   total+=area;this.ports.push({k:g.index(x,1,z),area});
  }
  for(const p of this.ports)p.weight=p.area/total;
  this.feed=feed;this.stock=.45;this.time=0;this.powerW=0;
  this.budget={supplied:0,reacted:0,oxygen:0,igniter:0,lostJ:0,net:new Float64Array(5)};
  if(lit)this.ignite();
 }
 setAir(wind,vent){
  const g=this.grid;
  const gap=Math.round(vent*12),unchanged=gap===this.gap&&(wind===this.wind||gap===0);
  this.wind=wind;this.vent=vent;this.gap=gap;
  if(unchanged)return;
  g.configure((x,y,z)=>{
   if(!y&&x>=8&&x<=17&&z>=1&&z<=4)return true;
   if(this.obstacle==='shelf')return y>=10&&y<12&&x>=6&&x<20;
   if(this.obstacle==='flue')return (x===6||x===19)&&y>=5&&y<20;
   return false;
  },[gap?wind:0,0,0],{translate:false,aperture:(x,y,z,a,sign)=>
   a===0?y<gap:(a===1&&sign>0&&Math.abs(x-12.5)<gap)});
  // Open faces have no wall heat transfer.
  if(this.area)this.areas();
 }
 areas(){
  const g=this.grid;
  this.area.fill(0);
  for(const k of g.cells)for(const d of g.stride)this.area[k]+=g.h*g.h*(2-g.fluid[k+d]-g.fluid[k-d]);
  for(const b of g.sides)if(b.open)this.area[b.k]-=g.h**2;
 }
 ignite(){
  for(const {k} of this.ports){
   const energy=Math.max(0,(1150-ROOM)*this.capacity-this.energy[k]);
   this.budget.igniter+=energy;this.energy[k]+=energy;
  }
 }
 step(dt=stepTime,gpu=null){
  const {budget}=this;
  const supply=Math.min(this.feed*dt,this.stock);
  this.stock-=supply;budget.supplied+=supply;
  for(const {k,weight} of this.ports)this.fuel[k]+=weight*supply;
  // If asynchronous compute fails, the reaction has not been applied.
  // Complete this same tick exactly once on the CPU.
  if(gpu)return gpu.solve(this,dt).then(q=>this.finish(dt,q),error=>{
   this.finish(dt,reference(this,dt));throw error;
  });
  this.finish(dt,reference(this,dt));
 }
 finish(dt,q){
  const {grid:g,budget,capacity,power}=this;
  this.powerW=0;
  for(const k of g.cells){
   const amount=Math.max(0,Math.min(this.fuel[k],q[2*k],this.oxygen[k]/(oxygenRatio*(1-sootYield))));
   const soot=amount*sootYield,burn=amount-soot,O2=burn*oxygenRatio;
   const loss=Math.min(this.energy[k],Math.max(0,q[2*k+1]));
   this.fuel[k]-=amount;this.smoke[k]+=soot;this.oxygen[k]-=O2;this.products[k]+=burn+O2;
   this.energy[k]+=burn*fuelJ-loss;
   this.powerW+=power[k]=burn*fuelJ/dt;
   budget.reacted+=amount;budget.oxygen+=O2;budget.lostJ+=loss;
   g.accel[1][k]=buoyancy(ROOM+this.energy[k]/capacity,ROOM,9.81);
  }
  this.transport.advance(dt,13);
  for(let i=0;i<5;i++)budget.net[i]+=this.transport.net[i];
  this.time+=dt;
 }
 stats(){
  const {grid:g,energy,oxygen,initialOxygen}=this;
  let peak=0,weight=0,height=0,fast=0,hot=0;
  for(const k of g.cells){
   peak=Math.max(peak,energy[k]);weight+=energy[k];
   height+=energy[k]*(Math.floor(k/g.stride[1])%(g.shape[1]+2)-.5)*g.h;
   fast=Math.max(fast,Math.hypot(g.v[0][k],g.v[1][k],g.v[2][k]));
   if(energy[k]>this.capacity*500)hot++;
  }
  return {seconds:this.time,power:this.powerW,peakK:ROOM+peak/this.capacity,hot,fast,
   heatHeight:weight?height/weight:0,oxygen:sum(g,oxygen)/(initialOxygen*g.cells.length),
   smoke:sum(g,this.smoke),vapour:sum(g,this.fuel)};
 }
}

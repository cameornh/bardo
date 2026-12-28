// Transient dilation of the surface layer of dense sand. A contact opens
// space between grains. Water fills that space from a wider patch of film
// and returns as the bed relaxes. Never debit bulk moisture or ocean volume.
export const MAX_CONTACTS=16;
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=x=>sat(x)**2*(3-2*sat(x));
const film=.00042; // effective optical skin, m of water
const diffusion=.012; // m²/s, effective lateral redistribution

export class BedPores{
 constructor(sim){
  this.sim=sim;
  this.contacts=[];
 }
 press(x,z,radius,force){
  if(!(force>0&&radius>0))return;
  const {sandTerrain:bed,pondSea:sea,groundMaterial:m}=this.sim;
  if(!bed||!sea||m?.phase!=='granular')return;
  const surface=sea.height(x,z),ground=bed.height(x,z);
  if(surface-ground>.003)return;
  const column=this.sim.shore?.soil?.column(x,z,ground,surface);
  const depth=surface-(column?.bed??ground);
  if(depth>.003)return;
  const water=Math.max(sat(1+depth/.65),sea.pools?.get(x,z)?.wet??0,sea.pools?.saturation?.(x,z)??0,
   bed.base.landscape?.environment?.(x,z)?.moisture??0);
  // The film exchanges with the worked surface layer. Elsewhere use
  // the material and fresh relief estimate on the undisturbed bed.
  const r=Math.min(.42,Math.max(.016,radius));
  const porosity=column?.surfacePorosity??((m.porosity??.4)+.065*sat((bed.offset?.(x,z)??0)/r));
  const dense=smooth((.46-porosity)/.085);
  const pressure=force/(Math.PI*r*r);
  const shear=pressure/(pressure+12000);
  // Loose grains can first rearrange into smaller voids. Once the
  // available compaction is exhausted, further shear can dilate the bed.
  const collapse=.018*(1-dense)*pressure/(pressure+3600);
  const strain=.046*shear*(dense+(1-dense)*shear)-collapse;
  const thickness=Math.min(.095,r*.82);
  const open=strain*thickness;
  const wet=smooth((water-.46)/.5);
  const demand=(open>0?Math.max(0,open-Math.max(0,depth)):open)*wet;
  if(Math.abs(demand)<.00001)return;
  // A Gaussian of peak draw d integrates to pi*r²*d. Limit withdrawal to
  // available film, widening the catchment when the central film runs out.
  const volume=Math.PI*r*r*demand;
  const area=Math.max(1.6*r*r,Math.abs(volume)/(Math.PI*film));
  const list=this.contacts;
  const old=list.findIndex(p=>(x-p.x)**2+(z-p.z)**2<.25*r*r);
  if(old>=0){
   if(list[old].volume*volume>0&&Math.abs(list[old].volume)>Math.abs(volume))return;
   list.splice(old,1);
  }
  if(list.length===MAX_CONTACTS)list.shift();
  list.push({x,z,area,volume,age:0,decay:.29+4*r,draw:volume/(Math.PI*area*film)});
 }
 advance(dt){
  const list=this.contacts,sea=this.sim.pondSea;
  for(let i=list.length-1;i>=0;i--){
   const p=list[i];
   p.age+=dt;
   const bed=this.sim.sandTerrain;
   const depth=sea.height(p.x,p.z)-bed.height(p.x,p.z)+(bed.packing?.settlement(p.x,p.z)??0);
   if(depth>.003||p.age>6*p.decay){list.splice(i,1);continue;}
   p.area+=4*diffusion*dt;
   p.volume*=Math.exp(-dt/p.decay);
   p.draw=p.volume/(Math.PI*p.area*film);
  }
 }
 // Transient suction contributes to effective normal stress during slip.
 suction(x,z){
  let sum=0;
  for(const p of this.contacts){
   const d=((x-p.x)**2+(z-p.z)**2)/p.area;
   if(d<9)sum+=p.draw*Math.exp(-d);
  }
  return Math.max(-1,Math.min(1,sum));
 }
 pack(out){
  let i=0;
  for(const p of this.contacts){
   out[i++]=p.x;out[i++]=p.z;out[i++]=1/p.area;out[i++]=p.draw;
  }
  return this.contacts.length;
 }
}

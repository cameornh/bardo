// Bulk boundary-layer depth (km) and remnant convective ice (relative optical
// amount). Relaxation times are model choices in weather hours. We have no
// observed sounding, vertical velocity or ice-relative humidity at this site.
const unit=x=>Math.min(1,Math.max(0,x));
const relax=(old,target,hours,tau)=>old+(target-old)*-Math.expm1(-hours/tau);

export function advanceCloudLayers(prior,hours,{solarY,airC,seaC,onshoreMs,windMs,rain,regime}){
 if(prior&&hours<=0)return prior;
 const sun=unit(solarY),warmSea=unit((seaC-airC)/7);
 // Shallow maritime air warms less than air over land. Light opposing flow
 // can retain the breeze front near the coast. Strong synoptic flow weakens
 // this local contribution. The background seasonal cloud climatology stays.
 const convergence=sun*unit((airC-14)/12)*unit(1-Math.abs(onshoreMs+1)/10)*unit(1-windMs/18);
 const targetKm=.20+1.45*sun+.46*convergence+.64*warmSea;
 const deep=regime==='thunderstorm'||regime==='tropical-storm'||regime==='hurricane'||regime==='cold-front';
 const iceTarget=deep?unit((rain-.24)/.65):0;
 const dt=Math.max(0,hours);
 return {
  mixedKm:prior?relax(prior.mixedKm,targetKm,dt,targetKm>prior.mixedKm?1.15:.75):targetKm,
  ice:prior?relax(prior.ice,iceTarget,dt,iceTarget>prior.ice ? .4 : 2.2):iceTarget
 };
}

export function evolveCloudColumn(c,state,regime){
 if(!state)return c;
 const smooth=x=>{const t=unit(x);return t*t*(3-2*t);};
 // A thermal reaching its lifting condensation level can grow a cumulus.
 // A moist, stably stratified surface layer favours shallow sheet cloud.
 const reaches=smooth((state.mixedKm-c.base+.18)/.65);
 const stable=smooth((c.dewPoint-c.sst+.5)/3);
 const fair=regime==='fair'||regime==='fog';
 if(fair){
  const lift=(2*reaches-1)*(1-stable);
  c.convective=unit(c.convective+.13*lift-.22*stable);
  c.depth*=1+.16*lift-.24*stable;
  c.middleHeight=Math.max(c.middleHeight,c.base+c.depth+.35);
  c.iceHeight=Math.max(c.iceHeight,c.middleHeight+2.7);
  // Repartition the existing sky. A completely clear or overcast station
  // remains so, and even favourable thermals do not guarantee clouds.
  c.cover=unit(c.cover+c.cover*(1-c.cover)*(.17*lift+.12*stable));
 }
 // Detrained ice can remain after the updraft and low clouds disappear.
 // Add to the existing ice veil in the clear fraction so cover stays bounded.
 const remnant=.38*state.ice*(1-c.iceCover);
 c.iceCover+=remnant;
 c.remnantIce=remnant;
 return c;
}

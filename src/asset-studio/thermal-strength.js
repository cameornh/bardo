// Fraction of a cross-section that can still carry the original load.
// A skin and a colder core are sampled separately. Sections whose geometry
// has already receded pass the remaining area to avoid losing it twice.
const unit=x=>Math.max(0,Math.min(1,x));
export function bondFraction(m,s,remaining=1,waterShare){
 if(!s)return 1;
 const solid=(1-unit(s.lost??0))*(1-unit(s.melt??0));
 if(!m.fuelEnergy)return solid;
 const intact=unit(((s.fuel??1)-(s.charFuel??0))/Math.max(1e-12,remaining));
 const base=m.initialTemperature??293.15;
 const rise=Math.max(0,(s.t??base)-base)/Math.max(1,(m.ignitionTemperature??600)-base);
 // Estimate the share of load taken by hydrated cells from their initial
 // water volume and stiffness, capped at 80 MPa for this soft phase.
 // A stiff grain framework carries more of the load in parallel.
 // Unloaded sections record the same ratio by dry mass.
 const moisture=s.water!=null&&s.mass>0?s.water/s.mass:s.moisture;
 const hydration=m.moisture>0&&moisture!=null?unit(moisture/m.moisture):1;
 const hydrated=unit((m.moisture??0)*(m.density??0)/1000);
 const share=waterShare??hydrated*unit(8e7/(m.youngModulus||8e7));
 return solid*intact*(1-share*(1-hydration))/(1+rise**4);
}

function retention(m,s,remaining){
 const bound=unit((s.strength??1)/Math.max(1e-12,remaining));
 return Math.min(bound,bondFraction(m,s,remaining));
}

export function soundFraction(material,site,remaining=1){
 if(!site)return 1;
 const skin=retention(material,site,remaining);
 if(!site.core)return skin;
 const core=site.core;
 return (skin*site.mass+retention(material,core,1)*core.mass)/(core.mass+site.mass);
}

// A hydrated outer layer would freely contract as it loses water. On a
// stiff backing that mismatch becomes a tensile load at the attachment.
// Only the missing volume is used, so draining free surface water has no
// effect. At rupture the caller retains the separated topology.
export function layerFails(m,s){
 if(!m.moisture||!(s.mass>0))return false;
 const missing=Math.max(0,m.moisture-s.water/s.mass);
 const shrink=1-Math.cbrt(1-unit(missing*m.density/1000));
 return shrink*m.youngModulus>=m.tensileStrength*bondFraction(m,s,1,1);
}

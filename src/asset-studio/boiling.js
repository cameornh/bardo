// Absolute pressure in Pa, temperature in K. IAPWS-IF97, region 4, eq. 31.
// The endpoints bound this two-phase model. No supercritical fluid solver.
export const ATM=101325;
export function waterSaturationK(pa){
 const b=Math.sqrt(Math.sqrt(Math.max(611.213,Math.min(22064000,pa))*1e-6));
 const e=b*b-17.073846940092*b+14.91510861353;
 const f=1167.0521452767*b*b+12020.82470247*b-4823.2657361591;
 const g=-724213.16703206*b*b-3232555.0322333*b+405113.40542057;
 const d=2*g/(-f-Math.sqrt(f*f-4*e*g));
 const n=650.17534844798;
 return .5*(n+d-Math.sqrt((n-d)**2+4*.23855557567849));
}

export function boilingPoint(m,pa,waterFraction=m.waterContent){
 if(m.waterContent>.5){
  // The reference elevation is authored for a solution at its initial
  // concentration. Solids stay behind. Limit the dissolved fraction once
  // excess salt/polymer precipitates out of the remaining solution.
  const elevation=m.boilingPoint-373.15;
  const ratio=m.waterContent>=1?1:Math.min(10,(1-waterFraction)*m.waterContent/
   Math.max(1e-8,waterFraction*(1-m.waterContent)));
  return waterSaturationK(pa)+elevation*ratio;
 }
 // Integrated Clausius-Clapeyron. For mixtures or melts lacking a vapour
 // curve use a Trouton estimate for the entropy of vaporisation (J/mol K).
 const entropy=m.vaporEntropy??88;
 return m.boilingPoint/Math.max(.25,1-8.314/entropy*Math.log(Math.max(1,pa)/ATM));
}

export function localPressure(surfacePa,height,head,density,gravity,airK){
 const air=surfacePa*Math.exp(-gravity*height/(287.05*airK));
 return air+Math.max(0,head)*density*gravity;
}

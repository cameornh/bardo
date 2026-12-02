// The small wind transport domain supplies the moving relief. Two smooth
// shears place it over the coast without a repeating world-space tile. Each
// shear preserves area and has an exact inverse for landing airborne grains.
// Inside the solver's source bed the mapping is the identity.
export const DRIFT_METRES=12;

function offset(p,phase){
 const d=p-Math.min(DRIFT_METRES,Math.max(0,p));
 if(d===0)return 0;
 const t=Math.min(1,Math.abs(d)/8);
 return t*t*(3-2*t)*(5.7*Math.sin(.139*d+phase)+2.45*Math.sin(.2357*d-1.7*phase));
}

export const driftOffsetX=z=>offset(z,.8);
export const driftOffsetZ=bedX=>offset(bedX,2.7);

export const coastalDriftGLSL=`
 float driftOffset(float p,float phase){
  float d=p-clamp(p,0.,${DRIFT_METRES.toFixed(1)});
  return smoothstep(0.,8.,abs(d))*(5.7*sin(.139*d+phase)+2.45*sin(.2357*d-1.7*phase));
 }
 vec2 coastalBedPoint(vec2 p){
  p.x+=driftOffset(p.y,.8);
  p.y+=driftOffset(p.x,2.7);
  return p;
 }
 vec2 coastalGrainPoint(vec2 p){
  p.y-=driftOffset(p.x,2.7);
  p.x-=driftOffset(p.y,.8);
  return p;
 }`;

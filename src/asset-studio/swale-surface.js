import {shoreExposure} from './ocean.js';
const sat=x=>Math.max(0,Math.min(1,x));
export function surfaceHabitat(bed,level,salt){
 return sat((level-bed-.003)/.032)*sat((.31-salt)/.14);
}

// A survey without the wave field still sees the sheltered tide used
// by the ocean at this distance inland.
export function tideAt(ctx,x,z){
 const d=ctx.land.shoreDistance?.(x,z);
 return (ctx.sea?.seaLevel??ctx.seaLevel)*(d==null?1:shoreExposure(d).tideFactor);
}
export function levelAt(ctx,x,z){
 return ctx.sea?.height?.(x,z)??tideAt(ctx,x,z);
}

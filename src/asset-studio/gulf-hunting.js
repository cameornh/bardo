import {fishHead} from './fish-form.js';
import {canHunt} from './coastal-diets.js';
import {obscured} from './animal-attention.js';
import {gulfPassages} from './gulf-cohorts.js';

function targetVisible(a,p,eye,ctx){
 if(!p.emerged||p.guild!==gulfPassages[a.guild].prey||p.outOfHabitat||p.visibility<=.05)return false;
 const bed=ctx.land.height(p.x,p.z),top=ctx.sea?.height?.(p.x,p.z)??ctx.seaLevel;
 return p.y>=bed&&p.y<top&&canHunt(a,p,ctx.ecology)&&!obscured(ctx.land,eye,p.x,p.y,p.z);
}

// Resolve visibility from the articulated head. An ambush from the bed
// has a height limit, while an open-water chase can follow a dive.
export function sightPrey(a,ctx,reach,ceiling=Infinity){
 const {eye}=fishHead(a);
 let prey;
 for(const p of ctx.nearList?.('forageFish',a)??ctx.forageFish??[]){
  const d=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
  if(d>=reach||p.y>ceiling||!targetVisible(a,p,eye,ctx))continue;
  prey=p;reach=d;
 }
 return prey;
}

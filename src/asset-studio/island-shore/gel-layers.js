import {remaining} from '../coastal-deposits.js';
import {addShare,solutes} from '../surface-film.js';
import {enthalpyAt,phaseState} from '../material-reactions.js';
import {gelSite,syncGel} from './contact-film.js';
import {gels} from './gels.js';

// Below this thickness the stock is still on the bed, but too thin
// to represent with a separate collider and graspable folds.
export const resolved=.0004;
const bodyMass=b=>b.invMass>0?1/b.invMass:0;

export function presentLayer(g,eco,stones){
 if(!g.deposit)return true;
 const b=stones?.body(g);
 return b?!b.dormant:g.deposit.h*remaining(g.deposit,eco?.gelStock)>=resolved;
}

// Remove a representative share of the current mixture. New material
// arrives at ambient temperature with its own solvent and solute loads.
// A coating transfer or evaporation between publications stays spent.
export function exchangeGel(b,survival,arrival){
 const kg=bodyMass(b),old=kg*survival,total=old+arrival;
 if(total===kg&&!arrival)return;
 const unitDepth=b.unitDepth??b.thickness/kg;
 const site=gelSite(b);
 if(b.bulkWater!=null||b.solutes||site){
  const m=gels[b.gel];
  const water=b.bulkWater??kg*m.waterContent;
  const c=b.solutes??=solutes(m,kg-water);
  addShare(c,c,survival-1);
  addShare(c,solutes(m,arrival*(1-m.waterContent)),1);
  b.bulkWater=water*survival+arrival*m.waterContent;
  if(site){
   const input=enthalpyAt(site.material,site.material.initialTemperature);
   site.h=total>0?(old*site.h+arrival*input)/total:input;
   site.mass=total;site.lost=0;site.bulkWater=b.bulkWater;
   site.originalMass=site.originalMass*survival+arrival;
   Object.assign(site,phaseState(site.material,site.h,site.boilK));
  }
 }
 b.invMass=total>0?1/total:0;b.thickness=total*unitDepth;b.rollRadius=.5*Math.sqrt(b.length*b.thickness);
 if(site&&total>0)syncGel(b,site);
 if(b.heatDamage)b.heatDamage*=total>0?old/total:0;
 b.dormant=b.thickness<resolved;
 b.revision++;
}

// Background beds use a single regional solution per inlet. Only
// materialized swash bodies retain a local departure from that solution.
// Nothing here is indexed by the renderer's set of visible tiles.
export class GelLayers{
 constructor(){
  this.sites=new Set();
 }
 bind(b,p,stock){
  const s=stock?.[p.id];
  if(!s)return;
  const mass=1/b.invMass,scale=remaining(p,stock);
  const site={b,p,mass,loss:s.loss,bed:s.bed,landed:s.landed,opening:mass*scale,added:0,removed:0};
  this.sites.add(site);
  b.unitDepth=b.thickness/mass;
  b.invMass=site.opening>0?1/site.opening:0;b.thickness*=scale;b.rollRadius*=Math.sqrt(scale);
  b.dormant=b.thickness<resolved;
 }
 advance(stock,append){
  for(const site of this.sites){
   const {b,p,mass}=site,s=stock[p.id];
   if(b.peeled){
    // The withdrawn piece now belongs to the rigid/thermal solver.
    // A pulse has no inlet. For a collecting surface, remove the entire
    // old bed from the solution as of separation, not on next visit.
    if(site.bed==null){this.sites.delete(site);continue;}
    if(!site.fresh){
     const cycle=(p.cycle??0)+1,root=p.root??p.key;
     site.fresh={...p,root,cycle,key:root+'/layer/'+cycle,section:b.section,loss:site.loss,cleared:site.bed};
    }
    const fresh=site.fresh;
    if(remaining(fresh,stock)*p.h<resolved)continue;
    // Keep the incipient layer as a film under the old strip until
    // there is enough clearance to resolve a second body.
    if(Math.hypot(b.px-b.birthX,b.pz-b.birthZ)<b.radius&&b.floor+b.lift<p.y+b.thickness)continue;
    if(append(b.tile,fresh))this.sites.delete(site);
    continue;
   }
   if(s.loss<=site.loss)continue;
   const survival=Math.exp(site.loss-s.loss);
   const arrived=site.bed==null?0:mass*Math.max(0,s.bed-site.bed*survival);
   const before=bodyMass(b);
   // Book gross delivery, including material that decomposed or left
   // again during a skipped interval.
   const gross=site.bed==null?0:mass*(s.landed-site.landed);
   site.added+=gross;
   site.removed+=before*(1-survival)+gross-arrived;
   exchangeGel(b,survival,arrived);
   site.loss=s.loss;site.bed=s.bed;site.landed=s.landed;
  }
 }
}

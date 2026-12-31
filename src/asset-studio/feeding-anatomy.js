import {birdAnatomy,liveBirdForms as shorebirdForms,billProfile,neckStroke} from './shorebird-form.js';
import {clawPose,crabForms,cheliped,hasChelae} from './crab-form.js';
import {sketchById} from './sketch-fauna/residents.js';
import {body} from './shelter-traits.js';

// The folded neck or forelimb has a maximum projected stroke. Beyond
// the joint, rigid sections have fixed lengths and individual radii.
// Distances are metres, angles are radians. Bend and swing limits are
// simulation estimates. No rendered poses or detail levels are sampled.
function bill(a,{l,w,h}){
 const p=birdAnatomy(a.speciesId,a.plumageAge,a.natalSite?.plan?.flight??a.natalSite?.plan?.young);
 const b=billProfile(p);
 const gauge=Math.max(l,Math.min(w,h)/(2*Math.min(p.keel,p.width)));
 return {
  stroke:l*Math.hypot(p.neck+neckStroke.forward,p.crown-neckStroke.down),
  arm:gauge*p.head*.83,joint:gauge*p.head,
  sections:[[l*(b.hinge+.46*p.bill),gauge*Math.max(b.base,b.height)],[l*.54*p.bill,gauge*b.tip]],
  bend:1.52,swing:1.45
 };
}

function claw(a,{l,w,h},side){
 const c=cheliped(a,side),hw=w/2;
 const {elF,tpF}=clawPose({},hw,l/2,h/2,side,c.major,1,0,0,1,c);
 const palm=tpF-elF;
 // Project to the hinge of the moving digit. The two claws can fold
 // inwards, so lateral spread does not buy extra insertion depth.
 return {stroke:elF+palm*c.hinge,arm:hw*c.arm,joint:hw*c.palm,
  sections:[[palm*(1-c.hinge),hw*c.palm],[palm*c.overhang,hw*c.finger]],
  bend:1.55,swing:1.97};
}

function proboscis(n,l){
 const span=(p,q)=>l*Math.hypot(p[0]-q[0],p[1]-q[1]);
 return {stroke:l*Math.hypot(...n.bridge)+span(n.bridge,n.bend),
  arm:l*n.rootRadius,joint:l*n.bendRadius,
  sections:[[span(n.bend,n.end),l*n.endRadius],[span(n.end,n.bulb),l*Math.max(...n.radii)]],
  bend:1.9,swing:1.58};
}

export function feedingChains(a,size=body(a)){
 // Additional rigs may supply their own already posed, numeric chains.
 if(a.feedingChains)return a.feedingChains;
 if(shorebirdForms[a.speciesId])return [bill(a,size)];
 const crab=a.crabForm??crabForms[a.speciesId];
 if(crab&&hasChelae(a)){
  const pair=[claw(a,size,-1)];
  if(crab.largeClaw&&(crab.majorSide||a.sex==='M'))pair.push(claw(a,size,1));
  return pair;
 }
 const nose=sketchById.get(a.speciesId)?.nose;
 if(nose)return [proboscis(nose,size.l)];
 // Without a separate feeding appendage only the leading body surface
 // reaches the prey. Approximate the front half by two inscribed sections
 // of its longitudinal ellipse, including the wider part behind the mouth.
 const r=Math.min(size.w,size.h)/2;
 const half=size.l/2;
 return [{stroke:half/2,arm:r,joint:r*Math.sqrt(.75),
  sections:[[half/2,r*Math.sqrt(1-.75**2)]],bend:.55,swing:1.1}];
}

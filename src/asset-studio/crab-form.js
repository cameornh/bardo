// Same half-width units as the live cheliped segments. A male fiddler
// carries a larger palm and a shorter stroke on one side only.
const walking={arm:.22*.78,palm:.22*.90,finger:.22*.44,hinge:.35,overhang:.08};
const paddle={arm:.13,palm:.11,finger:.065,hinge:.38,overhang:.05,paddles:true};
const major={arm:.4*.78,palm:.4*1.18,finger:.4*.56,hinge:.35,overhang:.08,major:true};
export const crabForms={
 'ghost-crab':walking,'hermit-crab':{...walking,housed:true},
 'bead-hermit':{...walking,housed:true,stalk:.105,compact:true,elbow:.84,tip:.92},
 'fiddler-crab':{...walking,largeClaw:major},
 'blue-crab':paddle,'speckled-crab':paddle
};
// Hermits retain chelipeds through every molt. Legacy rigs have no staged claws.
export const hasChelae=a=>a.crabStage==null||a.lifeStage==='adult';

// Without chelipeds the mouth must reach the prey's near surface.
export function strikeRadius(a,prey,sweep){
 if(hasChelae(a))return sweep;
 const edge=.5*(prey.width??prey.len??0)*(prey.sizeScale??1);
 return Math.min(sweep,.5*a.len*a.sizeScale+edge);
}

export function cheliped(a,side){
 const form=a.crabForm??crabForms[a.speciesId];
 return form.largeClaw&&a.sex==='M'&&side===(a.clawRight?1:-1)?form.largeClaw:form;
}

// Local shoulder, elbow and digit landmarks. Both gait paths can reuse a
// scratch record. Feeding queries evaluate the same forward stroke at rest
// or extension without sampling the last visible animation frame.
export function clawPose(out,hw,hl,ht,s,isMajor,spread,sweep,lift,strike,form){
 out.shS=s*hw*.72;out.shF=hl*.82;out.shU=-ht*.05;
 out.elS=s*hw*(form?.elbow??1.18)*spread;out.elF=hl*(1.12+sweep);out.elU=ht*(.1+lift*.65);
 out.tpS=s*hw*(isMajor?.68*(.9+spread*.12):(form?.tip??.72)*spread);
 out.tpF=hl*(isMajor?1.48+sweep:1.38+strike*.38);
 out.tpU=ht*(.05+lift*1.15);
 return out;
}

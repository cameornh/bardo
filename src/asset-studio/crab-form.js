import {crabMolts} from './crab-development.js';

// Same half-width units as the live cheliped segments. A male fiddler
// carries a larger palm and a shorter stroke on one side only.
const walking={arm:.22*.78,palm:.22*.90,finger:.22*.44,hinge:.35,overhang:.08};
const paddle={arm:.13,palm:.11,finger:.065,hinge:.38,overhang:.05,paddles:true};
const major={arm:.4*.78,palm:.4*1.18,finger:.4*.56,hinge:.35,overhang:.08,major:true};
export const crabForms={
 'ghost-crab':walking,'hermit-crab':{...walking,housed:true},
 'bay-hermit-crab':{...walking,housed:true,stalk:.235,lip:.19,loadedStance:true,toeScale:.095,
  majorSide:1,largeClaw:{...major,elbow:1.26,tip:.74,palm:.28,finger:.13,arm:.205}},
 'bead-hermit':{...walking,housed:true,stalk:.105,compact:true,elbow:.84,tip:.92},
 'fiddler-crab':{...walking,largeClaw:major},
 'marsh-tree-crab':{...walking,loadedStance:true,toeScale:.078,reach:1.03,fan:1.05,
  climber:true,shoulder:.44,eyeSpan:.8,eyeHeight:.74,eyeRadius:.123,
  arm:.17,palm:.22,finger:.091,elbow:1.15,tip:.45,distal:.37,digit:[.64,.36,.18]},
 'purple-marsh-crab':{...walking,loadedStance:true,toeScale:.107,reach:.73,fan:.85,
  burrower:true,shoulder:.42,eyeSpan:.71,eyeHeight:.71,eyeRadius:.108,
  arm:.202,palm:.28,finger:.109,elbow:1.19,tip:.47,distal:.36,digit:[.53,.35,.27]},
 'gulf-marsh-fiddler':{...walking,loadedStance:true,toeScale:.095,reach:.68,fan:.76,
  largeClaw:{...major,arm:.232,palm:.358,hinge:.35,overhang:.07,finger:.108,elbow:1.42,tip:.45,distal:.42}},
 'blue-crab':paddle,'speckled-crab':paddle
};
// In the original model the length included the shell and outstretched
// limbs. A bead's length measures the thorax alone. Match its standing
// span (about 1.6 thorax lengths) to the old model's .78 half-width.
const earlyForm={...crabForms['bead-hermit'],early:true,span:2,width:.78,height:.72};
export const earlyHermit=a=>a.lifeStage==='juvenile'&&a.speciesId==='bead-hermit'&&a.hermit?.home?.spiral;
export const crabAnatomy=a=>earlyHermit(a)?earlyForm:crabForms[a.speciesId];
export const chelaLength=side=>side>0?.88:.74;
export const chelaRadius=(halfWidth,side)=>halfWidth*.14*chelaLength(side);
export const toeRadius=halfWidth=>halfWidth*.085;

// Hermits retain chelipeds through every molt. Legacy rigs have no staged claws.
export const hasChelae=a=>!crabMolts[a.speciesId]?.clubbed&&(a.crabStage==null||crabMolts[a.speciesId]?.earlyClaws||a.lifeStage==='adult');

// Without chelipeds the mouth must reach the prey's near surface.
export function strikeRadius(a,prey,sweep){
 if(hasChelae(a))return sweep;
 const edge=.5*(prey.width??prey.len??0)*(prey.sizeScale??1);
 return Math.min(sweep,.5*a.len*a.sizeScale+edge);
}

export function cheliped(a,side){
 const form=a.crabForm??crabAnatomy(a);
 return form.largeClaw&&side===(form.majorSide??(a.sex==='M'?(a.clawRight?1:-1):0))?form.largeClaw:form;
}

// Local shoulder, elbow and digit landmarks. Both gait paths can reuse a
// scratch record. Feeding queries evaluate the same forward stroke at rest
// or extension without sampling the last visible animation frame.
export function clawPose(out,hw,hl,ht,s,isMajor,spread,sweep,lift,strike,form){
 if(form?.early){
  hl*=form.span;
  const w=form.width*hl,h=form.height*hl;
  out.shS=s*.28*w;out.shF=.42*hl;out.shU=-.12*h;
  out.tpS=s*.48*w*spread;out.tpF=hl*(.42+.42*chelaLength(s)+strike*.38);
  out.tpU=h*(-.59+lift);
  out.elS=.5*(out.shS+out.tpS);out.elF=.5*(out.shF+out.tpF);out.elU=.5*(out.shU+out.tpU);
  return out;
 }
 out.shS=s*hw*.72;out.shF=hl*.82;out.shU=-ht*.05;
 const claw=isMajor&&form?.largeClaw?form.largeClaw:form;
 out.elS=s*hw*(claw?.elbow??1.18)*spread;out.elF=hl*(1.12+sweep);out.elU=ht*(.1+lift*.65);
 out.tpS=s*hw*(isMajor?(claw?.tip??.68)*(.9+spread*.12):(claw?.tip??.72)*spread);
 out.tpF=hl*(isMajor?1.48+sweep:1.38+strike*.38);
 out.tpU=ht*(.05+lift*1.15);
 return out;
}

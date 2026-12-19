// The crown is a rooted tree of curved spans. Angular territory determines
// which tips share a parent. Section area follows the amount of living
// canopy downstream. Every span uses the same centreline and width laws,
// including the basal foot and material later cut from a fan.
import {Vector3} from 'three';

export const mouths=random=>12+Math.floor(10*random());

export function crownGrowth(random){
 const count=mouths(random),opening=1.18+.49*random(),lean=.34*(random()-.5);
 const spread=.57+.22*random(),rise=.53+.22*random(),warp=.28*(random()-.5);
 const foot=.21+.12*random(),phase=6.28*random();
 const targets=Array.from({length:count},(_,i)=>{
  const t=(i+.15+.7*random())/count*2-1,a=opening*t;
  const reach=.85+.22*random()+.055*Math.sin(5*a+phase);
  return new Vector3(lean*.65+spread*Math.sin(a)*reach,
   foot+rise*Math.cos(.85*a)*reach,warp*t+.075*Math.sin(a*4+phase)+.09*(random()-.5));
 });
 const root=new Vector3(0,0,0);
 const grow=(base,lo,hi,level)=>{
  const tips=hi-lo,goal=new Vector3();
  for(let i=lo;i<hi;i++)goal.add(targets[i]);
  goal.divideScalar(tips);
  // A later fork leaves more space beneath the fans. Keep the last
  // bifurcation low enough to leave room for two distinct fingertips.
  const end=level===0?new Vector3(lean*.45,foot,.035*Math.sin(phase)):
   base.clone().lerp(goal,tips===1?1:.38+.17*random());
  const dir=end.clone().sub(base),length=dir.length();
  const about=new Vector3(dir.y,-dir.x,0).normalize();
  const bend=(random()-.5)*.58,twist=(random()-.5)*.28;
  const width=.0125*Math.pow(tips,.61)*(.88+.24*random());
  const depth=.0081*Math.pow(tips,.36);
  const children=[];
  if(tips>1){
   const fork=tips>=5&&random()<.53?3:2;
   let first=lo;
   for(let i=1;i<=fork;i++){
    const limit=i===fork?hi:Math.max(first+1,Math.min(hi-(fork-i),lo+Math.round(tips*(i+.58*(random()-.5))/fork)));
    children.push(grow(end,first,limit,level+1));
    first=limit;
   }
  }
  return {tips,base,end,length,children,at(t){
   const bell=Math.sin(Math.PI*t);
   const p=base.clone().lerp(end,t).addScaledVector(about,length*bell*t*t*(bend+twist*Math.sin(2*Math.PI*t)));
   p.z+=twist*length*bell*t*t;
   // The base flares onto its substrate. Distal junctions expand across
   // the fan plane into broad palms, then narrow into rounded points.
   const flare=1.58*Math.exp(-(((t-.91)/.25)**2));
   const breadth=tips===1?1.38-.93*t+.23*bell:
    level===0?1.03+.49*(1-t)**3+.62*t*t:.68+flare;
   return {p,width:width*breadth,depth:depth*(tips===1?1-.49*t:1+.13*bell)};
  }};
 };
 return grow(root,0,count,0);
}

// Select a connected cutting from a mature skeleton. A long petiole
// gives the winding purchase below the first fork.
export function cutting(tree,random){
 const choices=[];
 function visit(s){
  if(s.tips>=2&&s.tips<=5)choices.push(s);
  for(const child of s.children)visit(child);
 }
 visit(tree);
 for(const branch of choices){
  const reach=s=>Math.max(branch.base.distanceTo(s.end),...s.children.map(reach));
  branch.extent=reach(branch);
  branch.fit=Math.min(1,branch.length/(.38*branch.extent))-.65*Math.abs(Math.log(branch.at(.12).depth/branch.extent/.036));
 }
 choices.sort((a,b)=>b.fit-a.fit);
 return choices[Math.floor(random()*Math.min(3,choices.length))];
}

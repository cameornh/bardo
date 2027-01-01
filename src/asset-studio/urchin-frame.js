// Ten contact groups resolve two files of tube feet in each of five
// ambulacra. Each flexible podium uses two links and a gripping disc.
// Lengths are relative to the rigid test, never the tips of the spines.
export function urchinFrame(a){
 const L=a.len*a.sizeScale,W=a.width*a.sizeScale,H=a.height*a.sizeScale;
 const feet=[];
 for(let i=0;i<5;i++)for(const side of [-1,1]){
  const angle=i*2*Math.PI/5+side*.175;
  const x=Math.cos(angle),z=Math.sin(angle);
  feet.push({hip:.28*L*x,hipZ:.28*W*z,up:-.392*H,
   f:.445*L*x,z:.445*W*z,l1:.143*L,l2:.14*L,side,pair:side,
   pole:-side*z,outward:side*x,rotate:true});
 }
 return {feet,walker:'urchin',tailless:true,lateral:true,massFraction:0,tailSpan:0,root:0,
  length:L,span:.38*L,base:.55*H,reach:.18*L,bodyRadius:.46*W,
  inertia:.05*(L*L+W*W),stride:.084*L,clearance:.042*L,stepTime:.23,
  maxTurn:.52,turnResponse:6,variableCadence:true,sole:.011*L,solverHz:72,
  contactTolerance:.12*L,wade:true,depth:H,frontalArea:W*H,planArea:L*W};
}

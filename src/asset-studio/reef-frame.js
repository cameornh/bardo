import {reefTraits} from './reef-traits.js';

// Carapace length in metres. The small last pair of legs on porcelain
// crabs does not carry weight. Both forms can push laterally or back up.
export function reefFrame(a){
 const L=a.len,feet=[];
 if(!a.reefMobile)for(const side of [-1,1])for(const i of [-1,0,1]){
  feet.push({hip:(.21*i-.12)*L,hipZ:side*(.41-.055*i*i)*L,up:-.045*L,
   f:(.52*i-.22)*L,z:side*(1.04-.095*i*i)*L,l1:.435*L,l2:.451*L,
   pole:.38*i-.16,outward:.34*side,pair:i?side:-side,side});
 }
 const f={walker:'reef',solverHz:60,tailless:true,lateral:true,length:L,feet,span:.39*L,
  massFraction:0,root:0,tailSpan:0,base:.52*a.height,reach:.31*L,bodyRadius:.39*L,
  inertia:.31*L*L,stride:.24*L,stepTime:.073,clearance:.105*L,sole:.023*L,
  contactTolerance:.32*L,maxTurn:5,turnResponse:14,variableCadence:true,
  wade:true,depth:a.height,frontalArea:a.height*a.width,planArea:L*a.width};
 if(!a.reefMobile)return f;
 // The longer rear legs brace the wider, flatter shield.
 const {shields}=reefTraits(a),span=shields.at(-1);
 f.bodyRadius=(.55+span)*L;
 f.inertia=(.39+span*span)*L*L;
 // Interleave the walking pairs along the exposed rim. A wider bank
 // of claws occupies more of the front arc, sweeping the legs aft.
 const count=4*shields.length;
 for(const side of [-1,1])for(let i=0;i<count;i++){
  const t=(i+.5)*4/count-2,sweep=span*(1+.5*t);
  // The inboard row has a shorter reach. Scale the two segments
  // and the resting stance together so both rows can bear weight.
  const inset=.8*(span-shields[i%shields.length]),segment=(1-inset)*L;
  const hip=.15*t-.08-.46*sweep,r=span+.565-.052*t*t;
  const x=.44*t-.23-1.22*sweep,z=span+1.24-.104*t*t;
  f.feet.push({hip:hip*L,hipZ:side*r*L,up:-.066*L,
   f:(x+(hip-x)*inset)*L,z:side*(z+(r-z)*inset)*L,l1:.468*segment,l2:.486*segment,
   pole:.36*t-.15-.9*sweep,outward:.41*side,pair:i%2?side:-side,side});
 }
 return f;
}
